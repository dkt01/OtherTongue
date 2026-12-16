//! Review portal routes (`docs/specs/review-portal.md` section 2). Each one
//! takes `RequireRole<Reviewer>`.

use axum::{
    Json,
    extract::{DefaultBodyLimit, State},
    http::{HeaderName, StatusCode, header},
};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use utoipa_axum::{router::OpenApiRouter, routes};
use uuid::Uuid;

use super::auth::RATE_LIMITED_DESCRIPTION;
use crate::app_build::UPDATE_REQUIRED_DESCRIPTION;
use crate::auth::current_user::{RequireRole, Reviewer};
use crate::auth::security_log::record_refusal;
use crate::error::{ApiError, ErrorBody};
use crate::extract::{ApiJson, ApiPath};
use crate::review::audio;
use crate::review::queue::{self, AnswerKind, QueueAssignment, ReviewItems};
use crate::review::terms::{self, REVIEWER_TERMS_VERSION};
use crate::review::writes::{self, Answer, AudioVerdict, Comment, Stored};
use crate::state::AppState;

/// Largest body of a review route (section 2.1, rule 5).
const BODY_LIMIT: usize = 16 * 1024;

/// The routes of the review portal, each with their body limit.
pub(super) fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(accept_terms))
        .routes(routes!(review_queue))
        .routes(routes!(review_items))
        .routes(routes!(review_clip))
        .routes(routes!(save_answer))
        .routes(routes!(save_comment))
        .layer(DefaultBodyLimit::max(BODY_LIMIT))
}

/// Request body of `POST /api/v1/review/terms`.
#[derive(Deserialize, ToSchema)]
pub(crate) struct TermsRequest {
    /// The version of the terms text that the app showed.
    terms_version: String,
}

/// Accept the reviewer terms.
///
/// The app sends the version of the text that it showed. The API takes the
/// current version only, so an old app cannot accept terms that it did not
/// show. A repeat is safe: the first acceptance of a version stays.
///
/// A reviewer can write 120 times each minute to the review routes.
#[utoipa::path(
    post,
    path = "/api/v1/review/terms",
    tag = "review",
    request_body = TermsRequest,
    security(("session_cookie" = [])),
    responses(
        (status = NO_CONTENT, description = "The acceptance is stored"),
        (
            status = BAD_REQUEST,
            description = "`update_required`: the `OT-App-Build` header is missing, malformed, repeated or too old. \
                Or `invalid_json`: the body is not JSON. Or `bad_request`: the body cannot be read",
            body = ErrorBody
        ),
        (status = UNAUTHORIZED, description = "`unauthenticated`: no valid session", body = ErrorBody),
        (status = FORBIDDEN, description = "`bad_origin`: the `Origin` header is missing, repeated or not the origin of the app. Or `forbidden`: the user does not have the `reviewer` role", body = ErrorBody),
        (status = PAYLOAD_TOO_LARGE, description = "`payload_too_large`: the body is larger than 16 KiB", body = ErrorBody),
        (status = UNSUPPORTED_MEDIA_TYPE, description = "`unsupported_media_type`: the `Content-Type` is not `application/json`", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "`invalid_terms_version`: not the current version. Or `invalid_body`", body = ErrorBody),
        (
            status = TOO_MANY_REQUESTS,
            description = RATE_LIMITED_DESCRIPTION,
            body = ErrorBody,
            headers(("Retry-After" = u64, description = "Seconds to wait before the next try"))
        ),
        (status = INTERNAL_SERVER_ERROR, description = "`internal`", body = ErrorBody),
    ),
)]
pub(crate) async fn accept_terms(
    State(state): State<AppState>,
    // The session and role check comes first: axum reads a body extractor last.
    reviewer: RequireRole<Reviewer>,
    ApiJson(request): ApiJson<TermsRequest>,
) -> Result<StatusCode, ApiError> {
    let user_id = reviewer.user.user_id;
    let limit = state.limits.review_write(user_id);
    record_refusal(&state.db, Some(user_id), limit).await?;
    if request.terms_version != REVIEWER_TERMS_VERSION {
        return Err(ApiError::InvalidTermsVersion);
    }
    terms::accept(&state.db, user_id, REVIEWER_TERMS_VERSION).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// The reviewer terms, as they are for this user.
#[derive(Serialize, ToSchema)]
pub(crate) struct QueueTerms {
    /// The version that `POST /api/v1/review/terms` takes.
    current_version: String,
    /// The user accepted the current version.
    accepted: bool,
}

/// Response body of `GET /api/v1/review/queue`.
#[derive(Serialize, ToSchema)]
pub(crate) struct ReviewQueue {
    terms: QueueTerms,
    /// The address that reviewers can write to, or null when the server has no
    /// address.
    #[schema(required = true)]
    contact_email: Option<String>,
    /// Each assignment of the user, ordered by batch number.
    assignments: Vec<QueueAssignment>,
}

/// The review queue of the user.
///
/// The route does not need accepted terms, because the app reads here whether
/// the user accepted them.
#[utoipa::path(
    get,
    path = "/api/v1/review/queue",
    tag = "review",
    security(("session_cookie" = [])),
    responses(
        (status = OK, description = "The assignments of the user, with their progress", body = ReviewQueue),
        (status = BAD_REQUEST, description = UPDATE_REQUIRED_DESCRIPTION, body = ErrorBody),
        (status = UNAUTHORIZED, description = "`unauthenticated`: no valid session", body = ErrorBody),
        (status = FORBIDDEN, description = "`forbidden`: the user does not have the `reviewer` role", body = ErrorBody),
        (status = INTERNAL_SERVER_ERROR, description = "`internal`", body = ErrorBody),
    ),
)]
pub(crate) async fn review_queue(
    State(state): State<AppState>,
    reviewer: RequireRole<Reviewer>,
) -> Result<Json<ReviewQueue>, ApiError> {
    let user_id = reviewer.user.user_id;
    let accepted = terms::accepted(&state.db, user_id, REVIEWER_TERMS_VERSION).await?;
    Ok(Json(ReviewQueue {
        terms: QueueTerms {
            current_version: REVIEWER_TERMS_VERSION.to_owned(),
            accepted,
        },
        contact_email: state
            .contact_email
            .as_ref()
            .map(|email| email.as_str().to_owned()),
        assignments: queue::assignments(&state.db, user_id).await?,
    }))
}

/// The items of one assignment of the user, with the answers and comments of the user.
///
/// An assignment of another user is `404`, as one that does not exist. An audio
/// set has an empty `items` and its clips in `audio`, with no answer content and
/// no comments.
#[utoipa::path(
    get,
    path = "/api/v1/review/assignments/{assignment_id}/items",
    tag = "review",
    params(
        ("assignment_id" = String, Path, description = "A UUID, lowercase with hyphens, as the queue gives it"),
    ),
    security(("session_cookie" = [])),
    responses(
        (status = OK, description = "All items of the assignment, in position order. For an audio set, the clips are in `audio`", body = ReviewItems),
        (
            status = BAD_REQUEST,
            description = "`update_required`: the `OT-App-Build` header is missing, malformed, repeated or too old. \
                Or `invalid_path`: `assignment_id` is not a UUID in lowercase with hyphens",
            body = ErrorBody
        ),
        (status = UNAUTHORIZED, description = "`unauthenticated`: no valid session", body = ErrorBody),
        (status = FORBIDDEN, description = "`forbidden`: the user does not have the `reviewer` role", body = ErrorBody),
        (status = NOT_FOUND, description = "`not_found`: the user has no assignment with this ID", body = ErrorBody),
        (status = INTERNAL_SERVER_ERROR, description = "`internal`", body = ErrorBody),
    ),
)]
pub(crate) async fn review_items(
    State(state): State<AppState>,
    // The session and role check comes before the path.
    reviewer: RequireRole<Reviewer>,
    ApiPath(assignment_id): ApiPath<String>,
) -> Result<Json<ReviewItems>, ApiError> {
    let assignment_id = path_uuid(&assignment_id)?;
    let items = queue::items(&state.db, reviewer.user.user_id, assignment_id).await?;
    Ok(Json(items))
}

/// The kind of an answer that the app sends. `audio` is for a clip only, and a
/// clip also takes `not_sure` and `skipped`.
// Not `AnswerKind`: that enum is in responses, and a new value there needs a new
// API prefix (ADR-0015 section 2).
#[derive(Debug, Clone, Copy, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub(crate) enum SentKind {
    Choice,
    Other,
    Text,
    NotSure,
    Skipped,
    Audio,
}

impl From<SentKind> for AnswerKind {
    fn from(kind: SentKind) -> Self {
        match kind {
            SentKind::Choice => Self::Choice,
            SentKind::Other => Self::Other,
            SentKind::Text => Self::Text,
            SentKind::NotSure => Self::NotSure,
            SentKind::Skipped => Self::Skipped,
            SentKind::Audio => Self::Audio,
        }
    }
}

/// Request body of `PUT /api/v1/review/answers/{client_answer_id}`. A missing
/// field is the same as null.
// No `Debug`: a text of a reviewer must not reach a log.
#[derive(Deserialize, ToSchema)]
pub(crate) struct AnswerBody {
    /// The assignment that showed the card. It is one of the session user.
    #[schema(value_type = String)]
    assignment_id: Uuid,
    #[schema(value_type = String)]
    item_id: Uuid,
    kind: SentKind,
    /// Required for `choice`, and not allowed for the other kinds.
    choice: Option<String>,
    /// Required for `other` and `text`. A `choice` takes it for the choice `no`
    /// only. Not allowed for `not_sure` and `skipped`. At most 1000 characters
    /// after NFC and a trim.
    text: Option<String>,
    /// The `client_answer_id` of the answer that the card showed as the latest
    /// one, or null when the card showed no answer.
    #[schema(value_type = Option<String>)]
    replaces: Option<Uuid>,
    /// Required for `audio`, and not allowed for the other kinds.
    verdict: Option<AudioVerdict>,
    /// The score "correct sounds" of a clip, 1 to 5. An `audio` answer with the
    /// verdict `approve` needs it.
    #[schema(minimum = 1, maximum = 5)]
    correct_sounds: Option<u8>,
    /// The score "natural" of a clip, 1 to 5, as `correct_sounds`.
    #[schema(minimum = 1, maximum = 5)]
    natural: Option<u8>,
    /// At least one sound of the clip is wrong. As `correct_sounds`.
    wrong_sound: Option<bool>,
}

impl AnswerBody {
    /// The body as an answer, when it has the fields of its kind.
    fn into_answer(self) -> Result<Answer, ApiError> {
        let no_words = self.choice.is_none() && self.text.is_none();
        let fields_fit = match self.kind {
            SentKind::Choice => self.choice.is_some(),
            SentKind::Other | SentKind::Text => self.choice.is_none() && self.text.is_some(),
            SentKind::NotSure | SentKind::Skipped => no_words,
            SentKind::Audio => no_words && self.verdict.is_some(),
        };
        let scores = [self.correct_sounds, self.natural];
        let audio_fields_fit = if matches!(self.kind, SentKind::Audio) {
            // An approve needs all three (ADR-0019 section 4, rule 2).
            scores.iter().flatten().all(|score| (1..=5).contains(score))
                && (self.verdict != Some(AudioVerdict::Approve)
                    || (scores.iter().all(Option::is_some) && self.wrong_sound.is_some()))
        } else {
            self.verdict.is_none() && scores == [None, None] && self.wrong_sound.is_none()
        };
        if !fields_fit || !audio_fields_fit {
            return Err(ApiError::InvalidBody);
        }
        Ok(Answer {
            assignment_id: self.assignment_id,
            item_id: self.item_id,
            kind: self.kind.into(),
            choice: self.choice,
            text: self.text,
            replaces: self.replaces,
            verdict: self.verdict,
            correct_sounds: self.correct_sounds.map(i16::from),
            natural: self.natural.map(i16::from),
            wrong_sound: self.wrong_sound,
        })
    }
}

/// Response body of `PUT /api/v1/review/answers/{client_answer_id}`.
#[derive(Serialize, ToSchema)]
pub(crate) struct AnswerSaved {
    #[schema(value_type = String)]
    client_answer_id: Uuid,
    #[schema(value_type = String)]
    item_id: Uuid,
    /// The answer is the latest one of the item. False for a repeat of an answer
    /// that a newer one replaced: the app then reads the items again.
    latest: bool,
}

/// Request body of `PUT /api/v1/review/comments/{client_comment_id}`.
// No `Debug`, as for an answer.
#[derive(Deserialize, ToSchema)]
pub(crate) struct CommentBody {
    /// The assignment that showed the card. It is one of the session user.
    #[schema(value_type = String)]
    assignment_id: Uuid,
    #[schema(value_type = String)]
    item_id: Uuid,
    /// At most 1000 characters after NFC and a trim.
    text: String,
}

/// Response body of `PUT /api/v1/review/comments/{client_comment_id}`.
#[derive(Serialize, ToSchema)]
pub(crate) struct CommentSaved {
    #[schema(value_type = String)]
    client_comment_id: Uuid,
    #[schema(value_type = String)]
    item_id: Uuid,
}

/// `201` for a new row, and `200` for a repeat.
fn saved_status(stored: Stored) -> StatusCode {
    match stored {
        Stored::New => StatusCode::CREATED,
        Stored::Before { .. } => StatusCode::OK,
    }
}

/// Save one answer.
///
/// The app makes the key, a new one for each answer. A repeat with the same key
/// and the same body is safe: it stores nothing and gets `200`, also after the
/// set is closed or the item is exported. An exported item takes no new answer,
/// only a comment.
///
/// An item of an audio set takes the kind `audio`, `not_sure` or `skipped`, and
/// a text item never takes `audio`. No route gives the content of an audio
/// answer back.
///
/// A reviewer can write 120 times each minute to the review routes.
#[utoipa::path(
    put,
    path = "/api/v1/review/answers/{client_answer_id}",
    tag = "review",
    params(
        ("client_answer_id" = String, Path, description = "The idempotency key: a UUIDv7, lowercase with hyphens"),
    ),
    request_body = AnswerBody,
    security(("session_cookie" = [])),
    responses(
        (status = CREATED, description = "The answer is stored", body = AnswerSaved),
        (status = OK, description = "The server had this answer already", body = AnswerSaved),
        (
            status = BAD_REQUEST,
            description = "`update_required`: the `OT-App-Build` header is missing, malformed, repeated or too old. \
                Or `invalid_path`: the key is not a UUIDv7 in lowercase with hyphens. \
                Or `invalid_json`: the body is not JSON. Or `bad_request`: the body cannot be read",
            body = ErrorBody
        ),
        (status = UNAUTHORIZED, description = "`unauthenticated`: no valid session", body = ErrorBody),
        (status = FORBIDDEN, description = "`bad_origin`: the `Origin` header is missing, repeated or not the origin of the app. Or `forbidden`: the user does not have the `reviewer` role. Or `terms_required`: the user did not accept the current terms", body = ErrorBody),
        (status = NOT_FOUND, description = "`not_found`: the user has no assignment with this ID, or the item is not in it", body = ErrorBody),
        (status = CONFLICT, description = "`idempotency_conflict`: the key has another body. Or `set_closed`. Or `item_exported`", body = ErrorBody),
        (status = PAYLOAD_TOO_LARGE, description = "`payload_too_large`: the body is larger than 16 KiB", body = ErrorBody),
        (status = UNSUPPORTED_MEDIA_TYPE, description = "`unsupported_media_type`: the `Content-Type` is not `application/json`", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "`invalid_body`: a field is missing or has the wrong type, or the kind does not take it. Or `invalid_text`: a text breaks a rule. Or `invalid_choice`: the answer does not fit the choices of the item, or the kind does not fit a text item or a clip", body = ErrorBody),
        (
            status = TOO_MANY_REQUESTS,
            description = RATE_LIMITED_DESCRIPTION,
            body = ErrorBody,
            headers(("Retry-After" = u64, description = "Seconds to wait before the next try"))
        ),
        (status = INTERNAL_SERVER_ERROR, description = "`internal`", body = ErrorBody),
    ),
)]
pub(crate) async fn save_answer(
    State(state): State<AppState>,
    // The session and role check comes first, then the path and the body.
    reviewer: RequireRole<Reviewer>,
    ApiPath(client_answer_id): ApiPath<String>,
    ApiJson(body): ApiJson<AnswerBody>,
) -> Result<(StatusCode, Json<AnswerSaved>), ApiError> {
    let client_answer_id = path_key(&client_answer_id)?;
    let answer = body.into_answer()?;
    let user_id = reviewer.user.user_id;
    let limit = state.limits.review_write(user_id);
    record_refusal(&state.db, Some(user_id), limit).await?;
    let item_id = answer.item_id;
    let stored = writes::answer(&state.db, user_id, client_answer_id, answer).await?;
    let latest = match stored {
        Stored::New => true,
        Stored::Before { latest } => latest,
    };
    Ok((
        saved_status(stored),
        Json(AnswerSaved {
            client_answer_id,
            item_id,
            latest,
        }),
    ))
}

// The bytes of a clip, as the OpenAPI document shows them.
#[derive(ToSchema)]
#[schema(value_type = String, format = Binary)]
pub(crate) struct ClipBytes(#[allow(dead_code)] Vec<u8>);

/// The clip of an item of an audio set: the exact bytes of its rendition.
///
/// The app loads the clips of the open item into memory and keeps no copy. A
/// reviewer can read 60 clips each minute, and 4 at the same time. The response
/// has no validator, and the route takes no range.
#[utoipa::path(
    get,
    path = "/api/v1/review/assignments/{assignment_id}/items/{item_id}/audio",
    tag = "review",
    params(
        ("assignment_id" = String, Path, description = "A UUID, lowercase with hyphens, as the queue gives it"),
        ("item_id" = String, Path, description = "A UUID, lowercase with hyphens, as the items route gives it"),
    ),
    security(("session_cookie" = [])),
    responses(
        (status = OK, description = "The clip", body = inline(ClipBytes), content_type = "audio/webm"),
        (
            status = BAD_REQUEST,
            description = "`update_required`: the `OT-App-Build` header is missing, malformed, repeated or too old. \
                Or `invalid_path`: an ID is not a UUID in lowercase with hyphens",
            body = ErrorBody
        ),
        (status = UNAUTHORIZED, description = "`unauthenticated`: no valid session", body = ErrorBody),
        (status = FORBIDDEN, description = "`forbidden`: the user does not have the `reviewer` role", body = ErrorBody),
        (status = NOT_FOUND, description = "`not_found`: the user has no assignment with this ID, or the item is not a clip of it. Or `clip_unavailable`: the server does not have the clip", body = ErrorBody),
        (status = CONFLICT, description = "`set_closed`", body = ErrorBody),
        (
            status = TOO_MANY_REQUESTS,
            description = RATE_LIMITED_DESCRIPTION,
            body = ErrorBody,
            headers(("Retry-After" = u64, description = "Seconds to wait before the next try"))
        ),
        (status = INTERNAL_SERVER_ERROR, description = "`internal`", body = ErrorBody),
    ),
)]
pub(crate) async fn review_clip(
    State(state): State<AppState>,
    // The session and role check comes before the path.
    reviewer: RequireRole<Reviewer>,
    ApiPath((assignment_id, item_id)): ApiPath<(String, String)>,
) -> Result<([(HeaderName, &'static str); 1], Vec<u8>), ApiError> {
    let assignment_id = path_uuid(&assignment_id)?;
    let item_id = path_uuid(&item_id)?;
    let user_id = reviewer.user.user_id;
    let limit = state.limits.review_clip(user_id);
    record_refusal(&state.db, Some(user_id), limit).await?;
    let slot = state.limits.review_clip_slot(user_id);
    let slot = record_refusal(&state.db, Some(user_id), slot).await?;
    let bytes = audio::clip(
        &state.db,
        state.audio_dir.as_ref(),
        slot,
        user_id,
        assignment_id,
        item_id,
    )
    .await?;
    // `review_clips` takes the extension `webm` only. The layer of `/api/`
    // adds `Cache-Control: no-store`.
    Ok(([(header::CONTENT_TYPE, "audio/webm")], bytes))
}

/// Save one comment on an exported item.
///
/// The app makes the key, a new one for each comment. A repeat with the same key
/// and the same body is safe: it stores nothing and gets `200`, also after the
/// set is closed. An item takes 20 comments, and a clip of an audio set takes
/// none.
///
/// A reviewer can write 120 times each minute to the review routes.
#[utoipa::path(
    put,
    path = "/api/v1/review/comments/{client_comment_id}",
    tag = "review",
    params(
        ("client_comment_id" = String, Path, description = "The idempotency key: a UUIDv7, lowercase with hyphens"),
    ),
    request_body = CommentBody,
    security(("session_cookie" = [])),
    responses(
        (status = CREATED, description = "The comment is stored", body = CommentSaved),
        (status = OK, description = "The server had this comment already", body = CommentSaved),
        (
            status = BAD_REQUEST,
            description = "`update_required`: the `OT-App-Build` header is missing, malformed, repeated or too old. \
                Or `invalid_path`: the key is not a UUIDv7 in lowercase with hyphens. \
                Or `invalid_json`: the body is not JSON. Or `bad_request`: the body cannot be read",
            body = ErrorBody
        ),
        (status = UNAUTHORIZED, description = "`unauthenticated`: no valid session", body = ErrorBody),
        (status = FORBIDDEN, description = "`bad_origin`: the `Origin` header is missing, repeated or not the origin of the app. Or `forbidden`: the user does not have the `reviewer` role. Or `terms_required`: the user did not accept the current terms", body = ErrorBody),
        (status = NOT_FOUND, description = "`not_found`: the user has no assignment with this ID, or the item is not in it", body = ErrorBody),
        (status = CONFLICT, description = "`idempotency_conflict`: the key has another body. Or `set_closed`. Or `item_not_exported`. Or `comment_limit`: the item takes no more comments, or it is a clip", body = ErrorBody),
        (status = PAYLOAD_TOO_LARGE, description = "`payload_too_large`: the body is larger than 16 KiB", body = ErrorBody),
        (status = UNSUPPORTED_MEDIA_TYPE, description = "`unsupported_media_type`: the `Content-Type` is not `application/json`", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "`invalid_body`: a field is missing or has the wrong type. Or `invalid_text`: the text breaks a rule", body = ErrorBody),
        (
            status = TOO_MANY_REQUESTS,
            description = RATE_LIMITED_DESCRIPTION,
            body = ErrorBody,
            headers(("Retry-After" = u64, description = "Seconds to wait before the next try"))
        ),
        (status = INTERNAL_SERVER_ERROR, description = "`internal`", body = ErrorBody),
    ),
)]
pub(crate) async fn save_comment(
    State(state): State<AppState>,
    // The session and role check comes first, then the path and the body.
    reviewer: RequireRole<Reviewer>,
    ApiPath(client_comment_id): ApiPath<String>,
    ApiJson(body): ApiJson<CommentBody>,
) -> Result<(StatusCode, Json<CommentSaved>), ApiError> {
    let client_comment_id = path_key(&client_comment_id)?;
    let user_id = reviewer.user.user_id;
    let limit = state.limits.review_write(user_id);
    record_refusal(&state.db, Some(user_id), limit).await?;
    let comment = Comment {
        assignment_id: body.assignment_id,
        item_id: body.item_id,
        text: body.text,
    };
    let item_id = comment.item_id;
    let stored = writes::comment(&state.db, user_id, client_comment_id, comment).await?;
    Ok((
        saved_status(stored),
        Json(CommentSaved {
            client_comment_id,
            item_id,
        }),
    ))
}

/// The idempotency key of a path: a UUIDv7 (section 2.1, rule 6).
fn path_key(text: &str) -> Result<Uuid, ApiError> {
    path_uuid(text).and_then(|id| {
        (id.get_version_num() == 7)
            .then_some(id)
            .ok_or(ApiError::InvalidPath)
    })
}

/// A UUID of a path, in the one form that the API takes
/// (`docs/specs/review-portal.md` section 2.1, rule 6).
fn path_uuid(text: &str) -> Result<Uuid, ApiError> {
    Uuid::try_parse(text)
        .ok()
        .filter(|id| id.hyphenated().to_string() == text)
        .ok_or(ApiError::InvalidPath)
}
