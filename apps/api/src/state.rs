//! Shared application state.

use sqlx::PgPool;

/// State that every handler can read with `State<AppState>`.
///
/// Axum clones it for each request, so keep each field cheap to clone.
#[derive(Debug, Clone)]
pub struct AppState {
    /// API version that the health check reports.
    pub version: &'static str,
    /// PostgreSQL connection pool.
    pub db: PgPool,
}

impl AppState {
    /// State for a server that uses `db`.
    pub fn new(db: PgPool) -> Self {
        Self {
            version: env!("CARGO_PKG_VERSION"),
            db,
        }
    }
}
