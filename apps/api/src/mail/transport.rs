//! The SMTP transport and the line between temporary and permanent failures.

use std::future::Future;
use std::pin::Pin;
use std::time::Duration;

use lettre::transport::smtp::authentication::Credentials;
use lettre::{AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor};

use crate::config::{MailConfig, SmtpTls};

/// How long one SMTP exchange may take.
const SMTP_TIMEOUT: Duration = Duration::from_secs(30);

/// A send failed. The text of an SMTP error can quote the address, so these
/// variants keep only the status code (for example `451`).
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum SendFailure {
    /// Try again later: a 4xx reply, a timeout or a broken connection.
    #[error("temporary SMTP failure (code {code:?})")]
    Temporary {
        /// SMTP status code, when the server sent one.
        code: Option<String>,
    },
    /// Do not try again: a 5xx reply, for example an unknown mailbox.
    #[error("permanent SMTP failure (code {code:?})")]
    Permanent {
        /// SMTP status code, when the server sent one.
        code: Option<String>,
    },
}

/// The future that a [`Transport`] returns.
pub type SendFuture<'a> = Pin<Box<dyn Future<Output = Result<(), SendFailure>> + Send + 'a>>;

/// Something that delivers a message. Tests replace it.
pub trait Transport: Send + Sync + 'static {
    /// Send `message` once.
    fn send<'a>(&'a self, message: &'a Message) -> SendFuture<'a>;
}

/// The mail transport could not be built.
/// The cause is a host name or TLS setup problem. It holds no secret.
#[derive(Debug, thiserror::Error)]
#[error("cannot set up the SMTP transport: {0}")]
pub struct TransportError(#[source] lettre::transport::smtp::Error);

/// Delivery through an SMTP relay.
pub struct SmtpTransport(AsyncSmtpTransport<Tokio1Executor>);

impl SmtpTransport {
    /// Build the transport. It does not connect until the first send.
    pub fn new(config: &MailConfig) -> Result<Self, TransportError> {
        let builder = match config.tls {
            SmtpTls::Implicit => AsyncSmtpTransport::<Tokio1Executor>::relay(&config.host),
            SmtpTls::Starttls => AsyncSmtpTransport::<Tokio1Executor>::starttls_relay(&config.host),
            SmtpTls::None => Ok(AsyncSmtpTransport::<Tokio1Executor>::builder_dangerous(
                &config.host,
            )),
        }
        .map_err(TransportError)?;
        let mut builder = builder.port(config.port).timeout(Some(SMTP_TIMEOUT));
        if let Some(c) = &config.credentials {
            builder = builder.credentials(Credentials::new(
                c.user.clone(),
                c.password.expose().to_string(),
            ));
        }
        Ok(Self(builder.build()))
    }
}

impl std::fmt::Debug for SmtpTransport {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("SmtpTransport")
    }
}

impl Transport for SmtpTransport {
    fn send<'a>(&'a self, message: &'a Message) -> SendFuture<'a> {
        Box::pin(async move {
            self.0.send(message.clone()).await.map(|_| ()).map_err(|e| {
                let code = e.status().map(|c| c.to_string());
                if e.is_permanent() {
                    SendFailure::Permanent { code }
                } else {
                    SendFailure::Temporary { code }
                }
            })
        })
    }
}
