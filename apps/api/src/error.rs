//! HTTP status codes and response bodies for `ApiError`. This is the only
//! place that maps an error to a status code and a body.
//!
//! The body is JSON with a stable `snake_case` code, for example
//! `{"error": "not_found"}` (ADR-0004 section 10).

use std::error::Error;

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
    /// The text of a problem report has a detail that cannot be public
    /// (`docs/specs/problem-report.md` section 3).
    #[error("private report text")]
    PrivateReportText,
    /// A request with this submission ID still runs.
    #[error("report pending")]
    ReportPending,
    /// No issue was created.
    #[error("report unavailable")]
    ReportUnavailable,
    /// An issue may exist, or not.
    #[error("report outcome unknown")]
    ReportOutcomeUnknown,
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
    /// A server fault. The cause chain goes to the log.
    /// Each error in the chain must have a message free of secrets and
    /// personal data, or its type must be handled in the log formatter. A
    /// wrapper must not put its source in its own message: the formatter
    /// walks `source()` and would log that text unredacted. Use `#[source]`
    /// only.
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
    pub(crate) fn status_and_code(&self) -> (StatusCode, &'static str) {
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
            Self::PrivateReportText => (StatusCode::UNPROCESSABLE_ENTITY, "private_report_text"),
            Self::ReportPending => (StatusCode::CONFLICT, "report_pending"),
            Self::ReportUnavailable => (StatusCode::SERVICE_UNAVAILABLE, "report_unavailable"),
            Self::ReportOutcomeUnknown => {
                (StatusCode::SERVICE_UNAVAILABLE, "report_outcome_unknown")
            }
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
            log_internal_cause(cause.as_ref(), "internal error");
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

/// Logs a server fault with its redacted cause chain at `error` level.
pub(crate) fn log_internal_cause(cause: &(dyn Error + 'static), message: &'static str) {
    tracing::error!(cause = %format_cause_chain(cause), "{message}");
}

fn format_cause_chain(cause: &(dyn Error + 'static)) -> String {
    let mut entries = Vec::new();
    let mut source = Some(cause);
    let mut database_source = false;
    while let Some(error) = source {
        if database_source {
            // SQLx may expose values, connection settings, or arbitrary
            // decoder errors anywhere in its chain.
            entries.push("[database source details omitted]".to_owned());
        } else {
            database_source = error.is::<sqlx::Error>();
            entries.push(cause_entry(error));
        }
        source = error.source();
    }
    entries.join(": ")
}

/// The log text of one error in a chain. A type whose message can quote input
/// or secrets gets a fixed text.
fn cause_entry(error: &(dyn Error + 'static)) -> String {
    if let Some(error) = error.downcast_ref::<sqlx::Error>() {
        database_error_text(error)
    } else if let Some(error) = error.downcast_ref::<tokio::task::JoinError>() {
        // Display includes the panic text, which can contain input.
        if error.is_panic() {
            "background task panicked".into()
        } else {
            "background task canceled".into()
        }
    } else if let Some(error) = error.downcast_ref::<serde_json::Error>() {
        // A decoder can quote the value that did not match its type.
        format!("JSON error ({:?})", error.classify())
    } else if matches!(
        error.downcast_ref::<lettre::error::Error>(),
        Some(lettre::error::Error::Io(_))
    ) {
        "mail message I/O error".into()
    } else {
        error.to_string()
    }
}

/// A label for a SQLx error, with the SQLSTATE, the constraint and the table
/// of a rejected statement, and the kind of an I/O error. Those are schema
/// identifiers and codes. The message is not logged: it can quote row values.
fn database_error_text(error: &sqlx::Error) -> String {
    match error {
        sqlx::Error::Database(error) => {
            let mut text = String::from("database rejected a statement");
            let mut details = Vec::new();
            if let Some(code) = error.code() {
                details.push(format!("sqlstate {code}"));
            }
            if let Some(constraint) = error.constraint() {
                details.push(format!("constraint {constraint}"));
            }
            if let Some(table) = error.table() {
                details.push(format!("table {table}"));
            }
            if !details.is_empty() {
                text.push_str(&format!(" ({})", details.join(", ")));
            }
            text
        }
        sqlx::Error::Io(error) => format!("database I/O error ({:?})", error.kind()),
        sqlx::Error::Protocol(_) => "database protocol error".into(),
        sqlx::Error::ColumnDecode { .. } | sqlx::Error::Decode(_) => "database decode error".into(),
        sqlx::Error::Encode(_) => "database encode error".into(),
        sqlx::Error::RowNotFound => "database row not found".into(),
        sqlx::Error::PoolClosed => "database pool closed".into(),
        sqlx::Error::WorkerCrashed => "database worker crashed".into(),
        _ => "database error".into(),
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
                tracing::warn!("no database connection came free in time");
            } else {
                tracing::error!("the database cancelled a slow statement");
            }
            return Self::DatabaseUnavailable;
        }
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

    fn capture_internal_error(error: ApiError) -> (Response, String) {
        use std::io::{self, Write};
        use std::sync::{Arc, Mutex};

        #[derive(Clone, Default)]
        struct LogWriter(Arc<Mutex<Vec<u8>>>);

        impl Write for LogWriter {
            fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
                self.0.lock().unwrap().write(bytes)
            }

            fn flush(&mut self) -> io::Result<()> {
                Ok(())
            }
        }

        let output = LogWriter::default();
        let writer = output.clone();
        let subscriber = tracing_subscriber::fmt()
            .json()
            .with_writer(move || writer.clone())
            .finish();
        let response = tracing::subscriber::with_default(subscriber, || error.into_response());
        let log = String::from_utf8(output.0.lock().unwrap().clone()).unwrap();
        (response, log)
    }

    #[tokio::test]
    async fn internal_error_logs_each_cause_in_order() {
        #[derive(Debug, thiserror::Error)]
        #[error("{message}")]
        struct Context {
            message: &'static str,
            source: Box<dyn std::error::Error + Send + Sync>,
        }

        let cause = Context {
            message: "outer stage failed",
            source: Box::new(Context {
                message: "middle stage failed",
                source: "root stage failed".into(),
            }),
        };
        let (response, log) = capture_internal_error(ApiError::Internal(Box::new(cause)));
        let event: serde_json::Value = serde_json::from_str(&log).unwrap();
        assert_eq!(event["level"], "ERROR");
        assert_eq!(event["fields"]["message"], "internal error");
        assert_eq!(
            event["fields"]["cause"],
            "outer stage failed: middle stage failed: root stage failed"
        );
        assert_eq!(response.status(), StatusCode::INTERNAL_SERVER_ERROR);
        let body = response.into_body().collect().await.unwrap().to_bytes();
        let body: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(body, serde_json::json!({ "error": "internal" }));
    }

    #[test]
    fn database_sources_can_reach_the_log_without_their_text() {
        let error = sqlx::Error::Decode("private fixture value".into());
        let (response, log) = capture_internal_error(ApiError::from(error));
        assert_eq!(response.status(), StatusCode::INTERNAL_SERVER_ERROR);
        let event: serde_json::Value = serde_json::from_str(&log).unwrap();
        assert_eq!(
            event["fields"]["cause"],
            "database decode error: [database source details omitted]"
        );
    }

    fn cause_log(error: impl std::error::Error + Send + Sync + 'static) -> String {
        let (_, log) = capture_internal_error(ApiError::Internal(Box::new(error)));
        let event: serde_json::Value = serde_json::from_str(&log).unwrap();
        event["fields"]["cause"].as_str().unwrap().to_owned()
    }

    #[derive(Debug)]
    struct FakeDatabaseError;

    impl std::fmt::Display for FakeDatabaseError {
        fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
            f.write_str("secret-row-value")
        }
    }

    impl std::error::Error for FakeDatabaseError {}

    impl sqlx::error::DatabaseError for FakeDatabaseError {
        fn message(&self) -> &str {
            "secret-row-value"
        }
        fn code(&self) -> Option<std::borrow::Cow<'_, str>> {
            Some("23505".into())
        }
        fn constraint(&self) -> Option<&str> {
            Some("users_username_key")
        }
        fn table(&self) -> Option<&str> {
            Some("users")
        }
        fn as_error(&self) -> &(dyn std::error::Error + Send + Sync + 'static) {
            self
        }
        fn as_error_mut(&mut self) -> &mut (dyn std::error::Error + Send + Sync + 'static) {
            self
        }
        fn into_error(self: Box<Self>) -> Box<dyn std::error::Error + Send + Sync + 'static> {
            self
        }
        fn kind(&self) -> sqlx::error::ErrorKind {
            sqlx::error::ErrorKind::UniqueViolation
        }
    }

    #[test]
    fn a_database_rejection_logs_sqlstate_constraint_and_table_only() {
        let cause = cause_log(sqlx::Error::Database(Box::new(FakeDatabaseError)));
        assert_eq!(
            cause,
            "database rejected a statement (sqlstate 23505, constraint users_username_key, table users): [database source details omitted]"
        );
        assert!(!cause.contains("secret-row-value"));
    }

    #[test]
    fn a_database_io_error_logs_its_kind_only() {
        let io = std::io::Error::new(std::io::ErrorKind::ConnectionRefused, "secret-host:5432");
        let cause = cause_log(sqlx::Error::Io(io));
        assert_eq!(
            cause,
            "database I/O error (ConnectionRefused): [database source details omitted]"
        );
    }

    #[tokio::test]
    async fn a_panicked_task_logs_a_label_without_the_panic_text() {
        let error = tokio::spawn(async { panic!("secret-panic-marker") })
            .await
            .unwrap_err();
        let cause = cause_log(error);
        assert_eq!(cause, "background task panicked");
        assert!(!cause.contains("secret-panic-marker"));
    }

    #[test]
    fn a_json_error_logs_its_class_without_the_value() {
        let error =
            serde_json::from_value::<u32>(serde_json::json!("secret-json-marker")).unwrap_err();
        assert!(error.to_string().contains("secret-json-marker"));
        let cause = cause_log(error);
        assert_eq!(cause, "JSON error (Data)");
    }

    #[test]
    fn a_mail_io_error_logs_a_label_without_its_text() {
        let io = std::io::Error::other("secret-mail-marker");
        let cause = cause_log(lettre::error::Error::Io(io));
        assert_eq!(cause, "mail message I/O error");
        assert!(!cause.contains("secret-mail-marker"));
    }
}
