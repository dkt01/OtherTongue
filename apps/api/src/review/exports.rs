//! The export of the answers and comments: the admin commands `review export
//! create`, `void` and `applied` (`docs/specs/review-portal.md` sections 4, 5
//! and 9.4). No HTTP route does this work.
//!
//! `create` claims every row that no export holds. It deletes nothing, and the
//! server keeps no body. No text of a reviewer goes to the log.

use std::collections::{BTreeMap, HashMap, HashSet};

use serde::Serialize;
use sha2::{Digest, Sha256};
use sqlx::{PgPool, Postgres, Transaction};
use uuid::Uuid;

use crate::review::audit::{self, Event};
use crate::review::sets::SetsError;
use crate::review::text::compare_form;

/// Why an export command changed nothing and failed. No message quotes an
/// answer or a comment.
#[derive(Debug, thiserror::Error)]
pub enum ExportError {
    /// No record has the ID: `review purge` deleted it, or the ID is wrong.
    #[error("no export has this ID. review purge deletes old export records")]
    Unknown,
    /// An applied export keeps its rows.
    #[error("this export is marked applied, so it cannot be voided")]
    Applied,
    /// A voided export has no rows to apply.
    #[error("this export is voided, so it cannot be marked applied")]
    Voided,
    /// The date is not near the time of the export or of today.
    #[error(
        "the date is out of range: use the merge date of the answers PR, from 1 day before the date of the export to 1 day after today"
    )]
    DateOutOfRange,
    /// The database failed, or a table is missing.
    #[error(transparent)]
    Database(#[from] SetsError),
}

impl From<sqlx::Error> for ExportError {
    fn from(error: sqlx::Error) -> Self {
        Self::Database(error.into())
    }
}

/// An export that `create` stored. `body` is the text to print. No `Debug`: it
/// has the answers.
pub struct Export {
    pub id: Uuid,
    pub sha256: String,
    pub answers: usize,
    pub comments: usize,
    /// The export JSON, with its final line feed.
    pub body: String,
}

/// The file of section 4.1.
#[derive(Serialize)]
struct Document {
    format: &'static str,
    version: u8,
    export_id: Uuid,
    created_at: String,
    sets: Vec<SetEntry>,
}

#[derive(Serialize)]
struct SetEntry {
    batch: String,
    batch_number: String,
    language: String,
    source: Source,
    /// The close mark of an audio set. A text set has none.
    #[serde(skip_serializing_if = "Option::is_none")]
    closed_at: Option<String>,
    answers: Vec<Entry>,
    comments: Vec<CommentEntry>,
}

#[derive(Serialize)]
struct Source {
    path: String,
    sha256: String,
    commit: String,
}

/// An answer of a text set or of an audio set.
#[derive(Serialize)]
#[serde(untagged)]
enum Entry {
    Text(AnswerEntry),
    Audio(AudioEntry),
}

/// An answer of an audio set (section 13.1). A field with no value is null.
#[derive(Serialize)]
struct AudioEntry {
    row_id: String,
    position: i32,
    reviewer: String,
    kind: String,
    verdict: Option<String>,
    correct_sounds: Option<i16>,
    natural: Option<i16>,
    wrong_sound: Option<bool>,
    fork: bool,
}

#[derive(Serialize)]
struct AnswerEntry {
    row_id: String,
    reviewer: String,
    kind: String,
    cell: String,
    fork: bool,
}

#[derive(Serialize)]
struct CommentEntry {
    row_id: String,
    reviewer: String,
    text: String,
}

/// An answer row that the claim returned.
struct AnswerRow {
    seq: i64,
    assignment_id: Uuid,
    item_id: Uuid,
    kind: String,
    choice: Option<String>,
    text: Option<String>,
    verdict: Option<String>,
    score_correct: Option<i16>,
    score_natural: Option<i16>,
    wrong_sound: Option<bool>,
    forked: bool,
}

/// A comment row that the claim returned.
struct CommentRow {
    seq: i64,
    assignment_id: Uuid,
    item_id: Uuid,
    text: String,
}

/// The canonical cell of an answer (section 5). The constraints of
/// `review_answers` give each kind its fields.
fn cell(kind: &str, choice: Option<&str>, text: Option<&str>) -> String {
    let text = text.unwrap_or_default();
    match kind {
        "choice" => {
            let choice = choice.unwrap_or_default();
            // Only the `no` choice has a text, and its cell starts in lower case.
            if text.is_empty() || compare_form(choice) != "no" {
                choice.to_owned()
            } else {
                format!("no: {text}")
            }
        }
        "other" => format!("other: {text}"),
        "not_sure" => "not sure".to_owned(),
        "skipped" => "skipped".to_owned(),
        _ => text.to_owned(),
    }
}

/// Build the sets of the file from the claimed rows. The reads here give set,
/// item and assignment fields only: the answers and comments come from the
/// claim (ADR-0016 section 9, rule 2).
async fn sets_of(
    tx: &mut Transaction<'_, Postgres>,
    answers: Vec<AnswerRow>,
    comments: Vec<CommentRow>,
) -> Result<Vec<SetEntry>, sqlx::Error> {
    let assignment_ids: Vec<Uuid> = answers
        .iter()
        .map(|row| row.assignment_id)
        .chain(comments.iter().map(|row| row.assignment_id))
        .collect::<HashSet<_>>()
        .into_iter()
        .collect();
    let item_ids: Vec<Uuid> = answers
        .iter()
        .map(|row| row.item_id)
        .chain(comments.iter().map(|row| row.item_id))
        .collect::<HashSet<_>>()
        .into_iter()
        .collect();

    // Text sets by batch number as a number, then audio sets by the number
    // after the `A`.
    let assignments = sqlx::query!(
        r#"SELECT s.id, s.role_id, r.id AS set_id, r.batch, r.batch_number, r.language_id,
             r.source_path, r.source_sha256, r.source_commit,
             CASE WHEN starts_with(r.batch_number, 'A') THEN
                 to_char(r.closed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
             END AS closed_at,
             starts_with(r.batch_number, 'A') AS "is_audio!"
         FROM review_assignments s JOIN review_sets r ON r.id = s.set_id
         WHERE s.id = ANY($1)
         ORDER BY starts_with(r.batch_number, 'A'), ltrim(r.batch_number, 'A')::integer"#,
        &assignment_ids,
    )
    .fetch_all(&mut **tx)
    .await?;
    let items: HashMap<Uuid, (i32, String)> = sqlx::query!(
        "SELECT id, position, row_id FROM review_items WHERE id = ANY($1)",
        &item_ids,
    )
    .fetch_all(&mut **tx)
    .await?
    .into_iter()
    .map(|item| (item.id, (item.position, item.row_id)))
    .collect();

    let mut sets: Vec<(Uuid, SetEntry)> = Vec::new();
    let mut audio: HashSet<Uuid> = HashSet::new();
    let mut reviewers: HashMap<Uuid, (Uuid, String)> = HashMap::new();
    for row in assignments {
        reviewers.insert(row.id, (row.set_id, row.role_id));
        if row.is_audio {
            audio.insert(row.set_id);
        }
        if sets.last().is_none_or(|(id, _)| *id != row.set_id) {
            let entry = SetEntry {
                batch: row.batch,
                batch_number: row.batch_number,
                language: row.language_id,
                source: Source {
                    path: row.source_path,
                    sha256: row.source_sha256,
                    commit: row.source_commit,
                },
                closed_at: row.closed_at,
                answers: Vec::new(),
                comments: Vec::new(),
            };
            sets.push((row.set_id, entry));
        }
    }

    // The latest answer of each pair.
    let mut latest: HashMap<(Uuid, Uuid), AnswerRow> = HashMap::new();
    for row in answers {
        let pair = (row.assignment_id, row.item_id);
        if latest.get(&pair).is_none_or(|old| old.seq < row.seq) {
            latest.insert(pair, row);
        }
    }

    // Keyed by set, position and reviewer, which is the order of the file.
    let mut answer_entries = BTreeMap::new();
    for row in latest.into_values() {
        // The foreign keys give each row its assignment and its item.
        let (Some((set_id, reviewer)), Some((position, row_id))) =
            (reviewers.get(&row.assignment_id), items.get(&row.item_id))
        else {
            return Err(sqlx::Error::RowNotFound);
        };
        let entry = if audio.contains(set_id) {
            Entry::Audio(AudioEntry {
                row_id: row_id.clone(),
                position: *position,
                reviewer: reviewer.clone(),
                kind: row.kind,
                verdict: row.verdict,
                correct_sounds: row.score_correct,
                natural: row.score_natural,
                wrong_sound: row.wrong_sound,
                fork: row.forked,
            })
        } else {
            Entry::Text(AnswerEntry {
                row_id: row_id.clone(),
                reviewer: reviewer.clone(),
                cell: cell(&row.kind, row.choice.as_deref(), row.text.as_deref()),
                kind: row.kind,
                fork: row.forked,
            })
        };
        answer_entries.insert((*set_id, *position, reviewer.clone()), entry);
    }
    let mut comment_entries = BTreeMap::new();
    for row in comments {
        let (Some((set_id, reviewer)), Some((position, row_id))) =
            (reviewers.get(&row.assignment_id), items.get(&row.item_id))
        else {
            return Err(sqlx::Error::RowNotFound);
        };
        let entry = CommentEntry {
            row_id: row_id.clone(),
            reviewer: reviewer.clone(),
            text: row.text,
        };
        comment_entries.insert((*set_id, *position, row.seq), entry);
    }

    for (set_id, set) in &mut sets {
        set.answers = take_set(&mut answer_entries, *set_id);
        set.comments = take_set(&mut comment_entries, *set_id);
    }
    Ok(sets.into_iter().map(|(_, set)| set).collect())
}

/// Remove the entries of one set, in the order of their keys.
fn take_set<K: Ord + Clone, V>(entries: &mut BTreeMap<(Uuid, i32, K), V>, set_id: Uuid) -> Vec<V> {
    let keys: Vec<_> = entries
        .keys()
        .filter(|(set, _, _)| *set == set_id)
        .cloned()
        .collect();
    keys.iter().filter_map(|key| entries.remove(key)).collect()
}

/// Claim every answer and comment that no export holds, in one transaction.
/// `None` when there is none.
pub async fn create(pool: &PgPool) -> Result<Option<Export>, ExportError> {
    let mut tx = pool.begin().await?;
    // Lock order (section 2.1, rule 9). A write of one of these reviewers is
    // done, or it waits for this export. An open audio set stays out
    // (ADR-0019 section 6, rule 1).
    let locked = sqlx::query_scalar!(
        "SELECT s.id FROM review_assignments s JOIN review_sets r ON r.id = s.set_id
         WHERE (NOT starts_with(r.batch_number, 'A') OR r.closed_at IS NOT NULL)
             AND (EXISTS (SELECT 1 FROM review_answers a
                     WHERE a.assignment_id = s.id AND a.export_id IS NULL)
                 OR EXISTS (SELECT 1 FROM review_comments c
                     WHERE c.assignment_id = s.id AND c.export_id IS NULL))
         ORDER BY s.id
         FOR UPDATE OF s",
    )
    .fetch_all(&mut *tx)
    .await?;
    let stamp = sqlx::query!(
        r#"SELECT gen_random_uuid() AS "id!",
               to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "created_at!""#
    )
    .fetch_one(&mut *tx)
    .await?;

    // Statements after the locks, so they see each row that a write committed.
    let answers = sqlx::query_as!(
        AnswerRow,
        "UPDATE review_answers SET export_id = $1
         WHERE export_id IS NULL AND assignment_id = ANY($2)
         RETURNING seq, assignment_id, item_id, kind, choice, text, verdict,
             score_correct, score_natural, wrong_sound, forked",
        stamp.id,
        &locked,
    )
    .fetch_all(&mut *tx)
    .await?;
    let comments = sqlx::query_as!(
        CommentRow,
        "UPDATE review_comments SET export_id = $1
         WHERE export_id IS NULL AND assignment_id = ANY($2)
         RETURNING seq, assignment_id, item_id, text",
        stamp.id,
        &locked,
    )
    .fetch_all(&mut *tx)
    .await?;
    // Another export can take the rows while this one waits for the locks.
    if answers.is_empty() && comments.is_empty() {
        tx.rollback().await?;
        return Ok(None);
    }

    let (mark_assignments, mark_items): (Vec<Uuid>, Vec<Uuid>) = answers
        .iter()
        .map(|row| (row.assignment_id, row.item_id))
        .collect::<HashSet<_>>()
        .into_iter()
        .unzip();
    let sets = sets_of(&mut tx, answers, comments).await?;
    let answer_count = sets.iter().map(|set| set.answers.len()).sum::<usize>();
    let comment_count = sets.iter().map(|set| set.comments.len()).sum::<usize>();
    let document = Document {
        format: "othertongue-review-export",
        version: 1,
        export_id: stamp.id,
        created_at: stamp.created_at,
        sets,
    };
    let mut body = serde_json::to_string_pretty(&document).map_err(encode_error)?;
    body.push('\n');
    let sha256 = data_encoding::HEXLOWER.encode(&Sha256::digest(body.as_bytes()));

    sqlx::query!(
        "INSERT INTO review_exported_marks (assignment_id, item_id, export_id)
         SELECT pair.assignment_id, pair.item_id, $3
         FROM unnest($1::uuid[], $2::uuid[]) AS pair (assignment_id, item_id)",
        &mark_assignments,
        &mark_items,
        stamp.id,
    )
    .execute(&mut *tx)
    .await?;
    let stored_answers = count(answer_count);
    let stored_comments = count(comment_count);
    sqlx::query!(
        "INSERT INTO review_exports
             (id, sha256, answer_count, comment_count, created_at, state)
         VALUES ($1, $2, $3, $4, now(), 'created')",
        stamp.id,
        sha256,
        stored_answers,
        stored_comments,
    )
    .execute(&mut *tx)
    .await?;
    let event = Event::ExportCreated {
        export_id: stamp.id,
        rows: stored_answers.saturating_add(stored_comments),
    };
    audit::commit_with_event(tx, event).await?;
    Ok(Some(Export {
        id: stamp.id,
        sha256,
        answers: answer_count,
        comments: comment_count,
        body,
    }))
}

/// A count as the database stores it.
fn count(rows: usize) -> i32 {
    i32::try_from(rows).unwrap_or(i32::MAX)
}

/// Strings, numbers and booleans always become JSON, so this does not occur.
fn encode_error(error: serde_json::Error) -> sqlx::Error {
    sqlx::Error::Encode(Box::new(error))
}

/// The state of an export record, with its row locked if `lock` is true.
async fn state(
    tx: &mut Transaction<'_, Postgres>,
    id: Uuid,
    lock: bool,
) -> Result<String, ExportError> {
    let state = if lock {
        sqlx::query_scalar!(
            "SELECT state FROM review_exports WHERE id = $1 FOR UPDATE",
            id
        )
        .fetch_optional(&mut **tx)
        .await?
    } else {
        sqlx::query_scalar!("SELECT state FROM review_exports WHERE id = $1", id)
            .fetch_optional(&mut **tx)
            .await?
    };
    state.ok_or(ExportError::Unknown)
}

/// Release the rows of an export, so that the next export takes them again.
/// Returns the number of rows, or `None` when the export is voided already.
pub async fn void(pool: &PgPool, id: Uuid) -> Result<Option<u64>, ExportError> {
    let mut tx = pool.begin().await?;
    match state(&mut tx, id, false).await?.as_str() {
        "applied" => return Err(ExportError::Applied),
        "voided" => return Ok(None),
        _ => {}
    }
    // Lock order (section 2.1, rule 9): the assignments, then the record.
    sqlx::query!(
        "SELECT id FROM review_assignments
         WHERE id IN (SELECT assignment_id FROM review_answers WHERE export_id = $1
             UNION SELECT assignment_id FROM review_comments WHERE export_id = $1)
         ORDER BY id
         FOR UPDATE",
        id,
    )
    .fetch_all(&mut *tx)
    .await?;
    // Another command can change the record while this one waits.
    match state(&mut tx, id, true).await?.as_str() {
        "applied" => return Err(ExportError::Applied),
        "voided" => return Ok(None),
        _ => {}
    }

    let answers = sqlx::query!(
        "UPDATE review_answers SET export_id = NULL WHERE export_id = $1",
        id,
    )
    .execute(&mut *tx)
    .await?
    .rows_affected();
    let comments = sqlx::query!(
        "UPDATE review_comments SET export_id = NULL WHERE export_id = $1",
        id,
    )
    .execute(&mut *tx)
    .await?
    .rows_affected();
    sqlx::query!("DELETE FROM review_exported_marks WHERE export_id = $1", id)
        .execute(&mut *tx)
        .await?;
    sqlx::query!(
        "UPDATE review_exports SET state = 'voided', voided_at = now() WHERE id = $1",
        id,
    )
    .execute(&mut *tx)
    .await?;
    let freed = answers + comments;
    let event = Event::ExportVoided {
        export_id: id,
        rows: i32::try_from(freed).unwrap_or(i32::MAX),
    };
    audit::commit_with_event(tx, event).await?;
    Ok(Some(freed))
}

/// What `applied` changed.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Applied {
    /// The export is applied now.
    Marked,
    /// The export had this date. No event is recorded.
    Unchanged,
    /// The export had the date `old`.
    Redated { old: String },
}

/// Record the merge date of the answers of an export. `date` is a valid
/// `YYYY-MM-DD` date.
pub async fn applied(pool: &PgPool, id: Uuid, date: &str) -> Result<Applied, ExportError> {
    let mut tx = pool.begin().await?;
    // This writes the record only, so it takes no assignment lock.
    let record = sqlx::query!(
        r#"SELECT state, to_char(applied_on, 'YYYY-MM-DD') AS applied_on,
               ($2::text)::date BETWEEN (created_at AT TIME ZONE 'UTC')::date - 1
                   AND (now() AT TIME ZONE 'UTC')::date + 1 AS "in_range!"
           FROM review_exports WHERE id = $1 FOR UPDATE"#,
        id,
        date,
    )
    .fetch_optional(&mut *tx)
    .await?
    .ok_or(ExportError::Unknown)?;
    if record.state == "voided" {
        return Err(ExportError::Voided);
    }
    if !record.in_range {
        return Err(ExportError::DateOutOfRange);
    }
    let change = match record.applied_on {
        Some(old) if old == date => return Ok(Applied::Unchanged),
        Some(old) => Applied::Redated { old },
        None => Applied::Marked,
    };
    sqlx::query!(
        "UPDATE review_exports SET state = 'applied', applied_on = ($2::text)::date WHERE id = $1",
        id,
        date,
    )
    .execute(&mut *tx)
    .await?;
    audit::commit_with_event(tx, Event::ExportApplied { export_id: id }).await?;
    Ok(change)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_kind_has_its_canonical_cell() {
        for (kind, choice, text, expected) in [
            ("choice", Some("yes"), None, "yes"),
            ("choice", Some("No"), None, "No"),
            ("choice", Some("బావ"), None, "బావ"),
            (
                "choice",
                Some("No"),
                Some("we type tatayya only"),
                "no: we type tatayya only",
            ),
            ("other", None, Some("taatayya"), "other: taatayya"),
            ("text", None, Some("చెల్లి"), "చెల్లి"),
            ("not_sure", None, None, "not sure"),
            ("skipped", None, None, "skipped"),
        ] {
            assert_eq!(cell(kind, choice, text), expected, "{kind}");
        }
    }
}
