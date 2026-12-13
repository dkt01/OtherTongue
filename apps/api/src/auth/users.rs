//! The `users` table.

use sqlx::{PgConnection, PgExecutor};
use uuid::Uuid;

use crate::auth::email::Email;
use crate::auth::username::Username;

/// Constraints that keep a username unique (migration `users_and_invites`).
const USERNAME_CONSTRAINTS: [&str; 2] = [
    "users_username_canonical_key",
    "users_username_skeleton_key",
];

/// Why no account was made.
#[derive(Debug, thiserror::Error)]
pub enum CreateUserError {
    /// Another account has this canonical form, or a name that looks like it.
    #[error("the username is taken")]
    UsernameTaken,
    /// The database failed.
    #[error("cannot create the user: {0}")]
    Database(#[source] sqlx::Error),
}

/// Add an account and return its ID. The caller adds the roles.
///
/// A repeated call adds nothing: it returns [`CreateUserError::UsernameTaken`].
pub async fn create(
    conn: &mut PgConnection,
    username: &Username,
    password_hash: &str,
) -> Result<Uuid, CreateUserError> {
    sqlx::query_scalar!(
        "INSERT INTO users (username_display, username_canonical, username_skeleton, password_hash)
         VALUES ($1, $2, $3, $4)
         RETURNING id",
        username.display(),
        username.canonical(),
        username.skeleton(),
        password_hash,
    )
    .fetch_one(conn)
    .await
    .map_err(|err| {
        let taken = err
            .as_database_error()
            .and_then(|db| db.constraint())
            .is_some_and(|name| USERNAME_CONSTRAINTS.contains(&name));
        if taken {
            CreateUserError::UsernameTaken
        } else {
            CreateUserError::Database(err)
        }
    })
}

/// What sign-in needs to know about an account.
pub struct LoginAccount {
    /// ID of the account.
    pub id: Uuid,
    /// The name as the user typed it.
    pub username_display: String,
    /// PHC string. `None` for an account with no password.
    pub password_hash: Option<String>,
    /// The roles of the account.
    pub roles: Vec<String>,
    /// `true` when the account has no verified email address.
    pub deletion_notice: bool,
}

impl std::fmt::Debug for LoginAccount {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("LoginAccount(<redacted>)")
    }
}

/// Read the account with this canonical username, with its roles.
pub async fn find_for_login(
    conn: &mut PgConnection,
    canonical: &str,
) -> Result<Option<LoginAccount>, sqlx::Error> {
    let row = sqlx::query!(
        r#"SELECT u.id, u.username_display, u.password_hash,
                  (u.email IS NULL) AS "deletion_notice!",
                  COALESCE(array_agg(r.role ORDER BY r.role) FILTER (WHERE r.role IS NOT NULL),
                           ARRAY[]::text[]) AS "roles!"
           FROM users u
           LEFT JOIN user_roles r ON r.user_id = u.id
           WHERE u.username_canonical = $1
           GROUP BY u.id"#,
        canonical,
    )
    .fetch_optional(conn)
    .await?;
    Ok(row.map(|row| LoginAccount {
        id: row.id,
        username_display: row.username_display,
        password_hash: row.password_hash,
        roles: row.roles,
        deletion_notice: row.deletion_notice,
    }))
}

/// The ID of the account with this canonical username.
pub async fn id_by_username(
    db: impl PgExecutor<'_>,
    canonical: &str,
) -> Result<Option<Uuid>, sqlx::Error> {
    let row = sqlx::query!(
        "SELECT id FROM users WHERE username_canonical = $1",
        canonical
    )
    .fetch_optional(db)
    .await?;
    Ok(row.map(|row| row.id))
}

/// Store a new hash for an account whose stored hash has old parameters. It
/// changes nothing if the hash is no longer `old` (a parallel change wins).
pub async fn replace_password_hash(
    conn: &mut PgConnection,
    user_id: Uuid,
    old: &str,
    new: &str,
) -> Result<(), sqlx::Error> {
    sqlx::query!(
        "UPDATE users SET password_hash = $3 WHERE id = $1 AND password_hash = $2",
        user_id,
        old,
        new,
    )
    .execute(conn)
    .await?;
    Ok(())
}

/// Keep an address that waits for verification (`docs/specs/auth.md` sections
/// 5.2 and 5.8).
pub async fn set_pending_email(
    conn: &mut PgConnection,
    user_id: Uuid,
    email: &Email,
) -> Result<(), sqlx::Error> {
    sqlx::query!(
        "UPDATE users SET pending_email = $2 WHERE id = $1",
        user_id,
        email.as_str(),
    )
    .execute(conn)
    .await?;
    Ok(())
}

/// Forget the address that waits for verification.
pub async fn clear_pending_email(
    conn: &mut PgConnection,
    user_id: Uuid,
) -> Result<(), sqlx::Error> {
    sqlx::query!(
        "UPDATE users SET pending_email = NULL WHERE id = $1",
        user_id
    )
    .execute(conn)
    .await?;
    Ok(())
}

/// Lock the row of an account for this transaction.
pub async fn lock(conn: &mut PgConnection, user_id: Uuid) -> Result<(), sqlx::Error> {
    sqlx::query!("SELECT id FROM users WHERE id = $1 FOR UPDATE", user_id)
        .fetch_optional(conn)
        .await?;
    Ok(())
}

/// Lock the row of an account for this transaction and read its password hash.
/// A change that depends on the current password compares this hash, so a
/// password reset that ran meanwhile stops it.
pub async fn lock_password_hash(
    conn: &mut PgConnection,
    user_id: Uuid,
) -> Result<Option<String>, sqlx::Error> {
    let row = sqlx::query!(
        "SELECT password_hash FROM users WHERE id = $1 FOR UPDATE",
        user_id
    )
    .fetch_optional(conn)
    .await?;
    Ok(row.and_then(|row| row.password_hash))
}

/// The password hash of an account, without a lock.
pub async fn password_hash(
    db: impl PgExecutor<'_>,
    user_id: Uuid,
) -> Result<Option<String>, sqlx::Error> {
    let row = sqlx::query!("SELECT password_hash FROM users WHERE id = $1", user_id)
        .fetch_optional(db)
        .await?;
    Ok(row.and_then(|row| row.password_hash))
}

/// Set the password of an account.
pub async fn set_password_hash(
    conn: &mut PgConnection,
    user_id: Uuid,
    hash: &str,
) -> Result<(), sqlx::Error> {
    sqlx::query!(
        "UPDATE users SET password_hash = $2 WHERE id = $1",
        user_id,
        hash
    )
    .execute(conn)
    .await?;
    Ok(())
}

/// Another account than `user_id` that has `email` as its verified address.
pub async fn other_owner(
    conn: &mut PgConnection,
    email: &Email,
    user_id: Uuid,
) -> Result<Option<Uuid>, sqlx::Error> {
    let row = sqlx::query!(
        "SELECT id FROM users WHERE email = $1 AND id <> $2",
        email.as_str(),
        user_id,
    )
    .fetch_optional(conn)
    .await?;
    Ok(row.map(|row| row.id))
}

/// The verified and the pending address of an account. It holds personal data,
/// so it has no `Debug`.
pub struct Addresses {
    /// The verified address.
    pub email: Option<String>,
    /// The address that waits for verification.
    pub pending_email: Option<String>,
}

/// Read the addresses of an account.
pub async fn addresses(conn: &mut PgConnection, user_id: Uuid) -> Result<Addresses, sqlx::Error> {
    sqlx::query_as!(
        Addresses,
        "SELECT email, pending_email FROM users WHERE id = $1",
        user_id
    )
    .fetch_one(conn)
    .await
}

/// Make `email` the verified address of an account and clear the pending one.
/// `false` when another account has the address. Then the transaction cannot
/// be used any more: roll it back.
pub async fn set_verified_email(
    conn: &mut PgConnection,
    user_id: Uuid,
    email: &str,
) -> Result<bool, sqlx::Error> {
    let result = sqlx::query!(
        "UPDATE users SET email = $2, email_verified_at = now(), pending_email = NULL
         WHERE id = $1",
        user_id,
        email,
    )
    .execute(conn)
    .await;
    match result {
        Ok(_) => Ok(true),
        Err(err)
            if err.as_database_error().and_then(|db| db.constraint())
                == Some("users_email_key") =>
        {
            Ok(false)
        }
        Err(err) => Err(err),
    }
}

/// An account with a verified address. It has no `Debug`: the address is
/// personal data.
pub struct VerifiedAccount {
    /// ID of the account.
    pub id: Uuid,
    /// The verified address.
    pub email: String,
}

/// Lock the account with this canonical username, if it has a verified address.
pub async fn lock_verified_by_username(
    conn: &mut PgConnection,
    canonical: &str,
) -> Result<Option<VerifiedAccount>, sqlx::Error> {
    sqlx::query_as!(
        VerifiedAccount,
        r#"SELECT id, email AS "email!" FROM users
           WHERE username_canonical = $1 AND email IS NOT NULL
           FOR UPDATE"#,
        canonical,
    )
    .fetch_optional(conn)
    .await
}

/// Lock the account whose verified address is `email`.
pub async fn lock_verified_by_email(
    conn: &mut PgConnection,
    email: &Email,
) -> Result<Option<VerifiedAccount>, sqlx::Error> {
    sqlx::query_as!(
        VerifiedAccount,
        r#"SELECT id, email AS "email!" FROM users WHERE email = $1 FOR UPDATE"#,
        email.as_str(),
    )
    .fetch_optional(conn)
    .await
}

/// The name and the roles of an account.
///
/// [`find_for_login`] and the session check of `auth::session` join the roles
/// in the same way. They are separate because each query is checked as fixed
/// SQL and reads different columns.
pub async fn name_and_roles(
    conn: &mut PgConnection,
    user_id: Uuid,
) -> Result<(String, Vec<String>), sqlx::Error> {
    let row = sqlx::query!(
        r#"SELECT u.username_display,
                  COALESCE(array_agg(r.role ORDER BY r.role) FILTER (WHERE r.role IS NOT NULL),
                           ARRAY[]::text[]) AS "roles!"
           FROM users u
           LEFT JOIN user_roles r ON r.user_id = u.id
           WHERE u.id = $1
           GROUP BY u.id"#,
        user_id,
    )
    .fetch_one(conn)
    .await?;
    Ok((row.username_display, row.roles))
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use crate::error::ApiError;
    use axum::http::StatusCode;
    use axum::response::IntoResponse;
    use http_body_util::BodyExt;
    use sqlx::PgPool;

    /// Add an account with the name `name`.
    pub(crate) async fn add(pool: &PgPool, name: &str) -> Result<Uuid, CreateUserError> {
        let mut conn = pool.acquire().await.unwrap();
        create(
            &mut conn,
            &Username::parse(name).unwrap(),
            "not-a-real-hash",
        )
        .await
    }

    async fn count(pool: &PgPool) -> i64 {
        sqlx::query_scalar!(r#"SELECT count(*) AS "count!" FROM users"#)
            .fetch_one(pool)
            .await
            .unwrap()
    }

    #[sqlx::test]
    async fn a_new_account_keeps_its_display_and_canonical_names(pool: PgPool) {
        let id = add(&pool, " Straße ").await.unwrap();
        let row = sqlx::query!(
            "SELECT username_display, username_canonical, email, password_hash
             FROM users WHERE id = $1",
            id
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(row.username_display, "Straße");
        assert_eq!(row.username_canonical, "strasse");
        assert_eq!(row.email, None);
        assert_eq!(row.password_hash.as_deref(), Some("not-a-real-hash"));
    }

    #[sqlx::test]
    async fn names_that_differ_only_in_case_conflict(pool: PgPool) {
        add(&pool, "Ravi").await.unwrap();
        let error = add(&pool, "rAVI").await.unwrap_err();
        assert!(matches!(error, CreateUserError::UsernameTaken), "{error}");
        assert_eq!(count(&pool).await, 1);
    }

    /// `docs/specs/auth.md` section 11.
    #[sqlx::test]
    async fn strasse_after_the_sharp_s_spelling_gives_409_username_taken(pool: PgPool) {
        add(&pool, "Straße").await.unwrap();
        let error = add(&pool, "STRASSE").await.unwrap_err();
        let response = ApiError::from(error).into_response();
        assert_eq!(response.status(), StatusCode::CONFLICT);
        let body = response.into_body().collect().await.unwrap().to_bytes();
        assert_eq!(&body[..], br#"{"error":"username_taken"}"#);
    }

    #[sqlx::test]
    async fn names_that_look_alike_conflict(pool: PgPool) {
        add(&pool, "paypal").await.unwrap();
        // A different canonical form with the same skeleton.
        let error = add(&pool, "paypa1").await.unwrap_err();
        assert!(matches!(error, CreateUserError::UsernameTaken), "{error}");
        assert_eq!(count(&pool).await, 1);
    }

    #[sqlx::test]
    async fn another_database_error_is_not_a_taken_name(pool: PgPool) {
        sqlx::query!("ALTER TABLE users ADD CONSTRAINT no_new_rows CHECK (false)")
            .execute(&pool)
            .await
            .unwrap();
        let error = add(&pool, "ravi").await.unwrap_err();
        assert!(matches!(error, CreateUserError::Database(_)), "{error}");
        let response = ApiError::from(error).into_response();
        assert_eq!(response.status(), StatusCode::INTERNAL_SERVER_ERROR);
    }

    #[sqlx::test]
    async fn a_pending_email_is_kept_apart_from_the_verified_one(pool: PgPool) {
        let id = add(&pool, "ravi").await.unwrap();
        let mut conn = pool.acquire().await.unwrap();
        let email = Email::parse("Ravi@Example.test").unwrap();
        set_pending_email(&mut conn, id, &email).await.unwrap();
        let row = sqlx::query!(
            "SELECT email, email_verified_at IS NOT NULL AS \"verified!\", pending_email FROM users WHERE id = $1",
            id
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(row.email, None);
        assert!(!row.verified);
        assert_eq!(row.pending_email.as_deref(), Some("ravi@example.test"));
    }

    #[sqlx::test]
    async fn an_email_needs_its_verification_time(pool: PgPool) {
        let id = add(&pool, "ravi").await.unwrap();
        let error = sqlx::query!(
            "UPDATE users SET email = 'ravi@example.test' WHERE id = $1",
            id
        )
        .execute(&pool)
        .await
        .unwrap_err();
        let constraint = error.as_database_error().and_then(|e| e.constraint());
        assert_eq!(constraint, Some("users_check"));
    }
}
