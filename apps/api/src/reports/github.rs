//! The publisher of problem reports: a GitHub App client
//! (`docs/specs/problem-report.md` sections 2 to 4).
//!
//! It signs the App JWT, gets an installation token and sends one create
//! request. Each request has a new connection, so nothing below this module
//! can send it again, and it follows no redirect. It logs a fixed text, a
//! status code and a step code only: no key, token, request body, response
//! body or error text.

use std::fmt::{self, Debug};
use std::net::SocketAddr;
use std::num::NonZeroU32;
use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use data_encoding::BASE64URL_NOPAD;
use http_body_util::{BodyExt, Full, Limited};
use hyper::body::Bytes;
use hyper::client::conn::http1::{self, SendRequest};
use hyper::header::{self, HeaderValue};
use hyper::{Request, StatusCode};
use hyper_util::rt::TokioIo;
use ring::rand::SystemRandom;
use ring::signature::{RSA_PKCS1_SHA256, RsaKeyPair};
use serde::Deserialize;
use serde_json::json;
use tokio::io::{AsyncRead, AsyncWrite};
use tokio::net::TcpStream;
use tokio::sync::Mutex;
use tokio::time::{Instant, timeout_at};
use tokio_rustls::TlsConnector;
// rustls marks ring as old: it has no post-quantum key exchange. It is the
// crypto of the mail client too, and the other one needs a C toolchain.
#[allow(deprecated)]
use tokio_rustls::rustls::crypto::ring::default_provider;
use tokio_rustls::rustls::pki_types::pem::PemObject;
use tokio_rustls::rustls::pki_types::{PrivateKeyDer, ServerName};
use tokio_rustls::rustls::{ClientConfig, RootCertStore};

use super::{Issue, Outcome, PublishFuture, Publisher};
use crate::config::GitHubAppConfig;

/// The one host that gets the credential and the reports.
const HOST: &str = "api.github.com";
/// The one repository of the reports. The app links to its issues.
const OWNER: &str = "dkt01";
const REPOSITORY: &str = "OtherTongue";
/// GitHub ends an installation token after one hour.
const TOKEN_LIFETIME: Duration = Duration::from_secs(50 * 60);
/// The create request does not start later than this before the deadline.
const START_MARGIN: Duration = Duration::from_secs(1);
/// Most bytes of a response of GitHub. An issue with its text is far smaller.
const RESPONSE_LIMIT: usize = 512 * 1024;

/// The publisher cannot be built.
#[derive(Debug, thiserror::Error)]
pub enum SetupError {
    #[error(
        "invalid OT_GITHUB_APP_KEY_FILE: the file does not hold an RSA private key in PEM form"
    )]
    Key,
    #[error("the TLS client cannot start")]
    Tls(#[from] tokio_rustls::rustls::Error),
    #[error("the stub server must be on a loopback address")]
    NotLoopback,
}

#[derive(Debug, Clone, Copy)]
enum Server {
    GitHub,
    /// A stub for automated tests, in plain HTTP on this computer.
    Stub(SocketAddr),
}

/// An installation token with the time of its request.
type Token = (HeaderValue, Instant);
/// The step that failed before the create request. A fixed code for the log.
type Step = &'static str;

/// The GitHub App that creates the issues.
pub struct GitHubPublisher {
    app_id: String,
    installation_id: u64,
    key: RsaKeyPair,
    tls: TlsConnector,
    server: Server,
    token: Mutex<Option<Token>>,
}

impl Debug for GitHubPublisher {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("GitHubPublisher").finish_non_exhaustive()
    }
}

impl GitHubPublisher {
    /// A client of `https://api.github.com`.
    pub fn new(config: &GitHubAppConfig) -> Result<Self, SetupError> {
        Self::build(config, Server::GitHub)
    }

    /// A client of a stub server, for automated tests. The server must be on
    /// a loopback address, so that no setting can send the credential away.
    pub fn for_stub(config: &GitHubAppConfig, address: SocketAddr) -> Result<Self, SetupError> {
        if !address.ip().is_loopback() {
            return Err(SetupError::NotLoopback);
        }
        Self::build(config, Server::Stub(address))
    }

    #[allow(deprecated)]
    fn build(config: &GitHubAppConfig, server: Server) -> Result<Self, SetupError> {
        let der = PrivateKeyDer::from_pem_slice(config.key.expose().as_bytes())
            .map_err(|_| SetupError::Key)?;
        let key = match &der {
            // GitHub gives a key in this form.
            PrivateKeyDer::Pkcs1(der) => RsaKeyPair::from_der(der.secret_pkcs1_der()),
            PrivateKeyDer::Pkcs8(der) => RsaKeyPair::from_pkcs8(der.secret_pkcs8_der()),
            _ => return Err(SetupError::Key),
        }
        .map_err(|_| SetupError::Key)?;
        let roots = RootCertStore {
            roots: webpki_roots::TLS_SERVER_ROOTS.into(),
        };
        let tls = ClientConfig::builder_with_provider(Arc::new(default_provider()))
            .with_safe_default_protocol_versions()?
            .with_root_certificates(roots)
            .with_no_client_auth();
        Ok(Self {
            app_id: config.app_id.clone(),
            installation_id: config.installation_id,
            key,
            tls: TlsConnector::from(Arc::new(tls)),
            server,
            token: Mutex::new(None),
        })
    }

    /// The JWT of the App. GitHub accepts at most 10 minutes; `iat` is 1
    /// minute back for a clock that runs ahead.
    fn jwt(&self) -> Option<String> {
        let now = SystemTime::now().duration_since(UNIX_EPOCH).ok()?.as_secs();
        let header = BASE64URL_NOPAD.encode(br#"{"alg":"RS256","typ":"JWT"}"#);
        let claims = json!({ "iat": now - 60, "exp": now + 8 * 60, "iss": self.app_id });
        let mut jwt = format!(
            "{header}.{}",
            BASE64URL_NOPAD.encode(claims.to_string().as_bytes())
        );
        let mut signature = vec![0; self.key.public().modulus_len()];
        self.key
            .sign(
                &RSA_PKCS1_SHA256,
                &SystemRandom::new(),
                jwt.as_bytes(),
                &mut signature,
            )
            .ok()?;
        jwt.push('.');
        jwt.push_str(&BASE64URL_NOPAD.encode(&signature));
        Some(jwt)
    }

    /// Open a new connection. Nothing of a request has gone when this fails.
    async fn connect(&self) -> Result<SendRequest<Full<Bytes>>, Step> {
        match self.server {
            Server::GitHub => {
                let tcp = TcpStream::connect((HOST, 443))
                    .await
                    .map_err(|_| "connect")?;
                let name = ServerName::try_from(HOST).map_err(|_| "tls")?;
                let tls = self.tls.connect(name, tcp).await.map_err(|_| "tls")?;
                handshake(tls).await
            }
            Server::Stub(address) => {
                let tcp = TcpStream::connect(address).await.map_err(|_| "connect")?;
                handshake(tcp).await
            }
        }
    }

    /// The cached installation token, or a new one for the one repository
    /// with the permission to write issues only.
    async fn token(&self) -> Result<HeaderValue, Step> {
        let mut cached = self.token.lock().await;
        if let Some((token, asked)) = cached.as_ref()
            && asked.elapsed() < TOKEN_LIFETIME
        {
            return Ok(token.clone());
        }
        let asked = Instant::now();
        let jwt = self.jwt().and_then(|jwt| bearer(&jwt)).ok_or("sign")?;
        let request = request(
            &format!("/app/installations/{}/access_tokens", self.installation_id),
            jwt,
            json!({ "repositories": [REPOSITORY], "permissions": { "issues": "write" } })
                .to_string(),
        )
        .ok_or("request")?;
        let mut connection = self.connect().await?;
        let response = connection
            .send_request(request)
            .await
            .map_err(|_| "token_send")?;
        if response.status() != StatusCode::CREATED {
            tracing::warn!(
                status = response.status().as_u16(),
                "GitHub refused the installation token request"
            );
            return Err("token_reply");
        }
        #[derive(Deserialize)]
        struct Reply {
            token: String,
        }
        let token = read_body(response.into_body())
            .await
            .and_then(|body| serde_json::from_slice::<Reply>(&body).ok())
            .and_then(|reply| bearer(&reply.token))
            .ok_or("token_reply")?;
        *cached = Some((token.clone(), asked));
        Ok(token)
    }

    async fn create(&self, issue: &Issue, deadline: Instant) -> Outcome {
        // Everything before the create request. A failure here created nothing.
        let ready = async {
            let token = self.token().await?;
            let request = request(
                &format!("/repos/{OWNER}/{REPOSITORY}/issues"),
                token.clone(),
                serde_json::to_string(issue).map_err(|_| "request")?,
            )
            .ok_or("request")?;
            Ok::<_, Step>((token, request, self.connect().await?))
        };
        let ready = match deadline.checked_sub(START_MARGIN) {
            Some(start_by) if Instant::now() < start_by => {
                timeout_at(start_by, ready).await.unwrap_or(Err("timeout"))
            }
            _ => Err("deadline"),
        };
        let (token, request, mut connection) = match ready {
            Ok(ready) => ready,
            Err(step) => {
                tracing::warn!(step, "cannot prepare the GitHub create request");
                return Outcome::Refused;
            }
        };
        // From here GitHub may have the request.
        timeout_at(deadline, async {
            let Ok(response) = connection.send_request(request).await else {
                tracing::warn!("no response to the GitHub create request");
                return Outcome::Unknown;
            };
            self.outcome(issue, &token, response.status(), response.into_body())
                .await
        })
        .await
        .unwrap_or(Outcome::Unknown)
    }

    /// What the response to the create request says.
    async fn outcome(
        &self,
        issue: &Issue,
        sent: &HeaderValue,
        status: StatusCode,
        body: hyper::body::Incoming,
    ) -> Outcome {
        if status != StatusCode::CREATED {
            tracing::warn!(status = status.as_u16(), "GitHub did not confirm the issue");
            // The token ended early or was revoked. Drop it, so that a later
            // report gets a new one. This one is not sent again. No wait for
            // the lock: the deadline could then change the outcome. If the lock
            // is busy, the next report may use the old token once more. A
            // newer token stays.
            if status == StatusCode::UNAUTHORIZED
                && let Ok(mut cached) = self.token.try_lock()
                && cached.as_ref().is_some_and(|(token, _)| token == sent)
            {
                *cached = None;
            }
            // A `408` is a timeout, not a refusal.
            return if status.is_client_error() && status != StatusCode::REQUEST_TIMEOUT {
                Outcome::Refused
            } else {
                Outcome::Unknown
            };
        }
        #[derive(Deserialize)]
        struct Created {
            number: NonZeroU32,
            #[serde(default)]
            labels: Vec<Label>,
        }
        #[derive(Deserialize)]
        struct Label {
            name: String,
        }
        let created = read_body(body)
            .await
            .and_then(|body| serde_json::from_slice::<Created>(&body).ok());
        let Some(created) = created else {
            tracing::warn!("cannot read the confirmation of GitHub");
            return Outcome::Unknown;
        };
        let has = |wanted: &str| {
            created
                .labels
                .iter()
                .any(|l| l.name.eq_ignore_ascii_case(wanted))
        };
        if !issue.labels.iter().all(|label| has(label)) {
            // Spec section 4: triage finds it by the bot author and the title.
            tracing::warn!("a problem report issue lacks labels");
        }
        Outcome::Created(created.number)
    }
}

impl Publisher for GitHubPublisher {
    fn publish<'a>(&'a self, issue: &'a Issue, deadline: Instant) -> PublishFuture<'a> {
        Box::pin(self.create(issue, deadline))
    }
}

async fn handshake<S>(stream: S) -> Result<SendRequest<Full<Bytes>>, Step>
where
    S: AsyncRead + AsyncWrite + Unpin + Send + 'static,
{
    let (sender, connection) = http1::handshake(TokioIo::new(stream))
        .await
        .map_err(|_| "connect")?;
    // It ends when the sender and the response are gone.
    tokio::spawn(connection);
    Ok(sender)
}

/// `Authorization` with `secret`. Marked, so that no debug output shows it.
fn bearer(secret: &str) -> Option<HeaderValue> {
    let mut value = HeaderValue::try_from(format!("Bearer {secret}")).ok()?;
    value.set_sensitive(true);
    Some(value)
}

/// A `POST` with the credential and the protocol headers only.
fn request(path: &str, authorization: HeaderValue, body: String) -> Option<Request<Full<Bytes>>> {
    Request::post(path)
        .header(header::HOST, HOST)
        .header(header::USER_AGENT, "othertongue-api")
        .header(header::ACCEPT, "application/vnd.github+json")
        .header("x-github-api-version", "2022-11-28")
        .header(header::CONTENT_TYPE, "application/json")
        .header(header::AUTHORIZATION, authorization)
        .body(Full::new(Bytes::from(body)))
        .ok()
}

async fn read_body(body: hyper::body::Incoming) -> Option<Bytes> {
    let body = Limited::new(body, RESPONSE_LIMIT).collect().await.ok()?;
    Some(body.to_bytes())
}
