//! Other Tongue back end API.
//!
//! The router lives here, separate from `main.rs`, so tests can call it
//! in memory without a network socket.

pub mod app_build;
pub mod auth;
pub mod cli;
pub mod client_ip;
pub mod config;
pub mod db;
pub mod error;
pub mod extract;
pub mod mail;
mod origin;
pub mod reports;
pub mod review;
mod routes;
pub mod state;
pub mod sync;
mod window;

use std::any::Any;
use std::net::SocketAddr;

use axum::{
    Router,
    extract::{DefaultBodyLimit, Request},
    http::{HeaderValue, header},
    middleware::{self, Next},
    response::{IntoResponse, Response},
};
use tokio::net::TcpListener;
use tower_http::{catch_panic::CatchPanicLayer, trace::TraceLayer};

use crate::error::ApiError;
use crate::state::AppState;

/// Largest request body that an extractor reads (ADR-0002, "Server limits").
const BODY_LIMIT: usize = 512 * 1024;

/// Build the application router.
pub fn app(state: AppState) -> Router {
    let (router, _document) = routes::router().split_for_parts();
    finish(router, state)
}

/// Serve the application on `listener` until `shutdown` resolves. Each
/// request gets the address of its TCP peer, which the rate limits need
/// (`docs/specs/auth.md` section 6.1).
pub async fn serve(
    listener: TcpListener,
    state: AppState,
    shutdown: impl Future<Output = ()> + Send + 'static,
) -> std::io::Result<()> {
    let service = app(state).into_make_service_with_connect_info::<SocketAddr>();
    axum::serve(listener, service)
        .with_graceful_shutdown(shutdown)
        .await
}

/// Add the fallbacks, the layers and the state that every route gets.
fn finish(router: Router<AppState>, state: AppState) -> Router {
    router
        .fallback(|| async { ApiError::NotFound })
        .method_not_allowed_fallback(|| async { ApiError::MethodNotAllowed })
        .layer(DefaultBodyLimit::max(BODY_LIMIT))
        // A later layer is outside an earlier one, so it runs first. The panic
        // and trace layers are outside the `Origin` check, so a panic or a log
        // line in it is handled like one in a handler. Add other request checks
        // here for the same reason.
        .layer(middleware::from_fn_with_state(
            state.public_origin.clone(),
            origin::require_same_origin,
        ))
        // Inside the trace layer, so the log of a panic has the request span.
        .layer(CatchPanicLayer::custom(panic_response))
        .layer(TraceLayer::new_for_http().make_span_with(path_only_span))
        // Outside the panic layer, so a `500` gets the header too. The app
        // build refusal does not reach it and sets the header itself.
        .layer(middleware::from_fn(no_store_under_api))
        // The app build check is the last layer, so it runs before
        // authentication, the `Origin` check and body parsing (ADR-0015
        // section 4, rule 6). It is outside the trace layer on purpose: no
        // request span exists here, so its log line cannot hold the method or
        // the path (rule 7). Do not add a layer after it.
        .layer(middleware::from_fn_with_state(
            state.min_app_build,
            app_build::require_current_build,
        ))
        .with_state(state)
}

/// `Cache-Control: no-store` on each response under `/api/`, also an error
/// (`docs/specs/auth.md` section 5.11, rule 2). It replaces a value of the
/// handler, so the response has one. Caddy adds the security headers (rule 3).
async fn no_store_under_api(request: Request, next: Next) -> Response {
    let under_api = request.uri().path().starts_with("/api/");
    let mut response = next.run(request).await;
    if under_api {
        response
            .headers_mut()
            .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    }
    response
}

/// Replace the default panic hook, which writes the panic message to stderr.
/// The message can hold input, so this hook logs the source location only.
/// Call it after the log subscriber is set up.
pub fn install_panic_hook() {
    std::panic::set_hook(Box::new(|panic| match panic.location() {
        Some(at) => tracing::error!(
            file = at.file(),
            line = at.line(),
            column = at.column(),
            "panic"
        ),
        None => tracing::error!("panic at an unknown location"),
    }));
}

/// Response for a handler that panics. The panic message can hold input, so it
/// is dropped here: it reaches neither the client nor the log. The panic hook
/// ([`install_panic_hook`]) has already logged the source location.
fn panic_response(_panic: Box<dyn Any + Send>) -> Response {
    ApiError::Internal("handler panicked".into()).into_response()
}

/// Request span with the method and path only. The query string is left out
/// so tokens in URLs (password reset, magic links) never reach the logs.
fn path_only_span(request: &Request) -> tracing::Span {
    tracing::info_span!("request", method = %request.method(), path = %request.uri().path())
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use axum::body::Body;
    use axum::http::{Method, Request, StatusCode, header};
    use axum::response::Response;
    use http_body_util::BodyExt;
    use tower::ServiceExt;

    /// The origin of the app in tests.
    pub(crate) const ORIGIN: &str = "https://app.example.test";

    /// State with a pool that never connects, for routes that do not use the database.
    pub(crate) fn state() -> AppState {
        AppState::new(sqlx::PgPool::connect_lazy("postgres://localhost/unused").unwrap())
            .with_public_origin(ORIGIN)
    }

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
        let response = send(state(), Method::GET, "/api/health").await;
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
            ..state()
        };
        let response = send(state, Method::GET, "/api/health").await;
        assert_eq!(json_body(response).await["version"], "from-state");
    }

    #[tokio::test]
    async fn openapi_document_is_served() {
        let response = send(state(), Method::GET, "/api/openapi.json").await;
        assert_eq!(response.status(), StatusCode::OK);
        assert_eq!(response.headers()[header::CONTENT_TYPE], "application/json");
        let document = json_body(response).await;
        // ADR-0001: OpenAPI 3.1.
        assert!(document["openapi"].as_str().unwrap().starts_with("3.1."));
        assert_eq!(document["info"]["title"], "Other Tongue API");
        assert_eq!(document["info"]["version"], env!("CARGO_PKG_VERSION"));
        let paths: Vec<&String> = document["paths"].as_object().unwrap().keys().collect();
        assert_eq!(
            paths,
            [
                "/api/health",
                "/api/openapi.json",
                "/api/v1/auth/email",
                "/api/v1/auth/email/verify",
                "/api/v1/auth/login",
                "/api/v1/auth/logout",
                "/api/v1/auth/recover",
                "/api/v1/auth/recovery-codes",
                "/api/v1/auth/reset/confirm",
                "/api/v1/auth/reset/request",
                "/api/v1/auth/session",
                "/api/v1/auth/signup",
                "/api/v1/contact",
                "/api/v1/problem-reports",
                "/api/v1/review/answers/{client_answer_id}",
                "/api/v1/review/assignments/{assignment_id}/items",
                "/api/v1/review/assignments/{assignment_id}/items/{item_id}/audio",
                "/api/v1/review/comments/{client_comment_id}",
                "/api/v1/review/queue",
                "/api/v1/review/terms",
                "/api/v1/sync/events"
            ]
        );
    }

    #[tokio::test]
    async fn health_annotation_matches_the_response() {
        let document = json_body(send(state(), Method::GET, "/api/openapi.json").await).await;
        let health = json_body(send(state(), Method::GET, "/api/health").await).await;
        let operation = &document["paths"]["/api/health"]["get"];
        assert_eq!(
            operation["responses"]["200"]["content"]["application/json"]["schema"]["$ref"],
            "#/components/schemas/Health"
        );
        let schema = &document["components"]["schemas"]["Health"];
        let mut required: Vec<&str> = schema["required"]
            .as_array()
            .unwrap()
            .iter()
            .map(|v| v.as_str().unwrap())
            .collect();
        required.sort_unstable();
        let fields: Vec<&String> = health.as_object().unwrap().keys().collect();
        assert_eq!(required, fields);
        for field in fields {
            assert_eq!(schema["properties"][field]["type"], "string");
        }
    }

    #[tokio::test]
    async fn openapi_document_refuses_other_methods() {
        let response = send(state(), Method::POST, "/api/openapi.json").await;
        assert_eq!(response.status(), StatusCode::METHOD_NOT_ALLOWED);
    }

    #[tokio::test]
    async fn unknown_path_returns_a_json_404() {
        let response = send(state(), Method::GET, "/api/does-not-exist").await;
        assert_eq!(response.status(), StatusCode::NOT_FOUND);
        assert_eq!(
            json_body(response).await,
            serde_json::json!({ "error": "not_found" })
        );
    }

    #[tokio::test]
    async fn wrong_method_returns_a_json_405_with_allow() {
        let response = send(state(), Method::POST, "/api/health").await;
        assert_eq!(response.status(), StatusCode::METHOD_NOT_ALLOWED);
        assert_eq!(response.headers()[header::ALLOW], "GET,HEAD");
        assert_eq!(
            json_body(response).await,
            serde_json::json!({ "error": "method_not_allowed" })
        );
    }
}
