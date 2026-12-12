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

/// Reset requests that can run at the same time. A request over this number is
/// dropped, so a flood cannot fill the memory.
const MAX_TASKS: u32 = 64;

/// The background tasks of the reset requests. Clones share them.
#[derive(Debug, Clone)]
pub struct ResetTasks {
    permits: Arc<Semaphore>,
}

impl Default for ResetTasks {
    fn default() -> Self {
        Self {
            permits: Arc::new(Semaphore::new(MAX_TASKS as usize)),
        }
    }
}

impl ResetTasks {
    /// Run `work` in the background, unless too many requests run already.
    /// The answer of the route does not depend on it.
    pub fn spawn(&self, work: impl Future<Output = Result<(), ApiError>> + Send + 'static) {
        let Ok(permit) = Arc::clone(&self.permits).try_acquire_owned() else {
            tracing::error!("reset request dropped: too many requests are running");
            return;
        };
        tokio::spawn(async move {
            let _permit = permit;
            match work.await {
                Ok(()) => {}
                // The cause names no secret and no personal data.
                Err(ApiError::Internal(cause)) => tracing::error!(%cause, "reset request failed"),
                Err(err) => tracing::error!(%err, "reset request failed"),
            }
        });
    }

    /// Wait until no task runs. For tests.
    pub async fn wait_idle(&self) {
        // The semaphore is never closed, so this returns when all are free.
        let _all = self.permits.acquire_many(MAX_TASKS).await;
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

/// Send a reset link to the verified address of the account that `identifier`
/// names. Do nothing when no account matches or it has no verified address.
///
/// The new token replaces the open one only when the mail module takes the
/// mail. So a refused mail (a limit of the mail module) does not end the link
/// that the user already has.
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
