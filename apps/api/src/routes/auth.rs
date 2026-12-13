//! Sign-up, sign-in, sign-out and session routes (`docs/specs/auth.md`
//! section 5). The email and reset routes are in `auth_email.rs`, the
//! recovery code routes in `auth_recovery.rs`.

use axum::{
    Json,
    extract::{DefaultBodyLimit, State},
    http::{HeaderMap, HeaderName, HeaderValue, StatusCode, header},
    response::AppendHeaders,
};
use serde::{Deserialize, Serialize};
use sqlx::PgConnection;
use utoipa::ToSchema;
use utoipa_axum::{router::OpenApiRouter, routes};
use uuid::Uuid;

use crate::auth::current_user::CurrentUser;
use crate::auth::email::Email;
use crate::auth::email_token;
use crate::auth::invite::{self, InviteCode};
use crate::auth::password::{NewPassword, Verdict};
use crate::auth::rate_limits::Route;
use crate::auth::recovery;
use crate::auth::role::{self, Role};
use crate::auth::security_log::{self, Event, record_refusal};
use crate::auth::session::{self, AuthMethod, Started};
use crate::auth::username::{self, Username};
use crate::auth::users;
use crate::auth::verification;
use crate::client_ip::ClientIp;
use crate::error::{ApiError, ErrorBody};
use crate::extract::ApiJson;
use crate::origin::BAD_ORIGIN_DESCRIPTION;
use crate::state::AppState;

/// Largest body of a route under `/api/v1/auth/` (`docs/specs/auth.md`
/// section 2, rule 6).
const BODY_LIMIT: usize = 16 * 1024;

/// The `429` of a route with a rate limit (`docs/specs/auth.md` section 6.2).
pub(super) const RATE_LIMITED_DESCRIPTION: &str =
    "`rate_limited`: a rate limit is reached. Try again after `Retry-After` seconds";

/// The routes of `docs/specs/auth.md`, each with the body limit of the auth
/// routes.
pub(super) fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(signup))
        .routes(routes!(login))
        .routes(routes!(logout))
        .routes(routes!(current_session))
        .merge(super::auth_email::router())
        .merge(super::auth_recovery::router())
        // The layer closest to the handler overrides the default limit.
        .layer(DefaultBodyLimit::max(BODY_LIMIT))
}

/// Request body of `POST /api/v1/auth/signup`. It holds secrets, so it has no
/// `Debug`.
#[derive(Deserialize, ToSchema)]
pub(crate) struct SignupRequest {
    /// The invite code, as shown or as typed: spaces and `-` are ignored.
    invite_code: String,
    /// 3 to 32 characters of one script.
    username: String,
    /// 12 to 128 characters, not in a list of breached passwords.
    password: String,
    /// Optional. The address is not verified yet. When mail is on, the API
    /// sends it a verification link.
    email: Option<String>,
}

/// An account, as the app reads it.
#[derive(Debug, Serialize, ToSchema)]
pub(crate) struct SessionInfo {
    /// ID of the account: a UUID, lowercase with hyphens.
    #[schema(value_type = String)]
    pub(super) user_id: Uuid,
    /// The name as the user typed it.
    pub(super) username: String,
    /// The roles of the account.
    pub(super) roles: Vec<Role>,
    /// Recovery codes of the account that are not used yet.
    pub(super) recovery_codes_left: u32,
    /// `true` when the account has no verified email address.
    pub(super) deletion_notice: bool,
}

/// Response body of `POST /api/v1/auth/signup`.
#[derive(Serialize, ToSchema)]
pub(crate) struct SignupResponse {
    /// The new account, as the new session sees it.
    session: SessionInfo,
    /// The 10 recovery codes of the account, each as 4 groups of 4. No later
    /// response shows them again.
    #[schema(min_items = 10, max_items = 10)]
    recovery_codes: Vec<String>,
}

/// Sign up with an invite code.
///
/// No session is needed for this route. The response starts a session: it sets
/// the session cookie and the known-device cookie.
///
/// With an `email` and mail on, the API mails a verification link after the
/// sign-up. When another account has the address, that account gets a notice
/// instead. The answer is the same.
///
/// The response has the 10 recovery codes of the account. The API shows them
/// only here and keeps only their hashes.
///
/// The sign-up uses the invite in the same transaction that makes the account,
/// the codes and the session. A failed sign-up leaves the invite unused. Of two
/// sign-ups with one invite code, only one succeeds. A repeat of a finished
/// sign-up with the same username gets `409 username_taken`. With another
/// username, it gets `403 invalid_invite`.
///
/// One client address can send 10 requests each minute and make 5 accounts
/// each day. All clients together can make 20 accounts each hour.
#[utoipa::path(
    post,
    path = "/api/v1/auth/signup",
    tag = "auth",
    request_body = SignupRequest,
    responses(
        (
            status = CREATED,
            description = "The account exists and a session started. Sets the session cookie and the known-device cookie.",
            body = SignupResponse,
            headers(("Set-Cookie" = String, description = "The session cookie and the known-device cookie, as 2 headers"))
        ),
        (
            status = BAD_REQUEST,
            description = "`update_required`: the `OT-App-Build` header is missing, malformed, repeated or too old. \
                Or `invalid_json`: the body is not JSON",
            body = ErrorBody
        ),
        (status = FORBIDDEN, description = "`bad_origin`: the `Origin` header is missing, repeated or not the origin of the app. Or `invalid_invite`: the invite code is wrong, used or expired", body = ErrorBody),
        (status = CONFLICT, description = "`username_taken`: another account has this name or a name that looks like it. A repeat with the same invite code and name also gets this", body = ErrorBody),
        (status = PAYLOAD_TOO_LARGE, description = "`payload_too_large`: the body is larger than 16 KiB", body = ErrorBody),
        (status = UNSUPPORTED_MEDIA_TYPE, description = "`unsupported_media_type`: the `Content-Type` is not `application/json`", body = ErrorBody),
        (
            status = UNPROCESSABLE_ENTITY,
            description = "`invalid_username`, `weak_password`, `invalid_email` or `invalid_body`",
            body = ErrorBody
        ),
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
pub(crate) async fn signup(
    State(state): State<AppState>,
    ip: ClientIp,
    headers: HeaderMap,
    ApiJson(request): ApiJson<SignupRequest>,
) -> Result<(StatusCode, Cookies, Json<SignupResponse>), ApiError> {
    // Step 1: the limits. The place of the new account counts only when the
    // account is made.
    record_refusal(&state.db, None, state.limits.request(Route::SignUp, ip)).await?;
    let place = record_refusal(&state.db, None, state.limits.sign_up(ip)).await?;

    // Step 2: the input rules. They make no database call and no hash.
    let username = Username::parse(&request.username).map_err(|_| ApiError::InvalidUsername)?;
    let password = NewPassword::parse(&request.password)?;
    let email = request
        .email
        .as_deref()
        .map(Email::parse)
        .transpose()
        .map_err(|_| ApiError::InvalidEmail)?;

    // Step 3: a wrong format gets the same answer as a wrong code.
    let invite = InviteCode::parse(&request.invite_code).ok_or(ApiError::InvalidInvite)?;
    if !invite::is_open(&state.db, &invite).await? {
        // A repeat of a finished sign-up (the response was lost) names the
        // account that used the invite: that is a taken name, not a wrong
        // code (ADR-0004 section 9). The caller holds the code.
        let used_by = invite::used_by_username(&state.db, &invite).await?;
        if used_by.as_deref() == Some(username.canonical()) {
            return Err(ApiError::UsernameTaken);
        }
        return Err(ApiError::InvalidInvite);
    }

    // Step 4: hash before BEGIN. `invite::redeem` compares with the start time
    // of the transaction, so a transaction must not wait for the queue.
    let hash = state.hash_queue.hash(password).await?;

    // Step 5. Any early return drops the transaction, which rolls it back, so
    // the invite stays unused (step 6).
    let mut tx = state.db.begin().await?;
    let user_id = users::create(&mut tx, &username, &hash).await?;
    role::add_sign_up_role(&mut tx, user_id).await?;
    if !invite::redeem(&mut tx, &invite, user_id).await? {
        return Err(ApiError::InvalidInvite);
    }
    // Without mail, the address waits for `POST /api/v1/auth/email`.
    let mut pending_mail = None;
    if let Some(email) = email {
        users::set_pending_email(&mut tx, user_id, &email).await?;
        if state.mail.is_available() {
            pending_mail = Some(verification::prepare(&mut tx, user_id, email).await?);
        }
    }
    // Step 5.5.
    let recovery_codes = recovery::replace_all(&mut tx, user_id).await?;
    let recovery_codes_left = recovery::unused_count(&mut *tx, user_id).await?;
    // Step 5.6. A session cookie that the request has is ended (rotation).
    let started = session::start(
        &mut tx,
        user_id,
        AuthMethod::Password,
        &state.cookies.read(&headers),
    )
    .await?;
    let cookies = set_cookies(&state, &started)?;
    security_log::commit_with_event(tx, Event::SignUp, Some(user_id)).await?;
    place.made();
    if let Some(pending_mail) = pending_mail {
        pending_mail.send(&state.mail);
    }

    Ok((
        StatusCode::CREATED,
        cookies,
        Json(SignupResponse {
            session: SessionInfo {
                user_id,
                username: username.display().to_owned(),
                roles: vec![role::SIGN_UP_ROLE],
                recovery_codes_left,
                // No verified address yet (ADR-0004 section 9).
                deletion_notice: true,
            },
            recovery_codes,
        }),
    ))
}

/// The `Set-Cookie` headers of a route that starts a session.
pub(super) type Cookies = AppendHeaders<[(HeaderName, HeaderValue); 2]>;

/// Both cookies of a new session (`docs/specs/auth.md` section 7.1).
pub(super) fn set_cookies(state: &AppState, started: &Started) -> Result<Cookies, ApiError> {
    Ok(AppendHeaders([
        (header::SET_COOKIE, state.cookies.session(&started.session)?),
        (header::SET_COOKIE, state.cookies.device(&started.device)?),
    ]))
}

/// What [`reset_password`] changes.
pub(super) struct PasswordReset<'a> {
    pub(super) user_id: Uuid,
    /// The hash of the new password.
    pub(super) hash: &'a str,
    /// How the user proved who they are.
    pub(super) method: AuthMethod,
    /// `true` when the account has no verified email address.
    pub(super) deletion_notice: bool,
}

/// The changes of a password reset, by a mailed link or a recovery code
/// (`docs/specs/auth.md` sections 5.6 and 5.10, step 6). The caller holds the
/// lock of the user row in the transaction of `conn`, and commits it.
///
/// Sets the password, ends all sessions and known devices, ends the mailed
/// links, drops the pending address and starts one new session.
pub(super) async fn reset_password(
    conn: &mut PgConnection,
    state: &AppState,
    headers: &HeaderMap,
    reset: PasswordReset<'_>,
) -> Result<(Cookies, SessionInfo), ApiError> {
    let user_id = reset.user_id;
    users::set_password_hash(conn, user_id, reset.hash).await?;
    session::delete_all(conn, user_id).await?;
    // Also the mailed links and the pending address: a person who had the old
    // password must not be able to move the address after the reset.
    email_token::delete_all(conn, user_id).await?;
    users::clear_pending_email(conn, user_id).await?;
    let request_cookies = state.cookies.read(headers);
    let started = session::start(conn, user_id, reset.method, &request_cookies).await?;
    let (username, roles) = users::name_and_roles(conn, user_id).await?;
    let session = SessionInfo {
        user_id,
        username,
        roles: Role::parse_all(&roles)?,
        recovery_codes_left: recovery::unused_count(conn, user_id).await?,
        deletion_notice: reset.deletion_notice,
    };
    Ok((set_cookies(state, &started)?, session))
}

/// Request body of `POST /api/v1/auth/login`. It holds a secret, so it has no
/// `Debug`.
#[derive(Deserialize, ToSchema)]
pub(crate) struct LoginRequest {
    /// The name, in any case and Unicode form.
    username: String,
    /// The current password.
    password: String,
}

/// Sign in with a username and a password.
///
/// An unknown user and a wrong password get the same answer, with the same
/// body and headers, and take the same time (one argon2 verification each).
/// The response starts a session: it sets the session cookie and the
/// known-device cookie. A session cookie that the request already has is
/// ended.
///
/// One client address can send 10 requests each minute.
///
/// After 5 failures of one name from one address in 15 minutes, the API refuses
/// that pair for 1 second. Each further failure doubles the time, up to 15
/// minutes.
///
/// After 100 failures of one name in one hour, the API refuses that name for
/// the rest of the hour. A known device of the account is not refused.
#[utoipa::path(
    post,
    path = "/api/v1/auth/login",
    tag = "auth",
    request_body = LoginRequest,
    responses(
        (
            status = OK,
            description = "A session started. Sets the session cookie and the known-device cookie.",
            body = SessionInfo,
            headers(("Set-Cookie" = String, description = "The session cookie and the known-device cookie, as 2 headers"))
        ),
        (
            status = BAD_REQUEST,
            description = "`update_required`: the `OT-App-Build` header is missing, malformed, repeated or too old. \
                Or `invalid_json`: the body is not JSON",
            body = ErrorBody
        ),
        (status = UNAUTHORIZED, description = "`invalid_credentials`: the user is unknown or the password is wrong", body = ErrorBody),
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
        (
            status = SERVICE_UNAVAILABLE,
            description = "`busy`: the password hash queue is full. Try again after `Retry-After` seconds",
            body = ErrorBody,
            headers(("Retry-After" = u64, description = "Seconds to wait before the next try"))
        ),
    ),
)]
pub(crate) async fn login(
    State(state): State<AppState>,
    ip: ClientIp,
    headers: HeaderMap,
    ApiJson(request): ApiJson<LoginRequest>,
) -> Result<(StatusCode, Cookies, Json<SessionInfo>), ApiError> {
    // Step 1: the limits, before any password hash. The limit of the client
    // comes first: its refusal reads nothing from the database.
    record_refusal(&state.db, None, state.limits.request(Route::Login, ip)).await?;
    let request_cookies = state.cookies.read(&headers);
    let canonical = username::canonical(&request.username);
    let known_device = match (&request_cookies.device, &canonical) {
        (Some(token), Some(name)) => session::is_known_device(&state.db, token, name).await?,
        _ => false,
    };
    let limit_name = username::limit_key(&request.username);
    let attempt = state.limits.sign_in(&limit_name, ip, known_device);
    let attempt = record_refusal(&state.db, None, attempt).await?;

    // Step 2.
    let account = match canonical {
        Some(canonical) => {
            let mut conn = state.db.acquire().await?;
            users::find_for_login(&mut conn, &canonical).await?
        }
        None => None,
    };

    // Step 3. Exactly one verification in each case: against the stored hash,
    // or against the dummy hash for an unknown user or one with no password.
    let stored = account.as_ref().and_then(|a| a.password_hash.as_deref());
    let known = account.as_ref().map(|a| a.id);
    let verdict = state.hash_queue.verify(&request.password, stored).await?;

    // Step 4. One answer for both failures. The failure counts at once, before
    // any other wait.
    let (Verdict::Right { rehash }, Some(account)) = (verdict, account) else {
        attempt.failed();
        security_log::record(&state.db, Event::SignInFailed, known).await;
        return Err(ApiError::InvalidCredentials);
    };
    let user_id = account.id;

    // Step 5.
    let mut tx = state.db.begin().await?;
    // A password reset can run while this request verifies the old password.
    // The lock makes the reset wait, or shows that it changed the hash: then
    // the old password must not start a session.
    //
    // A parallel sign-in that stores a new hash for old parameters (step 5)
    // also changes it. Then this request gets `401` for a correct password, and
    // the next try works. It can happen only until the account has its new
    // hash, so there is no second verification here.
    if users::lock_password_hash(&mut tx, user_id).await? != account.password_hash {
        drop(tx);
        attempt.failed();
        security_log::record(&state.db, Event::SignInFailed, known).await;
        return Err(ApiError::InvalidCredentials);
    }
    let roles = Role::parse_all(&account.roles)?;
    let started = session::start(&mut tx, user_id, AuthMethod::Password, &request_cookies).await?;
    if let (Some(new), Some(old)) = (&rehash, &account.password_hash) {
        users::replace_password_hash(&mut tx, user_id, old, new).await?;
    }
    let recovery_codes_left = recovery::unused_count(&mut *tx, user_id).await?;
    let cookies = set_cookies(&state, &started)?;
    security_log::commit_with_event(tx, Event::SignIn, Some(user_id)).await?;
    attempt.succeeded();

    Ok((
        StatusCode::OK,
        cookies,
        Json(SessionInfo {
            user_id,
            username: account.username_display,
            roles,
            recovery_codes_left,
            deletion_notice: account.deletion_notice,
        }),
    ))
}

/// Request body of `POST /api/v1/auth/logout`: an empty object.
#[derive(Deserialize, ToSchema)]
pub(crate) struct LogoutRequest {}

/// Sign out.
///
/// Deletes the session and clears the session cookie. The known-device cookie
/// stays. A client that gets `401` signs out locally all the same.
#[utoipa::path(
    post,
    path = "/api/v1/auth/logout",
    tag = "auth",
    request_body = LogoutRequest,
    security(("session_cookie" = [])),
    responses(
        (
            status = NO_CONTENT,
            description = "The session is gone. Clears the session cookie.",
            headers(("Set-Cookie" = String, description = "The session cookie, cleared"))
        ),
        (
            status = BAD_REQUEST,
            description = "`update_required`: the `OT-App-Build` header is missing, malformed, repeated or too old. \
                Or `invalid_json`: the body is not JSON",
            body = ErrorBody
        ),
        (status = UNAUTHORIZED, description = "`unauthenticated`: no valid session", body = ErrorBody),
        (status = FORBIDDEN, description = BAD_ORIGIN_DESCRIPTION, body = ErrorBody),
        (status = PAYLOAD_TOO_LARGE, description = "`payload_too_large`: the body is larger than 16 KiB", body = ErrorBody),
        (status = UNSUPPORTED_MEDIA_TYPE, description = "`unsupported_media_type`: the `Content-Type` is not `application/json`", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "`invalid_body`", body = ErrorBody),
        (status = INTERNAL_SERVER_ERROR, description = "`internal`", body = ErrorBody),
    ),
)]
pub(crate) async fn logout(
    State(state): State<AppState>,
    // The session check comes first: axum reads a body extractor last.
    user: CurrentUser,
    ApiJson(_): ApiJson<LogoutRequest>,
) -> Result<(StatusCode, AppendHeaders<[(HeaderName, HeaderValue); 1]>), ApiError> {
    session::delete(&state.db, &user.session_id_hash).await?;
    security_log::record(&state.db, Event::SignOut, Some(user.user_id)).await;
    Ok((
        StatusCode::NO_CONTENT,
        AppendHeaders([(header::SET_COOKIE, state.cookies.clear_session()?)]),
    ))
}

/// The account of the current session.
///
/// Changes no state, except that it renews `last_seen_at` of a session that
/// was not seen for an hour.
#[utoipa::path(
    get,
    path = "/api/v1/auth/session",
    tag = "auth",
    security(("session_cookie" = [])),
    responses(
        (status = OK, description = "The account of the session", body = SessionInfo),
        (
            status = BAD_REQUEST,
            description = "`update_required`: the `OT-App-Build` header is missing, malformed, repeated or too old",
            body = ErrorBody
        ),
        (status = UNAUTHORIZED, description = "`unauthenticated`: no valid session", body = ErrorBody),
        (status = INTERNAL_SERVER_ERROR, description = "`internal`", body = ErrorBody),
    ),
)]
pub(crate) async fn current_session(
    State(state): State<AppState>,
    user: CurrentUser,
) -> Result<Json<SessionInfo>, ApiError> {
    let recovery_codes_left = recovery::unused_count(&state.db, user.user_id).await?;
    Ok(Json(SessionInfo {
        user_id: user.user_id,
        username: user.username,
        roles: user.roles,
        recovery_codes_left,
        deletion_notice: user.deletion_notice,
    }))
}
