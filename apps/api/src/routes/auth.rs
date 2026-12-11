//! Sign-up and sign-in routes (`docs/specs/auth.md` section 5).

use axum::{
    Json,
    extract::{DefaultBodyLimit, State},
    http::{HeaderValue, StatusCode, header},
    middleware,
    response::Response,
};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use utoipa_axum::{router::OpenApiRouter, routes};
use uuid::Uuid;

use crate::auth::email::Email;
use crate::auth::invite::{self, InviteCode};
use crate::auth::password::NewPassword;
use crate::auth::role::{self, Role};
use crate::auth::username::Username;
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
    /// The new account. It is not a session yet.
    session: SessionInfo,
}

/// Sign up with an invite code.
///
/// No session is needed for this route. The response sets no cookie, so no session
/// exists yet. Do not treat the user as signed in until the sign-in route is
/// available.
///
/// The sign-up uses the invite in the same transaction that makes the account.
/// A failed sign-up leaves the invite unused. Of two sign-ups with one invite
/// code, only one succeeds. A repeat of a finished sign-up with the same
/// username gets `409 username_taken`. With another username, it gets
/// `403 invalid_invite`.
#[utoipa::path(
    post,
    path = "/api/v1/auth/signup",
    tag = "auth",
    request_body = SignupRequest,
    responses(
        (status = CREATED, description = "The account exists. No cookie is set.", body = SignupResponse),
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
    ApiJson(request): ApiJson<SignupRequest>,
) -> Result<(StatusCode, Json<SignupResponse>), ApiError> {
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
    tx.commit().await?;

    tracing::info!(target: "security", event = "sign_up", %user_id);
    Ok((
        StatusCode::CREATED,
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
