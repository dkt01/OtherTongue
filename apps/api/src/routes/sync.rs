//! Event sync routes (ADR-0002, "Sync protocol"; `docs/specs/sync.md`).

use std::time::Instant;

use axum::{Json, extract::State};
use serde::{
    Deserialize, Deserializer,
    de::{IgnoredAny, SeqAccess, Visitor},
};
use serde_json::Value;
use utoipa::{IntoParams, ToSchema};
use utoipa_axum::{router::OpenApiRouter, routes};
use uuid::Uuid;

use crate::auth::current_user::CurrentUser;
use crate::auth::security_log::{self, Event};
use crate::error::{ApiError, ErrorBody};
use crate::extract::{ApiJson, ApiQuery};
use crate::origin::BAD_ORIGIN_DESCRIPTION;
use crate::state::AppState;
use crate::sync::limits::{BUSY_RETRY_AFTER, Direction, refused};
use crate::sync::store::{self, PullResponse, PushResponse};
use crate::sync::{MAX_PAGE_EVENTS, MAX_PUSH_EVENTS, NewEvent};

/// The sync routes. The app sets `Cache-Control: no-store` on each response
/// under `/api/`, so the progress of a user is not cached.
pub(super) fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new().routes(routes!(push_events, pull_events))
}

/// Count the request against the limit of the user.
fn admit(state: &AppState, user_id: Uuid, direction: Direction) -> Result<(), ApiError> {
    state
        .sync
        .rate
        .admit(Instant::now(), user_id, direction)
        .map_err(|retry_after| refused(direction.name(), retry_after))
}

/// Write each refusal of a limit to the security log (`docs/specs/auth.md`
/// section 9), after the database work of the request has ended.
async fn record_refusal<T>(
    state: &AppState,
    user_id: Uuid,
    result: Result<T, ApiError>,
) -> Result<T, ApiError> {
    if let Err(ApiError::RateLimited { limit, .. }) = &result {
        let event = Event::RateLimited { limit };
        security_log::record(&state.db, event, Some(user_id)).await;
    }
    result
}

/// Request body of `POST /api/v1/sync/events`.
#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub(crate) struct PushRequest {
    /// At most 100 events, each at most 4 KiB as compact JSON.
    #[serde(deserialize_with = "one_over_the_limit")]
    #[schema(value_type = Vec<NewEvent>, max_items = 100)]
    events: Vec<Value>,
}

/// Read an array, but keep only [`MAX_PUSH_EVENTS`] elements and one more, which
/// shows that there are too many. So a long array costs no memory.
fn one_over_the_limit<'de, D: Deserializer<'de>>(deserializer: D) -> Result<Vec<Value>, D::Error> {
    struct Events;

    impl<'de> Visitor<'de> for Events {
        type Value = Vec<Value>;

        fn expecting(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
            f.write_str("an array of events")
        }

        fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<Vec<Value>, A::Error> {
            let mut events = Vec::new();
            while events.len() <= MAX_PUSH_EVENTS {
                match seq.next_element()? {
                    Some(event) => events.push(event),
                    None => return Ok(events),
                }
            }
            while seq.next_element::<IgnoredAny>()?.is_some() {}
            Ok(events)
        }
    }

    deserializer.deserialize_seq(Events)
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
///
/// Send one push at a time. A push that starts while another push of the same
/// user runs stores nothing and gets `429` with `Retry-After: 1`.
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
        (status = FORBIDDEN, description = BAD_ORIGIN_DESCRIPTION, body = ErrorBody),
        (status = PAYLOAD_TOO_LARGE, description = "`payload_too_large`: more than 100 events, or a body larger than 512 KiB", body = ErrorBody),
        (status = UNSUPPORTED_MEDIA_TYPE, description = "`unsupported_media_type`: the `Content-Type` is not `application/json`", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "`invalid_body`: no `events` array, another field beside it, or an event with no text `id`", body = ErrorBody),
        (
            status = TOO_MANY_REQUESTS,
            description = "`rate_limited`: the request rate or the event quota is reached, or another push of this user runs. Keep the events and try again after `Retry-After` seconds",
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
    let result = push(&state, &user, body).await;
    record_refusal(&state, user.user_id, result).await
}

async fn push(
    state: &AppState,
    user: &CurrentUser,
    body: Result<ApiJson<PushRequest>, ApiError>,
) -> Result<Json<PushResponse>, ApiError> {
    // Before the body checks, so a bad request counts too.
    admit(state, user.user_id, Direction::Push)?;
    let ApiJson(request) = body?;
    if request.events.len() > MAX_PUSH_EVENTS {
        return Err(ApiError::PayloadTooLarge);
    }
    // Held until the answer is ready. It comes before the database work, so
    // one user cannot use up the connections.
    let _slot = state
        .sync
        .slots
        .take(user.user_id)
        .ok_or_else(|| refused("sync_concurrent", BUSY_RETRY_AFTER))?;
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
    let result = pull(&state, &user, query).await;
    record_refusal(&state, user.user_id, result).await
}

async fn pull(
    state: &AppState,
    user: &CurrentUser,
    query: Result<ApiQuery<PullQuery>, ApiError>,
) -> Result<Json<PullResponse>, ApiError> {
    admit(state, user.user_id, Direction::Pull)?;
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_long_array_of_events_is_cut_after_one_over_the_limit() {
        for (sent, kept) in [(0, 0), (100, 100), (101, 101), (5000, 101)] {
            let body = format!(r#"{{"events":[{}]}}"#, vec!["1"; sent].join(","));
            let request: PushRequest = serde_json::from_str(&body).unwrap();
            assert_eq!(request.events.len(), kept, "{sent}");
        }
        // The rest is still read, so bad JSON after the limit is an error.
        let body = format!(r#"{{"events":[{},}}]}}"#, vec!["1"; 200].join(","));
        assert!(serde_json::from_str::<PushRequest>(&body).is_err());
    }
}
