//! API errors and their HTTP form. This is the only place that maps an error
//! to a status code and a body.
//!
//! The body is JSON with a stable `snake_case` code, for example
//! `{"error": "not_found"}` (ADR-0004 section 10).

use axum::{
    Json,
    extract::rejection::{JsonRejection, PathRejection, QueryRejection},
    http::{HeaderValue, StatusCode, header},
    response::{IntoResponse, Response},
};
use serde::Serialize;
use utoipa::ToSchema;

use crate::auth::password::{self, HashError, PasswordError};
use crate::auth::users::CreateUserError;

/// An error that a handler returns to the client.
#[derive(Debug, thiserror::Error)]
pub enum ApiError {
    /// The app build is too old, or its `OT-App-Build` header is wrong
    /// (ADR-0015 section 4). The app keeps its data and asks for an update.
    #[error("update required")]
    UpdateRequired,
    /// A state-changing request from another origin, or with no `Origin`
    /// header (`docs/specs/auth.md` section 5.11).
    #[error("bad origin")]
    BadOrigin,
    /// No route has this path.
    #[error("not found")]
    NotFound,
    /// The path exists, but not for this method.
    #[error("method not allowed")]
    MethodNotAllowed,
    /// The request body could not be read.
    #[error("bad request")]
    BadRequest,
    /// The request body is not valid JSON.
    #[error("invalid json")]
    InvalidJson,
    /// The body is valid JSON, but a field is missing or has the wrong type.
    #[error("invalid body")]
    InvalidBody,
    /// The query string does not match the parameters of the route.
    #[error("invalid query")]
    InvalidQuery,
    /// A path parameter has the wrong form.
    #[error("invalid path")]
    InvalidPath,
    /// The request body is larger than the limit.
    #[error("payload too large")]
    PayloadTooLarge,
    /// The `Content-Type` is not `application/json`.
    #[error("unsupported media type")]
    UnsupportedMediaType,
    /// SMTP is not configured, so no mail can be sent (ADR-0004 section 3).
    #[error("email unavailable")]
    EmailUnavailable,
    /// The canonical form or the skeleton of the username is in use.
    #[error("username taken")]
    UsernameTaken,
    /// The invite code is wrong, used or expired, or has a wrong format.
    #[error("invalid invite")]
    InvalidInvite,
    /// The username breaks a rule of `docs/specs/auth.md` section 3.1.
    #[error("invalid username")]
    InvalidUsername,
    /// The new password breaks a rule of `docs/specs/auth.md` section 3.2.
    #[error("weak password")]
    WeakPassword,
    /// The email address breaks a rule of `docs/specs/auth.md` section 3.3.
    #[error("invalid email")]
    InvalidEmail,
    /// The request has no valid session (`docs/specs/auth.md` section 7.2).
    #[error("unauthenticated")]
    Unauthenticated,
    /// Wrong username or password. One answer for both, so a client cannot
    /// tell whether the account exists.
    #[error("invalid credentials")]
    InvalidCredentials,
    /// The signed-in user does not have the role of the route.
    #[error("forbidden")]
    Forbidden,
    /// The terms version is not the current one
    /// (`docs/specs/review-portal.md` section 2.6).
    #[error("invalid terms version")]
    InvalidTermsVersion,
    /// The user did not accept the current reviewer terms
    /// (`docs/specs/review-portal.md` section 2.10, as the next codes).
    #[error("terms required")]
    TermsRequired,
    /// The same idempotency key with another body.
    #[error("idempotency conflict")]
    IdempotencyConflict,
    /// The review set is closed.
    #[error("set closed")]
    SetClosed,
    /// An export took the item, so it takes no more answers.
    #[error("item exported")]
    ItemExported,
    /// No export took the item yet, so it takes no comment.
    #[error("item not exported")]
    ItemNotExported,
    /// The item has the most comments that it takes.
    #[error("comment limit")]
    CommentLimit,
    /// The server does not have the clip of an audio item, or its bytes are
    /// not the ones of the batch (ADR-0019 section 3).
    #[error("clip unavailable")]
    ClipUnavailable,
    /// The answer does not fit the choices of the item.
    #[error("invalid choice")]
    InvalidChoice,
    /// A text of an answer or a comment breaks a rule of section 7.
    #[error("invalid text")]
    InvalidText,
    /// A rate limit or a quota is reached. The client keeps its data and
    /// waits `retry_after` seconds.
    #[error("rate limited")]
    RateLimited {
        /// The name of the limit, for the security log. The client does not get it.
        limit: &'static str,
        retry_after: u64,
    },
    /// The current password on a step-up route is wrong
    /// (`docs/specs/auth.md` section 5.6).
    #[error("step-up failed")]
    StepUpFailed,
    /// The recovery code is wrong or used, or has a wrong format, or no
    /// account has the name. One answer for all.
    #[error("invalid recovery")]
    InvalidRecovery,
    /// The email token is wrong, used or expired, or has a wrong format.
    #[error("invalid token")]
    InvalidToken,
    /// The hash queue is full (`docs/specs/auth.md` section 6.3).
    #[error("busy")]
    Busy,
    /// No database connection came free in time, or a query ran past the
    /// statement timeout. The client can try again later.
    #[error("database unavailable")]
    DatabaseUnavailable,
    /// A server fault. The cause goes to the log, never to the client.
    /// The cause must not contain secrets or personal data.
    #[error("internal error")]
    Internal(#[source] Box<dyn std::error::Error + Send + Sync>),
}

/// JSON body of every error response.
#[derive(Debug, Serialize, ToSchema)]
pub(crate) struct ErrorBody {
    /// Stable `snake_case` code.
    error: &'static str,
}

impl ApiError {
    fn status_and_code(&self) -> (StatusCode, &'static str) {
        match self {
            // 400, not 410: no client may confuse it with `410 account_deleted`.
            Self::UpdateRequired => (StatusCode::BAD_REQUEST, "update_required"),
            Self::BadOrigin => (StatusCode::FORBIDDEN, "bad_origin"),
            Self::NotFound => (StatusCode::NOT_FOUND, "not_found"),
            Self::MethodNotAllowed => (StatusCode::METHOD_NOT_ALLOWED, "method_not_allowed"),
            Self::BadRequest => (StatusCode::BAD_REQUEST, "bad_request"),
            Self::InvalidJson => (StatusCode::BAD_REQUEST, "invalid_json"),
            Self::InvalidBody => (StatusCode::UNPROCESSABLE_ENTITY, "invalid_body"),
            Self::InvalidQuery => (StatusCode::BAD_REQUEST, "invalid_query"),
            Self::InvalidPath => (StatusCode::BAD_REQUEST, "invalid_path"),
            Self::PayloadTooLarge => (StatusCode::PAYLOAD_TOO_LARGE, "payload_too_large"),
            Self::UnsupportedMediaType => {
                (StatusCode::UNSUPPORTED_MEDIA_TYPE, "unsupported_media_type")
            }
            Self::EmailUnavailable => (StatusCode::SERVICE_UNAVAILABLE, "email_unavailable"),
            Self::UsernameTaken => (StatusCode::CONFLICT, "username_taken"),
            Self::InvalidInvite => (StatusCode::FORBIDDEN, "invalid_invite"),
            Self::InvalidUsername => (StatusCode::UNPROCESSABLE_ENTITY, "invalid_username"),
            Self::WeakPassword => (StatusCode::UNPROCESSABLE_ENTITY, "weak_password"),
            Self::InvalidEmail => (StatusCode::UNPROCESSABLE_ENTITY, "invalid_email"),
            Self::Unauthenticated => (StatusCode::UNAUTHORIZED, "unauthenticated"),
            Self::InvalidCredentials => (StatusCode::UNAUTHORIZED, "invalid_credentials"),
            Self::Forbidden => (StatusCode::FORBIDDEN, "forbidden"),
            Self::InvalidTermsVersion => {
                (StatusCode::UNPROCESSABLE_ENTITY, "invalid_terms_version")
            }
            Self::TermsRequired => (StatusCode::FORBIDDEN, "terms_required"),
            Self::IdempotencyConflict => (StatusCode::CONFLICT, "idempotency_conflict"),
            Self::SetClosed => (StatusCode::CONFLICT, "set_closed"),
            Self::ItemExported => (StatusCode::CONFLICT, "item_exported"),
            Self::ItemNotExported => (StatusCode::CONFLICT, "item_not_exported"),
            Self::CommentLimit => (StatusCode::CONFLICT, "comment_limit"),
            Self::ClipUnavailable => (StatusCode::NOT_FOUND, "clip_unavailable"),
            Self::InvalidChoice => (StatusCode::UNPROCESSABLE_ENTITY, "invalid_choice"),
            Self::InvalidText => (StatusCode::UNPROCESSABLE_ENTITY, "invalid_text"),
            Self::RateLimited { .. } => (StatusCode::TOO_MANY_REQUESTS, "rate_limited"),
            Self::StepUpFailed => (StatusCode::FORBIDDEN, "step_up_failed"),
            Self::InvalidRecovery => (StatusCode::BAD_REQUEST, "invalid_recovery"),
            Self::InvalidToken => (StatusCode::BAD_REQUEST, "invalid_token"),
            Self::Busy => (StatusCode::SERVICE_UNAVAILABLE, "busy"),
            Self::DatabaseUnavailable => (StatusCode::SERVICE_UNAVAILABLE, "database_unavailable"),
            Self::Internal(_) => (StatusCode::INTERNAL_SERVER_ERROR, "internal"),
        }
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        if let Self::Internal(cause) = &self {
            tracing::error!(%cause, "internal error");
        }
        let (status, error) = self.status_and_code();
        let mut response = (status, Json(ErrorBody { error })).into_response();
        // A cache could keep this refusal and send it after the app updates.
        if matches!(self, Self::UpdateRequired) {
            response
                .headers_mut()
                .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
        }
        // The client waits before it sends the work again.
        if let Self::RateLimited { retry_after, .. } = self {
            response
                .headers_mut()
                .insert(header::RETRY_AFTER, HeaderValue::from(retry_after));
        }
        if matches!(self, Self::Busy) {
            response.headers_mut().insert(
                header::RETRY_AFTER,
                HeaderValue::from(password::RETRY_AFTER_SECONDS),
            );
        }
        response
    }
}

// The rejection texts can quote the input, so they are dropped here. They go
// neither to the client nor to the log.

impl From<JsonRejection> for ApiError {
    fn from(rejection: JsonRejection) -> Self {
        match rejection {
            JsonRejection::JsonSyntaxError(_) => Self::InvalidJson,
            JsonRejection::JsonDataError(_) => Self::InvalidBody,
            JsonRejection::MissingJsonContentType(_) => Self::UnsupportedMediaType,
            other if other.status() == StatusCode::PAYLOAD_TOO_LARGE => Self::PayloadTooLarge,
            _ => Self::BadRequest,
        }
    }
}

impl From<QueryRejection> for ApiError {
    fn from(_: QueryRejection) -> Self {
        Self::InvalidQuery
    }
}

impl From<PathRejection> for ApiError {
    fn from(rejection: PathRejection) -> Self {
        // A server error means that the handler and its route do not agree.
        // That text names no input, so it can go to the log.
        if rejection.status().is_server_error() {
            Self::Internal(Box::new(rejection))
        } else {
            Self::InvalidPath
        }
    }
}

impl From<CreateUserError> for ApiError {
    fn from(error: CreateUserError) -> Self {
        match error {
            CreateUserError::UsernameTaken => Self::UsernameTaken,
            CreateUserError::Database(cause) => Self::from(cause),
        }
    }
}

impl From<PasswordError> for ApiError {
    fn from(_: PasswordError) -> Self {
        Self::WeakPassword
    }
}

impl From<HashError> for ApiError {
    fn from(error: HashError) -> Self {
        match error {
            HashError::Busy => Self::Busy,
            // The text names no password.
            HashError::Failed(_) => Self::Internal(Box::new(error)),
        }
    }
}

impl From<sqlx::Error> for ApiError {
    fn from(error: sqlx::Error) -> Self {
        if crate::db::is_overload(&error) {
            // A cancelled statement is a slow query, which needs a fix. A
            // pool timeout is load, which a wait can clear.
            if matches!(error, sqlx::Error::PoolTimedOut) {
                tracing::warn!(%error, "no database connection came free in time");
            } else {
                tracing::error!(%error, "the database cancelled a slow statement");
            }
            return Self::DatabaseUnavailable;
        }
        // The text of a database error does not quote the values of the row.
        Self::Internal(Box::new(error))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use http_body_util::BodyExt;

    async fn render(error: ApiError) -> (StatusCode, serde_json::Value) {
        let response = error.into_response();
        let status = response.status();
        assert_eq!(response.headers()["content-type"], "application/json");
        let body = response.into_body().collect().await.unwrap().to_bytes();
        (status, serde_json::from_slice(&body).unwrap())
    }

    #[tokio::test]
    async fn each_error_has_a_status_and_a_code() {
        let cases = [
            (ApiError::UpdateRequired, 400, "update_required"),
            (ApiError::BadOrigin, 403, "bad_origin"),
            (ApiError::NotFound, 404, "not_found"),
            (ApiError::MethodNotAllowed, 405, "method_not_allowed"),
            (ApiError::BadRequest, 400, "bad_request"),
            (ApiError::InvalidJson, 400, "invalid_json"),
            (ApiError::InvalidBody, 422, "invalid_body"),
            (ApiError::InvalidQuery, 400, "invalid_query"),
            (ApiError::InvalidPath, 400, "invalid_path"),
            (ApiError::PayloadTooLarge, 413, "payload_too_large"),
            (
                ApiError::UnsupportedMediaType,
                415,
                "unsupported_media_type",
            ),
            (ApiError::EmailUnavailable, 503, "email_unavailable"),
            (ApiError::UsernameTaken, 409, "username_taken"),
            (ApiError::InvalidInvite, 403, "invalid_invite"),
            (ApiError::InvalidUsername, 422, "invalid_username"),
            (ApiError::WeakPassword, 422, "weak_password"),
            (ApiError::InvalidEmail, 422, "invalid_email"),
            (ApiError::Unauthenticated, 401, "unauthenticated"),
            (ApiError::InvalidCredentials, 401, "invalid_credentials"),
            (ApiError::Forbidden, 403, "forbidden"),
            (ApiError::InvalidTermsVersion, 422, "invalid_terms_version"),
            (ApiError::TermsRequired, 403, "terms_required"),
            (ApiError::IdempotencyConflict, 409, "idempotency_conflict"),
            (ApiError::SetClosed, 409, "set_closed"),
            (ApiError::ItemExported, 409, "item_exported"),
            (ApiError::ItemNotExported, 409, "item_not_exported"),
            (ApiError::CommentLimit, 409, "comment_limit"),
            (ApiError::ClipUnavailable, 404, "clip_unavailable"),
            (ApiError::InvalidChoice, 422, "invalid_choice"),
            (ApiError::InvalidText, 422, "invalid_text"),
            (
                ApiError::RateLimited {
                    limit: "test",
                    retry_after: 9,
                },
                429,
                "rate_limited",
            ),
            (ApiError::StepUpFailed, 403, "step_up_failed"),
            (ApiError::InvalidRecovery, 400, "invalid_recovery"),
            (ApiError::InvalidToken, 400, "invalid_token"),
            (ApiError::Busy, 503, "busy"),
            (ApiError::DatabaseUnavailable, 503, "database_unavailable"),
            (ApiError::Internal("boom".into()), 500, "internal"),
        ];
        for (error, status, code) in cases {
            let (got_status, body) = render(error).await;
            assert_eq!(got_status.as_u16(), status);
            assert_eq!(body, serde_json::json!({ "error": code }));
        }
    }

    #[test]
    fn update_required_sets_no_store_and_not_found_does_not() {
        let response = ApiError::UpdateRequired.into_response();
        assert_eq!(response.headers()[header::CACHE_CONTROL], "no-store");
        let response = ApiError::NotFound.into_response();
        assert!(!response.headers().contains_key(header::CACHE_CONTROL));
    }

    #[test]
    fn a_rate_limit_says_when_to_try_again() {
        let response = ApiError::RateLimited {
            limit: "test",
            retry_after: 9,
        }
        .into_response();
        assert_eq!(response.headers()[header::RETRY_AFTER], "9");
    }

    #[test]
    fn busy_says_when_to_try_again() {
        let response = ApiError::Busy.into_response();
        assert_eq!(response.headers()[header::RETRY_AFTER], "5");
        let response = ApiError::WeakPassword.into_response();
        assert!(!response.headers().contains_key(header::RETRY_AFTER));
    }

    #[tokio::test]
    async fn a_database_overload_answers_503_and_another_failure_500() {
        use crate::auth::users::CreateUserError;
        let (status, body) = render(ApiError::from(sqlx::Error::PoolTimedOut)).await;
        assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
        assert_eq!(body, serde_json::json!({ "error": "database_unavailable" }));
        // The sign-up conversion takes the same way.
        let (status, body) = render(ApiError::from(CreateUserError::Database(
            sqlx::Error::PoolTimedOut,
        )))
        .await;
        assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
        assert_eq!(body, serde_json::json!({ "error": "database_unavailable" }));
        let (status, body) = render(ApiError::from(CreateUserError::Database(
            sqlx::Error::RowNotFound,
        )))
        .await;
        assert_eq!(status, StatusCode::INTERNAL_SERVER_ERROR);
        assert_eq!(body, serde_json::json!({ "error": "internal" }));
    }

    #[tokio::test]
    async fn internal_error_does_not_show_its_cause() {
        let (_, body) = render(ApiError::Internal("password=hunter2".into())).await;
        assert!(!body.to_string().contains("hunter2"));
    }
}
