//! The `Origin` check (`docs/specs/auth.md` section 5.11, ADR-0004 section 5).
//!
//! A request under `/api/v1/` that can change state (each method except `GET`
//! and `HEAD`) must have exactly one `Origin` header, equal to the origin of
//! `OT_PUBLIC_ORIGIN`. A browser sets that header itself, so a page of another
//! origin cannot use the session cookie of the user to change data.

use std::sync::Arc;

use axum::{
    extract::{Request, State},
    http::{HeaderMap, Method, header},
    middleware::Next,
    response::{IntoResponse, Response},
};

use crate::app_build::LIVE_PREFIX;
use crate::error::ApiError;

/// Description of the `403 bad_origin` response. Each `/api/v1` operation that
/// is not a `GET` lists it in its `#[utoipa::path]` annotation. An operation
/// with more `403` codes names `bad_origin` in its own text.
pub(crate) const BAD_ORIGIN_DESCRIPTION: &str =
    "`bad_origin`: the `Origin` header is missing, repeated or not the origin of the app";

/// Why a request is refused. The client gets the same response for each case.
/// Only the log shows which one it was, and it never shows the header value.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Refusal {
    Missing,
    Repeated,
    Mismatch,
    NotConfigured,
}

impl Refusal {
    fn case(self) -> &'static str {
        match self {
            Self::Missing => "missing",
            Self::Repeated => "repeated",
            Self::Mismatch => "mismatch",
            Self::NotConfigured => "not_configured",
        }
    }
}

/// Accept a request with exactly one `Origin` header that is equal, byte for
/// byte, to `origin`. With no configured origin, nothing matches.
fn check(headers: &HeaderMap, origin: Option<&str>) -> Result<(), Refusal> {
    let origin = origin.ok_or(Refusal::NotConfigured)?;
    let mut values = headers.get_all(header::ORIGIN).iter();
    let value = values.next().ok_or(Refusal::Missing)?;
    if values.next().is_some() {
        return Err(Refusal::Repeated);
    }
    if value.as_bytes() != origin.as_bytes() {
        return Err(Refusal::Mismatch);
    }
    Ok(())
}

/// Middleware: refuse a state-changing app request from another origin. The
/// state is the origin of the app. The body is not read.
pub(crate) async fn require_same_origin(
    State(origin): State<Option<Arc<str>>>,
    request: Request,
    next: Next,
) -> Response {
    let changes_state = !matches!(*request.method(), Method::GET | Method::HEAD);
    if changes_state
        && request.uri().path().starts_with(LIVE_PREFIX)
        && let Err(refusal) = check(request.headers(), origin.as_deref())
    {
        // The header value is input, so it does not go to the log.
        tracing::info!(case = refusal.case(), "origin refused");
        return ApiError::BadOrigin.into_response();
    }
    next.run(request).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        finish,
        state::AppState,
        tests::{ORIGIN, state},
    };
    use axum::{
        Router,
        body::Body,
        http::{HeaderValue, StatusCode},
        routing::get,
    };
    use http_body_util::BodyExt;
    use tower::ServiceExt;

    async fn handler() -> &'static str {
        "reached"
    }

    async fn panics() -> &'static str {
        panic!("test panic")
    }

    /// Test routes behind the same layers as the real application.
    fn test_app(state: AppState) -> Router {
        let methods = get(handler)
            .post(handler)
            .put(handler)
            .patch(handler)
            .delete(handler);
        let router = Router::new()
            .route("/api/v1/thing", methods.clone())
            .route("/api/v1/panic", get(panics))
            .route("/api/thing", methods.clone())
            .route("/thing", methods);
        finish(router, state)
    }

    async fn send(
        app: Router,
        method: &str,
        path: &str,
        origins: &[&str],
    ) -> (StatusCode, HeaderMap, Vec<u8>) {
        let mut request = Request::builder()
            .method(method)
            .uri(path)
            .header("OT-App-Build", "5000");
        for origin in origins {
            request = request.header(header::ORIGIN, *origin);
        }
        let response = app
            .oneshot(request.body(Body::empty()).unwrap())
            .await
            .unwrap();
        let status = response.status();
        let headers = response.headers().clone();
        let body = response.into_body().collect().await.unwrap().to_bytes();
        (status, headers, body.to_vec())
    }

    fn assert_refused((status, headers, body): (StatusCode, HeaderMap, Vec<u8>), case: &str) {
        assert_eq!(status, StatusCode::FORBIDDEN, "{case}");
        assert_eq!(headers[header::CACHE_CONTROL], "no-store", "{case}");
        let body: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(body, serde_json::json!({ "error": "bad_origin" }), "{case}");
    }

    const CHANGING: [&str; 4] = ["POST", "PUT", "PATCH", "DELETE"];

    #[tokio::test]
    async fn a_state_changing_request_from_the_origin_of_the_app_passes() {
        for method in CHANGING {
            let (status, _, body) =
                send(test_app(state()), method, "/api/v1/thing", &[ORIGIN]).await;
            assert_eq!(status, StatusCode::OK, "{method}");
            assert_eq!(body, b"reached");
        }
    }

    #[tokio::test]
    async fn a_state_changing_request_without_an_origin_is_refused() {
        for method in CHANGING.into_iter().chain(["OPTIONS"]) {
            let reply = send(test_app(state()), method, "/api/v1/thing", &[]).await;
            assert_refused(reply, method);
        }
    }

    #[tokio::test]
    async fn another_value_is_refused() {
        for origin in [
            "https://evil.example.test",
            "null",
            "",
            "http://app.example.test",
            "https://app.example.test:444",
            "https://app.example.test:443",
            "https://app.example.test/",
            "https://APP.example.test",
            "https://app.example.test.evil.test",
            "https://app.example.tes",
            "https://app.example.test https://evil.example.test",
        ] {
            let reply = send(test_app(state()), "POST", "/api/v1/thing", &[origin]).await;
            assert_refused(reply, origin);
        }
    }

    #[tokio::test]
    async fn a_repeated_origin_is_refused_also_when_both_are_right() {
        for origins in [
            [ORIGIN, ORIGIN],
            [ORIGIN, "null"],
            ["https://evil.example.test", ORIGIN],
        ] {
            let reply = send(test_app(state()), "POST", "/api/v1/thing", &origins).await;
            assert_refused(reply, origins[0]);
        }
    }

    #[tokio::test]
    async fn without_a_configured_origin_every_change_is_refused() {
        let state = AppState {
            public_origin: None,
            ..state()
        };
        let reply = send(test_app(state), "POST", "/api/v1/thing", &[ORIGIN]).await;
        assert_refused(reply, "not configured");
    }

    #[test]
    fn each_refusal_has_its_case() {
        let headers = |origins: &[&'static str]| {
            let mut headers = HeaderMap::new();
            for origin in origins {
                headers.append(header::ORIGIN, HeaderValue::from_static(origin));
            }
            headers
        };
        let other = "https://evil.example.test";
        for (origins, configured, expected) in [
            (&[ORIGIN][..], Some(ORIGIN), Ok(())),
            (&[], Some(ORIGIN), Err("missing")),
            (&[ORIGIN, ORIGIN], Some(ORIGIN), Err("repeated")),
            (&[other], Some(ORIGIN), Err("mismatch")),
            (&[ORIGIN], None, Err("not_configured")),
        ] {
            let got = check(&headers(origins), configured).map_err(Refusal::case);
            assert_eq!(got, expected, "{origins:?} {configured:?}");
        }
    }

    #[tokio::test]
    async fn a_path_with_no_route_is_checked_too() {
        let reply = send(test_app(state()), "POST", "/api/v1/nothing", &[]).await;
        assert_refused(reply, "no route");
    }

    #[tokio::test]
    async fn reads_and_paths_outside_the_app_routes_need_no_origin() {
        for (method, path) in [
            ("GET", "/api/v1/thing"),
            ("HEAD", "/api/v1/thing"),
            ("POST", "/api/thing"),
            ("POST", "/thing"),
        ] {
            let (status, ..) = send(test_app(state()), method, path, &[]).await;
            assert_eq!(status, StatusCode::OK, "{method} {path}");
        }
    }

    #[tokio::test]
    async fn an_old_app_build_is_checked_before_the_origin() {
        let request = Request::builder()
            .method("POST")
            .uri("/api/v1/thing")
            .header(header::ORIGIN, "https://evil.example.test")
            .body(Body::empty())
            .unwrap();
        let response = test_app(state()).oneshot(request).await.unwrap();
        assert_eq!(response.status(), StatusCode::BAD_REQUEST);
        let body = response.into_body().collect().await.unwrap().to_bytes();
        assert_eq!(&body[..], br#"{"error":"update_required"}"#);
    }

    #[tokio::test]
    async fn every_response_under_api_has_one_no_store() {
        for (method, path, status) in [
            ("GET", "/api/v1/thing", 200),
            ("GET", "/api/thing", 200),
            ("POST", "/api/v1/thing", 403),
            ("GET", "/api/v1/nothing", 404),
            ("GET", "/api/nothing", 404),
            ("TRACE", "/api/thing", 405),
            ("GET", "/api/v1/panic", 500),
        ] {
            let (got, headers, _) = send(test_app(state()), method, path, &[]).await;
            assert_eq!(got.as_u16(), status, "{method} {path}");
            let values: Vec<_> = headers.get_all(header::CACHE_CONTROL).iter().collect();
            assert_eq!(values, ["no-store"], "{method} {path}");
        }
    }

    #[tokio::test]
    async fn a_response_outside_api_has_no_cache_header() {
        for path in ["/thing", "/api", "/apix"] {
            let (_, headers, _) = send(test_app(state()), "GET", path, &[]).await;
            assert!(!headers.contains_key(header::CACHE_CONTROL), "{path}");
        }
    }
}
