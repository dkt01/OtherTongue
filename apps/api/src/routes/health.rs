//! Health check.

use axum::{Json, extract::State};
use serde::Serialize;
use utoipa::ToSchema;

use crate::state::AppState;

/// Response body for `GET /api/health`.
#[derive(Debug, Serialize, ToSchema)]
pub(crate) struct Health {
    /// Always `"ok"` when the process can serve requests.
    status: &'static str,
    /// API version from `Cargo.toml`.
    version: &'static str,
}

/// `GET /api/health`. Public: it needs no sign-in and gives no user data.
#[utoipa::path(
    get,
    path = "/api/health",
    responses((status = OK, description = "The process can serve requests", body = Health)),
)]
pub(crate) async fn health(State(state): State<AppState>) -> Json<Health> {
    Json(Health {
        status: "ok",
        // AppState supplies the version for this response.
        version: state.version,
    })
}
