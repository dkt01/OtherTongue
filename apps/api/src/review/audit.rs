//! The audit events of the review commands (`docs/specs/review-portal.md`
//! sections 1.6 and 9.1).
//!
//! Each event is one log line with `target: "review_audit"` and one row of
//! `review_audit_events`. It has no user ID and no text of an answer or a
//! comment.

use sqlx::{Postgres, Transaction};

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
}

/// Record the event in the transaction of the change that it reports, then
/// commit. The log line follows the commit.
pub async fn commit_with_event(
    mut tx: Transaction<'_, Postgres>,
    event: Event<'_>,
) -> Result<(), sqlx::Error> {
    let (name, batch_number, role_id, row_count) = match event {
        Event::SetLoaded {
            batch_number,
            role_id,
            items,
        } => ("review_set_loaded", batch_number, role_id, Some(items)),
        Event::Assigned {
            batch_number,
            role_id,
        } => ("review_assigned", batch_number, role_id, None),
    };
    sqlx::query!(
        "INSERT INTO review_audit_events (event, batch_number, role_id, row_count)
         VALUES ($1, $2, $3, $4)",
        name,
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
        batch_number,
        role_id,
        row_count,
    );
    Ok(())
}
