//! Server-side sessions and known devices (`docs/specs/auth.md` sections 4.2,
//! 4.5 and 7).
//!
//! The database keeps the SHA-256 hash of each token, never the token.

use std::time::Duration;

use sqlx::{PgConnection, PgPool};
use tokio::task::JoinHandle;
use uuid::Uuid;

use crate::auth::cookie::RequestCookies;
use crate::auth::security_log;
use crate::auth::token::Token;
use crate::error::ApiError;
use crate::reports;

/// How often the cleanup task runs (section 4.5).
const CLEANUP_EVERY: Duration = Duration::from_secs(60 * 60);

/// A session ends this many days after it starts, however it is used
/// (section 4.2). The session cookie lives as long.
pub const ABSOLUTE_DAYS: i32 = 90;
/// A session or a known device that was idle this many days is removed
/// (sections 4.2 and 4.5). The device cookie lives as long.
pub const IDLE_DAYS: i32 = 30;

/// How the user proved who they are. The values of the `auth_method` column.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AuthMethod {
    /// A password: sign-up and sign-in.
    Password,
    /// A recovery code.
    RecoveryCode,
    /// A reset link from an email.
    EmailReset,
}

impl AuthMethod {
    fn name(self) -> &'static str {
        match self {
            Self::Password => "password",
            Self::RecoveryCode => "recovery_code",
            Self::EmailReset => "email_reset",
        }
    }
}

/// The tokens of a session that was just started. The caller sets both cookies.
#[derive(Debug)]
pub struct Started {
    /// The new session token.
    pub session: Token,
    /// The new known-device token.
    pub device: Token,
}

/// Start a session for `user_id` in the transaction of `conn`
/// (`docs/specs/auth.md` section 7.1).
///
/// 1. Delete the session of the request cookie, if there is one (rotation).
/// 2. Insert a new session.
/// 3. Delete the known device of the request cookie if it is of the same user,
///    and insert a new one.
/// 4. Set `last_sign_in_at`.
pub async fn start(
    conn: &mut PgConnection,
    user_id: Uuid,
    method: AuthMethod,
    request: &RequestCookies,
) -> Result<Started, ApiError> {
    let session = Token::generate().map_err(|err| ApiError::Internal(Box::new(err)))?;
    let device = Token::generate().map_err(|err| ApiError::Internal(Box::new(err)))?;

    if let Some(old) = &request.session {
        sqlx::query!("DELETE FROM sessions WHERE id_hash = $1", old.hash())
            .execute(&mut *conn)
            .await?;
    }
    sqlx::query!(
        "INSERT INTO sessions (id_hash, user_id, expires_at, auth_method)
         VALUES ($1, $2, now() + make_interval(days => $3), $4)",
        session.hash(),
        user_id,
        ABSOLUTE_DAYS,
        method.name(),
    )
    .execute(&mut *conn)
    .await?;
    if let Some(old) = &request.device {
        sqlx::query!(
            "DELETE FROM known_devices WHERE token_hash = $1 AND user_id = $2",
            old.hash(),
            user_id,
        )
        .execute(&mut *conn)
        .await?;
    }
    sqlx::query!(
        "INSERT INTO known_devices (token_hash, user_id) VALUES ($1, $2)",
        device.hash(),
        user_id,
    )
    .execute(&mut *conn)
    .await?;
    sqlx::query!(
        "UPDATE users SET last_sign_in_at = now() WHERE id = $1",
        user_id
    )
    .execute(&mut *conn)
    .await?;
    Ok(Started { session, device })
}

/// Whether `token` is a known device of the account with this canonical
/// username (`docs/specs/auth.md` section 5.3, step 1).
pub async fn is_known_device(
    pool: &PgPool,
    token: &Token,
    canonical: &str,
) -> Result<bool, sqlx::Error> {
    let row = sqlx::query!(
        "SELECT d.user_id
         FROM known_devices d
         JOIN users u ON u.id = d.user_id
         WHERE d.token_hash = $1 AND u.username_canonical = $2
           AND d.last_sign_in_at > now() - make_interval(days => $3)",
        token.hash(),
        canonical,
        IDLE_DAYS,
    )
    .fetch_optional(pool)
    .await?;
    Ok(row.is_some())
}

/// Delete the session with this token hash. A repeat deletes nothing.
pub async fn delete(pool: &PgPool, id_hash: &[u8]) -> Result<(), sqlx::Error> {
    sqlx::query!("DELETE FROM sessions WHERE id_hash = $1", id_hash)
        .execute(pool)
        .await?;
    Ok(())
}

/// Whether the session with this token hash still has its row. A transaction
/// that locked the account asks this, so a password reset that ran after the
/// session check of the request stops the change.
pub async fn exists(conn: &mut PgConnection, id_hash: &[u8]) -> Result<bool, sqlx::Error> {
    let row = sqlx::query!("SELECT user_id FROM sessions WHERE id_hash = $1", id_hash)
        .fetch_optional(conn)
        .await?;
    Ok(row.is_some())
}

/// End every session and forget every known device of an account.
pub async fn delete_all(conn: &mut PgConnection, user_id: Uuid) -> Result<(), sqlx::Error> {
    sqlx::query!("DELETE FROM sessions WHERE user_id = $1", user_id)
        .execute(&mut *conn)
        .await?;
    sqlx::query!("DELETE FROM known_devices WHERE user_id = $1", user_id)
        .execute(&mut *conn)
        .await?;
    Ok(())
}

/// What the cleanup removed.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Removed {
    /// Expired or idle sessions.
    pub sessions: u64,
    /// Known devices not used for 30 days.
    pub known_devices: u64,
    /// Expired email tokens.
    pub email_tokens: u64,
    /// Security events older than 90 days.
    pub security_events: u64,
    /// Expired problem report receipts.
    pub report_receipts: u64,
    /// Report attempts that no longer count for the daily limit.
    pub report_attempts: u64,
}

/// Delete what `docs/specs/auth.md` section 4.5 lists. Each statement uses
/// the database clock.
pub async fn cleanup(pool: &PgPool) -> Result<Removed, sqlx::Error> {
    let sessions = sqlx::query!(
        "DELETE FROM sessions
         WHERE expires_at <= now() OR last_seen_at <= now() - make_interval(days => $1)",
        IDLE_DAYS
    )
    .execute(pool)
    .await?
    .rows_affected();
    let known_devices = sqlx::query!(
        "DELETE FROM known_devices WHERE last_sign_in_at <= now() - make_interval(days => $1)",
        IDLE_DAYS
    )
    .execute(pool)
    .await?
    .rows_affected();
    let email_tokens = sqlx::query!("DELETE FROM email_tokens WHERE expires_at <= now()")
        .execute(pool)
        .await?
        .rows_affected();
    let security_events = sqlx::query!(
        "DELETE FROM security_events WHERE created_at <= now() - make_interval(days => $1)",
        security_log::KEPT_DAYS
    )
    .execute(pool)
    .await?
    .rows_affected();
    let (report_receipts, report_attempts) = reports::store::cleanup(pool).await?;
    Ok(Removed {
        sessions,
        known_devices,
        email_tokens,
        security_events,
        report_receipts,
        report_attempts,
    })
}

/// Run [`cleanup`] now and then each hour, until the runtime stops. A failure
/// goes to the log at `error`, and the task tries again at the next hour.
pub fn spawn_cleanup(pool: PgPool) -> JoinHandle<()> {
    spawn_cleanup_with(pool, || {})
}

/// [`spawn_cleanup`], and `after_run` is called after each run. A test uses it
/// to wait for a run without a sleep.
fn spawn_cleanup_with(pool: PgPool, after_run: impl Fn() + Send + 'static) -> JoinHandle<()> {
    tokio::spawn(async move {
        let mut every = tokio::time::interval(CLEANUP_EVERY);
        every.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
        loop {
            // The first tick is at once: the cleanup runs at start.
            every.tick().await;
            match cleanup(&pool).await {
                Ok(removed) => tracing::info!(
                    sessions = removed.sessions,
                    known_devices = removed.known_devices,
                    email_tokens = removed.email_tokens,
                    security_events = removed.security_events,
                    report_receipts = removed.report_receipts,
                    report_attempts = removed.report_attempts,
                    "cleanup done"
                ),
                Err(err) => tracing::error!(%err, "cleanup failed"),
            }
            after_run();
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::auth::users::tests::add;

    async fn sessions(pool: &PgPool) -> i64 {
        sqlx::query_scalar!(r#"SELECT count(*) AS "n!" FROM sessions"#)
            .fetch_one(pool)
            .await
            .unwrap()
    }

    async fn devices(pool: &PgPool) -> i64 {
        sqlx::query_scalar!(r#"SELECT count(*) AS "n!" FROM known_devices"#)
            .fetch_one(pool)
            .await
            .unwrap()
    }

    async fn start_for(pool: &PgPool, user: Uuid, request: &RequestCookies) -> Started {
        let mut tx = pool.begin().await.unwrap();
        let started = start(&mut tx, user, AuthMethod::Password, request)
            .await
            .unwrap();
        tx.commit().await.unwrap();
        started
    }

    #[sqlx::test]
    async fn a_session_stores_hashes_and_expires_after_90_days(pool: PgPool) {
        let user = add(&pool, "ravi").await.unwrap();
        let started = start_for(&pool, user, &RequestCookies::default()).await;
        let row = sqlx::query!(
            "SELECT id_hash, auth_method,
                    expires_at - created_at = interval '90 days' AS \"ninety!\"
             FROM sessions WHERE user_id = $1",
            user
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(row.id_hash, started.session.hash());
        assert_ne!(row.id_hash, started.session.expose().as_bytes());
        assert_eq!(row.auth_method, "password");
        assert!(row.ninety);
        let device: Vec<u8> = sqlx::query_scalar("SELECT token_hash FROM known_devices")
            .fetch_one(&pool)
            .await
            .unwrap();
        assert_eq!(device, started.device.hash());
    }

    #[sqlx::test]
    async fn the_old_session_and_known_device_of_the_user_are_replaced(pool: PgPool) {
        let user = add(&pool, "ravi").await.unwrap();
        let first = start_for(&pool, user, &RequestCookies::default()).await;
        let request = RequestCookies {
            session: Some(first.session),
            device: Some(first.device),
        };
        start_for(&pool, user, &request).await;
        assert_eq!(sessions(&pool).await, 1);
        assert_eq!(devices(&pool).await, 1);
    }

    #[sqlx::test]
    async fn the_known_device_of_another_user_stays(pool: PgPool) {
        let ravi = add(&pool, "ravi").await.unwrap();
        let asha = add(&pool, "asha").await.unwrap();
        let first = start_for(&pool, ravi, &RequestCookies::default()).await;
        let request = RequestCookies {
            session: None,
            device: Some(first.device),
        };
        start_for(&pool, asha, &request).await;
        assert_eq!(devices(&pool).await, 2);
    }

    #[sqlx::test]
    async fn deleting_a_user_deletes_the_sessions(pool: PgPool) {
        let user = add(&pool, "ravi").await.unwrap();
        start_for(&pool, user, &RequestCookies::default()).await;
        sqlx::query!("DELETE FROM users WHERE id = $1", user)
            .execute(&pool)
            .await
            .unwrap();
        assert_eq!(sessions(&pool).await, 0);
        assert_eq!(devices(&pool).await, 0);
    }

    #[sqlx::test]
    async fn the_cleanup_removes_old_rows_and_keeps_current_ones(pool: PgPool) {
        let user = add(&pool, "ravi").await.unwrap();
        for _ in 0..4 {
            start_for(&pool, user, &RequestCookies::default()).await;
        }
        // One expired, one idle for 30 days, one idle for 29 days, one current.
        let ids: Vec<Vec<u8>> = sqlx::query_scalar("SELECT id_hash FROM sessions ORDER BY id_hash")
            .fetch_all(&pool)
            .await
            .unwrap();
        sqlx::query!(
            "UPDATE sessions SET expires_at = now() - interval '1 second' WHERE id_hash = $1",
            ids[0]
        )
        .execute(&pool)
        .await
        .unwrap();
        sqlx::query!(
            "UPDATE sessions SET last_seen_at = now() - interval '30 days' WHERE id_hash = $1",
            ids[1]
        )
        .execute(&pool)
        .await
        .unwrap();
        sqlx::query!(
            "UPDATE sessions SET last_seen_at = now() - interval '29 days' WHERE id_hash = $1",
            ids[2]
        )
        .execute(&pool)
        .await
        .unwrap();
        // 4 devices, one of them idle for 30 days.
        sqlx::query!(
            "UPDATE known_devices SET last_sign_in_at = now() - interval '30 days'
             WHERE token_hash = (SELECT token_hash FROM known_devices LIMIT 1)"
        )
        .execute(&pool)
        .await
        .unwrap();

        let removed = cleanup(&pool).await.unwrap();
        assert_eq!(
            removed,
            Removed {
                sessions: 2,
                known_devices: 1,
                email_tokens: 0,
                security_events: 0,
                report_receipts: 0,
                report_attempts: 0
            }
        );
        assert_eq!(sessions(&pool).await, 2);
        assert_eq!(devices(&pool).await, 3);
        // A repeat removes nothing.
        let removed = cleanup(&pool).await.unwrap();
        assert_eq!(
            removed,
            Removed {
                sessions: 0,
                known_devices: 0,
                email_tokens: 0,
                security_events: 0,
                report_receipts: 0,
                report_attempts: 0
            }
        );
    }

    #[sqlx::test]
    async fn the_cleanup_removes_expired_email_tokens(pool: PgPool) {
        let user = add(&pool, "ravi").await.unwrap();
        sqlx::query!(
            "INSERT INTO email_tokens (token_hash, user_id, purpose, email, expires_at)
             VALUES (sha256('old'), $1, 'reset', 'ravi@example.test', now()),
                    (sha256('new'), $1, 'verify', 'ravi@example.test', now() + interval '1 minute')",
            user
        )
        .execute(&pool)
        .await
        .unwrap();

        assert_eq!(cleanup(&pool).await.unwrap().email_tokens, 1);
        let kept: Vec<String> = sqlx::query_scalar!("SELECT purpose FROM email_tokens")
            .fetch_all(&pool)
            .await
            .unwrap();
        assert_eq!(kept, ["verify"]);
    }

    #[sqlx::test]
    async fn the_cleanup_removes_security_events_after_90_days(pool: PgPool) {
        sqlx::query!(
            "INSERT INTO security_events (event, created_at)
             VALUES ('sign_in_failed', now() - interval '90 days'),
                    ('sign_out', now() - interval '89 days')"
        )
        .execute(&pool)
        .await
        .unwrap();

        assert_eq!(cleanup(&pool).await.unwrap().security_events, 1);
        let kept: Vec<String> = sqlx::query_scalar!("SELECT event FROM security_events")
            .fetch_all(&pool)
            .await
            .unwrap();
        assert_eq!(kept, ["sign_out"]);
    }

    #[sqlx::test]
    async fn the_cleanup_task_runs_at_start(pool: PgPool) {
        let user = add(&pool, "ravi").await.unwrap();
        start_for(&pool, user, &RequestCookies::default()).await;
        sqlx::query!("UPDATE sessions SET expires_at = now() - interval '1 day'")
            .execute(&pool)
            .await
            .unwrap();
        // `notify_one` keeps a permit, so a run that ends first is not missed.
        let done = std::sync::Arc::new(tokio::sync::Notify::new());
        let signal = done.clone();
        let task = spawn_cleanup_with(pool.clone(), move || signal.notify_one());
        tokio::time::timeout(Duration::from_secs(30), done.notified())
            .await
            .unwrap();
        task.abort();
        assert_eq!(sessions(&pool).await, 0);
    }
}
