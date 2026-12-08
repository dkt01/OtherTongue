//! Shared application state.

/// State that every handler can read with `State<AppState>`.
///
/// Axum clones it for each request, so keep each field cheap to clone.
#[derive(Debug, Clone)]
pub struct AppState {
    /// API version that the health check reports.
    pub version: &'static str,
}

impl Default for AppState {
    fn default() -> Self {
        Self {
            version: env!("CARGO_PKG_VERSION"),
        }
    }
}
