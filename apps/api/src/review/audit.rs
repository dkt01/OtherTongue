//! The audit events of the review commands (`docs/specs/review-portal.md`
//! sections 1.6 and 9.1).
//!
//! Each event is one log line with `target: "review_audit"` and one row of
//! `review_audit_events`. It has no user ID and no text of an answer or a
//! comment.

use sqlx::{Postgres, Transaction};
use uuid::Uuid;

/// What a command did.
#[derive(Debug, Clone, Copy)]
pub enum Event<'a> {
    /// `review load` stored a set and its first assignment.
    SetLoaded {
        batch_number: &'a str,
        role_id: &'a str,
        items: i32,
    },
    /// `review assign` added an assignment.
    Assigned {
        batch_number: &'a str,
        role_id: &'a str,
    },
    /// `review set close` closed a set.
    SetClosed { batch_number: &'a str },
    /// `review export create` claimed `rows` answer and comment entries.
    ExportCreated { export_id: Uuid, rows: i32 },
    /// `review export void` freed `rows` rows.
    ExportVoided { export_id: Uuid, rows: i32 },
    /// `review export applied` recorded a merge date.
    ExportApplied { export_id: Uuid },
    /// `review purge` deleted `rows` rows.
    Purged { rows: i32 },
}

/// The columns of one event.
#[derive(Default)]
struct Record<'a> {
    name: &'static str,
    export_id: Option<Uuid>,
    batch_number: Option<&'a str>,
    role_id: Option<&'a str>,
    row_count: Option<i32>,
}

impl<'a> From<Event<'a>> for Record<'a> {
    fn from(event: Event<'a>) -> Self {
        match event {
            Event::SetLoaded {
                batch_number,
                role_id,
                items,
            } => Record {
                name: "review_set_loaded",
                batch_number: Some(batch_number),
                role_id: Some(role_id),
                row_count: Some(items),
                ..Record::default()
            },
            Event::Assigned {
                batch_number,
                role_id,
            } => Record {
                name: "review_assigned",
                batch_number: Some(batch_number),
                role_id: Some(role_id),
                ..Record::default()
            },
            Event::SetClosed { batch_number } => Record {
                name: "review_set_closed",
                batch_number: Some(batch_number),
                ..Record::default()
            },
            Event::ExportCreated { export_id, rows } => Record {
                name: "review_export_created",
                export_id: Some(export_id),
                row_count: Some(rows),
                ..Record::default()
            },
            Event::ExportVoided { export_id, rows } => Record {
                name: "review_export_voided",
                export_id: Some(export_id),
                row_count: Some(rows),
                ..Record::default()
            },
            Event::ExportApplied { export_id } => Record {
                name: "review_export_applied",
                export_id: Some(export_id),
                ..Record::default()
            },
            Event::Purged { rows } => Record {
                name: "review_purged",
                row_count: Some(rows),
                ..Record::default()
            },
        }
    }
}

/// Record the event in the transaction of the change that it reports, then
/// commit. The log line follows the commit.
pub async fn commit_with_event(
    mut tx: Transaction<'_, Postgres>,
    event: Event<'_>,
) -> Result<(), sqlx::Error> {
    let Record {
        name,
        export_id,
        batch_number,
        role_id,
        row_count,
    } = event.into();
    sqlx::query!(
        "INSERT INTO review_audit_events (event, export_id, batch_number, role_id, row_count)
         VALUES ($1, $2, $3, $4, $5)",
        name,
        export_id,
        batch_number,
        role_id,
        row_count,
    )
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;
    tracing::info!(
        target: "review_audit",
        event = name,
        export_id = export_id.map(tracing::field::display),
        batch_number,
        role_id,
        row_count,
    );
    Ok(())
}
