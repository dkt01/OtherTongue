//! The security log (`docs/specs/auth.md` sections 4.6 and 9).
//!
//! Each security event is one log line with `target: "security"` and one row
//! of `security_events`. Only this module writes them: a test fails if other
//! code logs to that target.
//!
//! An event holds a user ID and nothing else about a person: no name, address,
//! secret, IP address or user agent.
//!
//! A refusal of a rate limit costs little, so its rows are limited here (see
//! [`Event::RateLimited`]). A caller records each refusal, with
//! [`record_refusal`], and filters nothing.

use std::collections::HashMap;
use std::sync::{LazyLock, Mutex, PoisonError};
use std::time::{Duration, Instant};

use sqlx::{PgExecutor, PgPool, Postgres, Transaction};
use uuid::Uuid;

use crate::error::ApiError;

/// The cleanup deletes an event this many days after it happened (section 4.5).
pub const KEPT_DAYS: i32 = 90;

/// At most one `rate_limited` row for each limit and user in this time.
const REFUSAL_ROW_EVERY: Duration = Duration::from_secs(60);
/// The most pairs of limit and user that the module remembers.
const MAX_REFUSAL_KEYS: usize = 256;

/// The `rate_limited` rows of the last minute, in this process.
static REFUSALS: LazyLock<Mutex<Refusals>> = LazyLock::new(Mutex::default);

/// When each pair of limit name and user last got a row.
#[derive(Default)]
struct Refusals(HashMap<(&'static str, Option<Uuid>), Instant>);

impl Refusals {
    /// True when the pair gets a row now. When the memory is full of pairs of
    /// the last minute, a new pair gets none: the rows stay limited.
    fn admit(&mut self, limit: &'static str, user_id: Option<Uuid>, now: Instant) -> bool {
        let recent = |at: &Instant| now.saturating_duration_since(*at) < REFUSAL_ROW_EVERY;
        let key = (limit, user_id);
        if self.0.get(&key).is_some_and(recent) {
            return false;
        }
        if self.0.len() >= MAX_REFUSAL_KEYS && !self.0.contains_key(&key) {
            self.0.retain(|_, at| recent(at));
            if self.0.len() >= MAX_REFUSAL_KEYS {
                return false;
            }
        }
        self.0.insert(key, now);
        true
    }
}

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
    /// A rate limit refused a request. Each one has a log line, but at most
    /// one row for each limit and user in a minute is stored.
    RateLimited {
        /// The name of the limit, never its key.
        limit: &'static str,
    },
    /// The admin command made an invite code.
    InviteCreated,
    /// The admin command gave an account the reviewer role.
    ReviewerGranted,
    /// The admin command gave a free role ID to a new account.
    ReviewerRebound,
    /// The admin command removed the reviewer role.
    ReviewerRevoked,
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
            Self::ReviewerGranted => "reviewer_granted",
            Self::ReviewerRebound => "reviewer_rebound",
            Self::ReviewerRevoked => "reviewer_revoked",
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
    if let Err(err) = store(pool, event, user_id).await {
        tracing::error!(%err, event = event.name(), "cannot store a security event");
    }
}

/// Give `result` back, with its error as an [`ApiError`]. When a rate limit
/// refused the request, record [`Event::RateLimited`] first. `user_id` is
/// known only when the request has a session: a refusal does not look for an
/// account.
pub async fn record_refusal<T, E: Into<ApiError>>(
    pool: &PgPool,
    user_id: Option<Uuid>,
    result: Result<T, E>,
) -> Result<T, ApiError> {
    let result = result.map_err(Into::into);
    if let Err(ApiError::RateLimited { limit, .. }) = &result {
        record(pool, Event::RateLimited { limit }, user_id).await;
    }
    result
}

/// Record an event in the transaction of the change that it reports, then
/// commit. The change and the row are stored together or not at all. The log
/// line follows the commit, so a change that was rolled back has no line.
pub async fn commit_with_event(
    mut tx: Transaction<'_, Postgres>,
    event: Event,
    user_id: Option<Uuid>,
) -> Result<(), sqlx::Error> {
    store(&mut *tx, event, user_id).await?;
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

/// Insert the row of an event, unless it is a refusal over the row limit.
/// Then the database is not used.
async fn store(
    db: impl PgExecutor<'_>,
    event: Event,
    user_id: Option<Uuid>,
) -> Result<(), sqlx::Error> {
    if let Event::RateLimited { limit } = event
        && !REFUSALS
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .admit(limit, user_id, Instant::now())
    {
        return Ok(());
    }
    insert(db, event, user_id).await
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
    use std::path::{Path, PathBuf};

    use super::*;
    use crate::auth::users::tests::add;

    /// The event after `event` in the list of section 9. The `match` has no
    /// wildcard, so a new variant does not compile until it has a place here.
    fn after(event: Event) -> Option<Event> {
        Some(match event {
            Event::SignUp => Event::SignIn,
            Event::SignIn => Event::SignInFailed,
            Event::SignInFailed => Event::SignOut,
            Event::SignOut => Event::RecoveryCodeUsed,
            Event::RecoveryCodeUsed => Event::RecoveryCodesRenewed,
            Event::RecoveryCodesRenewed => Event::StepUpFailed,
            Event::StepUpFailed => Event::EmailChangeRequested,
            Event::EmailChangeRequested => Event::EmailVerified,
            Event::EmailVerified => Event::PasswordReset,
            Event::PasswordReset => Event::RateLimited { limit: "per_ip" },
            Event::RateLimited { .. } => Event::InviteCreated,
            Event::InviteCreated => Event::ReviewerGranted,
            Event::ReviewerGranted => Event::ReviewerRebound,
            Event::ReviewerRebound => Event::ReviewerRevoked,
            Event::ReviewerRevoked => return None,
        })
    }

    fn all() -> Vec<Event> {
        std::iter::successors(Some(Event::SignUp), |event| after(*event)).collect()
    }

    #[test]
    fn a_pair_of_limit_and_user_gets_one_row_each_minute() {
        let mut refusals = Refusals::default();
        let start = Instant::now();
        let ravi = Some(Uuid::from_u128(1));
        let asha = Some(Uuid::from_u128(2));
        assert!(refusals.admit("per_account", ravi, start));
        let late = start + Duration::from_secs(59);
        assert!(!refusals.admit("per_account", ravi, late));
        // Another user, no user and another limit each have their own minute.
        assert!(refusals.admit("per_account", asha, late));
        assert!(refusals.admit("per_account", None, late));
        assert!(refusals.admit("per_ip", ravi, late));
        assert!(refusals.admit("per_account", ravi, start + REFUSAL_ROW_EVERY));
    }

    #[test]
    fn the_memory_of_refusals_is_bounded() {
        let mut refusals = Refusals::default();
        let start = Instant::now();
        let user = |n: usize| Some(Uuid::from_u128(n as u128));
        for n in 0..MAX_REFUSAL_KEYS {
            assert!(refusals.admit("per_account", user(n), start));
        }
        let one_more = user(MAX_REFUSAL_KEYS);
        assert!(!refusals.admit("per_account", one_more, start));
        assert!(!refusals.admit("per_account", user(0), start));
        assert_eq!(refusals.0.len(), MAX_REFUSAL_KEYS);
        // A minute later the old pairs make room.
        let later = start + REFUSAL_ROW_EVERY;
        assert!(refusals.admit("per_account", one_more, later));
        assert_eq!(refusals.0.len(), 1);
    }

    #[sqlx::test]
    async fn the_table_takes_each_event_of_the_spec(pool: PgPool) {
        for event in all() {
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
        let expected: Vec<_> = all().iter().map(|e| (e.name(), e.limit())).collect();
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
        assert!(
            commit_with_event(tx, Event::SignUp, Some(other))
                .await
                .is_err()
        );
        let users = sqlx::query_scalar!(r#"SELECT count(*) AS "n!" FROM users"#)
            .fetch_one(&pool)
            .await
            .unwrap();
        assert_eq!(users, 0);
    }

    /// Source files under `dir` that name the `security` log target, as paths
    /// relative to `src`.
    fn with_the_target(src: &Path, dir: &Path, found: &mut Vec<PathBuf>) {
        for entry in std::fs::read_dir(dir).unwrap() {
            let path = entry.unwrap().path();
            if path.is_dir() {
                with_the_target(src, &path, found);
            } else if path.extension().is_some_and(|ext| ext == "rs") {
                // Without white space, so a line break does not hide it.
                let text: String = std::fs::read_to_string(&path)
                    .unwrap()
                    .split_whitespace()
                    .collect();
                if text.contains("target:\"security\"") {
                    found.push(path.strip_prefix(src).unwrap().to_owned());
                }
            }
        }
    }

    #[test]
    fn only_this_module_logs_to_the_security_target() {
        let src = Path::new(env!("CARGO_MANIFEST_DIR")).join("src");
        let mut found = Vec::new();
        with_the_target(&src, &src, &mut found);
        assert_eq!(
            found,
            [Path::new("auth").join("security_log.rs")],
            "record a security event with auth::security_log, not with a log line of its own"
        );
    }
}
