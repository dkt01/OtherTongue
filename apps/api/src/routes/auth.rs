//! Sign-up, sign-in, sign-out and session routes (`docs/specs/auth.md`
//! section 5).

use axum::{
    Json,
    extract::{DefaultBodyLimit, State},
    http::{HeaderMap, HeaderName, HeaderValue, StatusCode, header},
    middleware,
    response::{AppendHeaders, Response},
};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use utoipa_axum::{router::OpenApiRouter, routes};
use uuid::Uuid;

use crate::auth::current_user::CurrentUser;
use crate::auth::email::Email;
use crate::auth::invite::{self, InviteCode};
use crate::auth::password::{NewPassword, Verdict};
use crate::auth::role::{self, Role};
use crate::auth::session::{self, AuthMethod, Started};
use crate::auth::username::{self, Username};
use crate::auth::users;
use crate::error::{ApiError, ErrorBody};
use crate::extract::ApiJson;
use crate::state::AppState;

/// Largest body of a route under `/api/v1/auth/` (`docs/specs/auth.md`
/// section 2, rule 6).
const BODY_LIMIT: usize = 16 * 1024;

/// The routes of `docs/specs/auth.md`, each with the body limit and
/// `Cache-Control: no-store` of the auth routes.
pub(super) fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(signup))
        .routes(routes!(login))
        .routes(routes!(logout))
        .routes(routes!(current_session))
        // The layer closest to the handler overrides the default limit.
        .layer(DefaultBodyLimit::max(BODY_LIMIT))
        .layer(middleware::map_response(no_store))
}

/// `Cache-Control: no-store` on each response, also an error (section 2,
/// rule 7).
async fn no_store(mut response: Response) -> Response {
    response
        .headers_mut()
        .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    response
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
    /// Optional. The address is not verified yet.
    email: Option<String>,
}

/// An account, as the app reads it.
#[derive(Debug, Serialize, ToSchema)]
pub(crate) struct SessionInfo {
    /// ID of the account: a UUID, lowercase with hyphens.
    #[schema(value_type = String)]
    user_id: Uuid,
    /// The name as the user typed it.
    username: String,
    /// The roles of the account.
    roles: Vec<Role>,
    /// `true` when the account has no verified email address.
    deletion_notice: bool,
}

/// Response body of `POST /api/v1/auth/signup`.
#[derive(Debug, Serialize, ToSchema)]
pub(crate) struct SignupResponse {
    /// The new account, as the new session sees it.
    session: SessionInfo,
}

/// Sign up with an invite code.
///
/// No session is needed for this route. The response starts a session: it sets
/// the session cookie and the known-device cookie.
///
/// The sign-up uses the invite in the same transaction that makes the account
/// and the session. A failed sign-up leaves the invite unused. Of two sign-ups
/// with one invite code, only one succeeds. A repeat of a finished sign-up with
/// the same username gets `409 username_taken`. With another username, it gets
/// `403 invalid_invite`.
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
        (status = FORBIDDEN, description = "`invalid_invite`: the invite code is wrong, used or expired", body = ErrorBody),
        (status = CONFLICT, description = "`username_taken`: another account has this name or a name that looks like it. A repeat with the same invite code and name also gets this", body = ErrorBody),
        (status = PAYLOAD_TOO_LARGE, description = "`payload_too_large`: the body is larger than 16 KiB", body = ErrorBody),
        (status = UNSUPPORTED_MEDIA_TYPE, description = "`unsupported_media_type`: the `Content-Type` is not `application/json`", body = ErrorBody),
        (
            status = UNPROCESSABLE_ENTITY,
            description = "`invalid_username`, `weak_password`, `invalid_email` or `invalid_body`",
            body = ErrorBody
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
    headers: HeaderMap,
    ApiJson(request): ApiJson<SignupRequest>,
) -> Result<(StatusCode, Cookies, Json<SignupResponse>), ApiError> {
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
    if let Some(email) = &email {
        users::set_pending_email(&mut tx, user_id, email).await?;
    }
    // Step 5.6. A new account has no old session, so nothing rotates.
    let started = session::start(
        &mut tx,
        user_id,
        AuthMethod::Password,
        &state.cookies.read(&headers),
        false,
    )
    .await?;
    let cookies = set_cookies(&state, &started)?;
    tx.commit().await?;

    tracing::info!(target: "security", event = "sign_up", %user_id);
    Ok((
        StatusCode::CREATED,
        cookies,
        Json(SignupResponse {
            session: SessionInfo {
                user_id,
                username: username.display().to_owned(),
                roles: vec![role::SIGN_UP_ROLE],
                // No verified address yet (ADR-0004 section 9).
                deletion_notice: true,
            },
        }),
    ))
}

/// The `Set-Cookie` headers of a route that starts a session.
type Cookies = AppendHeaders<[(HeaderName, HeaderValue); 2]>;

/// Both cookies of a new session (`docs/specs/auth.md` section 7.1).
fn set_cookies(state: &AppState, started: &Started) -> Result<Cookies, ApiError> {
    Ok(AppendHeaders([
        (header::SET_COOKIE, state.cookies.session(&started.session)?),
        (header::SET_COOKIE, state.cookies.device(&started.device)?),
    ]))
}

/// The roles of a row. An unknown name cannot be in the table
/// (`user_roles.role` references `roles`), so it is a server fault.
fn parse_roles(names: &[String]) -> Result<Vec<Role>, ApiError> {
    names
        .iter()
        .map(|name| {
            Role::from_name(name)
                .ok_or_else(|| ApiError::Internal(format!("unknown role {name:?}").into()))
        })
        .collect()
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
        (status = PAYLOAD_TOO_LARGE, description = "`payload_too_large`: the body is larger than 16 KiB", body = ErrorBody),
        (status = UNSUPPORTED_MEDIA_TYPE, description = "`unsupported_media_type`: the `Content-Type` is not `application/json`", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "`invalid_body`", body = ErrorBody),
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
    headers: HeaderMap,
    ApiJson(request): ApiJson<LoginRequest>,
) -> Result<(StatusCode, Cookies, Json<SessionInfo>), ApiError> {
    // Step 2. A name that has no canonical form matches no account.
    let account = match username::canonical(&request.username) {
        Some(canonical) => {
            let mut conn = state.db.acquire().await?;
            users::find_for_login(&mut conn, &canonical).await?
        }
        None => None,
    };

    // Step 3. Exactly one verification in each case: against the stored hash,
    // or against the dummy hash for an unknown user or one with no password.
    let stored = account.as_ref().and_then(|a| a.password_hash.as_deref());
    let verdict = state.hash_queue.verify(&request.password, stored).await?;

    // Step 4. One answer for both failures.
    let (Verdict::Right { rehash }, Some(account)) = (verdict, account) else {
        tracing::info!(target: "security", event = "sign_in_failed");
        return Err(ApiError::InvalidCredentials);
    };
    let user_id = account.id;

    // Step 5.
    let request_cookies = state.cookies.read(&headers);
    let mut tx = state.db.begin().await?;
    let started = session::start(
        &mut tx,
        user_id,
        AuthMethod::Password,
        &request_cookies,
        true,
    )
    .await?;
    if let (Some(new), Some(old)) = (&rehash, &account.password_hash) {
        users::replace_password_hash(&mut tx, user_id, old, new).await?;
    }
    let cookies = set_cookies(&state, &started)?;
    tx.commit().await?;

    tracing::info!(target: "security", event = "sign_in", %user_id);
    Ok((
        StatusCode::OK,
        cookies,
        Json(SessionInfo {
            user_id,
            username: account.username_display,
            roles: parse_roles(&account.roles)?,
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
    tracing::info!(target: "security", event = "sign_out", user_id = %user.user_id);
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
pub(crate) async fn current_session(user: CurrentUser) -> Json<SessionInfo> {
    Json(SessionInfo {
        user_id: user.user_id,
        username: user.username,
        roles: user.roles,
        deletion_notice: user.deletion_notice,
    })
}
