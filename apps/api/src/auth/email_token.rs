//! The one-time tokens of the mailed links (`docs/specs/auth.md` section 4.4).
//!
//! The database keeps the SHA-256 hash of each token, never the token.
//!
//! Lock order (`docs/specs/auth.md` section 2, rule 10): the row of the user
//! first ([`lock_owner`] for a transaction that uses a token), then the
//! tokens and the sessions.

use sqlx::{PgConnection, PgExecutor};
use uuid::Uuid;

use crate::auth::token::Token;
use crate::error::ApiError;

/// A link works this long after it was made. The mail text says the same.
pub const LIFETIME_MINUTES: i32 = 30;

/// What a token can do. The values of the `purpose` column.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Purpose {
    /// Verify an email address.
    Verify,
    /// Set a new password.
    Reset,
}

impl Purpose {
    fn name(self) -> &'static str {
        match self {
            Self::Verify => "verify",
            Self::Reset => "reset",
        }
    }
}

/// The account and the address of a token. It holds personal data, so it has
/// no `Debug`.
pub struct Target {
    /// ID of the account.
    pub user_id: Uuid,
    /// The address that the link went to.
    pub email: String,
}

/// Make a token for `email` and store its hash.
pub async fn insert(
    conn: &mut PgConnection,
    user_id: Uuid,
    purpose: Purpose,
    email: &str,
) -> Result<Token, ApiError> {
    let token = Token::generate().map_err(|err| ApiError::Internal(Box::new(err)))?;
    sqlx::query!(
        "INSERT INTO email_tokens (token_hash, user_id, purpose, email, expires_at)
         VALUES ($1, $2, $3, $4, now() + make_interval(mins => $5))",
        token.hash(),
        user_id,
        purpose.name(),
        email,
        LIFETIME_MINUTES,
    )
    .execute(conn)
    .await?;
    Ok(token)
}

/// Lock the account of an open token for this transaction. `false` when no
/// open token has this value.
pub async fn lock_owner(
    conn: &mut PgConnection,
    token: &Token,
    purpose: Purpose,
) -> Result<bool, sqlx::Error> {
    let row = sqlx::query!(
        "SELECT id FROM users
         WHERE id = (SELECT user_id FROM email_tokens
                     WHERE token_hash = $1 AND purpose = $2 AND expires_at > now())
         FOR UPDATE",
        token.hash(),
        purpose.name(),
    )
    .fetch_optional(conn)
    .await?;
    Ok(row.is_some())
}

/// Use an open token: delete it and return its target. A rollback of the
/// transaction keeps the token.
pub async fn take(
    conn: &mut PgConnection,
    token: &Token,
    purpose: Purpose,
) -> Result<Option<Target>, sqlx::Error> {
    sqlx::query_as!(
        Target,
        "DELETE FROM email_tokens
         WHERE token_hash = $1 AND purpose = $2 AND expires_at > now()
         RETURNING user_id, email",
        token.hash(),
        purpose.name(),
    )
    .fetch_optional(conn)
    .await
}

/// Whether `token` is an open reset token for the address that its account has
/// now as the verified address. It changes nothing.
pub async fn is_open_reset(db: impl PgExecutor<'_>, token: &Token) -> Result<bool, sqlx::Error> {
    let row = sqlx::query!(
        "SELECT t.user_id FROM email_tokens t
         JOIN users u ON u.id = t.user_id AND u.email = t.email
         WHERE t.token_hash = $1 AND t.purpose = $2 AND t.expires_at > now()",
        token.hash(),
        Purpose::Reset.name(),
    )
    .fetch_optional(db)
    .await?;
    Ok(row.is_some())
}

/// Delete the tokens of one purpose of an account.
pub async fn delete(
    conn: &mut PgConnection,
    user_id: Uuid,
    purpose: Purpose,
) -> Result<(), sqlx::Error> {
    sqlx::query!(
        "DELETE FROM email_tokens WHERE user_id = $1 AND purpose = $2",
        user_id,
        purpose.name(),
    )
    .execute(conn)
    .await?;
    Ok(())
}

/// Delete each open token of an account, of both purposes.
pub async fn delete_all(conn: &mut PgConnection, user_id: Uuid) -> Result<(), sqlx::Error> {
    sqlx::query!("DELETE FROM email_tokens WHERE user_id = $1", user_id)
        .execute(conn)
        .await?;
    Ok(())
}
