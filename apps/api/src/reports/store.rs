//! The receipts and the quotas of problem reports in PostgreSQL
//! (`docs/specs/problem-report.md` section 2).

use std::num::NonZeroU32;

use sqlx::{PgExecutor, PgPool};
use tokio::time::Instant;
use uuid::Uuid;

use super::{DEADLINE, MAX_ID_AGE, Outcome, check_id_age};
use crate::error::ApiError;

/// Create attempts of one account in an hour.
pub const PER_ACCOUNT_HOUR: i64 = 3;
/// Create attempts of the whole service in 24 hours.
pub const PER_SERVICE_DAY: i64 = 20;
/// The lock that serializes the quota checks and reservations.
const LOCK: i64 = 0x6f74_7265_706f_7274;

/// The receipt of a submission, as its caller sees it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Receipt {
    Created(i64),
    Unavailable,
    Unknown,
    /// The create request can still be running.
    Pending,
}

impl Receipt {
    /// The issue number, or the error of the state.
    pub fn into_result(self) -> Result<i64, ApiError> {
        match self {
            Self::Created(number) => Ok(number),
            Self::Unavailable => Err(ApiError::ReportUnavailable),
            Self::Unknown => Err(ApiError::ReportOutcomeUnknown),
            Self::Pending => Err(ApiError::ReportPending),
        }
    }
}

/// The receipt of `id` of this account. A reservation past its deadline has an
/// unknown outcome.
pub async fn find(
    db: impl PgExecutor<'_>,
    user_id: Uuid,
    id: Uuid,
) -> Result<Option<Receipt>, sqlx::Error> {
    let row = sqlx::query!(
        r#"SELECT state, issue_number,
                  (reserved_at <= clock_timestamp() - make_interval(secs => $3)) AS "overdue!"
           FROM report_receipts
           WHERE user_id = $1 AND submission_id = $2"#,
        user_id,
        id,
        DEADLINE.as_secs_f64(),
    )
    .fetch_optional(db)
    .await?;
    Ok(row.map(|row| match (row.state.as_str(), row.issue_number) {
        ("created", Some(number)) => Receipt::Created(number),
        ("unavailable", _) => Receipt::Unavailable,
        ("pending", _) if !row.overdue => Receipt::Pending,
        _ => Receipt::Unknown,
    }))
}

/// The result of [`reserve`].
#[derive(Debug, Clone, Copy)]
pub enum Reservation {
    /// The caller makes the one create request, before this time.
    New { deadline: Instant },
    /// Another request reserved the ID first.
    Existing(Receipt),
}

/// Reserve `id` and spend one create attempt of the account and of the
/// service, in one transaction.
pub async fn reserve(pool: &PgPool, user_id: Uuid, id: Uuid) -> Result<Reservation, ApiError> {
    let mut tx = pool.begin().await?;
    // One reservation at a time, so no two can pass a limit together.
    sqlx::query!("SELECT pg_advisory_xact_lock($1)", LOCK)
        .execute(&mut *tx)
        .await?;
    if let Some(receipt) = find(&mut *tx, user_id, id).await? {
        return Ok(Reservation::Existing(receipt));
    }
    check_id_age(id)?;
    // The wait is the time until the oldest attempt leaves the window.
    let account = sqlx::query!(
        r#"SELECT count(*) AS "used!",
                  ceil(extract(epoch FROM min(reserved_at) + interval '1 hour'
                       - clock_timestamp()))::bigint AS wait
           FROM report_receipts
           WHERE user_id = $1 AND reserved_at > clock_timestamp() - interval '1 hour'"#,
        user_id,
    )
    .fetch_one(&mut *tx)
    .await?;
    let service = sqlx::query!(
        r#"SELECT count(*) AS "used!",
                  ceil(extract(epoch FROM min(reserved_at) + interval '24 hours'
                       - clock_timestamp()))::bigint AS wait
           FROM report_attempts
           WHERE reserved_at > clock_timestamp() - interval '24 hours'"#,
    )
    .fetch_one(&mut *tx)
    .await?;
    let full = [
        (
            "report_account",
            account.used,
            PER_ACCOUNT_HOUR,
            account.wait,
        ),
        (
            "report_service",
            service.used,
            PER_SERVICE_DAY,
            service.wait,
        ),
    ]
    .into_iter()
    .filter(|&(_, used, max, _)| used >= max)
    .map(|(limit, _, _, wait)| (wait.and_then(|s| u64::try_from(s).ok()).unwrap_or(1), limit))
    // Both limits must pass, so the longer wait counts.
    .max();
    if let Some((wait, limit)) = full {
        return Err(ApiError::RateLimited {
            limit,
            retry_after: wait.max(1),
        });
    }
    // Taken before the insert, so it is not later than the deadline of the row.
    let deadline = Instant::now() + DEADLINE;
    sqlx::query!(
        "INSERT INTO report_receipts (user_id, submission_id, reserved_at, state)
         VALUES ($1, $2, clock_timestamp(), 'pending')",
        user_id,
        id,
    )
    .execute(&mut *tx)
    .await
    // The account was deleted after the session check.
    .map_err(|error| match error.as_database_error() {
        Some(database) if database.is_foreign_key_violation() => ApiError::Unauthenticated,
        _ => error.into(),
    })?;
    sqlx::query!("INSERT INTO report_attempts (reserved_at) VALUES (clock_timestamp())")
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(Reservation::New { deadline })
}

/// Record the outcome of the create request.
pub async fn finish(
    pool: &PgPool,
    user_id: Uuid,
    id: Uuid,
    outcome: Outcome,
) -> Result<(), sqlx::Error> {
    let (state, number) = match outcome {
        Outcome::Created(number) => ("created", Some(i64::from(NonZeroU32::get(number)))),
        Outcome::Refused => ("unavailable", None),
        Outcome::Unknown => ("unknown", None),
    };
    sqlx::query!(
        "UPDATE report_receipts SET state = $3, issue_number = $4
         WHERE user_id = $1 AND submission_id = $2 AND state = 'pending'",
        user_id,
        id,
        state,
        number,
    )
    .execute(pool)
    .await?;
    Ok(())
}

/// Delete the receipts that are 24 hours old and whose ID cannot start a new
/// attempt, and the attempts that no longer count. Returns both numbers.
pub async fn cleanup(pool: &PgPool) -> Result<(u64, u64), sqlx::Error> {
    // The first 48 bits of a UUIDv7 are its time in milliseconds.
    let receipts = sqlx::query!(
        "DELETE FROM report_receipts
         WHERE reserved_at <= now() - interval '24 hours'
           AND ('x' || left(replace(submission_id::text, '-', ''), 12))::bit(48)::bigint
               < extract(epoch FROM now() - make_interval(secs => $1)) * 1000",
        MAX_ID_AGE.as_secs_f64(),
    )
    .execute(pool)
    .await?
    .rows_affected();
    let attempts = sqlx::query!(
        "DELETE FROM report_attempts WHERE reserved_at <= now() - interval '24 hours'"
    )
    .execute(pool)
    .await?
    .rows_affected();
    Ok((receipts, attempts))
}
