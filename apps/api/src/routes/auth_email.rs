//! Email verification and password reset by email (`docs/specs/auth.md`
//! sections 5.8 to 5.10).

use axum::{
    Json,
    extract::State,
    http::{HeaderMap, StatusCode},
};
use serde::Deserialize;
use utoipa::ToSchema;
use utoipa_axum::{router::OpenApiRouter, routes};

use super::auth::{Cookies, RATE_LIMITED_DESCRIPTION, SessionInfo, set_cookies};
use crate::auth::current_user::CurrentUser;
use crate::auth::email::Email;
use crate::auth::email_token::{self, Purpose};
use crate::auth::password::NewPassword;
use crate::auth::rate_limits::Route;
use crate::auth::recovery;
use crate::auth::reset::{self, Identifier};
use crate::auth::role::Role;
use crate::auth::security_log::{self, Event, record_refusal};
use crate::auth::session::{self, AuthMethod};
use crate::auth::step_up;
use crate::auth::token::Token;
use crate::auth::users;
use crate::auth::verification;
use crate::client_ip::ClientIp;
use crate::error::{ApiError, ErrorBody};
use crate::extract::ApiJson;
use crate::mail::{Mail, NoticeKind};
use crate::origin::BAD_ORIGIN_DESCRIPTION;
use crate::state::AppState;

/// The routes of this module. The auth router adds the body limit.
pub(super) fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(set_email))
        .routes(routes!(verify_email))
        .routes(routes!(request_reset))
        .routes(routes!(confirm_reset))
}

/// Request body of `POST /api/v1/auth/email`. It holds a secret and an
/// address, so it has no `Debug`.
#[derive(Deserialize, ToSchema)]
pub(crate) struct EmailRequest {
    /// The new address, or the pending one to send the link again.
    email: String,
    /// The current password.
    current_password: String,
}

/// Add or change the email address.
///
/// Also sends the verification mail again. The new address waits as pending.
/// An old verified address stays valid until the new one is verified. Each
/// open verification and reset link of the account stops working.
///
/// The answer is the same when another account has the address. Then that
/// account gets a notice, and no link is sent.
///
/// One client address can send 10 requests each minute.
///
/// After 5 wrong current passwords in 15 minutes, the API refuses the user for
/// 1 second. Each further wrong password doubles the time, up to 15 minutes.
#[utoipa::path(
    post,
    path = "/api/v1/auth/email",
    tag = "auth",
    request_body = EmailRequest,
    security(("session_cookie" = [])),
    responses(
        (status = ACCEPTED, description = "The address is pending. The API mails the link."),
        (
            status = BAD_REQUEST,
            description = "`update_required`: the `OT-App-Build` header is missing, malformed, repeated or too old. \
                Or `invalid_json`: the body is not JSON",
            body = ErrorBody
        ),
        (status = UNAUTHORIZED, description = "`unauthenticated`: no valid session", body = ErrorBody),
        (status = FORBIDDEN, description = "`bad_origin`: the `Origin` header is missing, repeated or not the origin of the app. Or `step_up_failed`: the current password is wrong", body = ErrorBody),
        (status = PAYLOAD_TOO_LARGE, description = "`payload_too_large`: the body is larger than 16 KiB", body = ErrorBody),
        (status = UNSUPPORTED_MEDIA_TYPE, description = "`unsupported_media_type`: the `Content-Type` is not `application/json`", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "`invalid_email` or `invalid_body`", body = ErrorBody),
        (
            status = TOO_MANY_REQUESTS,
            description = RATE_LIMITED_DESCRIPTION,
            body = ErrorBody,
            headers(("Retry-After" = u64, description = "Seconds to wait before the next try"))
        ),
        (status = INTERNAL_SERVER_ERROR, description = "`internal`", body = ErrorBody),
        (
            status = SERVICE_UNAVAILABLE,
            description = "`email_unavailable`: the server has no mail. Or `busy`: the password hash queue is full. \
                Try again after `Retry-After` seconds",
            body = ErrorBody,
            headers(("Retry-After" = u64, description = "With `busy` only: seconds to wait before the next try"))
        ),
    ),
)]
pub(crate) async fn set_email(
    State(state): State<AppState>,
    // The session check comes first: axum reads a body extractor last.
    user: CurrentUser,
    ip: ClientIp,
    ApiJson(request): ApiJson<EmailRequest>,
) -> Result<StatusCode, ApiError> {
    // Step 1: the limits of a step-up route (section 6.4).
    let step_up = step_up::begin(&state, Route::Email, ip, user.user_id).await?;
    let email = Email::parse(&request.email).map_err(|_| ApiError::InvalidEmail)?;
    // Before the hash, so a server without mail does no argon2 work.
    state.mail.ensure_available()?;
    step_up
        .verify_password(&state, &request.current_password)
        .await?;

    let mut tx = state.db.begin().await?;
    // The lock comes before the changes of the tokens. A password reset that
    // ran after the session check has ended the session: then stop.
    users::lock(&mut tx, user.user_id).await?;
    if !session::exists(&mut tx, &user.session_id_hash).await? {
        return Err(ApiError::Unauthenticated);
    }
    users::set_pending_email(&mut tx, user.user_id, &email).await?;
    email_token::delete_all(&mut tx, user.user_id).await?;
    let pending_mail = verification::prepare(&mut tx, user.user_id, email).await?;
    security_log::commit_with_event(tx, Event::EmailChangeRequested, Some(user.user_id)).await?;
    pending_mail.send(&state.mail);
    Ok(StatusCode::ACCEPTED)
}

/// Request body of `POST /api/v1/auth/email/verify`. It holds a secret, so it
/// has no `Debug`.
#[derive(Deserialize, ToSchema)]
pub(crate) struct VerifyEmailRequest {
    /// The token from the link.
    token: String,
}

/// Verify an email address with the token of the mailed link.
///
/// No session is needed, because the user can open the link on another device.
/// A token works once and for 30 minutes. It is spent only when the address is
/// verified. When the old verified address differs, it gets a notice.
///
/// One client address can send 10 requests each minute.
#[utoipa::path(
    post,
    path = "/api/v1/auth/email/verify",
    tag = "auth",
    request_body = VerifyEmailRequest,
    responses(
        (status = NO_CONTENT, description = "The address is verified"),
        (
            status = BAD_REQUEST,
            description = "`update_required`: the `OT-App-Build` header is missing, malformed, repeated or too old. \
                Or `invalid_json`: the body is not JSON. \
                Or `invalid_token`: the token is wrong, used or expired, the pending address changed, \
                or another account has the address",
            body = ErrorBody
        ),
        (status = FORBIDDEN, description = BAD_ORIGIN_DESCRIPTION, body = ErrorBody),
        (status = PAYLOAD_TOO_LARGE, description = "`payload_too_large`: the body is larger than 16 KiB", body = ErrorBody),
        (status = UNSUPPORTED_MEDIA_TYPE, description = "`unsupported_media_type`: the `Content-Type` is not `application/json`", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "`invalid_body`", body = ErrorBody),
        (
            status = TOO_MANY_REQUESTS,
            description = RATE_LIMITED_DESCRIPTION,
            body = ErrorBody,
            headers(("Retry-After" = u64, description = "Seconds to wait before the next try"))
        ),
        (status = INTERNAL_SERVER_ERROR, description = "`internal`", body = ErrorBody),
    ),
)]
pub(crate) async fn verify_email(
    State(state): State<AppState>,
    ip: ClientIp,
    ApiJson(request): ApiJson<VerifyEmailRequest>,
) -> Result<StatusCode, ApiError> {
    record_refusal(
        &state.db,
        None,
        state.limits.request(Route::VerifyEmail, ip),
    )
    .await?;
    // A wrong form gets the same answer as a wrong token.
    let token = Token::parse(&request.token).ok_or(ApiError::InvalidToken)?;

    // Each early return drops the transaction, which keeps the token.
    let mut tx = state.db.begin().await?;
    if !email_token::lock_owner(&mut tx, &token, Purpose::Verify).await? {
        return Err(ApiError::InvalidToken);
    }
    let target = email_token::take(&mut tx, &token, Purpose::Verify)
        .await?
        .ok_or(ApiError::InvalidToken)?;
    let before = users::addresses(&mut tx, target.user_id).await?;
    if before.pending_email.as_deref() != Some(target.email.as_str())
        || !users::set_verified_email(&mut tx, target.user_id, &target.email).await?
    {
        return Err(ApiError::InvalidToken);
    }
    security_log::commit_with_event(tx, Event::EmailVerified, Some(target.user_id)).await?;

    if let Some(old) = before.email.filter(|old| *old != target.email) {
        let notice = Mail::SecurityNotice(NoticeKind::AddressChanged);
        state.mail.send_after_commit(target.user_id, &old, notice);
    }
    Ok(StatusCode::NO_CONTENT)
}

/// Request body of `POST /api/v1/auth/reset/request`: exactly one of the two
/// fields. It holds personal data, so it has no `Debug`.
#[derive(Deserialize, ToSchema)]
pub(crate) struct ResetRequest {
    /// The username, in any case and Unicode form.
    username: Option<String>,
    /// The verified email address.
    email: Option<String>,
}

/// Ask for a password reset link by email.
///
/// Send `username` or `email`, not both. The answer does not show whether the
/// account exists: a background task looks for the account and mails the link
/// to its verified address.
///
/// One client address can send 10 requests each minute. One username or
/// address gets 3 requests each hour, whether or not an account has it.
#[utoipa::path(
    post,
    path = "/api/v1/auth/reset/request",
    tag = "auth",
    request_body = ResetRequest,
    responses(
        (status = ACCEPTED, description = "The request was taken. A mail follows only if a matching account has a verified address."),
        (
            status = BAD_REQUEST,
            description = "`update_required`: the `OT-App-Build` header is missing, malformed, repeated or too old. \
                Or `invalid_json`: the body is not JSON",
            body = ErrorBody
        ),
        (status = FORBIDDEN, description = BAD_ORIGIN_DESCRIPTION, body = ErrorBody),
        (status = PAYLOAD_TOO_LARGE, description = "`payload_too_large`: the body is larger than 16 KiB", body = ErrorBody),
        (status = UNSUPPORTED_MEDIA_TYPE, description = "`unsupported_media_type`: the `Content-Type` is not `application/json`", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "`invalid_body`: also when the body has both fields or neither", body = ErrorBody),
        (
            status = TOO_MANY_REQUESTS,
            description = RATE_LIMITED_DESCRIPTION,
            body = ErrorBody,
            headers(("Retry-After" = u64, description = "Seconds to wait before the next try"))
        ),
        (status = INTERNAL_SERVER_ERROR, description = "`internal`", body = ErrorBody),
        (status = SERVICE_UNAVAILABLE, description = "`email_unavailable`: the server has no mail", body = ErrorBody),
    ),
)]
pub(crate) async fn request_reset(
    State(state): State<AppState>,
    ip: ClientIp,
    ApiJson(request): ApiJson<ResetRequest>,
) -> Result<StatusCode, ApiError> {
    let identifier = match (request.username, request.email) {
        (Some(username), None) => Identifier::Username(username),
        (None, Some(email)) => Identifier::Email(email),
        _ => return Err(ApiError::InvalidBody),
    };
    // This answer does not depend on the account.
    state.mail.ensure_available()?;
    record_refusal(
        &state.db,
        None,
        state.limits.request(Route::ResetRequest, ip),
    )
    .await?;
    let key = identifier.limit_key();
    record_refusal(&state.db, None, state.limits.reset_request(&key)).await?;
    let (db, mailer) = (state.db.clone(), state.mail.clone());
    state
        .reset_tasks
        .spawn(async move { reset::send_link(&db, &mailer, identifier).await });
    Ok(StatusCode::ACCEPTED)
}

/// Request body of `POST /api/v1/auth/reset/confirm`. It holds secrets, so it
/// has no `Debug`.
#[derive(Deserialize, ToSchema)]
pub(crate) struct ResetConfirmRequest {
    /// The token from the link.
    token: String,
    /// 12 to 128 characters, not in a list of breached passwords.
    new_password: String,
}

/// Set a new password with the token of a reset link.
///
/// A token works once and for 30 minutes. The reset ends all sessions and
/// forgets all known devices of the account, and starts a new session. It
/// ends each open verification and reset link and drops an address that is not
/// verified yet. The verified address gets a notice. A weak password or a full
/// hash queue does not spend the token.
///
/// One client address can send 10 requests each minute.
#[utoipa::path(
    post,
    path = "/api/v1/auth/reset/confirm",
    tag = "auth",
    request_body = ResetConfirmRequest,
    responses(
        (
            status = OK,
            description = "The password is new and a session started. Sets the session cookie and the known-device cookie.",
            body = SessionInfo,
            headers(("Set-Cookie" = String, description = "The session cookie and the known-device cookie, as 2 headers"))
        ),
        (
            status = BAD_REQUEST,
            description = "`update_required`: the `OT-App-Build` header is missing, malformed, repeated or too old. \
                Or `invalid_json`: the body is not JSON. \
                Or `invalid_token`: the token is wrong, used or expired, or the address of the account changed",
            body = ErrorBody
        ),
        (status = FORBIDDEN, description = BAD_ORIGIN_DESCRIPTION, body = ErrorBody),
        (status = PAYLOAD_TOO_LARGE, description = "`payload_too_large`: the body is larger than 16 KiB", body = ErrorBody),
        (status = UNSUPPORTED_MEDIA_TYPE, description = "`unsupported_media_type`: the `Content-Type` is not `application/json`", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "`weak_password` or `invalid_body`", body = ErrorBody),
        (
            status = TOO_MANY_REQUESTS,
            description = RATE_LIMITED_DESCRIPTION,
            body = ErrorBody,
            headers(("Retry-After" = u64, description = "Seconds to wait before the next try"))
        ),
        (status = INTERNAL_SERVER_ERROR, description = "`internal`", body = ErrorBody),
        (
            status = SERVICE_UNAVAILABLE,
            description = "`busy`: the password hash queue is full. Try again after `Retry-After` seconds",
            body = ErrorBody,
            headers(("Retry-After" = u64, description = "Seconds to wait before the next try"))
        ),
    ),
)]
pub(crate) async fn confirm_reset(
    State(state): State<AppState>,
    ip: ClientIp,
    headers: HeaderMap,
    ApiJson(request): ApiJson<ResetConfirmRequest>,
) -> Result<(StatusCode, Cookies, Json<SessionInfo>), ApiError> {
    // Step 1: the limit of the client.
    record_refusal(
        &state.db,
        None,
        state.limits.request(Route::ResetConfirm, ip),
    )
    .await?;
    // Step 2: the password rules. A weak password does not spend the token.
    let password = NewPassword::parse(&request.new_password)?;
    // Step 3: a wrong token costs no argon2 work.
    let token = Token::parse(&request.token).ok_or(ApiError::InvalidToken)?;
    if !email_token::is_open_reset(&state.db, &token).await? {
        return Err(ApiError::InvalidToken);
    }
    // Step 4: hash before BEGIN. A full queue does not spend the token.
    let hash = state.hash_queue.hash(password).await?;

    // Steps 5 and 6. Each early return rolls back.
    let mut tx = state.db.begin().await?;
    if !email_token::lock_owner(&mut tx, &token, Purpose::Reset).await? {
        return Err(ApiError::InvalidToken);
    }
    let target = email_token::take(&mut tx, &token, Purpose::Reset)
        .await?
        .ok_or(ApiError::InvalidToken)?;
    let user_id = target.user_id;
    let addresses = users::addresses(&mut tx, user_id).await?;
    if addresses.email.as_deref() != Some(target.email.as_str()) {
        return Err(ApiError::InvalidToken);
    }
    users::set_password_hash(&mut tx, user_id, &hash).await?;
    session::delete_all(&mut tx, user_id).await?;
    // Also the verify links and the pending address: a person who had the old
    // password must not be able to move the address after the reset.
    email_token::delete_all(&mut tx, user_id).await?;
    users::clear_pending_email(&mut tx, user_id).await?;
    let request_cookies = state.cookies.read(&headers);
    let started =
        session::start(&mut tx, user_id, AuthMethod::EmailReset, &request_cookies).await?;
    let (username, roles) = users::name_and_roles(&mut tx, user_id).await?;
    let roles = Role::parse_all(&roles)?;
    let recovery_codes_left = recovery::unused_count(&mut *tx, user_id).await?;
    let cookies = set_cookies(&state, &started)?;
    security_log::commit_with_event(tx, Event::PasswordReset, Some(user_id)).await?;

    // Step 7.
    let notice = Mail::SecurityNotice(NoticeKind::PasswordReset);
    state.mail.send_after_commit(user_id, &target.email, notice);
    Ok((
        StatusCode::OK,
        cookies,
        Json(SessionInfo {
            user_id,
            username,
            roles,
            recovery_codes_left,
            // The reset went to the verified address.
            deletion_notice: false,
        }),
    ))
}
