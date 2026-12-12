//! Outgoing mail: reset, verification and notice messages over SMTP
//! (ADR-0004 section 3).
//!
//! A caller hands a mail to [`Mailer::send`]. The call checks the budgets and
//! limits, puts the message in a queue and returns at once. A background task
//! sends it, so the response time of an endpoint does not show whether an
//! account exists. Temporary SMTP failures are retried with a growing wait.
//! Permanent failures are not.
//!
//! Logs carry user IDs only. They never hold an address, a token or the text of
//! an SMTP error (it can quote the address).

mod limits;
mod templates;
mod transport;

use std::sync::{Arc, Mutex, MutexGuard};
use std::time::{Duration, Instant};

use lettre::message::{Mailbox, MultiPart};
use lettre::{Address, Message};
use tokio::sync::{OwnedSemaphorePermit, Semaphore, mpsc};
use uuid::Uuid;

use crate::config::MailConfig;
use crate::error::ApiError;

pub use limits::{Budgets, Class, Limits, NoticeKind, Refusal};
pub use templates::{Mail, Rendered, render};
pub use transport::{SendFailure, SendFuture, SmtpTransport, Transport, TransportError};

/// A user ID, as in the `users` table (ADR-0004 section 9).
pub type UserId = Uuid;

/// Messages that can wait for the sender task.
const QUEUE_SIZE: usize = 256;

/// Messages that the sender task delivers at the same time.
const MAX_IN_FLIGHT: usize = 4;

/// What happened to a mail that was handed in.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Outcome {
    /// The mail is in the queue. Delivery happens later and can still fail.
    Queued,
    /// The mail was dropped. The caller must give the same response as for
    /// [`Outcome::Queued`] when the response could show whether an account exists.
    Refused(Refusal),
}

/// The waits between the attempts to send one mail. After the last wait, the
/// mail is dropped. The default is 3 retries: after 1 s, 10 s and 60 s.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RetryPolicy {
    /// Wait before each retry.
    pub delays: Vec<Duration>,
}

impl Default for RetryPolicy {
    fn default() -> Self {
        Self {
            delays: vec![
                Duration::from_secs(1),
                Duration::from_secs(10),
                Duration::from_secs(60),
            ],
        }
    }
}

/// A message that waits for delivery. It holds a token, so it has no `Debug`.
struct Job {
    user: UserId,
    kind: &'static str,
    message: Message,
}

/// Header fields that every mail shares.
struct Sender {
    from: Mailbox,
    reply_to: Option<Mailbox>,
    origin: String,
}

struct Inner {
    sender: Sender,
    limits: Mutex<Limits>,
    queue: mpsc::Sender<Job>,
}

/// Handle for sending mail. Cheap to clone.
#[derive(Clone)]
pub struct Mailer {
    inner: Option<Arc<Inner>>,
}

impl std::fmt::Debug for Mailer {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Mailer")
            .field("configured", &self.inner.is_some())
            .finish()
    }
}

impl Mailer {
    /// A handle for an API without SMTP settings. Every send returns
    /// [`ApiError::EmailUnavailable`].
    pub fn disabled() -> Self {
        Self { inner: None }
    }

    /// Start the sender task for the SMTP settings in `config`.
    /// It must run inside a Tokio runtime.
    pub fn start(config: &MailConfig) -> Result<Self, TransportError> {
        let transport = SmtpTransport::new(config)?;
        Ok(Self::with_transport(
            Arc::new(transport),
            config,
            Budgets::default(),
            RetryPolicy::default(),
        ))
    }

    /// Start the sender task with another transport and other numbers.
    /// For tests. It must run inside a Tokio runtime.
    pub fn with_transport(
        transport: Arc<dyn Transport>,
        config: &MailConfig,
        budgets: Budgets,
        retry: RetryPolicy,
    ) -> Self {
        Self::with_queue_size(transport, config, budgets, retry, QUEUE_SIZE)
    }

    fn with_queue_size(
        transport: Arc<dyn Transport>,
        config: &MailConfig,
        budgets: Budgets,
        retry: RetryPolicy,
        queue_size: usize,
    ) -> Self {
        let (queue, jobs) = mpsc::channel(queue_size);
        tokio::spawn(run_sender(jobs, transport, retry));
        Self {
            inner: Some(Arc::new(Inner {
                sender: Sender {
                    from: config.from.clone(),
                    reply_to: config.reply_to.clone(),
                    origin: config.public_origin.clone(),
                },
                limits: Mutex::new(Limits::new(budgets)),
                queue,
            })),
        }
    }

    /// True when SMTP is set. An endpoint can call [`Mailer::ensure_available`]
    /// first, to fail before it changes any data.
    pub fn is_available(&self) -> bool {
        self.inner.is_some()
    }

    /// `Err(ApiError::EmailUnavailable)` (503) when SMTP is not set.
    pub fn ensure_available(&self) -> Result<(), ApiError> {
        self.inner
            .as_ref()
            .map(|_| ())
            .ok_or(ApiError::EmailUnavailable)
    }

    /// Queue `mail` for `to`, an address that belongs to `user`.
    ///
    /// Returns at once. The `Err` case is SMTP not set (503) or a server fault.
    /// A refusal by a budget or a limit is an `Ok(Outcome::Refused(..))`, so the
    /// endpoint can give the same response whether or not the account exists.
    pub fn send(&self, user: UserId, to: &str, mail: Mail<'_>) -> Result<Outcome, ApiError> {
        let inner = self.inner.as_ref().ok_or(ApiError::EmailUnavailable)?;

        let Ok(address) = to.trim().parse::<Address>() else {
            tracing::warn!(%user, "mail not queued: invalid destination address");
            return Ok(Outcome::Refused(Refusal::InvalidAddress));
        };
        let class = class_of(&mail);
        let destination = address.to_string().to_lowercase();

        // Build the message and reserve a queue slot first, so a failure here
        // counts nothing against the budgets and limits.
        let message = build_message(&inner.sender, Mailbox::new(None, address), &mail)
            .map_err(|err| ApiError::Internal(Box::new(err)))?;
        let slot = match inner.queue.try_reserve() {
            Ok(slot) => slot,
            Err(mpsc::error::TrySendError::Full(())) => {
                tracing::error!(%user, "mail not queued: the send queue is full");
                return Ok(Outcome::Refused(Refusal::QueueFull));
            }
            Err(mpsc::error::TrySendError::Closed(())) => {
                return Err(ApiError::Internal(
                    "the mail sender task has stopped".into(),
                ));
            }
        };

        let admitted = lock(&inner.limits).admit(Instant::now(), user, &destination, class);
        if let Err(refusal) = admitted {
            // Dropping `slot` gives the queue slot back.
            tracing::info!(%user, kind = kind_name(&mail), %refusal, "mail not queued");
            return Ok(Outcome::Refused(refusal));
        }
        slot.send(Job {
            user,
            kind: kind_name(&mail),
            message,
        });
        Ok(Outcome::Queued)
    }

    /// [`Mailer::send`] for a mail about a change that is already stored. A
    /// refusal or a failure does not change the answer of the request.
    pub fn send_after_commit(&self, user: UserId, to: &str, mail: Mail<'_>) {
        // The error names no address and no token.
        if let Err(err) = self.send(user, to, mail) {
            tracing::error!(%user, %err, "cannot send a mail");
        }
    }
}

/// Lock `mutex`. A panic elsewhere must not stop all mail: the counters stay usable.
fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
}

fn class_of(mail: &Mail<'_>) -> Class {
    match mail {
        Mail::Reset { .. } => Class::Reset,
        Mail::Verification { .. } => Class::Verification,
        Mail::SecurityNotice(kind) => Class::Notice(*kind),
        Mail::AddressInUse => Class::AddressInUse,
    }
}

/// A fixed name of the mail type, for the log.
fn kind_name(mail: &Mail<'_>) -> &'static str {
    match mail {
        Mail::Reset { .. } => "reset",
        Mail::Verification { .. } => "verification",
        Mail::SecurityNotice(_) => "security_notice",
        Mail::AddressInUse => "address_in_use",
    }
}

fn build_message(
    sender: &Sender,
    to: Mailbox,
    mail: &Mail<'_>,
) -> Result<Message, lettre::error::Error> {
    let rendered = render(mail, &sender.origin);
    let mut builder = Message::builder()
        .from(sender.from.clone())
        .to(to)
        .subject(rendered.subject);
    if let Some(reply_to) = &sender.reply_to {
        builder = builder.reply_to(reply_to.clone());
    }
    builder.multipart(MultiPart::alternative_plain_html(
        rendered.text,
        rendered.html,
    ))
}

/// The sender task. It ends when every [`Mailer`] handle is gone.
async fn run_sender(
    mut jobs: mpsc::Receiver<Job>,
    transport: Arc<dyn Transport>,
    retry: RetryPolicy,
) {
    let in_flight = Arc::new(Semaphore::new(MAX_IN_FLIGHT));
    let retry = Arc::new(retry);
    while let Some(job) = jobs.recv().await {
        let Ok(permit) = Arc::clone(&in_flight).acquire_owned().await else {
            return;
        };
        let transport = Arc::clone(&transport);
        let retry = Arc::clone(&retry);
        let in_flight = Arc::clone(&in_flight);
        tokio::spawn(async move {
            deliver(transport.as_ref(), &retry, &in_flight, permit, job).await;
        });
    }
}

/// Send one mail. Retry a temporary failure after each wait of the policy.
/// The permit is given back during a wait, so a mail that waits for a retry
/// does not block other mail. It is taken again before the next attempt.
async fn deliver(
    transport: &dyn Transport,
    retry: &RetryPolicy,
    in_flight: &Arc<Semaphore>,
    first_permit: OwnedSemaphorePermit,
    job: Job,
) {
    let Job {
        user,
        kind,
        message,
    } = job;
    let mut permit = Some(first_permit);
    let mut attempt = 0;
    loop {
        match transport.send(&message).await {
            Ok(()) => {
                tracing::info!(%user, kind, attempt, "mail sent");
                return;
            }
            Err(SendFailure::Permanent { code }) => {
                tracing::warn!(%user, kind, ?code, "mail refused for good by the SMTP server");
                return;
            }
            Err(SendFailure::Temporary { code }) => match retry.delays.get(attempt) {
                Some(&wait) => {
                    tracing::warn!(%user, kind, ?code, attempt, ?wait, "temporary SMTP failure, will retry");
                    attempt += 1;
                    drop(permit.take());
                    tokio::time::sleep(wait).await;
                    match Arc::clone(in_flight).acquire_owned().await {
                        Ok(p) => permit = Some(p),
                        Err(_) => return,
                    }
                }
                None => {
                    tracing::error!(%user, kind, ?code, attempts = attempt + 1, "mail dropped after repeated temporary failures");
                    return;
                }
            },
        }
    }
}

#[cfg(test)]
mod tests;
