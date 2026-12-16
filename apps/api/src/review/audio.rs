//! The clip route of an audio set (ADR-0019 section 3;
//! `docs/specs/review-portal.md` section 13.7).
//!
//! No log line has the SHA-256 of a clip.

use std::path::Path;
use std::sync::Arc;

use sqlx::PgPool;
use uuid::Uuid;

use crate::auth::rate_limits::ClipSlot;
use crate::error::ApiError;
use crate::review::clips;

/// The bytes of the clip of an item of an assignment of the user. An assignment
/// of another user and an item that is no clip of its set are `not_found`.
/// The file is read and its SHA-256 is checked at each call. `slot` is held
/// until the read ends, also when the client goes away before that.
pub(crate) async fn clip(
    pool: &PgPool,
    dir: Option<&Arc<Path>>,
    slot: ClipSlot,
    user_id: Uuid,
    assignment_id: Uuid,
    item_id: Uuid,
) -> Result<Vec<u8>, ApiError> {
    let clip = sqlx::query!(
        r#"SELECT c.rendition_sha256, c.extension, r.closed_at IS NOT NULL AS "closed!"
           FROM review_assignments s
           JOIN review_sets r ON r.id = s.set_id
           JOIN review_items i ON i.set_id = r.id
           JOIN review_clips c ON c.item_id = i.id
           WHERE s.id = $1 AND s.user_id = $2 AND i.id = $3"#,
        assignment_id,
        user_id,
        item_id,
    )
    .fetch_optional(pool)
    .await?
    .ok_or(ApiError::NotFound)?;
    if clip.closed {
        return Err(ApiError::SetClosed);
    }
    let Some(dir) = dir.cloned() else {
        tracing::warn!("OT_AUDIO_DIR is not set, so no clip plays");
        return Err(ApiError::ClipUnavailable);
    };
    // The read and the hash block, so they leave the async threads.
    tokio::task::spawn_blocking(move || {
        let _slot = slot;
        clips::read(&dir, &clip.rendition_sha256, &clip.extension)
    })
    .await
    .map_err(|err| ApiError::Internal(Box::new(err)))?
    .map_err(|problem| {
        tracing::warn!(%user_id, %assignment_id, %item_id, %problem, "clip unavailable");
        ApiError::ClipUnavailable
    })
}
