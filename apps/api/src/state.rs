//! Shared application state.

use std::net::IpAddr;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use sqlx::PgPool;

use crate::auth::cookie::CookieConfig;
use crate::auth::email::Email;
use crate::auth::password::HashQueue;
use crate::auth::rate_limits::{Clock, Limiter, RateLimits};
use crate::auth::reset::ResetTasks;
use crate::mail::Mailer;
use crate::reports::ReportConfig;
use crate::sync::{EventType, SyncState};

/// State that every handler can read with `State<AppState>`.
///
/// Axum clones it for each request, so keep each field cheap to clone.
#[derive(Debug, Clone)]
pub struct AppState {
    /// API version that the health check reports.
    pub version: &'static str,
    /// PostgreSQL connection pool.
    pub db: PgPool,
    /// Outgoing mail. A handle that refuses to send when SMTP is not set.
    pub mail: Mailer,
    /// Background tasks of the password reset requests.
    pub reset_tasks: ResetTasks,
    /// Oldest app build that the API accepts. `None` accepts every build.
    pub min_app_build: Option<u64>,
    /// Queue for argon2 hashes, shared by all requests.
    pub hash_queue: HashQueue,
    /// Names and attributes of the session cookies. They follow the scheme of
    /// `OT_PUBLIC_ORIGIN`. The default is the production form.
    pub cookies: CookieConfig,
    /// Accepted event types and request counters of the sync routes.
    pub sync: SyncState,
    /// The origin of the app (`OT_PUBLIC_ORIGIN`). A state-changing request
    /// must come from it. With `None`, the API refuses each one.
    pub public_origin: Option<Arc<str>>,
    /// Counters of the rate limits of the sign-in and review routes.
    pub limits: Limiter,
    /// The address of the proxy whose `X-Forwarded-For` the API reads
    /// (`OT_TRUSTED_PROXY`).
    pub trusted_proxy: Option<IpAddr>,
    /// The public contact address (`OT_CONTACT_EMAIL`).
    pub contact_email: Option<Email>,
    /// The folder of the audio clips of the review portal (`OT_AUDIO_DIR`).
    pub audio_dir: Option<Arc<Path>>,
    /// The publisher and the allowlists of problem reports.
    pub reports: ReportConfig,
}

impl AppState {
    /// State for a server that uses `db`, with mail off, no minimum app build,
    /// no public origin, no trusted proxy, no contact address and the
    /// rate limits of the server.
    pub fn new(db: PgPool) -> Self {
        Self {
            version: env!("CARGO_PKG_VERSION"),
            db,
            mail: Mailer::disabled(),
            reset_tasks: ResetTasks::default(),
            min_app_build: None,
            hash_queue: HashQueue::default(),
            cookies: CookieConfig::default(),
            sync: SyncState::default(),
            public_origin: None,
            limits: Limiter::default(),
            trusted_proxy: None,
            contact_email: None,
            audio_dir: None,
            reports: ReportConfig::default(),
        }
    }

    /// The same state with new counters for `limits` on `clock`.
    #[must_use]
    pub fn with_rate_limits(self, limits: RateLimits, clock: Clock) -> Self {
        Self {
            limits: Limiter::new(limits, clock),
            ..self
        }
    }

    /// The same state with `proxy` as the trusted proxy.
    #[must_use]
    pub fn with_trusted_proxy(self, proxy: Option<IpAddr>) -> Self {
        Self {
            trusted_proxy: proxy,
            ..self
        }
    }

    /// The same state with `email` as the public contact address.
    #[must_use]
    pub fn with_contact_email(self, email: Option<Email>) -> Self {
        Self {
            contact_email: email,
            ..self
        }
    }

    /// The same state with `dir` as the folder of the audio clips.
    #[must_use]
    pub fn with_audio_dir(self, dir: Option<PathBuf>) -> Self {
        Self {
            audio_dir: dir.map(Arc::from),
            ..self
        }
    }

    /// The same state with `reports` as the problem report setup.
    #[must_use]
    pub fn with_reports(self, reports: ReportConfig) -> Self {
        Self { reports, ..self }
    }

    /// The same state with `mail` as the mail handle.
    #[must_use]
    pub fn with_mail(self, mail: Mailer) -> Self {
        Self { mail, ..self }
    }

    /// The same state with `origin` as the origin of the app, in its ASCII
    /// serialization (as `config` reads it).
    #[must_use]
    pub fn with_public_origin(self, origin: impl Into<Arc<str>>) -> Self {
        Self {
            public_origin: Some(origin.into()),
            ..self
        }
    }

    /// The same state with `min_app_build` as the oldest accepted app build.
    #[must_use]
    pub fn with_min_app_build(self, min_app_build: Option<u64>) -> Self {
        Self {
            min_app_build,
            ..self
        }
    }

    /// The same state with `hash_queue` as the queue for argon2 hashes.
    #[must_use]
    pub fn with_hash_queue(self, hash_queue: HashQueue) -> Self {
        Self { hash_queue, ..self }
    }
}

impl AppState {
    /// The same state with `event_types` as the event types that sync accepts.
    #[must_use]
    pub fn with_event_types(mut self, event_types: &'static [EventType]) -> Self {
        self.sync.event_types = event_types;
        self
    }

    /// The same state with `cookies` as the cookie form.
    #[must_use]
    pub fn with_cookies(self, cookies: CookieConfig) -> Self {
        Self { cookies, ..self }
    }
}
