//! The signed-in user of a request (`docs/specs/auth.md` section 7.2).
//!
//! A handler that needs a signed-in user takes [`CurrentUser`] as an argument.
//! Without a valid session the request gets `401 unauthenticated`, and the
//! handler does not run. A test lists the public routes: each other route must
//! take this extractor (deny by default).
//!
//! A route that needs a role takes [`RequireRole`] in place of [`CurrentUser`]:
//! a signed-in user without the role gets `403 forbidden`.

use std::marker::PhantomData;

use axum::extract::FromRequestParts;
use axum::http::request::Parts;
use uuid::Uuid;

use crate::auth::role::Role;
use crate::auth::session;
use crate::error::ApiError;
use crate::state::AppState;

/// The account behind a valid session. `Debug` hides the name and the session
/// key.
#[derive(Clone)]
pub struct CurrentUser {
    /// ID of the account.
    pub user_id: Uuid,
    /// The name as the user typed it.
    pub username: String,
    /// The roles, read from the database on this request (ADR-0004 section 7).
    pub roles: Vec<Role>,
    /// `true` when the account has no verified email address.
    pub deletion_notice: bool,
    /// SHA-256 of the session token: the key of the session row.
    pub(crate) session_id_hash: Vec<u8>,
}

impl std::fmt::Debug for CurrentUser {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("CurrentUser")
            .field("user_id", &self.user_id)
            .field("roles", &self.roles)
            .finish_non_exhaustive()
    }
}

impl FromRequestParts<AppState> for CurrentUser {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> Result<Self, ApiError> {
        let token = state
            .cookies
            .read(&parts.headers)
            .session
            .ok_or(ApiError::Unauthenticated)?;
        let id_hash = token.hash();
        // One query reads the session, the account and the roles.
        let row = sqlx::query!(
            r#"SELECT s.user_id,
                      u.username_display,
                      (u.email IS NULL) AS "deletion_notice!",
                      (s.expires_at <= now()
                       OR s.last_seen_at <= now() - make_interval(days => $2)) AS "expired!",
                      (s.last_seen_at <= now() - interval '1 hour') AS "stale!",
                      COALESCE(array_agg(r.role ORDER BY r.role) FILTER (WHERE r.role IS NOT NULL),
                               ARRAY[]::text[]) AS "roles!"
               FROM sessions s
               JOIN users u ON u.id = s.user_id
               LEFT JOIN user_roles r ON r.user_id = u.id
               WHERE s.id_hash = $1
               GROUP BY s.id_hash, u.id"#,
            id_hash,
            session::IDLE_DAYS,
        )
        .fetch_optional(&state.db)
        .await?
        .ok_or(ApiError::Unauthenticated)?;

        if row.expired {
            sqlx::query!("DELETE FROM sessions WHERE id_hash = $1", id_hash)
                .execute(&state.db)
                .await?;
            return Err(ApiError::Unauthenticated);
        }
        if row.stale {
            sqlx::query!(
                "UPDATE sessions SET last_seen_at = now() WHERE id_hash = $1",
                id_hash
            )
            .execute(&state.db)
            .await?;
        }
        let roles = Role::parse_all(&row.roles)?;
        Ok(Self {
            user_id: row.user_id,
            username: row.username_display,
            roles,
            deletion_notice: row.deletion_notice,
            session_id_hash: id_hash,
        })
    }
}

/// A role that a route can require.
pub trait RequiredRole: Send {
    /// The role.
    const ROLE: Role;
}

/// The marker of [`Role::Reviewer`].
pub struct Reviewer;

impl RequiredRole for Reviewer {
    const ROLE: Role = Role::Reviewer;
}

/// The signed-in user of a request, who has the role of `R`. The role comes
/// from the database on each request, so a revoke has effect on the next one.
#[derive(Debug, Clone)]
pub struct RequireRole<R> {
    /// The account behind the session.
    pub user: CurrentUser,
    role: PhantomData<R>,
}

impl<R: RequiredRole> FromRequestParts<AppState> for RequireRole<R> {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> Result<Self, ApiError> {
        let user = CurrentUser::from_request_parts(parts, state).await?;
        if !user.roles.contains(&R::ROLE) {
            return Err(ApiError::Forbidden);
        }
        Ok(Self {
            user,
            role: PhantomData,
        })
    }
}
