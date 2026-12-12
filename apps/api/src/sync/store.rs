//! The `user_events` table. Every query takes the user from the session.

use serde::Serialize;
use serde_json::Value;
use sqlx::{PgConnection, PgPool};
use utoipa::ToSchema;
use uuid::Uuid;

use crate::error::ApiError;
use crate::sync::{Event, EventType, RejectReason, check_payload, parse_event};

/// Events that one user can send each day (ADR-0002 question Q8). The day is
/// the last 24 hours.
pub const EVENTS_PER_DAY: i64 = 10_000;

/// What the server did with each event of a push.
#[derive(Debug, Default, Serialize, ToSchema)]
pub struct PushResponse {
    /// IDs that the server stored now.
    accepted: Vec<String>,
    /// IDs that the server had already, with the same content.
    duplicates: Vec<String>,
    /// Events that the server did not store.
    rejected: Vec<Rejected>,
}

/// One event that the server did not store.
#[derive(Debug, Serialize, ToSchema)]
pub struct Rejected {
    /// The `id` of the event, as sent.
    id: String,
    /// Why the server did not store it.
    reason: RejectReason,
}

/// A stored event, in the shape that the app sent, with its sequence number.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct StoredEvent {
    /// UUIDv7.
    #[schema(value_type = String)]
    id: Uuid,
    /// The user of the session.
    #[schema(value_type = String)]
    user_id: Uuid,
    /// The install that made the event.
    #[schema(value_type = String)]
    device_id: Uuid,
    /// The event type.
    #[serde(rename = "type")]
    kind: String,
    /// The payload version.
    v: i16,
    /// The client time as `YYYY-MM-DDTHH:MM:SS.sssZ`, at most 5 minutes after
    /// the server got the event and at least the account creation time minus 1
    /// day.
    occurred_at: String,
    /// The payload of this `(type, v)`.
    #[schema(value_type = Object)]
    payload: Value,
    /// The number of the event in the log of this user. It only grows.
    server_seq: i64,
}

/// One page of the log of a user.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PullResponse {
    /// Events after the cursor of the request, in `serverSeq` order.
    events: Vec<StoredEvent>,
    /// Send this as `after` in the next pull. It is the `serverSeq` of the last
    /// event, or the `after` of the request if there is none.
    cursor: i64,
    /// `true` if more events are ready now.
    has_more: bool,
}

/// Apply one push of `user_id` in one transaction (ADR-0002, "Atomicity").
///
/// An event that is not an object with a text `id` fails the whole request,
/// because the response cannot name it. When the daily quota does not allow all
/// new events, nothing is stored.
pub async fn push(
    pool: &PgPool,
    user_id: Uuid,
    types: &[EventType],
    events: Vec<Value>,
) -> Result<PushResponse, ApiError> {
    let events = events
        .into_iter()
        .map(|value| {
            let id = value.get("id").and_then(Value::as_str)?.to_owned();
            Some((id, value))
        })
        .collect::<Option<Vec<_>>>()
        .ok_or(ApiError::InvalidBody)?;

    let mut tx = pool.begin().await?;
    // This lock makes the pushes of one user run one after the other. So the
    // duplicate check is safe, and a higher `server_seq` never commits before a
    // lower one: a pull cannot skip an event. No row: the account was deleted
    // after the session check.
    let mut seq = sqlx::query_scalar!(
        "SELECT event_seq FROM users WHERE id = $1 FOR NO KEY UPDATE",
        user_id
    )
    .fetch_optional(&mut *tx)
    .await?
    .ok_or(ApiError::Unauthenticated)?;

    let first = seq;
    let mut response = PushResponse::default();
    for (id, value) in events {
        let event = match parse_event(value, user_id) {
            Ok(event) => event,
            Err(reason) => {
                response.rejected.push(Rejected { id, reason });
                continue;
            }
        };
        // Before the schema check: a stored event stays a duplicate, also after
        // a change of the schemas.
        match same_as_stored(&mut tx, user_id, &event).await? {
            Some(true) => response.duplicates.push(id),
            Some(false) => response.rejected.push(Rejected {
                id,
                reason: RejectReason::IdConflict,
            }),
            None => match check_payload(&event, types) {
                Ok(()) => {
                    seq += 1;
                    insert(&mut tx, user_id, seq, &event).await?;
                    response.accepted.push(id);
                }
                Err(reason) => response.rejected.push(Rejected { id, reason }),
            },
        }
    }
    if seq > first {
        // A return here drops the transaction, which rolls it back.
        check_quota(&mut tx, user_id).await?;
        sqlx::query!(
            "UPDATE users SET event_seq = $2 WHERE id = $1",
            user_id,
            seq
        )
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;
    Ok(response)
}

/// `None` if the user has no event with this ID. Otherwise, whether its content
/// is the same. The time is the text that the client sent (ADR-0002 question
/// Q1).
async fn same_as_stored(
    conn: &mut PgConnection,
    user_id: Uuid,
    event: &Event,
) -> Result<Option<bool>, sqlx::Error> {
    sqlx::query_scalar!(
        r#"SELECT (device_id = $3 AND type = $4 AND v = $5 AND client_occurred_at = $6
                   AND payload = $7) AS "same!"
           FROM user_events
           WHERE user_id = $1 AND id = $2"#,
        user_id,
        event.id,
        event.device_id,
        event.kind,
        event.v,
        event.occurred_at,
        event.payload,
    )
    .fetch_optional(conn)
    .await
}

/// Store a new event. `occurred_at` is kept inside the limits of ADR-0002
/// question Q1.
async fn insert(
    conn: &mut PgConnection,
    user_id: Uuid,
    server_seq: i64,
    event: &Event,
) -> Result<(), sqlx::Error> {
    sqlx::query!(
        "INSERT INTO user_events
             (user_id, id, server_seq, device_id, type, v, client_occurred_at, occurred_at, payload)
         SELECT u.id, $2, $3, $4, $5, $6, $7::text,
                date_trunc('milliseconds', GREATEST(
                    LEAST($7::text::timestamptz, now() + interval '5 minutes'),
                    u.created_at - interval '1 day')),
                $8
         FROM users u
         WHERE u.id = $1",
        user_id,
        event.id,
        server_seq,
        event.device_id,
        event.kind,
        event.v,
        event.occurred_at,
        event.payload,
    )
    .execute(conn)
    .await?;
    Ok(())
}

/// Refuse the push if the user now has more than [`EVENTS_PER_DAY`] events in
/// the last 24 hours. `Retry-After` is the time until the whole push fits.
async fn check_quota(conn: &mut PgConnection, user_id: Uuid) -> Result<(), ApiError> {
    let count = sqlx::query_scalar!(
        r#"SELECT count(*) AS "count!" FROM user_events
           WHERE user_id = $1 AND received_at > now() - interval '24 hours'"#,
        user_id
    )
    .fetch_one(&mut *conn)
    .await?;
    let too_many = count - EVENTS_PER_DAY;
    if too_many <= 0 {
        return Ok(());
    }
    // That many of the oldest events must leave the 24 hours.
    let seconds = sqlx::query_scalar!(
        r#"SELECT GREATEST(ceil(extract(epoch FROM
                      received_at + interval '24 hours' - now())), 1)::bigint AS "seconds!"
           FROM user_events
           WHERE user_id = $1 AND received_at > now() - interval '24 hours'
           ORDER BY received_at
           OFFSET $2 LIMIT 1"#,
        user_id,
        too_many - 1
    )
    .fetch_one(conn)
    .await?;
    tracing::info!(target: "security", event = "rate_limited", limit = "sync_quota", %user_id);
    Err(ApiError::RateLimited {
        retry_after: seconds.unsigned_abs(),
    })
}

/// The events of `user_id` after `after`, at most `limit` of them.
pub async fn pull(
    pool: &PgPool,
    user_id: Uuid,
    after: i64,
    limit: u32,
) -> Result<PullResponse, ApiError> {
    // One more row shows whether another page is ready.
    let rows = sqlx::query!(
        r#"SELECT id, device_id, type AS kind, v, payload, server_seq,
                  to_char(occurred_at AT TIME ZONE 'UTC',
                          'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "occurred_at!"
           FROM user_events
           WHERE user_id = $1 AND server_seq > $2
           ORDER BY server_seq
           LIMIT $3"#,
        user_id,
        after,
        i64::from(limit) + 1
    )
    .fetch_all(pool)
    .await?;
    let has_more = rows.len() > limit as usize;
    let events: Vec<StoredEvent> = rows
        .into_iter()
        .take(limit as usize)
        .map(|row| StoredEvent {
            id: row.id,
            user_id,
            device_id: row.device_id,
            kind: row.kind,
            v: row.v,
            occurred_at: row.occurred_at,
            payload: row.payload,
            server_seq: row.server_seq,
        })
        .collect();
    Ok(PullResponse {
        cursor: events.last().map_or(after, |event| event.server_seq),
        events,
        has_more,
    })
}
