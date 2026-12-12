//! The reset request of `docs/specs/auth.md` section 5.10, steps 4 and 5.
//!
//! It runs in a background task, so the response time of the route does not
//! show whether an account exists.

use std::future::Future;
use std::sync::Arc;

use sqlx::PgPool;
use tokio::sync::Semaphore;

use crate::auth::email::Email;
use crate::auth::email_token::{self, Purpose};
use crate::auth::username;
use crate::auth::users;
use crate::error::ApiError;
use crate::mail::{Mail, Mailer, Outcome};

/// Reset requests that can wait or run. A request over this number is dropped,
/// so a flood cannot fill the memory.
const MAX_PENDING: u32 = 64;

/// Reset requests that use the database at the same time. It is less than the
/// size of the pool (`db`), so the other requests keep connections.
const MAX_RUNNING: u32 = 2;

/// The background tasks of the reset requests. Clones share them.
#[derive(Debug, Clone)]
pub struct ResetTasks {
    pending: Arc<Semaphore>,
    running: Arc<Semaphore>,
}

impl Default for ResetTasks {
    fn default() -> Self {
        Self {
            pending: Arc::new(Semaphore::new(MAX_PENDING as usize)),
            running: Arc::new(Semaphore::new(MAX_RUNNING as usize)),
        }
    }
}

impl ResetTasks {
    /// Run `work` in the background, unless too many requests wait already.
    /// The answer of the route does not depend on it.
    pub fn spawn(&self, work: impl Future<Output = Result<(), ApiError>> + Send + 'static) {
        let Ok(place) = Arc::clone(&self.pending).try_acquire_owned() else {
            tracing::warn!("reset request dropped: too many requests are waiting");
            return;
        };
        let running = Arc::clone(&self.running);
        tokio::spawn(async move {
            let _place = place;
            // The semaphore is never closed, so this cannot fail.
            let _turn = running.acquire_owned().await;
            match work.await {
                Ok(()) => {}
                // The cause names no secret and no personal data.
                Err(ApiError::Internal(cause)) => tracing::error!(%cause, "reset request failed"),
                Err(err) => tracing::error!(%err, "reset request failed"),
            }
        });
    }

    /// Wait until no task waits or runs. For tests.
    pub async fn wait_idle(&self) {
        // The semaphore is never closed, so this returns when all are free.
        let _all = self.pending.acquire_many(MAX_PENDING).await;
    }
}

/// How the request names the account. It holds personal data, so it has no
/// `Debug`.
pub enum Identifier {
    /// The username, as typed.
    Username(String),
    /// The address, as typed.
    Email(String),
}

impl Identifier {
    /// The key of the rate limit (`docs/specs/auth.md` section 5.10, step 2):
    /// the canonical username or the lowercase address. A value that fails the
    /// input rules is keyed as typed, trimmed and lowercase. It holds personal
    /// data: do not log it.
    pub fn limit_key(&self) -> String {
        let as_typed = |value: &str| value.trim().to_lowercase();
        match self {
            Self::Username(name) => {
                let name = username::canonical(name).unwrap_or_else(|| as_typed(name));
                format!("username:{name}")
            }
            Self::Email(address) => match Email::parse(address) {
                Ok(address) => format!("email:{}", address.as_str()),
                Err(_) => format!("email:{}", as_typed(address)),
            },
        }
    }
}

/// Send a reset link to the verified address of the account that `identifier`
/// names. Do nothing when no account matches or it has no verified address.
///
/// The new token replaces the open one only when the mail module takes the
/// mail. So a refused mail (a limit of the mail module) does not end the link
/// that the user already has.
///
/// The mail is in the queue before the commit. If the commit then fails, the
/// link in that mail does not work and the old one stays. The user asks again.
pub async fn send_link(
    db: &PgPool,
    mailer: &Mailer,
    identifier: Identifier,
) -> Result<(), ApiError> {
    let mut tx = db.begin().await?;
    // A value that fails the input rules matches no account. A pending address
    // never matches.
    let account = match identifier {
        Identifier::Username(name) => match username::canonical(&name) {
            Some(canonical) => users::lock_verified_by_username(&mut tx, &canonical).await?,
            None => None,
        },
        Identifier::Email(address) => match Email::parse(&address) {
            Ok(address) => users::lock_verified_by_email(&mut tx, &address).await?,
            Err(_) => None,
        },
    };
    let Some(account) = account else {
        return Ok(());
    };

    email_token::delete(&mut tx, account.id, Purpose::Reset).await?;
    let token = email_token::insert(&mut tx, account.id, Purpose::Reset, &account.email).await?;
    let mail = Mail::Reset {
        token: token.expose(),
    };
    if mailer.send(account.id, &account.email, mail)? == Outcome::Queued {
        tx.commit().await?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicU32, Ordering};

    use super::*;

    /// Let each spawned task run until it waits.
    async fn settle() {
        for _ in 0..10 {
            tokio::task::yield_now().await;
        }
    }

    #[tokio::test]
    async fn two_requests_run_at_once_and_a_request_over_the_cap_is_dropped() {
        let tasks = ResetTasks::default();
        let started = Arc::new(AtomicU32::new(0));
        let gate = Arc::new(Semaphore::new(0));
        for _ in 0..MAX_PENDING + 3 {
            let (started, gate) = (Arc::clone(&started), Arc::clone(&gate));
            tasks.spawn(async move {
                started.fetch_add(1, Ordering::SeqCst);
                // Keep the turn until the test ends this task.
                if let Ok(permit) = gate.acquire().await {
                    permit.forget();
                }
                Ok(())
            });
        }
        settle().await;
        assert_eq!(started.load(Ordering::SeqCst), MAX_RUNNING);

        // One task ends: one that waits takes its turn.
        gate.add_permits(1);
        settle().await;
        assert_eq!(started.load(Ordering::SeqCst), MAX_RUNNING + 1);

        gate.add_permits(MAX_PENDING as usize);
        tasks.wait_idle().await;
        assert_eq!(started.load(Ordering::SeqCst), MAX_PENDING);
    }
}
