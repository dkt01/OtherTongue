//! The `user_events` table. Every query takes the user from the session.

use std::collections::HashMap;

use serde::Serialize;
use serde_json::Value;
use sqlx::{PgConnection, PgPool};
use utoipa::ToSchema;
use uuid::Uuid;

use crate::error::ApiError;
use crate::sync::limits::{BUSY_RETRY_AFTER, EVENTS_PER_DAY, refused};
use crate::sync::{Event, EventType, RejectReason, check_payload, parse_event};

/// PostgreSQL `lock_not_available`: `lock_timeout` ended the wait.
const LOCK_NOT_AVAILABLE: &str = "55P03";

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

/// Apply one push of `user_id` in one transaction (ADR-0002, "Atomicity"). It
/// runs the same number of queries for each size of push.
///
/// The caller holds the push slot of the user ([`super::limits::PushSlots`]).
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
            Some((id, parse_event(value, user_id)))
        })
        .collect::<Option<Vec<_>>>()
        .ok_or(ApiError::InvalidBody)?;

    let mut tx = pool.begin().await?;
    let seq = lock_user(&mut tx, user_id).await?;
    let stored = compare_with_stored(&mut tx, user_id, &events).await?;
    let (response, new) = classify(events, &stored, types);
    if !new.is_empty() {
        insert(&mut tx, user_id, seq, &new).await?;
        // A return here drops the transaction, which rolls it back.
        check_quota(&mut tx, user_id).await?;
        sqlx::query!(
            "UPDATE users SET event_seq = event_seq + $2 WHERE id = $1",
            user_id,
            new.len() as i64
        )
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;
    Ok(response)
}

/// Lock the row of the user until the transaction ends and give its
/// `event_seq`.
///
/// This lock makes the pushes of one user run one after the other, also in two
/// API processes. So the duplicate check is safe, and a higher `server_seq`
/// never commits before a lower one: a pull cannot skip an event. The wait is
/// short, because a waiting push holds a connection.
async fn lock_user(conn: &mut PgConnection, user_id: Uuid) -> Result<i64, ApiError> {
    sqlx::query!("SET LOCAL lock_timeout = '2s'")
        .execute(&mut *conn)
        .await?;
    sqlx::query_scalar!(
        "SELECT event_seq FROM users WHERE id = $1 FOR NO KEY UPDATE",
        user_id
    )
    .fetch_optional(conn)
    .await
    .map_err(|error| {
        let code = error.as_database_error().and_then(|e| e.code());
        if code.as_deref() == Some(LOCK_NOT_AVAILABLE) {
            refused("sync_lock", user_id, BUSY_RETRY_AFTER)
        } else {
            error.into()
        }
    })?
    // No row: the account was deleted after the session check.
    .ok_or(ApiError::Unauthenticated)
}

/// The fields of events as one array for each column, for `UNNEST`.
#[derive(Default)]
struct Columns {
    ids: Vec<Uuid>,
    device_ids: Vec<Uuid>,
    kinds: Vec<String>,
    versions: Vec<i16>,
    times: Vec<String>,
    payloads: Vec<Value>,
}

impl Columns {
    fn of<'a>(events: impl Iterator<Item = &'a Event>) -> Self {
        let mut columns = Self::default();
        for event in events {
            columns.ids.push(event.id);
            columns.device_ids.push(event.device_id);
            columns.kinds.push(event.kind.clone());
            columns.versions.push(event.v);
            columns.times.push(event.occurred_at.clone());
            columns.payloads.push(Value::Object(event.payload.clone()));
        }
        columns
    }
}

/// An event of a push: its `id` as sent, and the event or why its envelope is
/// refused.
type Parsed = (String, Result<Event, RejectReason>);

/// For each event of the push whose `id` the user has stored: whether the
/// content is the same. The key counts the events that passed [`parse_event`],
/// from 0. The time is the text that the client sent (ADR-0002 question Q1).
async fn compare_with_stored(
    conn: &mut PgConnection,
    user_id: Uuid,
    events: &[Parsed],
) -> Result<HashMap<usize, bool>, sqlx::Error> {
    let sent = Columns::of(events.iter().filter_map(|(_, event)| event.as_ref().ok()));
    let rows = sqlx::query!(
        r#"SELECT n.ord AS "ord!",
                  (e.device_id = n.device_id AND e.type = n.type AND e.v = n.v
                   AND e.client_occurred_at = n.occurred_at
                   AND e.payload = n.payload) AS "same!"
           FROM UNNEST($2::uuid[], $3::uuid[], $4::text[], $5::int2[], $6::text[], $7::jsonb[])
                    WITH ORDINALITY AS n(id, device_id, type, v, occurred_at, payload, ord)
           JOIN user_events e ON e.user_id = $1 AND e.id = n.id"#,
        user_id,
        &sent.ids,
        &sent.device_ids,
        &sent.kinds,
        &sent.versions,
        &sent.times,
        &sent.payloads,
    )
    .fetch_all(conn)
    .await?;
    Ok(rows
        .into_iter()
        .map(|row| (row.ord.unsigned_abs() as usize - 1, row.same))
        .collect())
}

/// Decide what to do with each event. The second value holds the new events to
/// store, in push order. `stored` comes from [`compare_with_stored`].
fn classify(
    events: Vec<Parsed>,
    stored: &HashMap<usize, bool>,
    types: &[EventType],
) -> (PushResponse, Vec<Event>) {
    let mut response = PushResponse::default();
    let mut new: Vec<Event> = Vec::new();
    let mut parsed = 0;
    for (id, event) in events {
        let event = match event {
            Ok(event) => event,
            Err(reason) => {
                response.rejected.push(Rejected { id, reason });
                continue;
            }
        };
        // Stored before, or earlier in this push.
        let same = stored.get(&parsed).copied().or_else(|| {
            let earlier = new.iter().find(|earlier| earlier.id == event.id)?;
            Some(*earlier == event)
        });
        parsed += 1;
        // Before the schema check: a stored event stays a duplicate, also after
        // a change of the schemas.
        match same {
            Some(true) => response.duplicates.push(id),
            Some(false) => response.rejected.push(Rejected {
                id,
                reason: RejectReason::IdConflict,
            }),
            None => match check_payload(&event, types) {
                Ok(()) => {
                    response.accepted.push(id);
                    new.push(event);
                }
                Err(reason) => response.rejected.push(Rejected { id, reason }),
            },
        }
    }
    (response, new)
}

/// Store new events with the sequence numbers after `last`. `occurred_at` is
/// kept inside the limits of ADR-0002 question Q1.
async fn insert(
    conn: &mut PgConnection,
    user_id: Uuid,
    last: i64,
    events: &[Event],
) -> Result<(), sqlx::Error> {
    let new = Columns::of(events.iter());
    sqlx::query!(
        "INSERT INTO user_events
             (user_id, id, server_seq, device_id, type, v, client_occurred_at, occurred_at, payload)
         SELECT u.id, n.id, $2 + n.ord, n.device_id, n.type, n.v, n.occurred_at,
                date_trunc('milliseconds', GREATEST(
                    LEAST(n.occurred_at::timestamptz, now() + interval '5 minutes'),
                    u.created_at - interval '1 day')),
                n.payload
         FROM users u
         CROSS JOIN UNNEST($3::uuid[], $4::uuid[], $5::text[], $6::int2[], $7::text[], $8::jsonb[])
                    WITH ORDINALITY AS n(id, device_id, type, v, occurred_at, payload, ord)
         WHERE u.id = $1",
        user_id,
        last,
        &new.ids,
        &new.device_ids,
        &new.kinds,
        &new.versions,
        &new.times,
        &new.payloads,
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
    Err(refused("sync_quota", user_id, seconds.unsigned_abs()))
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
