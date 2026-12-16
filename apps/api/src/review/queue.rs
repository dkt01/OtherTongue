//! What a reviewer reads: her assignments with their progress, and the items of
//! one assignment (`docs/specs/review-portal.md` sections 2.3 and 2.4).
//!
//! Every query takes the user ID of the session, or an assignment ID that was
//! checked against it. So one reviewer never reads the data of another.
//!
//! A new value in an enum of a response needs a new API prefix (ADR-0015
//! section 2, rule 2).

use std::collections::HashMap;

use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sqlx::PgPool;
use utoipa::ToSchema;
use uuid::Uuid;

use crate::error::ApiError;

/// One assignment of the queue, with the counts of its items.
/// `answered + skipped + left` is `items`.
#[derive(Debug, Serialize, ToSchema)]
pub(crate) struct QueueAssignment {
    #[schema(value_type = String)]
    assignment_id: Uuid,
    batch_number: String,
    /// The `#` heading of the batch file. For an audio set, a title of the
    /// portal.
    title: String,
    language: String,
    /// The set takes no more answers.
    closed: bool,
    /// The number of items of the set.
    items: u32,
    /// Items that were exported, and items whose latest answer is not
    /// `skipped`.
    answered: u32,
    /// Items that were not exported and whose latest answer is `skipped`. Always
    /// 0 for an audio set, where a skip counts as answered.
    skipped: u32,
    /// Items with no answer that were not exported.
    left: u32,
    /// Items that were exported.
    exported: u32,
}

/// The category of an item (ADR-0008 Amendment 2, rule P2).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
pub(crate) enum ReviewCategory {
    Romanization,
    MainSpelling,
    Script,
    Meaning,
    Register,
    AltWord,
    Phrase,
    ConfirmList,
    Kin,
    Forms,
    OpenQuestion,
    Audio,
    Vulgar,
}

/// The kind of an answer.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub(crate) enum AnswerKind {
    Choice,
    Other,
    Text,
    NotSure,
    Skipped,
    /// An answer to a clip. No response has this value: it is only in a
    /// request, as `SentKind`.
    #[serde(skip)]
    Audio,
}

impl AnswerKind {
    /// The value that the database stores, as in JSON.
    pub(crate) fn as_str(self) -> &'static str {
        match self {
            Self::Choice => "choice",
            Self::Other => "other",
            Self::Text => "text",
            Self::NotSure => "not_sure",
            Self::Skipped => "skipped",
            Self::Audio => "audio",
        }
    }
}

/// Where an item is for this reviewer.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub(crate) enum ItemState {
    NotAnswered,
    /// An answer exists, and no export has taken the item.
    Sent,
    /// An export has taken the item. Its answer cannot change.
    Exported,
}

/// The kind of a block of text.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub(crate) enum BlockKind {
    /// A heading.
    H,
    /// A paragraph.
    P,
    /// A list entry.
    Li,
}

/// A heading, a paragraph or a list entry. Its text keeps `**bold**` and
/// `*italic*` marks.
#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub(crate) struct ReviewBlock {
    kind: BlockKind,
    /// 2 to 6, for a heading only.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[schema(nullable = false, minimum = 2, maximum = 6)]
    level: Option<u8>,
    text: String,
}

/// One question cell of a batch row.
#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub(crate) struct QuestionCell {
    /// The column header.
    header: String,
    text: String,
}

/// The record type of a context.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub(crate) enum ContextType {
    Lexeme,
    Example,
}

/// The register of a context record (ADR-0008). `review load` refuses `vulgar`
/// in v1.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
pub(crate) enum ContextRegister {
    Colloquial,
    Neutral,
    Formal,
    Literary,
    OldFashioned,
    Slang,
    Vulgar,
}

/// The first usage example of a word.
#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub(crate) struct ContextExample {
    script: String,
    translation_en: String,
}

/// Display-only facts about the word or the sentence of a row. It is not part
/// of the question.
#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub(crate) struct ContextRecord {
    #[serde(rename = "type")]
    record_type: ContextType,
    script: String,
    romanizations: Vec<String>,
    meanings_en: Vec<String>,
    register: ContextRegister,
    #[schema(required = true)]
    example: Option<ContextExample>,
}

/// The latest own answer of an item.
#[derive(Debug, Serialize, ToSchema)]
pub(crate) struct ReviewAnswer {
    #[schema(value_type = String)]
    client_answer_id: Uuid,
    kind: AnswerKind,
    #[schema(required = true)]
    choice: Option<String>,
    #[schema(required = true)]
    text: Option<String>,
}

/// An own comment on an exported item.
#[derive(Debug, Serialize, ToSchema)]
pub(crate) struct ReviewComment {
    #[schema(value_type = String)]
    client_comment_id: Uuid,
    text: String,
    /// An export has taken the comment.
    exported: bool,
}

/// One item of an assignment, with what this reviewer sent for it.
#[derive(Debug, Serialize, ToSchema)]
pub(crate) struct ReviewItem {
    #[schema(value_type = String)]
    item_id: Uuid,
    row_id: String,
    /// The row ID without its letter suffix. The items of one group show as
    /// parts of one card.
    group: String,
    position: u32,
    category: ReviewCategory,
    heading: String,
    instructions: Vec<ReviewBlock>,
    question: Vec<QuestionCell>,
    /// Empty for a row with no choices.
    choices: Vec<String>,
    /// Why the row is asked.
    #[schema(required = true)]
    reason: Option<String>,
    /// Facts to show with the item, at most 5 records. They are display-only.
    /// Null when no record gives context, for example on a row of an old-style
    /// table.
    #[schema(required = true)]
    context: Option<Vec<ContextRecord>>,
    state: ItemState,
    /// The latest own answer, or null.
    #[schema(required = true)]
    answer: Option<ReviewAnswer>,
    /// Own comments, in the order that the server stored them.
    comments: Vec<ReviewComment>,
}

/// The approval bars of an audio batch.
#[derive(Debug, Serialize, ToSchema)]
pub(crate) struct AudioBars {
    #[schema(minimum = 1, maximum = 5)]
    correct_sounds: u8,
    #[schema(minimum = 1, maximum = 5)]
    natural: u8,
}

/// One clip of an audio set. It holds no SHA-256, row ID or duration, and no
/// content of an answer (ADR-0019 sections 2 and 4).
#[derive(Debug, Serialize, ToSchema)]
pub(crate) struct AudioItem {
    #[schema(value_type = String)]
    item_id: Uuid,
    /// "Clip N".
    position: u32,
    /// The same for the clips of one group, of which the reviewer approves at
    /// most one. Null for a clip with no group.
    #[schema(required = true, value_type = Option<String>)]
    group_id: Option<Uuid>,
    /// The Telugu text that the voice must say.
    text: String,
    state: ItemState,
    /// The key of the latest own answer, to send as `replaces`. Null when the
    /// item has no answer.
    #[schema(required = true, value_type = Option<String>)]
    client_answer_id: Option<Uuid>,
}

/// The clips of an audio set.
#[derive(Debug, Serialize, ToSchema)]
pub(crate) struct AudioItems {
    bars: AudioBars,
    /// In `position` order.
    items: Vec<AudioItem>,
}

/// Response body of `GET /api/v1/review/assignments/{assignment_id}/items`.
#[derive(Debug, Serialize, ToSchema)]
pub(crate) struct ReviewItems {
    #[schema(value_type = String)]
    assignment_id: Uuid,
    batch_number: String,
    title: String,
    language: String,
    /// The prose before the first section of the batch file.
    intro: Vec<ReviewBlock>,
    /// The set takes no more answers.
    closed: bool,
    /// In `position` order. Empty for an audio set.
    items: Vec<ReviewItem>,
    /// The clips of an audio set. A text set has no such field.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[schema(nullable = false)]
    audio: Option<AudioItems>,
}

/// A stored value that does not match its expected type. `review load` checks
/// each value, so this is a fault of the server.
fn stored<T: DeserializeOwned>(value: Value) -> Result<T, ApiError> {
    serde_json::from_value(value).map_err(|err| ApiError::Internal(Box::new(err)))
}

/// A count or a position, which the database keeps far below the limit.
fn to_u32<T: TryInto<u32>>(value: T) -> Result<u32, ApiError>
where
    T::Error: std::error::Error + Send + Sync + 'static,
{
    value
        .try_into()
        .map_err(|err| ApiError::Internal(Box::new(err)))
}

/// The assignments of the user, also of closed sets, by batch number. One query
/// reads the counts of all of them.
pub(crate) async fn assignments(
    pool: &PgPool,
    user_id: Uuid,
) -> Result<Vec<QueueAssignment>, ApiError> {
    let rows = sqlx::query!(
        r#"SELECT s.id, r.batch_number, r.title, r.language_id,
                  r.closed_at IS NOT NULL AS "closed!",
                  count(*) AS "items!",
                  count(*) FILTER (WHERE m.item_id IS NOT NULL) AS "exported!",
                  count(*) FILTER (WHERE m.item_id IS NULL AND a.kind = 'skipped'
                      AND i.category <> 'audio') AS "skipped!",
                  count(*) FILTER (WHERE m.item_id IS NULL AND a.kind IS NULL) AS "left!"
           FROM review_assignments s
           JOIN review_sets r ON r.id = s.set_id
           JOIN review_items i ON i.set_id = r.id
           LEFT JOIN review_exported_marks m ON m.assignment_id = s.id AND m.item_id = i.id
           LEFT JOIN LATERAL (
               SELECT kind FROM review_answers
               WHERE assignment_id = s.id AND item_id = i.id
               ORDER BY seq DESC
               LIMIT 1
           ) a ON true
           WHERE s.user_id = $1
           GROUP BY s.id, r.id
           ORDER BY starts_with(r.batch_number, 'A'), ltrim(r.batch_number, 'A')::integer"#,
        user_id,
    )
    .fetch_all(pool)
    .await?;
    rows.into_iter()
        .map(|row| {
            let items = to_u32(row.items)?;
            let skipped = to_u32(row.skipped)?;
            let left = to_u32(row.left)?;
            Ok(QueueAssignment {
                assignment_id: row.id,
                batch_number: row.batch_number,
                title: row.title,
                language: row.language_id,
                closed: row.closed,
                items,
                answered: to_u32(row.items - row.skipped - row.left)?,
                skipped,
                left,
                exported: to_u32(row.exported)?,
            })
        })
        .collect()
}

/// The latest answer of each item of an assignment, by item ID. The caller
/// checks the owner of the assignment first.
async fn latest_answers(
    pool: &PgPool,
    assignment_id: Uuid,
) -> Result<HashMap<Uuid, ReviewAnswer>, ApiError> {
    sqlx::query!(
        "SELECT DISTINCT ON (item_id) item_id, client_answer_id, kind, choice, text
         FROM review_answers
         WHERE assignment_id = $1
         ORDER BY item_id, seq DESC",
        assignment_id,
    )
    .fetch_all(pool)
    .await?
    .into_iter()
    .map(|row| {
        let answer = ReviewAnswer {
            client_answer_id: row.client_answer_id,
            kind: stored(Value::String(row.kind))?,
            choice: row.choice,
            text: row.text,
        };
        Ok((row.item_id, answer))
    })
    .collect()
}

/// The comments of each item of an assignment, by item ID, in the order that
/// the server stored them. The caller checks the owner of the assignment first.
async fn own_comments(
    pool: &PgPool,
    assignment_id: Uuid,
) -> Result<HashMap<Uuid, Vec<ReviewComment>>, ApiError> {
    let mut comments: HashMap<Uuid, Vec<ReviewComment>> = HashMap::new();
    for row in sqlx::query!(
        r#"SELECT item_id, client_comment_id, text, export_id IS NOT NULL AS "exported!"
           FROM review_comments
           WHERE assignment_id = $1
           ORDER BY seq"#,
        assignment_id,
    )
    .fetch_all(pool)
    .await?
    {
        comments
            .entry(row.item_id)
            .or_default()
            .push(ReviewComment {
                client_comment_id: row.client_comment_id,
                text: row.text,
                exported: row.exported,
            });
    }
    Ok(comments)
}

/// The clips of an audio set for one assignment. The caller checks the owner of
/// the assignment first. No query reads the content of an answer.
async fn audio_items(
    pool: &PgPool,
    set_id: Uuid,
    assignment_id: Uuid,
) -> Result<Vec<AudioItem>, ApiError> {
    sqlx::query!(
        r#"SELECT i.id, i.position, c.group_id, c.script,
                  m.item_id IS NOT NULL AS "exported!",
                  a.client_answer_id AS "client_answer_id?"
           FROM review_items i
           JOIN review_clips c ON c.item_id = i.id
           LEFT JOIN review_exported_marks m ON m.assignment_id = $2 AND m.item_id = i.id
           LEFT JOIN LATERAL (
               SELECT client_answer_id FROM review_answers
               WHERE assignment_id = $2 AND item_id = i.id
               ORDER BY seq DESC
               LIMIT 1
           ) a ON true
           WHERE i.set_id = $1
           ORDER BY i.position"#,
        set_id,
        assignment_id,
    )
    .fetch_all(pool)
    .await?
    .into_iter()
    .map(|row| {
        Ok(AudioItem {
            item_id: row.id,
            position: to_u32(row.position)?,
            group_id: row.group_id,
            text: row.script,
            state: match (row.exported, row.client_answer_id) {
                (true, _) => ItemState::Exported,
                (false, Some(_)) => ItemState::Sent,
                (false, None) => ItemState::NotAnswered,
            },
            client_answer_id: row.client_answer_id,
        })
    })
    .collect()
}

/// The items of an assignment of the user. An assignment that does not exist and
/// an assignment of another user are both `not_found`.
pub(crate) async fn items(
    pool: &PgPool,
    user_id: Uuid,
    assignment_id: Uuid,
) -> Result<ReviewItems, ApiError> {
    // The ownership check. The queries below read by assignment ID, so none of
    // them may run before it.
    let set = sqlx::query!(
        r#"SELECT r.id, r.batch_number, r.title, r.language_id, r.intro,
                  r.closed_at IS NOT NULL AS "closed!", r.bar_correct, r.bar_natural
           FROM review_assignments s
           JOIN review_sets r ON r.id = s.set_id
           WHERE s.id = $1 AND s.user_id = $2"#,
        assignment_id,
        user_id,
    )
    .fetch_optional(pool)
    .await?
    .ok_or(ApiError::NotFound)?;

    // Only an audio set has bars.
    if let (Some(correct), Some(natural)) = (set.bar_correct, set.bar_natural) {
        let bar = |bar: i16| u8::try_from(bar).map_err(|err| ApiError::Internal(Box::new(err)));
        return Ok(ReviewItems {
            assignment_id,
            batch_number: set.batch_number,
            title: set.title,
            language: set.language_id,
            intro: stored(set.intro)?,
            closed: set.closed,
            items: Vec::new(),
            audio: Some(AudioItems {
                bars: AudioBars {
                    correct_sounds: bar(correct)?,
                    natural: bar(natural)?,
                },
                items: audio_items(pool, set.id, assignment_id).await?,
            }),
        });
    }

    let rows = sqlx::query!(
        r#"SELECT i.id, i.row_id, i.group_id, i.position, i.category, i.heading, i.instructions,
                  i.question, i.choices, i.reason, i.context,
                  m.item_id IS NOT NULL AS "exported!"
           FROM review_items i
           LEFT JOIN review_exported_marks m ON m.assignment_id = $2 AND m.item_id = i.id
           WHERE i.set_id = $1
           ORDER BY i.position"#,
        set.id,
        assignment_id,
    )
    .fetch_all(pool)
    .await?;

    let mut answers = latest_answers(pool, assignment_id).await?;
    let mut comments = own_comments(pool, assignment_id).await?;

    let items = rows
        .into_iter()
        .map(|row| {
            let answer = answers.remove(&row.id);
            let state = match (row.exported, &answer) {
                (true, _) => ItemState::Exported,
                (false, Some(_)) => ItemState::Sent,
                (false, None) => ItemState::NotAnswered,
            };
            Ok(ReviewItem {
                item_id: row.id,
                row_id: row.row_id,
                group: row.group_id,
                position: to_u32(row.position)?,
                category: stored(Value::String(row.category))?,
                heading: row.heading,
                instructions: stored(row.instructions)?,
                question: stored(row.question)?,
                choices: row.choices,
                reason: row.reason,
                context: row.context.map(stored).transpose()?,
                state,
                answer,
                comments: comments.remove(&row.id).unwrap_or_default(),
            })
        })
        .collect::<Result<_, ApiError>>()?;

    Ok(ReviewItems {
        assignment_id,
        batch_number: set.batch_number,
        title: set.title,
        language: set.language_id,
        intro: stored(set.intro)?,
        closed: set.closed,
        items,
        audio: None,
    })
}
