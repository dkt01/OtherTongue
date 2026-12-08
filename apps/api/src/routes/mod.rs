//! HTTP routes. Each module holds the handlers and types of one area.

mod health;

use axum::{Router, routing::get};

use crate::state::AppState;

/// All routes of the API, with their full paths. The state is not set yet.
pub(crate) fn router() -> Router<AppState> {
    Router::new().route("/api/health", get(health::health))
}
