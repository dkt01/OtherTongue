//! Review portal routes (`docs/specs/review-portal.md` section 2). Each one
//! takes `RequireRole<Reviewer>`.

use axum::{
    Json,
    extract::{DefaultBodyLimit, State},
    http::StatusCode,
};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use utoipa_axum::{router::OpenApiRouter, routes};
use uuid::Uuid;

use super::auth::RATE_LIMITED_DESCRIPTION;
use crate::app_build::UPDATE_REQUIRED_DESCRIPTION;
use crate::auth::current_user::{RequireRole, Reviewer};
use crate::auth::security_log::record_refusal;
use crate::error::{ApiError, ErrorBody};
use crate::extract::{ApiJson, ApiPath};
use crate::review::queue::{self, QueueAssignment, ReviewItems};
use crate::review::terms::{self, REVIEWER_TERMS_VERSION};
use crate::state::AppState;

/// Largest body of a review route (section 2.1, rule 5).
const BODY_LIMIT: usize = 16 * 1024;

/// The routes of the review portal, each with their body limit.
pub(super) fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(accept_terms))
        .routes(routes!(review_queue))
        .routes(routes!(review_items))
        .layer(DefaultBodyLimit::max(BODY_LIMIT))
}

/// Request body of `POST /api/v1/review/terms`.
#[derive(Deserialize, ToSchema)]
pub(crate) struct TermsRequest {
    /// The version of the terms text that the app showed.
    terms_version: String,
}

/// Accept the reviewer terms.
///
/// The app sends the version of the text that it showed. The API takes the
/// current version only, so an old app cannot accept terms that it did not
/// show. A repeat is safe: the first acceptance of a version stays.
///
/// A reviewer can write 120 times each minute to the review routes.
#[utoipa::path(
    post,
    path = "/api/v1/review/terms",
    tag = "review",
    request_body = TermsRequest,
    security(("session_cookie" = [])),
    responses(
        (status = NO_CONTENT, description = "The acceptance is stored"),
        (
            status = BAD_REQUEST,
            description = "`update_required`: the `OT-App-Build` header is missing, malformed, repeated or too old. \
                Or `invalid_json`: the body is not JSON. Or `bad_request`: the body cannot be read",
            body = ErrorBody
        ),
        (status = UNAUTHORIZED, description = "`unauthenticated`: no valid session", body = ErrorBody),
        (status = FORBIDDEN, description = "`bad_origin`: the `Origin` header is missing, repeated or not the origin of the app. Or `forbidden`: the user does not have the `reviewer` role", body = ErrorBody),
        (status = PAYLOAD_TOO_LARGE, description = "`payload_too_large`: the body is larger than 16 KiB", body = ErrorBody),
        (status = UNSUPPORTED_MEDIA_TYPE, description = "`unsupported_media_type`: the `Content-Type` is not `application/json`", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "`invalid_terms_version`: not the current version. Or `invalid_body`", body = ErrorBody),
        (
            status = TOO_MANY_REQUESTS,
            description = RATE_LIMITED_DESCRIPTION,
            body = ErrorBody,
            headers(("Retry-After" = u64, description = "Seconds to wait before the next try"))
        ),
        (status = INTERNAL_SERVER_ERROR, description = "`internal`", body = ErrorBody),
    ),
)]
pub(crate) async fn accept_terms(
    State(state): State<AppState>,
    // The session and role check comes first: axum reads a body extractor last.
    reviewer: RequireRole<Reviewer>,
    ApiJson(request): ApiJson<TermsRequest>,
) -> Result<StatusCode, ApiError> {
    let user_id = reviewer.user.user_id;
    let limit = state.limits.review_write(user_id);
    record_refusal(&state.db, Some(user_id), limit).await?;
    if request.terms_version != REVIEWER_TERMS_VERSION {
        return Err(ApiError::InvalidTermsVersion);
    }
    terms::accept(&state.db, user_id, REVIEWER_TERMS_VERSION).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// The reviewer terms, as they are for this user.
#[derive(Serialize, ToSchema)]
pub(crate) struct QueueTerms {
    /// The version that `POST /api/v1/review/terms` takes.
    current_version: String,
    /// The user accepted the current version.
    accepted: bool,
}

/// Response body of `GET /api/v1/review/queue`.
#[derive(Serialize, ToSchema)]
pub(crate) struct ReviewQueue {
    terms: QueueTerms,
    /// The address that reviewers can write to, or null when the server has no
    /// address.
    #[schema(required = true)]
    contact_email: Option<String>,
    /// Each assignment of the user, ordered by batch number.
    assignments: Vec<QueueAssignment>,
}

/// The review queue of the user.
///
/// The route does not need accepted terms, because the app reads here whether
/// the user accepted them.
#[utoipa::path(
    get,
    path = "/api/v1/review/queue",
    tag = "review",
    security(("session_cookie" = [])),
    responses(
        (status = OK, description = "The assignments of the user, with their progress", body = ReviewQueue),
        (status = BAD_REQUEST, description = UPDATE_REQUIRED_DESCRIPTION, body = ErrorBody),
        (status = UNAUTHORIZED, description = "`unauthenticated`: no valid session", body = ErrorBody),
        (status = FORBIDDEN, description = "`forbidden`: the user does not have the `reviewer` role", body = ErrorBody),
        (status = INTERNAL_SERVER_ERROR, description = "`internal`", body = ErrorBody),
    ),
)]
pub(crate) async fn review_queue(
    State(state): State<AppState>,
    reviewer: RequireRole<Reviewer>,
) -> Result<Json<ReviewQueue>, ApiError> {
    let user_id = reviewer.user.user_id;
    let accepted = terms::accepted(&state.db, user_id, REVIEWER_TERMS_VERSION).await?;
    Ok(Json(ReviewQueue {
        terms: QueueTerms {
            current_version: REVIEWER_TERMS_VERSION.to_owned(),
            accepted,
        },
        contact_email: state
            .reviewer_contact_email
            .as_ref()
            .map(|email| email.as_str().to_owned()),
        assignments: queue::assignments(&state.db, user_id).await?,
    }))
}

/// The items of one assignment of the user, with the answers and comments of the user.
///
/// An assignment of another user is `404`, as one that does not exist.
#[utoipa::path(
    get,
    path = "/api/v1/review/assignments/{assignment_id}/items",
    tag = "review",
    params(
        ("assignment_id" = String, Path, description = "A UUID, lowercase with hyphens, as the queue gives it"),
    ),
    security(("session_cookie" = [])),
    responses(
        (status = OK, description = "All items of the assignment, in position order", body = ReviewItems),
        (
            status = BAD_REQUEST,
            description = "`update_required`: the `OT-App-Build` header is missing, malformed, repeated or too old. \
                Or `invalid_path`: `assignment_id` is not a UUID in lowercase with hyphens",
            body = ErrorBody
        ),
        (status = UNAUTHORIZED, description = "`unauthenticated`: no valid session", body = ErrorBody),
        (status = FORBIDDEN, description = "`forbidden`: the user does not have the `reviewer` role", body = ErrorBody),
        (status = NOT_FOUND, description = "`not_found`: the user has no assignment with this ID", body = ErrorBody),
        (status = INTERNAL_SERVER_ERROR, description = "`internal`", body = ErrorBody),
    ),
)]
pub(crate) async fn review_items(
    State(state): State<AppState>,
    // The session and role check comes before the path.
    reviewer: RequireRole<Reviewer>,
    ApiPath(assignment_id): ApiPath<String>,
) -> Result<Json<ReviewItems>, ApiError> {
    let assignment_id = path_uuid(&assignment_id)?;
    let items = queue::items(&state.db, reviewer.user.user_id, assignment_id).await?;
    Ok(Json(items))
}

/// A UUID of a path, in the one form that the API takes
/// (`docs/specs/review-portal.md` section 2.1, rule 6).
fn path_uuid(text: &str) -> Result<Uuid, ApiError> {
    Uuid::try_parse(text)
        .ok()
        .filter(|id| id.hyphenated().to_string() == text)
        .ok_or(ApiError::InvalidPath)
}
