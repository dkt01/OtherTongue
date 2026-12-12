//! The check of the current password on a step-up route
//! (`docs/specs/auth.md` sections 5.6, step 2, and 6.4).

use uuid::Uuid;

use crate::auth::password::Verdict;
use crate::auth::rate_limits::{Route, StepUpAttempt};
use crate::auth::security_log::{self, Event, record_refusal};
use crate::auth::users;
use crate::client_ip::ClientIp;
use crate::error::ApiError;
use crate::state::AppState;

/// A step-up request that passed its limits. Only this value can verify the
/// current password, so no route skips them.
#[must_use]
#[derive(Debug)]
pub struct StepUp {
    user_id: Uuid,
    attempt: StepUpAttempt,
}

/// Apply the limit of the client for `route`, then the delay of the user
/// (section 6.4). A refusal gives `429 rate_limited`.
pub async fn begin(
    state: &AppState,
    route: Route,
    ip: ClientIp,
    user_id: Uuid,
) -> Result<StepUp, ApiError> {
    record_refusal(&state.db, Some(user_id), state.limits.request(route, ip)).await?;
    let attempt = record_refusal(&state.db, Some(user_id), state.limits.step_up(user_id)).await?;
    Ok(StepUp { user_id, attempt })
}

impl StepUp {
    /// Verify `password` as the current password, in the hash queue. A wrong
    /// one gives `403 step_up_failed`, counts toward the delay and records the
    /// event.
    pub async fn verify_password(self, state: &AppState, password: &str) -> Result<(), ApiError> {
        let user_id = self.user_id;
        let stored = users::password_hash(&state.db, user_id).await?;
        let verdict = state.hash_queue.verify(password, stored.as_deref()).await?;
        let Verdict::Right { rehash } = verdict else {
            self.attempt.failed();
            security_log::record(&state.db, Event::StepUpFailed, Some(user_id)).await;
            return Err(ApiError::StepUpFailed);
        };
        self.attempt.succeeded();
        if let (Some(new), Some(old)) = (rehash, stored) {
            let mut conn = state.db.acquire().await?;
            users::replace_password_hash(&mut conn, user_id, &old, &new).await?;
        }
        Ok(())
    }
}
