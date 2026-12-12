//! The check of the current password on a step-up route
//! (`docs/specs/auth.md` section 5.6, step 2).

use uuid::Uuid;

use crate::auth::password::Verdict;
use crate::auth::security_log::{self, Event};
use crate::auth::users;
use crate::error::ApiError;
use crate::state::AppState;

/// Verify `password` as the current password of `user_id`, in the hash queue.
/// A wrong one gives `403 step_up_failed` and records the event.
pub async fn verify_password(
    state: &AppState,
    user_id: Uuid,
    password: &str,
) -> Result<(), ApiError> {
    let stored = users::password_hash(&state.db, user_id).await?;
    let verdict = state.hash_queue.verify(password, stored.as_deref()).await?;
    let Verdict::Right { rehash } = verdict else {
        security_log::record(&state.db, Event::StepUpFailed, Some(user_id)).await;
        return Err(ApiError::StepUpFailed);
    };
    if let (Some(new), Some(old)) = (rehash, stored) {
        let mut conn = state.db.acquire().await?;
        users::replace_password_hash(&mut conn, user_id, &old, &new).await?;
    }
    Ok(())
}
