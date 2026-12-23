//! `POST /api/v1/problem-reports` (`docs/specs/problem-report.md`).

use std::sync::Arc;

use axum::{
    Json,
    extract::{DefaultBodyLimit, State},
    http::{HeaderMap, StatusCode},
};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tokio::time::{Instant, timeout_at};
use utoipa::ToSchema;
use utoipa_axum::{router::OpenApiRouter, routes};
use uuid::Uuid;

use crate::app_build;
use crate::auth::current_user::CurrentUser;
use crate::auth::security_log::record_refusal;
use crate::error::{ApiError, ErrorBody, log_internal_cause};
use crate::extract::ApiJson;
use crate::origin::BAD_ORIGIN_DESCRIPTION;
use crate::reports::store::{self, Reservation};
use crate::reports::{Issue, Outcome, ProblemReport, Publisher, check_id_age};
use crate::state::AppState;
use crate::sync::canonical_uuid;

/// Largest body of a report (spec section 1).
const BODY_LIMIT: usize = 16 * 1024;

pub(super) fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(create_problem_report))
        // Inside the limit of the app, so this one applies.
        .layer(DefaultBodyLimit::max(BODY_LIMIT))
}

/// Response of a confirmed report.
#[derive(Debug, Serialize, ToSchema)]
pub(crate) struct ProblemReportCreated {
    /// The number of the public issue.
    #[schema(minimum = 1)]
    issue_number: i64,
}

/// Send a problem report as a public issue.
///
/// A submission ID makes at most one create request. Send the same ID and
/// fields again to get the outcome. Limits, each in a rolling window: 12
/// requests a minute and 3 new reports an hour for an account, and 20 new
/// reports in 24 hours for all.
#[utoipa::path(
    post,
    path = "/api/v1/problem-reports",
    tag = "problem reports",
    request_body = ProblemReport,
    security(("session_cookie" = [])),
    responses(
        (status = CREATED, description = "The issue exists", body = ProblemReportCreated),
        (
            status = BAD_REQUEST,
            description = "`update_required`: the `OT-App-Build` header is missing, malformed, repeated or too old. \
                Or `invalid_json`: the body is not JSON. Or `bad_request`: the body cannot be read",
            body = ErrorBody
        ),
        (status = UNAUTHORIZED, description = "`unauthenticated`: no valid session", body = ErrorBody),
        (status = FORBIDDEN, description = BAD_ORIGIN_DESCRIPTION, body = ErrorBody),
        (status = CONFLICT, description = "`report_pending`: a request with this submission ID still runs", body = ErrorBody),
        (status = PAYLOAD_TOO_LARGE, description = "`payload_too_large`: a body larger than 16 KiB", body = ErrorBody),
        (status = UNSUPPORTED_MEDIA_TYPE, description = "`unsupported_media_type`: the `Content-Type` is not `application/json`", body = ErrorBody),
        (
            status = UNPROCESSABLE_ENTITY,
            description = "`invalid_body`: a field is missing or not valid. Or `private_report_text`: the text has a detail that cannot be public",
            body = ErrorBody
        ),
        (
            status = TOO_MANY_REQUESTS,
            description = "`rate_limited`: a request or report limit is reached. Try again after `Retry-After` seconds",
            body = ErrorBody,
            headers(("Retry-After" = u64, description = "Seconds to wait before the next try"))
        ),
        (status = INTERNAL_SERVER_ERROR, description = "`internal`", body = ErrorBody),
        (
            status = SERVICE_UNAVAILABLE,
            description = "`report_unavailable`: no issue was created. Or `report_outcome_unknown`: an issue may exist",
            body = ErrorBody
        ),
    ),
)]
pub(crate) async fn create_problem_report(
    State(state): State<AppState>,
    // The session check comes first: axum reads a body extractor last.
    user: CurrentUser,
    headers: HeaderMap,
    body: Result<ApiJson<Value>, ApiError>,
) -> Result<(StatusCode, Json<ProblemReportCreated>), ApiError> {
    let result = report(&state, &user, &headers, body).await;
    let issue_number = record_refusal(&state.db, Some(user.user_id), result).await?;
    Ok((
        StatusCode::CREATED,
        Json(ProblemReportCreated { issue_number }),
    ))
}

/// The checks of spec section 2 in their order, then the one create request.
async fn report(
    state: &AppState,
    user: &CurrentUser,
    headers: &HeaderMap,
    body: Result<ApiJson<Value>, ApiError>,
) -> Result<i64, ApiError> {
    let ApiJson(body) = body?;
    state.limits.problem_report(user.user_id)?;
    let id = body
        .get("submission_id")
        .and_then(Value::as_str)
        .and_then(canonical_uuid)
        .filter(|id| id.get_version_num() == 7)
        .ok_or(ApiError::InvalidBody)?;
    // Before the age and the other fields: a receipt answers for itself.
    if let Some(receipt) = store::find(&state.db, user.user_id, id).await? {
        return receipt.into_result();
    }
    check_id_age(id)?;
    let report = ProblemReport::deserialize(body).map_err(|_| ApiError::InvalidBody)?;
    // The app build check accepted the header already.
    let build = headers
        .get(app_build::HEADER)
        .and_then(|value| app_build::parse(value.as_bytes()));
    let issue = state.reports.issue(&report, build)?;
    let publisher = state
        .reports
        .publisher
        .clone()
        .ok_or(ApiError::ReportUnavailable)?;
    match store::reserve(&state.db, user.user_id, id).await? {
        Reservation::Existing(receipt) => receipt.into_result(),
        // A task of its own, so a client that goes away does not stop it.
        Reservation::New { deadline } => tokio::spawn(publish(
            state.clone(),
            user.user_id,
            id,
            publisher,
            issue,
            deadline,
        ))
        .await
        // A panic: the create request can have started.
        .unwrap_or_else(|error| {
            log_internal_cause(&error, "a problem report task failed");
            Err(ApiError::ReportOutcomeUnknown)
        }),
    }
}

async fn publish(
    state: AppState,
    user_id: Uuid,
    id: Uuid,
    publisher: Arc<dyn Publisher>,
    issue: Issue,
    deadline: Instant,
) -> Result<i64, ApiError> {
    let outcome = if Instant::now() < deadline {
        timeout_at(deadline, publisher.publish(&issue, deadline))
            .await
            .unwrap_or(Outcome::Unknown)
    } else {
        // Nothing was sent.
        Outcome::Refused
    };
    // With no update, the receipt reads as unknown after the deadline. The
    // answer to this request is still the outcome.
    if let Err(error) = store::finish(&state.db, user_id, id, outcome).await {
        log_internal_cause(&error, "cannot store a problem report outcome");
    }
    let (code, result) = match outcome {
        Outcome::Created(number) => ("created", Ok(i64::from(number.get()))),
        Outcome::Refused => ("unavailable", Err(ApiError::ReportUnavailable)),
        Outcome::Unknown => ("unknown", Err(ApiError::ReportOutcomeUnknown)),
    };
    tracing::info!(outcome = code, "problem report");
    result
}
