//! Other Tongue back end API.
//!
//! The router lives here, separate from `main.rs`, so tests can call it
//! in memory without a network socket.

pub mod config;
pub mod error;
mod routes;
pub mod state;

use axum::{Router, extract::Request};
use tower_http::trace::TraceLayer;

use crate::error::ApiError;
use crate::state::AppState;

/// Build the application router.
pub fn app(state: AppState) -> Router {
    routes::router()
        .fallback(|| async { ApiError::NotFound })
        .method_not_allowed_fallback(|| async { ApiError::MethodNotAllowed })
        .layer(TraceLayer::new_for_http().make_span_with(path_only_span))
        .with_state(state)
}

/// Request span with the method and path only. The query string is left out
/// so tokens in URLs (password reset, magic links) never reach the logs.
fn path_only_span(request: &Request) -> tracing::Span {
    tracing::info_span!("request", method = %request.method(), path = %request.uri().path())
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::Body;
    use axum::http::{Method, Request, StatusCode, header};
    use axum::response::Response;
    use http_body_util::BodyExt;
    use tower::ServiceExt;

    async fn send(state: AppState, method: Method, path: &str) -> Response {
        let request = Request::builder()
            .method(method)
            .uri(path)
            .body(Body::empty())
            .unwrap();
        app(state).oneshot(request).await.unwrap()
    }

    async fn json_body(response: Response) -> serde_json::Value {
        let body = response.into_body().collect().await.unwrap().to_bytes();
        serde_json::from_slice(&body).unwrap()
    }

    #[tokio::test]
    async fn health_returns_ok_and_version() {
        let response = send(AppState::default(), Method::GET, "/api/health").await;
        assert_eq!(response.status(), StatusCode::OK);
        assert_eq!(
            json_body(response).await,
            serde_json::json!({ "status": "ok", "version": env!("CARGO_PKG_VERSION") })
        );
    }

    #[tokio::test]
    async fn handlers_read_the_state_given_to_the_router() {
        let state = AppState {
            version: "from-state",
        };
        let response = send(state, Method::GET, "/api/health").await;
        assert_eq!(json_body(response).await["version"], "from-state");
    }

    #[tokio::test]
    async fn unknown_path_returns_a_json_404() {
        let response = send(AppState::default(), Method::GET, "/api/does-not-exist").await;
        assert_eq!(response.status(), StatusCode::NOT_FOUND);
        assert_eq!(
            json_body(response).await,
            serde_json::json!({ "error": "not_found" })
        );
    }

    #[tokio::test]
    async fn wrong_method_returns_a_json_405_with_allow() {
        let response = send(AppState::default(), Method::POST, "/api/health").await;
        assert_eq!(response.status(), StatusCode::METHOD_NOT_ALLOWED);
        assert_eq!(response.headers()[header::ALLOW], "GET,HEAD");
        assert_eq!(
            json_body(response).await,
            serde_json::json!({ "error": "method_not_allowed" })
        );
    }
}
