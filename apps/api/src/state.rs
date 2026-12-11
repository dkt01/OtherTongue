//! Shared application state.

use sqlx::PgPool;

use crate::mail::Mailer;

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
    /// Oldest app build that the API accepts. `None` accepts every build.
    pub min_app_build: Option<u64>,
}

impl AppState {
    /// State for a server that uses `db`, with mail off and no minimum app build.
    pub fn new(db: PgPool) -> Self {
        Self {
            version: env!("CARGO_PKG_VERSION"),
            db,
            mail: Mailer::disabled(),
            min_app_build: None,
        }
    }

    /// The same state with `mail` as the mail handle.
    #[must_use]
    pub fn with_mail(self, mail: Mailer) -> Self {
        Self { mail, ..self }
    }

    /// The same state with `min_app_build` as the oldest accepted app build.
    #[must_use]
    pub fn with_min_app_build(self, min_app_build: Option<u64>) -> Self {
        Self {
            min_app_build,
            ..self
        }
    }
}
