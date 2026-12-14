//! The retention rules R1 to R6: the admin command `review purge`
//! (`docs/specs/review-portal.md` sections 9.5 and 10). The admin starts each
//! run. It keeps the exported marks, the sets, the items and the assignments.

use sqlx::{PgPool, Postgres, Transaction};
use uuid::Uuid;

use crate::review::audit::{self, Event};
use crate::review::sets::SetsError;

/// The deleted rows of each rule, or the rows that a dry run would delete.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Purged {
    /// R1: rows of applied exports.
    pub applied: u64,
    /// R2: rows of exports that are not applied.
    pub created: u64,
    /// R1 and R2: the export records.
    pub records: u64,
    /// R3: records of voided exports.
    pub voided: u64,
    /// R4: unexported rows of closed sets.
    pub closed: u64,
    /// R5: replaced answers of open sets.
    pub replaced: u64,
    /// R6: audit events.
    pub events: u64,
}

impl Purged {
    /// All deleted rows.
    pub fn total(&self) -> u64 {
        self.applied
            + self.created
            + self.records
            + self.voided
            + self.closed
            + self.replaced
            + self.events
    }
}

impl std::fmt::Display for Purged {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        writeln!(f, "R1 rows of applied exports: {}", self.applied)?;
        writeln!(f, "R2 rows of exports not applied: {}", self.created)?;
        writeln!(f, "R1, R2 export records: {}", self.records)?;
        writeln!(f, "R3 voided export records: {}", self.voided)?;
        writeln!(f, "R4 unexported rows of closed sets: {}", self.closed)?;
        writeln!(f, "R5 replaced answers of open sets: {}", self.replaced)?;
        write!(f, "R6 audit events: {}", self.events)
    }
}

/// Delete the rows of the exports of `ids`, and return their number.
async fn delete_rows(tx: &mut Transaction<'_, Postgres>, ids: &[Uuid]) -> Result<u64, sqlx::Error> {
    let answers = sqlx::query!("DELETE FROM review_answers WHERE export_id = ANY($1)", ids)
        .execute(&mut **tx)
        .await?;
    let comments = sqlx::query!("DELETE FROM review_comments WHERE export_id = ANY($1)", ids)
        .execute(&mut **tx)
        .await?;
    Ok(answers.rows_affected() + comments.rows_affected())
}

/// Run the rules in one transaction. A dry run rolls back.
pub async fn purge(pool: &PgPool, dry_run: bool) -> Result<Purged, SetsError> {
    let mut purged = Purged::default();
    let mut tx = pool.begin().await?;
    // Lock order (section 2.1, rule 9): all assignments, then the export
    // records.
    sqlx::query!("SELECT id FROM review_assignments ORDER BY id FOR UPDATE")
        .fetch_all(&mut *tx)
        .await?;

    let due = sqlx::query!(
        r#"SELECT id, state = 'applied' AS "applied!" FROM review_exports
           WHERE (state = 'applied' AND applied_on + 90 <= (now() AT TIME ZONE 'UTC')::date)
              OR (state = 'created' AND created_at + interval '90 days' <= now())
           ORDER BY id
           FOR UPDATE"#
    )
    .fetch_all(&mut *tx)
    .await?;
    let (applied, created): (Vec<_>, Vec<_>) = due.iter().partition(|export| export.applied);
    let applied: Vec<Uuid> = applied.iter().map(|export| export.id).collect();
    let created: Vec<Uuid> = created.iter().map(|export| export.id).collect();
    let due: Vec<Uuid> = due.iter().map(|export| export.id).collect();
    purged.applied = delete_rows(&mut tx, &applied).await?;
    purged.created = delete_rows(&mut tx, &created).await?;
    purged.records = sqlx::query!("DELETE FROM review_exports WHERE id = ANY($1)", &due)
        .execute(&mut *tx)
        .await?
        .rows_affected();

    purged.voided = sqlx::query!("DELETE FROM review_exports WHERE state = 'voided'")
        .execute(&mut *tx)
        .await?
        .rows_affected();

    let answers = sqlx::query!(
        "DELETE FROM review_answers a USING review_assignments s, review_sets t
         WHERE a.assignment_id = s.id AND s.set_id = t.id
           AND a.export_id IS NULL AND t.closed_at + interval '90 days' <= now()"
    )
    .execute(&mut *tx)
    .await?;
    let comments = sqlx::query!(
        "DELETE FROM review_comments c USING review_assignments s, review_sets t
         WHERE c.assignment_id = s.id AND s.set_id = t.id
           AND c.export_id IS NULL AND t.closed_at + interval '90 days' <= now()"
    )
    .execute(&mut *tx)
    .await?;
    purged.closed = answers.rows_affected() + comments.rows_affected();

    purged.replaced = sqlx::query!(
        "DELETE FROM review_answers a
         USING (
             SELECT seq, lead(created_at)
                 OVER (PARTITION BY assignment_id, item_id ORDER BY seq) AS replaced_at
             FROM review_answers
         ) n, review_assignments s, review_sets t
         WHERE a.seq = n.seq AND a.assignment_id = s.id AND s.set_id = t.id
           AND a.export_id IS NULL AND t.closed_at IS NULL
           AND n.replaced_at + interval '90 days' <= now()"
    )
    .execute(&mut *tx)
    .await?
    .rows_affected();

    purged.events = sqlx::query!(
        "DELETE FROM review_audit_events WHERE created_at + interval '90 days' <= now()"
    )
    .execute(&mut *tx)
    .await?
    .rows_affected();

    // A run that deletes nothing writes no event (section 9.1, rule 5).
    if dry_run || purged.total() == 0 {
        tx.rollback().await?;
    } else {
        let rows = i32::try_from(purged.total()).unwrap_or(i32::MAX);
        audit::commit_with_event(tx, Event::Purged { rows }).await?;
    }
    Ok(purged)
}
