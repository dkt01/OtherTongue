//! Event sync routes (ADR-0002, "Sync protocol"; `docs/specs/sync.md`).

use std::time::Instant;

use axum::{
    Json,
    extract::State,
    http::{HeaderValue, header},
    middleware,
    response::Response,
};
use serde::Deserialize;
use serde_json::Value;
use utoipa::{IntoParams, ToSchema};
use utoipa_axum::{router::OpenApiRouter, routes};
use uuid::Uuid;

use crate::auth::current_user::CurrentUser;
use crate::error::{ApiError, ErrorBody};
use crate::extract::{ApiJson, ApiQuery};
use crate::state::AppState;
use crate::sync::limits::Direction;
use crate::sync::store::{self, PullResponse, PushResponse};
use crate::sync::{MAX_PAGE_EVENTS, MAX_PUSH_EVENTS};

/// The sync routes, with `Cache-Control: no-store`: the answers hold the
/// progress of a user (ADR-0002, "Service worker caching").
pub(super) fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(push_events, pull_events))
        .layer(middleware::map_response(no_store))
}

async fn no_store(mut response: Response) -> Response {
    response
        .headers_mut()
        .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    response
}

/// Count the request against the limit of the user.
fn admit(state: &AppState, user_id: Uuid, direction: Direction) -> Result<(), ApiError> {
    state
        .sync
        .rate
        .admit(Instant::now(), user_id, direction)
        .map_err(|retry_after| {
            tracing::info!(
                target: "security",
                event = "rate_limited",
                limit = direction.name(),
                %user_id,
            );
            ApiError::RateLimited { retry_after }
        })
}

/// An event as the app sends it. Other fields are refused. The server ignores
/// `serverSeq`.
#[derive(ToSchema)]
#[serde(rename_all = "camelCase")]
#[allow(dead_code)] // For the OpenAPI document: each event is read on its own.
pub(crate) struct NewEvent {
    /// UUIDv7, lowercase with hyphens. The idempotency key.
    id: String,
    /// The user of the session.
    user_id: String,
    /// A UUID for each install, lowercase with hyphens.
    device_id: String,
    /// The event type.
    #[serde(rename = "type")]
    kind: String,
    /// The payload version, 1 or more.
    v: i16,
    /// The client time as `YYYY-MM-DDTHH:MM:SS.sssZ`.
    occurred_at: String,
    /// The payload of this `(type, v)`: IDs, numbers and enum values only.
    #[schema(value_type = Object)]
    payload: Value,
}

/// Request body of `POST /api/v1/sync/events`.
#[derive(Deserialize, ToSchema)]
pub(crate) struct PushRequest {
    /// At most 100 events, each at most 4 KiB as compact JSON.
    #[schema(value_type = Vec<NewEvent>, max_items = 100)]
    events: Vec<Value>,
}

/// Query of `GET /api/v1/sync/events`. It has no user: the session gives it.
#[derive(Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub(crate) struct PullQuery {
    /// The `cursor` of the last pull. 0, the default, starts from the first
    /// event.
    after: Option<u64>,
    /// Most events in the page, 1 or more. The default and the maximum are 500.
    limit: Option<u32>,
}

/// Push events of the signed-in user.
///
/// The server applies one push in one database transaction. A repeat is safe: an
/// event that the server has already, with the same content, is listed in
/// `duplicates`. The response is `200` also when some events are rejected.
///
/// A user can push 60 times each minute and store 10000 events in 24 hours. A
/// push that would pass the event quota stores nothing and gets `429`.
#[utoipa::path(
    post,
    path = "/api/v1/sync/events",
    tag = "sync",
    request_body = PushRequest,
    security(("session_cookie" = [])),
    responses(
        (status = OK, description = "The server processed each event", body = PushResponse),
        (
            status = BAD_REQUEST,
            description = "`update_required`: the `OT-App-Build` header is missing, malformed, repeated or too old. \
                Or `invalid_json`: the body is not JSON. Or `bad_request`: the body cannot be read",
            body = ErrorBody
        ),
        (status = UNAUTHORIZED, description = "`unauthenticated`: no valid session", body = ErrorBody),
        (status = PAYLOAD_TOO_LARGE, description = "`payload_too_large`: more than 100 events, or a body larger than 512 KiB", body = ErrorBody),
        (status = UNSUPPORTED_MEDIA_TYPE, description = "`unsupported_media_type`: the `Content-Type` is not `application/json`", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "`invalid_body`: no `events` array, or an event with no text `id`", body = ErrorBody),
        (
            status = TOO_MANY_REQUESTS,
            description = "`rate_limited`: the request rate or the event quota is reached. Keep the events and try again after `Retry-After` seconds",
            body = ErrorBody,
            headers(("Retry-After" = u64, description = "Seconds to wait before the next try"))
        ),
        (status = INTERNAL_SERVER_ERROR, description = "`internal`", body = ErrorBody),
    ),
)]
pub(crate) async fn push_events(
    State(state): State<AppState>,
    // The session check comes first: axum reads a body extractor last.
    user: CurrentUser,
    body: Result<ApiJson<PushRequest>, ApiError>,
) -> Result<Json<PushResponse>, ApiError> {
    // Before the body checks, so a bad request counts too.
    admit(&state, user.user_id, Direction::Push)?;
    let ApiJson(request) = body?;
    if request.events.len() > MAX_PUSH_EVENTS {
        return Err(ApiError::PayloadTooLarge);
    }
    let response = store::push(
        &state.db,
        user.user_id,
        state.sync.event_types,
        request.events,
    )
    .await?;
    Ok(Json(response))
}

/// Pull the events of the signed-in user that come after a cursor.
///
/// A user can pull 60 times each minute.
#[utoipa::path(
    get,
    path = "/api/v1/sync/events",
    tag = "sync",
    params(PullQuery),
    security(("session_cookie" = [])),
    responses(
        (status = OK, description = "One page of the log of the user", body = PullResponse),
        (
            status = BAD_REQUEST,
            description = "`update_required`: the `OT-App-Build` header is missing, malformed, repeated or too old. \
                Or `invalid_query`: `after` or `limit` is not a number in range",
            body = ErrorBody
        ),
        (status = UNAUTHORIZED, description = "`unauthenticated`: no valid session", body = ErrorBody),
        (
            status = TOO_MANY_REQUESTS,
            description = "`rate_limited`: try again after `Retry-After` seconds",
            body = ErrorBody,
            headers(("Retry-After" = u64, description = "Seconds to wait before the next try"))
        ),
        (status = INTERNAL_SERVER_ERROR, description = "`internal`", body = ErrorBody),
    ),
)]
pub(crate) async fn pull_events(
    State(state): State<AppState>,
    user: CurrentUser,
    query: Result<ApiQuery<PullQuery>, ApiError>,
) -> Result<Json<PullResponse>, ApiError> {
    admit(&state, user.user_id, Direction::Pull)?;
    let ApiQuery(query) = query?;
    let after = i64::try_from(query.after.unwrap_or(0)).map_err(|_| ApiError::InvalidQuery)?;
    let limit = match query.limit {
        Some(0) => return Err(ApiError::InvalidQuery),
        Some(limit) => limit.min(MAX_PAGE_EVENTS),
        None => MAX_PAGE_EVENTS,
    };
    Ok(Json(
        store::pull(&state.db, user.user_id, after, limit).await?,
    ))
}
