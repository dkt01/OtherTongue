//! What a reviewer writes: her answers and her comments
//! (`docs/specs/review-portal.md` sections 2.5 and 2.8).
//!
//! Both writes first lock the assignment row (section 2.1, rule 9), so an export
//! or a close cannot come between a check and the insert. Both are idempotent:
//! the client makes the key, and a repeat stores nothing.
//!
//! No text of a reviewer goes to the log.

use serde::Deserialize;
use sqlx::{PgPool, Postgres, Transaction};
use utoipa::ToSchema;
use uuid::Uuid;

use crate::error::ApiError;
use crate::review::queue::AnswerKind;
use crate::review::terms::{self, REVIEWER_TERMS_VERSION};
use crate::review::text::{self, compare_form};

/// The most comments of one item of one assignment (section 2.8).
const COMMENT_LIMIT: i64 = 20;

/// An answer whose fields fit its kind. No `Debug`: it has a text.
pub(crate) struct Answer {
    pub assignment_id: Uuid,
    pub item_id: Uuid,
    pub kind: AnswerKind,
    pub choice: Option<String>,
    pub text: Option<String>,
    pub replaces: Option<Uuid>,
    /// The four fields of an audio answer. All are `None` for another kind.
    pub verdict: Option<AudioVerdict>,
    pub correct_sounds: Option<i16>,
    pub natural: Option<i16>,
    pub wrong_sound: Option<bool>,
}

/// A comment. No `Debug`: it has a text.
pub(crate) struct Comment {
    pub assignment_id: Uuid,
    pub item_id: Uuid,
    pub text: String,
}

/// What a write did.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Stored {
    /// It stored a new row.
    New,
    /// The row was there already. `latest` is true when no newer row of its
    /// item is there.
    Before { latest: bool },
}

/// The verdict of an audio answer.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub(crate) enum AudioVerdict {
    Approve,
    NotApprove,
}

impl AudioVerdict {
    /// The value that the database stores, as in JSON.
    fn as_str(self) -> &'static str {
        match self {
            Self::Approve => "approve",
            Self::NotApprove => "not_approve",
        }
    }
}

/// The item of a write, read under the lock of its assignment.
struct Item {
    language_id: String,
    choices: Vec<String>,
    closed: bool,
    /// The item is a clip of an audio set.
    audio: bool,
}

/// Step 1: the user accepted the current terms.
async fn require_terms(pool: &PgPool, user_id: Uuid) -> Result<(), ApiError> {
    if terms::accepted(pool, user_id, REVIEWER_TERMS_VERSION).await? {
        Ok(())
    } else {
        Err(ApiError::TermsRequired)
    }
}

/// Step 2: the form of a text that the server stores.
fn clean(text: &str) -> Result<String, ApiError> {
    text::clean(text).ok_or(ApiError::InvalidText)
}

/// Step 3: lock the assignment of the user, then read the item of its set. An
/// assignment of another user and an item of another set are `not_found`.
async fn lock_item(
    tx: &mut Transaction<'_, Postgres>,
    user_id: Uuid,
    assignment_id: Uuid,
    item_id: Uuid,
) -> Result<Item, ApiError> {
    let set_id = sqlx::query_scalar!(
        "SELECT set_id FROM review_assignments WHERE id = $1 AND user_id = $2 FOR UPDATE",
        assignment_id,
        user_id,
    )
    .fetch_optional(&mut **tx)
    .await?
    .ok_or(ApiError::NotFound)?;
    // A statement after the lock, so it sees a close that the lock waited for.
    sqlx::query_as!(
        Item,
        r#"SELECT i.language_id, i.choices, r.closed_at IS NOT NULL AS "closed!",
                  i.category = 'audio' AS "audio!"
           FROM review_items i
           JOIN review_sets r ON r.id = i.set_id
           WHERE i.id = $1 AND i.set_id = $2"#,
        item_id,
        set_id,
    )
    .fetch_optional(&mut **tx)
    .await?
    .ok_or(ApiError::NotFound)
}

/// An export took the item of the assignment.
async fn is_exported(
    tx: &mut Transaction<'_, Postgres>,
    assignment_id: Uuid,
    item_id: Uuid,
) -> Result<bool, ApiError> {
    let exported = sqlx::query_scalar!(
        r#"SELECT EXISTS (SELECT 1 FROM review_exported_marks
               WHERE assignment_id = $1 AND item_id = $2) AS "exported!""#,
        assignment_id,
        item_id,
    )
    .fetch_one(&mut **tx)
    .await?;
    Ok(exported)
}

/// Step 7: the answer fits the item. An audio item takes `audio`, `not_sure`
/// and `skipped`. A text item never takes `audio`.
fn check_choice(answer: &Answer, item: &Item) -> Result<(), ApiError> {
    let choices = &item.choices;
    let fits = match answer.kind {
        AnswerKind::NotSure | AnswerKind::Skipped => true,
        AnswerKind::Audio => item.audio,
        _ if item.audio => false,
        AnswerKind::Choice => answer.choice.as_ref().is_some_and(|choice| {
            // Only the `no` choice takes a text (section 5).
            choices.contains(choice) && (answer.text.is_none() || compare_form(choice) == "no")
        }),
        AnswerKind::Other => !choices.is_empty(),
        AnswerKind::Text => choices.is_empty(),
    };
    fits.then_some(()).ok_or(ApiError::InvalidChoice)
}

/// Save an answer of the user with the key `client_answer_id`.
pub(crate) async fn answer(
    pool: &PgPool,
    user_id: Uuid,
    client_answer_id: Uuid,
    mut answer: Answer,
) -> Result<Stored, ApiError> {
    require_terms(pool, user_id).await?;
    answer.choice = answer.choice.as_deref().map(clean).transpose()?;
    answer.text = answer.text.as_deref().map(clean).transpose()?;
    let (assignment_id, item_id) = (answer.assignment_id, answer.item_id);
    let kind = answer.kind.as_str();
    let verdict = answer.verdict.map(AudioVerdict::as_str);

    let mut tx = pool.begin().await?;
    let item = lock_item(&mut tx, user_id, assignment_id, item_id).await?;

    // The replay comes before the checks of the state of the set and the item,
    // so a repeat of a stored answer gets the same result after them.
    let before = sqlx::query!(
        r#"SELECT a.assignment_id, a.item_id, a.kind, a.choice, a.text, a.replaces,
                  a.verdict, a.score_correct, a.score_natural, a.wrong_sound,
                  NOT EXISTS (SELECT 1 FROM review_answers n
                      WHERE n.assignment_id = a.assignment_id AND n.item_id = a.item_id
                        AND n.seq > a.seq) AS "latest!"
           FROM review_answers a
           WHERE a.user_id = $1 AND a.client_answer_id = $2"#,
        user_id,
        client_answer_id,
    )
    .fetch_optional(&mut *tx)
    .await?;
    if let Some(row) = before {
        let same = row.assignment_id == assignment_id
            && row.item_id == item_id
            && row.kind == kind
            && row.choice == answer.choice
            && row.text == answer.text
            && row.replaces == answer.replaces
            && row.verdict.as_deref() == verdict
            && row.score_correct == answer.correct_sounds
            && row.score_natural == answer.natural
            && row.wrong_sound == answer.wrong_sound;
        return if same {
            Ok(Stored::Before { latest: row.latest })
        } else {
            Err(ApiError::IdempotencyConflict)
        };
    }

    if item.closed {
        return Err(ApiError::SetClosed);
    }
    if is_exported(&mut tx, assignment_id, item_id).await? {
        return Err(ApiError::ItemExported);
    }
    check_choice(&answer, &item)?;

    let latest = sqlx::query_scalar!(
        "SELECT client_answer_id FROM review_answers
         WHERE assignment_id = $1 AND item_id = $2
         ORDER BY seq DESC
         LIMIT 1",
        assignment_id,
        item_id,
    )
    .fetch_optional(&mut *tx)
    .await?;
    let forked = answer.replaces != latest;

    let inserted = sqlx::query!(
        "INSERT INTO review_answers (user_id, client_answer_id, assignment_id, item_id,
             language_id, kind, choice, text, replaces, forked, verdict, score_correct,
             score_natural, wrong_sound, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14,
             clock_timestamp())
         ON CONFLICT (user_id, client_answer_id) DO NOTHING",
        user_id,
        client_answer_id,
        assignment_id,
        item_id,
        item.language_id,
        kind,
        answer.choice,
        answer.text,
        answer.replaces,
        forked,
        verdict,
        answer.correct_sounds,
        answer.natural,
        answer.wrong_sound,
    )
    .execute(&mut *tx)
    .await?;
    // A request with the same key for another assignment holds another lock, so
    // it can store its row after the read above.
    if inserted.rows_affected() == 0 {
        return Err(ApiError::IdempotencyConflict);
    }
    tx.commit().await?;
    tracing::info!(%user_id, %assignment_id, %item_id, "review answer stored");
    Ok(Stored::New)
}

/// Save a comment of the user with the key `client_comment_id`.
pub(crate) async fn comment(
    pool: &PgPool,
    user_id: Uuid,
    client_comment_id: Uuid,
    comment: Comment,
) -> Result<Stored, ApiError> {
    require_terms(pool, user_id).await?;
    let text = clean(&comment.text)?;
    let (assignment_id, item_id) = (comment.assignment_id, comment.item_id);

    let mut tx = pool.begin().await?;
    let item = lock_item(&mut tx, user_id, assignment_id, item_id).await?;

    let before = sqlx::query!(
        "SELECT assignment_id, item_id, text FROM review_comments
         WHERE user_id = $1 AND client_comment_id = $2",
        user_id,
        client_comment_id,
    )
    .fetch_optional(&mut *tx)
    .await?;
    if let Some(row) = before {
        let same = row.assignment_id == assignment_id && row.item_id == item_id && row.text == text;
        return if same {
            // A comment does not replace another one.
            Ok(Stored::Before { latest: true })
        } else {
            Err(ApiError::IdempotencyConflict)
        };
    }

    if item.closed {
        return Err(ApiError::SetClosed);
    }
    // An audio item takes no comment (ADR-0019 section 4, rule 7): its limit is
    // none. The code is one that this route has already (ADR-0015 section 2).
    if item.audio {
        return Err(ApiError::CommentLimit);
    }
    if !is_exported(&mut tx, assignment_id, item_id).await? {
        return Err(ApiError::ItemNotExported);
    }
    let count = sqlx::query_scalar!(
        r#"SELECT count(*) AS "count!" FROM review_comments
           WHERE assignment_id = $1 AND item_id = $2"#,
        assignment_id,
        item_id,
    )
    .fetch_one(&mut *tx)
    .await?;
    if count >= COMMENT_LIMIT {
        return Err(ApiError::CommentLimit);
    }

    let inserted = sqlx::query!(
        "INSERT INTO review_comments (user_id, client_comment_id, assignment_id, item_id,
             language_id, text, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, clock_timestamp())
         ON CONFLICT (user_id, client_comment_id) DO NOTHING",
        user_id,
        client_comment_id,
        assignment_id,
        item_id,
        item.language_id,
        text,
    )
    .execute(&mut *tx)
    .await?;
    if inserted.rows_affected() == 0 {
        return Err(ApiError::IdempotencyConflict);
    }
    tx.commit().await?;
    tracing::info!(%user_id, %assignment_id, %item_id, "review comment stored");
    Ok(Stored::New)
}
