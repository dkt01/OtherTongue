//! Other Tongue back end API.
//!
//! The router lives here, separate from `main.rs`, so tests can call it
//! in memory without a network socket.

pub mod config;

use axum::{Json, Router, extract::Request, routing::get};
use serde::Serialize;
use tower_http::trace::TraceLayer;

/// Response body for `GET /api/health`.
#[derive(Debug, Serialize)]
pub struct Health {
    /// Always `"ok"` when the process can serve requests.
    pub status: &'static str,
    /// API version from `Cargo.toml`.
    pub version: &'static str,
}

/// Build the application router.
pub fn app() -> Router {
    Router::new()
        .route("/api/health", get(health))
        .layer(TraceLayer::new_for_http().make_span_with(path_only_span))
}

/// Request span with the method and path only. The query string is left out
/// so tokens in URLs (password reset, magic links) never reach the logs.
fn path_only_span(request: &Request) -> tracing::Span {
    tracing::info_span!("request", method = %request.method(), path = %request.uri().path())
}

async fn health() -> Json<Health> {
    Json(Health {
        status: "ok",
        version: env!("CARGO_PKG_VERSION"),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::Body;
    use axum::http::{Request, StatusCode};
    use http_body_util::BodyExt;
    use tower::ServiceExt;

    async fn get_path(path: &str) -> (StatusCode, Vec<u8>) {
        let request = Request::builder().uri(path).body(Body::empty()).unwrap();
        let response = app().oneshot(request).await.unwrap();
        let status = response.status();
        let body = response
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes()
            .to_vec();
        (status, body)
    }

    #[tokio::test]
    async fn health_returns_ok_and_version() {
        let (status, body) = get_path("/api/health").await;
        assert_eq!(status, StatusCode::OK);
        let json: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(json["status"], "ok");
        assert_eq!(json["version"], env!("CARGO_PKG_VERSION"));
    }

    #[tokio::test]
    async fn unknown_path_returns_404() {
        let (status, _) = get_path("/api/does-not-exist").await;
        assert_eq!(status, StatusCode::NOT_FOUND);
    }
}
