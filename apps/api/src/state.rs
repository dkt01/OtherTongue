//! Shared application state.

use std::sync::Arc;

use sqlx::PgPool;

use crate::auth::cookie::CookieConfig;
use crate::auth::password::HashQueue;
use crate::auth::reset::ResetTasks;
use crate::mail::Mailer;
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
}

impl AppState {
    /// State for a server that uses `db`, with mail off, no minimum app build
    /// and no public origin.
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
        }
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
