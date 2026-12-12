//! The security log (`docs/specs/auth.md` sections 4.6 and 9).
//!
//! Each security event is one log line with `target: "security"` and one row
//! of `security_events`. Only this module writes them: a test fails if other
//! code logs to that target.
//!
//! An event holds a user ID and nothing else about a person: no name, address,
//! secret, IP address or user agent.

use sqlx::{PgExecutor, PgPool, Postgres, Transaction};
use uuid::Uuid;

/// The cleanup deletes an event this many days after it happened (section 4.5).
pub const KEPT_DAYS: i32 = 90;

/// What happened: the names of section 9. The `CHECK` of the table has the
/// same list.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Event {
    /// A sign-up succeeded. It also used an invite.
    SignUp,
    /// A sign-in succeeded.
    SignIn,
    /// A sign-in failed.
    SignInFailed,
    /// A sign-out.
    SignOut,
    /// A recovery code set a new password.
    RecoveryCodeUsed,
    /// A new set of recovery codes.
    RecoveryCodesRenewed,
    /// A wrong current password on a step-up route.
    StepUpFailed,
    /// An email address waits for verification.
    EmailChangeRequested,
    /// An email address was verified.
    EmailVerified,
    /// A reset link set a new password.
    PasswordReset,
    /// A rate limit refused a request.
    RateLimited {
        /// The name of the limit, never its key.
        limit: &'static str,
    },
    /// The admin command made an invite code.
    InviteCreated,
}

impl Event {
    fn name(self) -> &'static str {
        match self {
            Self::SignUp => "sign_up",
            Self::SignIn => "sign_in",
            Self::SignInFailed => "sign_in_failed",
            Self::SignOut => "sign_out",
            Self::RecoveryCodeUsed => "recovery_code_used",
            Self::RecoveryCodesRenewed => "recovery_codes_renewed",
            Self::StepUpFailed => "step_up_failed",
            Self::EmailChangeRequested => "email_change_requested",
            Self::EmailVerified => "email_verified",
            Self::PasswordReset => "password_reset",
            Self::RateLimited { .. } => "rate_limited",
            Self::InviteCreated => "invite_created",
        }
    }

    fn limit(self) -> Option<&'static str> {
        match self {
            Self::RateLimited { limit } => Some(limit),
            _ => None,
        }
    }
}

/// Record an event that changes nothing else in the database, or whose change
/// is already done. A row that cannot be stored goes to the log at `error`, so
/// the answer to the request stays the same.
pub async fn record(pool: &PgPool, event: Event, user_id: Option<Uuid>) {
    log(event, user_id);
    if let Err(err) = insert(pool, event, user_id).await {
        tracing::error!(%err, event = event.name(), "cannot store a security event");
    }
}

/// Record an event in the transaction of the change that it reports, then
/// commit. The change and the row are stored together or not at all. The log
/// line follows the commit, so a change that was rolled back has no line.
pub async fn commit(
    mut tx: Transaction<'_, Postgres>,
    event: Event,
    user_id: Option<Uuid>,
) -> Result<(), sqlx::Error> {
    insert(&mut *tx, event, user_id).await?;
    tx.commit().await?;
    log(event, user_id);
    Ok(())
}

/// The log line of section 9. A field that is `None` is left out.
fn log(event: Event, user_id: Option<Uuid>) {
    tracing::info!(
        target: "security",
        event = event.name(),
        user_id = user_id.map(tracing::field::display),
        limit = event.limit(),
    );
}

async fn insert(
    db: impl PgExecutor<'_>,
    event: Event,
    user_id: Option<Uuid>,
) -> Result<(), sqlx::Error> {
    sqlx::query!(
        "INSERT INTO security_events (user_id, event, limit_name) VALUES ($1, $2, $3)",
        user_id,
        event.name(),
        event.limit(),
    )
    .execute(db)
    .await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use super::*;
    use crate::auth::users::tests::add;

    const ALL: [Event; 12] = [
        Event::SignUp,
        Event::SignIn,
        Event::SignInFailed,
        Event::SignOut,
        Event::RecoveryCodeUsed,
        Event::RecoveryCodesRenewed,
        Event::StepUpFailed,
        Event::EmailChangeRequested,
        Event::EmailVerified,
        Event::PasswordReset,
        Event::RateLimited { limit: "per_ip" },
        Event::InviteCreated,
    ];

    #[sqlx::test]
    async fn the_table_takes_each_event_of_the_spec(pool: PgPool) {
        for event in ALL {
            insert(&pool, event, None).await.unwrap();
        }
        let rows = sqlx::query!("SELECT event, limit_name FROM security_events ORDER BY id")
            .fetch_all(&pool)
            .await
            .unwrap();
        let stored: Vec<(&str, Option<&str>)> = rows
            .iter()
            .map(|row| (row.event.as_str(), row.limit_name.as_deref()))
            .collect();
        let expected: Vec<_> = ALL.iter().map(|e| (e.name(), e.limit())).collect();
        assert_eq!(stored, expected);
    }

    #[sqlx::test]
    async fn the_table_refuses_another_name_and_a_misplaced_limit(pool: PgPool) {
        for (event, limit) in [
            ("password_changed", None),
            ("sign_in", Some("per_ip")),
            ("rate_limited", None),
        ] {
            let result = sqlx::query!(
                "INSERT INTO security_events (event, limit_name) VALUES ($1, $2)",
                event,
                limit,
            )
            .execute(&pool)
            .await;
            let error = result.unwrap_err();
            let database = error.as_database_error().unwrap();
            assert!(database.is_check_violation(), "{event}: {error}");
        }
    }

    #[sqlx::test]
    async fn deleting_a_user_keeps_the_events_without_the_user(pool: PgPool) {
        let user = add(&pool, "ravi").await.unwrap();
        record(&pool, Event::SignOut, Some(user)).await;
        sqlx::query!("DELETE FROM users WHERE id = $1", user)
            .execute(&pool)
            .await
            .unwrap();
        let users = sqlx::query_scalar!("SELECT user_id FROM security_events")
            .fetch_all(&pool)
            .await
            .unwrap();
        assert_eq!(users, [None]);
    }

    #[sqlx::test]
    async fn a_commit_that_cannot_store_the_event_keeps_no_change(pool: PgPool) {
        let mut tx = pool.begin().await.unwrap();
        let user = sqlx::query_scalar!(
            "INSERT INTO users (username_display, username_canonical, username_skeleton)
             VALUES ('ravi', 'ravi', 'ravi') RETURNING id"
        )
        .fetch_one(&mut *tx)
        .await
        .unwrap();
        // No such user, so the insert of the event fails.
        let other = Uuid::from_u128(1);
        assert_ne!(user, other);
        assert!(commit(tx, Event::SignUp, Some(other)).await.is_err());
        let users = sqlx::query_scalar!(r#"SELECT count(*) AS "n!" FROM users"#)
            .fetch_one(&pool)
            .await
            .unwrap();
        assert_eq!(users, 0);
    }

    /// Source files under `dir` that name the `security` log target.
    fn with_the_target(dir: &Path, found: &mut Vec<String>) {
        for entry in std::fs::read_dir(dir).unwrap() {
            let path = entry.unwrap().path();
            if path.is_dir() {
                with_the_target(&path, found);
            } else if path.extension().is_some_and(|ext| ext == "rs") {
                // Without white space, so a line break does not hide it.
                let text: String = std::fs::read_to_string(&path)
                    .unwrap()
                    .split_whitespace()
                    .collect();
                if text.contains("target:\"security\"") {
                    found.push(path.file_name().unwrap().to_string_lossy().into_owned());
                }
            }
        }
    }

    #[test]
    fn only_this_module_logs_to_the_security_target() {
        let mut found = Vec::new();
        with_the_target(
            &Path::new(env!("CARGO_MANIFEST_DIR")).join("src"),
            &mut found,
        );
        assert_eq!(
            found,
            ["security_log.rs"],
            "record a security event with auth::security_log, not with a log line of its own"
        );
    }
}
