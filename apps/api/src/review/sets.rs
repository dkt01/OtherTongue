//! Review sets and their assignments: the admin commands `review load`,
//! `review assign` and `review set close` (`docs/specs/review-portal.md`
//! sections 1.3 and 9.3). No HTTP route does this work.

use std::collections::HashMap;
use std::collections::hash_map::Entry;
use std::path::{Path, PathBuf};

use sqlx::{PgPool, Postgres, Transaction};
use uuid::Uuid;

use crate::auth::role::Role;
use crate::auth::users;
use crate::db::is_missing_table;
use crate::review::audit::{self, Event};
use crate::review::clips::{self, ClipError};
use crate::review::file::{AudioSet, ReviewSet};
use crate::review::reviewers::RoleId;

/// The key of the lock that runs two `review load` commands one after the
/// other.
const LOAD_LOCK: i64 = 0x6f74_7265_766c_6f61;

/// What a command changed.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SetChange {
    /// The command stored its rows and one event.
    Stored,
    /// The database already was as the command asks. No event is recorded.
    Unchanged,
}

/// Why a command changed nothing and failed. No message names an account.
#[derive(Debug, thiserror::Error)]
pub enum SetsError {
    /// The batch is loaded from other bytes (rule P6).
    #[error(
        "this batch file is loaded already, from a set file with other content. Nothing changed: the loaded set stays. To ask a new question, put it in a new batch file"
    )]
    OtherSet,
    /// Another batch file has this batch number.
    #[error("another loaded set has the batch number {0}")]
    BatchNumberTaken(String),
    /// Nobody can answer for the role ID.
    #[error("no account with the reviewer role has the role ID {0}. Run \"reviewer grant\" first")]
    NoReviewer(String),
    /// No set has the batch number.
    #[error("no loaded set has this batch number")]
    UnknownBatch,
    /// A closed set takes no new reviewer.
    #[error("the set of this batch number is closed, so it takes no more reviewers")]
    Closed,
    /// An audio set keeps the one assignment of its load (ADR-0019 section 2).
    #[error("an audio set has exactly one reviewer, so it takes no more")]
    AudioAssign,
    /// The setting is not there, so no clip can be checked.
    #[error(
        "OT_AUDIO_DIR is not set. Set it for the API to the mounted clip folder, then run this command again"
    )]
    NoAudioDir,
    /// A clip of an audio set cannot play (ADR-0019 section 3, rule 2).
    #[error(
        "the clip of row {row_id} is not usable: {problem}. Nothing changed. Run the audio mirror, then load again"
    )]
    Clip { row_id: String, problem: ClipError },
    /// The task that reads the clips stopped.
    #[error("cannot check the clips")]
    ClipTask,
    /// The migrations have not run on this database.
    #[error(
        "the database has no table for review sets. Start the API once, so that it applies the migrations. Then run this command again."
    )]
    NoTable,
    /// The database failed. The text does not quote the values of a row.
    #[error("the database failed: {0}")]
    Database(#[source] sqlx::Error),
}

impl From<sqlx::Error> for SetsError {
    fn from(error: sqlx::Error) -> Self {
        if is_missing_table(&error) {
            Self::NoTable
        } else {
            Self::Database(error)
        }
    }
}

/// The account that has the role ID and the `reviewer` role. Its row stays
/// locked, so a revoke runs before or after this transaction.
async fn lock_reviewer(
    tx: &mut Transaction<'_, Postgres>,
    role_id: &RoleId,
) -> Result<Uuid, SetsError> {
    let none = || SetsError::NoReviewer(role_id.as_str().to_owned());
    let user_id = sqlx::query_scalar!(
        "SELECT user_id FROM reviewer_profiles WHERE role_id = $1",
        role_id.as_str(),
    )
    .fetch_optional(&mut **tx)
    .await?
    .flatten()
    .ok_or_else(none)?;
    users::lock(tx, user_id).await?;
    let has_role = sqlx::query_scalar!(
        r#"SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id = $1 AND role = $2) AS "exists!""#,
        user_id,
        Role::Reviewer.name(),
    )
    .fetch_one(&mut **tx)
    .await?;
    if has_role { Ok(user_id) } else { Err(none()) }
}

/// Add the assignment of the role ID, unless the set has it.
async fn add_assignment(
    tx: &mut Transaction<'_, Postgres>,
    set_id: Uuid,
    user_id: Uuid,
    role_id: &RoleId,
) -> Result<SetChange, sqlx::Error> {
    let added = sqlx::query!(
        "INSERT INTO review_assignments (set_id, user_id, role_id) VALUES ($1, $2, $3)
         ON CONFLICT (set_id, role_id) DO NOTHING",
        set_id,
        user_id,
        role_id.as_str(),
    )
    .execute(&mut **tx)
    .await?;
    Ok(if added.rows_affected() == 1 {
        SetChange::Stored
    } else {
        SetChange::Unchanged
    })
}

/// Start the transaction of a load, under the lock of the load commands.
/// `None` when the batch is loaded from the same bytes. Another set of the
/// batch, or of the batch number, is refused.
async fn begin_load(
    pool: &PgPool,
    batch: &str,
    batch_number: &str,
    set_sha256: &str,
) -> Result<Option<Transaction<'static, Postgres>>, SetsError> {
    let mut tx = pool.begin().await?;
    sqlx::query!("SELECT pg_advisory_xact_lock($1)", LOAD_LOCK)
        .execute(&mut *tx)
        .await?;

    let loaded = sqlx::query_scalar!("SELECT set_sha256 FROM review_sets WHERE batch = $1", batch,)
        .fetch_optional(&mut *tx)
        .await?;
    if let Some(loaded) = loaded {
        return if loaded == set_sha256 {
            Ok(None)
        } else {
            Err(SetsError::OtherSet)
        };
    }
    let taken = sqlx::query_scalar!(
        r#"SELECT EXISTS (SELECT 1 FROM review_sets WHERE batch_number = $1) AS "exists!""#,
        batch_number,
    )
    .fetch_one(&mut *tx)
    .await?;
    if taken {
        return Err(SetsError::BatchNumberTaken(batch_number.to_owned()));
    }
    Ok(Some(tx))
}

/// Check that each clip of the set is in `dir` and has its SHA-256.
async fn check_clip_files(set: &AudioSet, dir: PathBuf) -> Result<(), SetsError> {
    let files: Vec<(String, String, String)> = set
        .clips
        .iter()
        .map(|clip| {
            (
                clip.row_id.clone(),
                clip.rendition_sha256.clone(),
                clip.extension.clone(),
            )
        })
        .collect();
    tokio::task::spawn_blocking(move || {
        for (row_id, sha256, extension) in files {
            if let Err(problem) = clips::read(&dir, &sha256, &extension) {
                return Err(SetsError::Clip { row_id, problem });
            }
        }
        Ok(())
    })
    .await
    .map_err(|_| SetsError::ClipTask)?
}

/// Store an audio set, its items and clips and the one assignment, in one
/// transaction with the audit event. Each item and each group gets a random ID.
/// The load refuses a set with a clip that `dir` does not have or has with
/// other bytes. `set_sha256` is as for [`load`].
pub async fn load_audio(
    pool: &PgPool,
    set: &AudioSet,
    set_sha256: &str,
    dir: Option<&Path>,
) -> Result<SetChange, SetsError> {
    let Some(mut tx) = begin_load(pool, &set.batch, &set.batch_number, set_sha256).await? else {
        return Ok(SetChange::Unchanged);
    };
    let dir = dir.ok_or(SetsError::NoAudioDir)?;
    // Inside the transaction on purpose: the load lock is held, so no other
    // load of this batch runs between the check and the insert.
    check_clip_files(set, dir.to_owned()).await?;
    let user_id = lock_reviewer(&mut tx, &set.reviewer).await?;

    // The portal writes the title and the intro, so no prose of the batch file
    // reaches the reviewer (ADR-0019 section 2, rule 5).
    let title = format!("Audio clips, batch {}", set.batch_number);
    let set_id = sqlx::query_scalar!(
        "INSERT INTO review_sets (language_id, batch, batch_number, reviewer_role_id, title,
             intro, source_path, source_sha256, source_commit, set_sha256,
             bar_correct, bar_natural)
         VALUES ($1, $2, $3, $4, $5, '[]', $6, $7, $8, $9, $10, $11)
         RETURNING id",
        set.language,
        set.batch,
        set.batch_number,
        set.reviewer.as_str(),
        title,
        set.source_path,
        set.source_sha256,
        set.source_commit,
        set_sha256,
        set.bar_correct,
        set.bar_natural,
    )
    .fetch_one(&mut *tx)
    .await?;
    let mut groups: HashMap<u32, Uuid> = HashMap::new();
    // At most 999 rows, so one statement for each is enough.
    for clip in &set.clips {
        let item_id = sqlx::query_scalar!(
            "INSERT INTO review_items (set_id, language_id, row_id, group_id, position,
                 category, heading, instructions, question, choices)
             VALUES ($1, $2, $3, '', $4, 'audio', '', '[]', '[]', '{}')
             RETURNING id",
            set_id,
            set.language,
            clip.row_id,
            clip.position,
        )
        .fetch_one(&mut *tx)
        .await?;
        let group_id = match clip.group {
            Some(group) => Some(match groups.entry(group) {
                Entry::Occupied(entry) => *entry.get(),
                Entry::Vacant(entry) => *entry.insert(
                    sqlx::query_scalar!(r#"SELECT gen_random_uuid() AS "id!""#)
                        .fetch_one(&mut *tx)
                        .await?,
                ),
            }),
            None => None,
        };
        sqlx::query!(
            "INSERT INTO review_clips
                 (item_id, language_id, rendition_sha256, extension, script, group_id)
             VALUES ($1, $2, $3, $4, $5, $6)",
            item_id,
            set.language,
            clip.rendition_sha256,
            clip.extension,
            clip.text,
            group_id,
        )
        .execute(&mut *tx)
        .await?;
    }
    add_assignment(&mut tx, set_id, user_id, &set.reviewer).await?;
    let event = Event::SetLoaded {
        batch_number: &set.batch_number,
        role_id: set.reviewer.as_str(),
        // A set has at most 999 clips.
        items: i32::try_from(set.clips.len()).unwrap_or(i32::MAX),
    };
    audit::commit_with_event(tx, event).await?;
    Ok(SetChange::Stored)
}

/// Store a set, its items and one assignment for the reviewer of the batch, in
/// one transaction with the audit event. `set_sha256` is of the bytes that
/// `set` came from: the same value again changes nothing.
pub async fn load(
    pool: &PgPool,
    set: &ReviewSet,
    set_sha256: &str,
) -> Result<SetChange, SetsError> {
    let Some(mut tx) = begin_load(pool, &set.batch, &set.batch_number, set_sha256).await? else {
        return Ok(SetChange::Unchanged);
    };
    let user_id = lock_reviewer(&mut tx, &set.reviewer).await?;

    let set_id = sqlx::query_scalar!(
        "INSERT INTO review_sets (language_id, batch, batch_number, reviewer_role_id, title,
             intro, source_path, source_sha256, source_commit, set_sha256)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id",
        set.language,
        set.batch,
        set.batch_number,
        set.reviewer.as_str(),
        set.title,
        set.intro,
        set.source_path,
        set.source_sha256,
        set.source_commit,
        set_sha256,
    )
    .fetch_one(&mut *tx)
    .await?;
    // At most 500 rows, so one statement for each is enough.
    for item in &set.items {
        sqlx::query!(
            "INSERT INTO review_items (set_id, language_id, row_id, group_id, position,
                 category, heading, instructions, question, choices, reason, context)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)",
            set_id,
            set.language,
            item.row_id,
            item.group,
            item.position,
            item.category,
            item.heading,
            item.instructions,
            item.question,
            &item.choices,
            item.reason,
            item.context,
        )
        .execute(&mut *tx)
        .await?;
    }
    add_assignment(&mut tx, set_id, user_id, &set.reviewer).await?;
    let event = Event::SetLoaded {
        batch_number: &set.batch_number,
        role_id: set.reviewer.as_str(),
        // A set has at most 500 items.
        items: i32::try_from(set.items.len()).unwrap_or(i32::MAX),
    };
    audit::commit_with_event(tx, event).await?;
    Ok(SetChange::Stored)
}

/// Give the set of `batch_number` to the reviewer of `role_id` too. Each
/// assignment has its own answers. If the set has the assignment, nothing
/// changes, also when the set is closed. A closed set refuses a new one. The
/// set row stays locked, so a close runs before or after this transaction.
pub async fn assign(
    pool: &PgPool,
    batch_number: &str,
    role_id: &RoleId,
) -> Result<SetChange, SetsError> {
    let mut tx = pool.begin().await?;
    let set = sqlx::query!(
        "SELECT id, closed_at IS NOT NULL AS \"closed!\" FROM review_sets
         WHERE batch_number = $1 FOR UPDATE",
        batch_number,
    )
    .fetch_optional(&mut *tx)
    .await?
    .ok_or(SetsError::UnknownBatch)?;
    // A statement of its own, so that it sees what the last holder of the lock
    // committed.
    let assigned = sqlx::query_scalar!(
        r#"SELECT EXISTS (SELECT 1 FROM review_assignments WHERE set_id = $1 AND role_id = $2)
               AS "exists!""#,
        set.id,
        role_id.as_str(),
    )
    .fetch_one(&mut *tx)
    .await?;
    let audio = batch_number.starts_with('A');
    if assigned || set.closed || audio {
        // Release the row lock now, not when the pool takes the connection back.
        tx.rollback().await?;
        return if assigned {
            Ok(SetChange::Unchanged)
        } else if audio {
            Err(SetsError::AudioAssign)
        } else {
            Err(SetsError::Closed)
        };
    }
    let user_id = lock_reviewer(&mut tx, role_id).await?;
    add_assignment(&mut tx, set.id, user_id, role_id).await?;
    let event = Event::Assigned {
        batch_number,
        role_id: role_id.as_str(),
    };
    audit::commit_with_event(tx, event).await?;
    Ok(SetChange::Stored)
}

/// Close the set of `batch_number`: its reviewers can save no more answers and
/// comments. A closed set does not change.
///
/// The assignment rows are locked before the set row (section 2.1, rule 9), so
/// a write of a reviewer is done before the close, or it waits and then sees it.
/// `review assign` locks the set row only. If it adds a reviewer while this
/// command takes its locks, the command releases them all and starts again.
pub async fn close(pool: &PgPool, batch_number: &str) -> Result<SetChange, SetsError> {
    loop {
        let mut tx = pool.begin().await?;
        let locked = sqlx::query_scalar!(
            "SELECT s.id FROM review_assignments s JOIN review_sets r ON r.id = s.set_id
             WHERE r.batch_number = $1
             ORDER BY s.id
             FOR UPDATE OF s",
            batch_number,
        )
        .fetch_all(&mut *tx)
        .await?;
        let set_id = sqlx::query_scalar!(
            "SELECT id FROM review_sets WHERE batch_number = $1 FOR UPDATE",
            batch_number,
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or(SetsError::UnknownBatch)?;
        // With the set row locked, no assignment can come.
        let missed = sqlx::query_scalar!(
            r#"SELECT EXISTS (SELECT 1 FROM review_assignments
                   WHERE set_id = $1 AND id <> ALL($2)) AS "exists!""#,
            set_id,
            &locked,
        )
        .fetch_one(&mut *tx)
        .await?;
        if missed {
            tx.rollback().await?;
            continue;
        }
        let closed = sqlx::query!(
            "UPDATE review_sets SET closed_at = now() WHERE id = $1 AND closed_at IS NULL",
            set_id,
        )
        .execute(&mut *tx)
        .await?;
        if closed.rows_affected() == 0 {
            tx.rollback().await?;
            return Ok(SetChange::Unchanged);
        }
        audit::commit_with_event(tx, Event::SetClosed { batch_number }).await?;
        return Ok(SetChange::Stored);
    }
}
