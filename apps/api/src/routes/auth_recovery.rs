//! Recovery codes: use one to set a new password, or make a new set
//! (`docs/specs/auth.md` section 5.6).

use axum::{
    Json,
    extract::State,
    http::{HeaderMap, StatusCode},
};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use utoipa_axum::{router::OpenApiRouter, routes};
use uuid::Uuid;

use super::auth::{Cookies, RATE_LIMITED_DESCRIPTION, SessionInfo, set_cookies};
use crate::auth::current_user::CurrentUser;
use crate::auth::email_token;
use crate::auth::password::NewPassword;
use crate::auth::rate_limits::Route;
use crate::auth::recovery::{self, RecoveryCode};
use crate::auth::role::Role;
use crate::auth::security_log::{self, Event, record_refusal};
use crate::auth::session::{self, AuthMethod};
use crate::auth::step_up;
use crate::auth::username;
use crate::auth::users;
use crate::client_ip::ClientIp;
use crate::error::{ApiError, ErrorBody};
use crate::extract::ApiJson;
use crate::mail::{Mail, NoticeKind};
use crate::origin::BAD_ORIGIN_DESCRIPTION;
use crate::state::AppState;

/// The routes of this module. The auth router adds the body limit.
pub(super) fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(recover))
        .routes(routes!(renew_recovery_codes))
}

/// Request body of `POST /api/v1/auth/recover`. It holds secrets, so it has no
/// `Debug`.
#[derive(Deserialize, ToSchema)]
pub(crate) struct RecoverRequest {
    /// The name, in any case and Unicode form.
    username: String,
    /// One recovery code. Spaces, `-` and lowercase are accepted.
    code: String,
    /// 12 to 128 characters, not in a list of breached passwords.
    new_password: String,
}

/// Set a new password with a recovery code.
///
/// A code works once. The request ends all sessions and forgets all known
/// devices of the account, and starts a new session. It ends each open
/// verification and reset link and drops an address that is not verified yet.
/// When the account has a verified address, that address gets a notice. A weak
/// password or a full hash queue does not use the code.
///
/// An unknown user, a wrong code, a used code and a code of a wrong format get
/// the same answer.
///
/// One client address can send 10 requests each minute.
#[utoipa::path(
    post,
    path = "/api/v1/auth/recover",
    tag = "auth",
    request_body = RecoverRequest,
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
                Or `invalid_recovery`: the user is unknown, or the code is wrong or used",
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
pub(crate) async fn recover(
    State(state): State<AppState>,
    ip: ClientIp,
    headers: HeaderMap,
    ApiJson(request): ApiJson<RecoverRequest>,
) -> Result<(StatusCode, Cookies, Json<SessionInfo>), ApiError> {
    // Step 1: the limit of the client.
    record_refusal(&state.db, None, state.limits.request(Route::Recover, ip)).await?;
    // Step 2: the password rules. A weak password does not use the code.
    let password = NewPassword::parse(&request.new_password)?;
    // Step 3: a wrong code costs no argon2 work. No account has the nil ID, so
    // an unknown user takes the same path as a wrong code.
    let code = RecoveryCode::parse(&request.code).ok_or(ApiError::InvalidRecovery)?;
    let user_id = match username::canonical(&request.username) {
        Some(canonical) => users::id_by_username(&state.db, &canonical).await?,
        None => None,
    }
    .unwrap_or(Uuid::nil());
    if !recovery::is_unused(&state.db, user_id, &code).await? {
        return Err(ApiError::InvalidRecovery);
    }
    // Step 4: hash before BEGIN. A full queue does not use the code.
    let hash = state.hash_queue.hash(password).await?;

    // Steps 5 and 6. Each early return rolls back.
    let mut tx = state.db.begin().await?;
    // The lock comes before the changes of the sessions (section 2, rule 10).
    users::lock(&mut tx, user_id).await?;
    if !recovery::take(&mut tx, user_id, &code).await? {
        return Err(ApiError::InvalidRecovery);
    }
    users::set_password_hash(&mut tx, user_id, &hash).await?;
    session::delete_all(&mut tx, user_id).await?;
    // Also the mailed links and the pending address: a person who had the old
    // password must not be able to move the address after the reset.
    email_token::delete_all(&mut tx, user_id).await?;
    users::clear_pending_email(&mut tx, user_id).await?;
    let request_cookies = state.cookies.read(&headers);
    let started =
        session::start(&mut tx, user_id, AuthMethod::RecoveryCode, &request_cookies).await?;
    let (username, roles) = users::name_and_roles(&mut tx, user_id).await?;
    let roles = Role::parse_all(&roles)?;
    let recovery_codes_left = recovery::unused_count(&mut *tx, user_id).await?;
    let email = users::addresses(&mut tx, user_id).await?.email;
    let cookies = set_cookies(&state, &started)?;
    security_log::commit_with_event(tx, Event::RecoveryCodeUsed, Some(user_id)).await?;

    // Step 7.
    if let Some(email) = &email {
        let notice = Mail::SecurityNotice(NoticeKind::RecoveryCodeUsed);
        state.mail.send_after_commit(user_id, email, notice);
    }
    Ok((
        StatusCode::OK,
        cookies,
        Json(SessionInfo {
            user_id,
            username,
            roles,
            recovery_codes_left,
            deletion_notice: email.is_none(),
        }),
    ))
}

/// Request body of `POST /api/v1/auth/recovery-codes`. It holds a secret, so
/// it has no `Debug`.
#[derive(Deserialize, ToSchema)]
pub(crate) struct RecoveryCodesRequest {
    /// The current password.
    current_password: String,
}

/// Response body of `POST /api/v1/auth/recovery-codes`. It holds secrets, so
/// it has no `Debug`.
#[derive(Serialize, ToSchema)]
pub(crate) struct RecoveryCodes {
    /// The 10 new codes, each as 4 groups of 4. No later response shows them
    /// again.
    #[schema(min_items = 10, max_items = 10)]
    recovery_codes: Vec<String>,
}

/// Make a new set of recovery codes.
///
/// The old codes stop working. The response shows the 10 new codes once: the
/// API keeps only their hashes. When the account has a verified address, that
/// address gets a notice.
///
/// One client address can send 10 requests each minute. One user can make 5
/// new sets each day.
///
/// After 5 wrong current passwords in 15 minutes, the API refuses the user for
/// 1 second. Each further wrong password doubles the time, up to 15 minutes.
#[utoipa::path(
    post,
    path = "/api/v1/auth/recovery-codes",
    tag = "auth",
    request_body = RecoveryCodesRequest,
    security(("session_cookie" = [])),
    responses(
        (status = OK, description = "The new codes", body = RecoveryCodes),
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
        (status = UNPROCESSABLE_ENTITY, description = "`invalid_body`", body = ErrorBody),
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
pub(crate) async fn renew_recovery_codes(
    State(state): State<AppState>,
    // The session check comes first: axum reads a body extractor last.
    user: CurrentUser,
    ip: ClientIp,
    ApiJson(request): ApiJson<RecoveryCodesRequest>,
) -> Result<Json<RecoveryCodes>, ApiError> {
    let user_id = user.user_id;
    // Step 1: the limits of a step-up route, then the daily cap (section 6.4).
    let step_up = step_up::begin(&state, Route::RecoveryCodes, ip, user_id).await?;
    let place =
        record_refusal(&state.db, Some(user_id), state.limits.recovery_set(user_id)).await?;
    step_up
        .verify_password(&state, &request.current_password)
        .await?;

    // Step 3.
    let mut tx = state.db.begin().await?;
    // The lock makes parallel requests replace the set one after the other. A
    // password reset that ran after the session check has ended the session:
    // then the old password must not give new codes.
    users::lock(&mut tx, user_id).await?;
    if !session::exists(&mut tx, &user.session_id_hash).await? {
        return Err(ApiError::Unauthenticated);
    }
    let recovery_codes = recovery::replace_all(&mut tx, user_id).await?;
    let email = users::addresses(&mut tx, user_id).await?.email;
    security_log::commit_with_event(tx, Event::RecoveryCodesRenewed, Some(user_id)).await?;
    place.made();

    // Step 4.
    if let Some(email) = &email {
        let notice = Mail::SecurityNotice(NoticeKind::RecoveryCodesRenewed);
        state.mail.send_after_commit(user_id, email, notice);
    }
    Ok(Json(RecoveryCodes { recovery_codes }))
}
