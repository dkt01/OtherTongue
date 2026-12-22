//! The app build check (ADR-0015 section 4).
//!
//! The app sends its build number in the `OT-App-Build` header. One layer
//! refuses a request under a live version prefix when the header is missing,
//! is malformed, occurs more than once, or is lower than `OT_MIN_APP_BUILD`.
//!
//! This is not a security control: a client can send any number.

use axum::{
    extract::{Request, State},
    http::{HeaderMap, HeaderName},
    middleware::Next,
    response::{IntoResponse, Response},
};

use crate::error::ApiError;

/// `OT-App-Build`. Header names are not case-sensitive.
pub(crate) const HEADER: HeaderName = HeaderName::from_static("ot-app-build");

/// The live version prefix. All app routes are under it, and the check applies
/// to each path that starts with it, with or without a route.
pub(crate) const LIVE_PREFIX: &str = "/api/v1/";

/// Most digits in a build number. A number of this length always fits a
/// JavaScript safe integer.
const MAX_DIGITS: usize = 15;

/// Description of the `400 update_required` response. Each `/api/v1` operation
/// lists it in its `#[utoipa::path]` annotation (ADR-0015 section 6, rule 5).
/// An operation with more `400` codes names `update_required` in its own text.
pub const UPDATE_REQUIRED_DESCRIPTION: &str =
    "`update_required`: the `OT-App-Build` header is missing, malformed, repeated or too old";

/// Read a build number: 1 to 15 ASCII digits, with no leading zero and no sign.
/// The header and `OT_MIN_APP_BUILD` have the same format.
pub(crate) fn parse(value: &[u8]) -> Option<u64> {
    let valid = (1..=MAX_DIGITS).contains(&value.len())
        && value.first() != Some(&b'0')
        && value.iter().all(u8::is_ascii_digit);
    if !valid {
        return None;
    }
    std::str::from_utf8(value).ok()?.parse().ok()
}

/// Why a request is refused. The client gets the same response for each case.
/// Only the log shows which one it was.
#[derive(Debug, PartialEq, Eq)]
enum Refusal {
    Missing,
    Malformed { length: usize },
    Repeated,
    TooOld { build: u64 },
}

impl Refusal {
    /// Log the case and no other request data. This layer is outside the trace
    /// layer (`finish` in `lib.rs`), so no request span adds the method or the
    /// path to the line.
    fn log(&self) {
        const MESSAGE: &str = "app build refused";
        match *self {
            Self::Missing => tracing::info!(case = "missing", "{MESSAGE}"),
            // The value can hold anything, so only its length is logged.
            Self::Malformed { length } => {
                tracing::info!(case = "malformed", length, "{MESSAGE}");
            }
            Self::Repeated => tracing::info!(case = "repeated", "{MESSAGE}"),
            Self::TooOld { build } => {
                tracing::info!(case = "too_old", build, "{MESSAGE}");
            }
        }
    }
}

fn check(headers: &HeaderMap, minimum: Option<u64>) -> Result<(), Refusal> {
    let mut values = headers.get_all(HEADER).iter();
    let value = values.next().ok_or(Refusal::Missing)?;
    if values.next().is_some() {
        return Err(Refusal::Repeated);
    }
    let build = parse(value.as_bytes()).ok_or(Refusal::Malformed {
        length: value.len(),
    })?;
    if minimum.is_some_and(|minimum| build < minimum) {
        return Err(Refusal::TooOld { build });
    }
    Ok(())
}

/// Middleware: refuse an app request from a build that the server does not
/// accept. The state is `OT_MIN_APP_BUILD`. The body is not read.
pub(crate) async fn require_current_build(
    State(minimum): State<Option<u64>>,
    request: Request,
    next: Next,
) -> Response {
    if request.uri().path().starts_with(LIVE_PREFIX)
        && let Err(refusal) = check(request.headers(), minimum)
    {
        refusal.log();
        return ApiError::UpdateRequired.into_response();
    }
    next.run(request).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        extract::ApiJson,
        finish,
        state::AppState,
        tests::{ORIGIN, state},
    };
    use axum::{
        Router,
        body::{Body, Bytes},
        http::{Method, StatusCode, header},
        routing::get,
    };
    use http_body_util::BodyExt;
    use tower::ServiceExt;

    const MINIMUM: u64 = 100;

    async fn handler() -> &'static str {
        "reached"
    }

    async fn read_json(ApiJson(_): ApiJson<serde_json::Value>) -> &'static str {
        "reached"
    }

    /// Test routes behind the same layers as the real application. One area is
    /// nested, because a nested router sees a path without its prefix.
    fn test_app(minimum: Option<u64>) -> Router {
        let router = Router::new()
            .route("/api/v1/thing", get(handler).post(read_json))
            .nest(
                "/api/v1/area",
                Router::<AppState>::new().route("/thing", get(handler)),
            )
            .route("/api/v10/thing", get(handler));
        finish(router, state().with_min_app_build(minimum))
    }

    fn request(method: Method, path: &str, builds: &[&[u8]]) -> axum::http::request::Builder {
        // The `Origin` check runs after this one, so a request that passes here
        // needs the header.
        let mut request = Request::builder()
            .method(method)
            .uri(path)
            .header(header::ORIGIN, ORIGIN);
        for build in builds {
            request = request.header(HEADER, *build);
        }
        request
    }

    async fn send(app: Router, request: Request) -> (StatusCode, HeaderMap, Vec<u8>) {
        let response = app.oneshot(request).await.unwrap();
        let status = response.status();
        let headers = response.headers().clone();
        let body = response.into_body().collect().await.unwrap().to_bytes();
        (status, headers, body.to_vec())
    }

    async fn get_with(
        app: Router,
        path: &str,
        builds: &[&[u8]],
    ) -> (StatusCode, HeaderMap, Vec<u8>) {
        let request = request(Method::GET, path, builds)
            .body(Body::empty())
            .unwrap();
        send(app, request).await
    }

    fn assert_refused((status, headers, body): (StatusCode, HeaderMap, Vec<u8>)) {
        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert_eq!(headers[header::CONTENT_TYPE], "application/json");
        assert_eq!(headers[header::CACHE_CONTROL], "no-store");
        let body: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(body, serde_json::json!({ "error": "update_required" }));
    }

    fn assert_reached((status, _, body): (StatusCode, HeaderMap, Vec<u8>)) {
        assert_eq!(status, StatusCode::OK);
        assert_eq!(body, b"reached");
    }

    #[test]
    fn a_build_number_is_1_to_15_digits_without_a_leading_zero() {
        for (value, build) in [
            ("1", 1),
            ("42", 42),
            ("100", 100),
            ("999999999999999", 999_999_999_999_999),
        ] {
            assert_eq!(parse(value.as_bytes()), Some(build), "{value}");
        }
    }

    #[test]
    fn other_values_are_not_build_numbers() {
        for value in [
            "",
            "0",
            "01",
            "00",
            "+1",
            "-1",
            "1.0",
            "1e3",
            "0x1",
            " 1",
            "1 ",
            "1,2",
            "abc",
            "12a",
            // 16 digits.
            "1000000000000000",
            "18446744073709551616",
            // Digits that are not ASCII.
            "\u{0967}",
            "\u{ff11}",
        ] {
            assert_eq!(parse(value.as_bytes()), None, "{value:?}");
        }
    }

    #[test]
    fn each_refusal_has_its_own_case() {
        let headers = |builds: &[&str]| {
            let mut headers = HeaderMap::new();
            for build in builds {
                headers.append(HEADER, build.parse().unwrap());
            }
            headers
        };
        let check = |builds: &[&str]| check(&headers(builds), Some(MINIMUM));
        assert_eq!(check(&[]), Err(Refusal::Missing));
        assert_eq!(check(&["v100"]), Err(Refusal::Malformed { length: 4 }));
        assert_eq!(check(&[""]), Err(Refusal::Malformed { length: 0 }));
        assert_eq!(check(&["100", "100"]), Err(Refusal::Repeated));
        assert_eq!(check(&["x", "100"]), Err(Refusal::Repeated));
        assert_eq!(check(&["99"]), Err(Refusal::TooOld { build: 99 }));
        assert_eq!(check(&["100"]), Ok(()));
        assert_eq!(check(&["101"]), Ok(()));
    }

    #[tokio::test]
    async fn a_missing_header_is_refused() {
        assert_refused(get_with(test_app(None), "/api/v1/thing", &[]).await);
    }

    #[tokio::test]
    async fn a_malformed_header_is_refused() {
        let values: [&[u8]; 5] = [b"", b"0", b"abc", b"1000000000000000", b"\xff"];
        for value in values {
            assert_refused(get_with(test_app(None), "/api/v1/thing", &[value]).await);
        }
    }

    #[tokio::test]
    async fn a_repeated_header_is_refused() {
        assert_refused(get_with(test_app(None), "/api/v1/thing", &[b"100", b"100"]).await);
        // The name is not case-sensitive, so these are two fields of one header.
        let request = Request::builder()
            .uri("/api/v1/thing")
            .header("OT-App-Build", "100")
            .header("ot-app-build", "101")
            .body(Body::empty())
            .unwrap();
        assert_refused(send(test_app(None), request).await);
    }

    #[tokio::test]
    async fn a_build_below_the_minimum_is_refused() {
        for value in [b"1".as_slice(), b"99"] {
            assert_refused(get_with(test_app(Some(MINIMUM)), "/api/v1/thing", &[value]).await);
        }
    }

    #[tokio::test]
    async fn a_build_at_or_above_the_minimum_reaches_the_handler() {
        for value in [b"100".as_slice(), b"101", b"999999999999999"] {
            assert_reached(get_with(test_app(Some(MINIMUM)), "/api/v1/thing", &[value]).await);
        }
    }

    #[tokio::test]
    async fn without_a_minimum_every_valid_build_reaches_the_handler() {
        assert_reached(get_with(test_app(None), "/api/v1/thing", &[b"1"]).await);
    }

    #[tokio::test]
    async fn the_header_name_is_not_case_sensitive() {
        let request = Request::builder()
            .uri("/api/v1/thing")
            .header("OT-APP-BUILD", "100")
            .body(Body::empty())
            .unwrap();
        assert_reached(send(test_app(Some(MINIMUM)), request).await);
    }

    #[tokio::test]
    async fn a_nested_router_is_checked() {
        assert_refused(get_with(test_app(None), "/api/v1/area/thing", &[]).await);
        assert_reached(get_with(test_app(None), "/api/v1/area/thing", &[b"1"]).await);
    }

    #[tokio::test]
    async fn the_check_comes_before_not_found() {
        for path in ["/api/v1/", "/api/v1/does-not-exist"] {
            assert_refused(get_with(test_app(None), path, &[]).await);
            let (status, _, _) = get_with(test_app(None), path, &[b"1"]).await;
            assert_eq!(status, StatusCode::NOT_FOUND);
        }
    }

    #[tokio::test]
    async fn the_check_comes_before_method_not_allowed() {
        let delete = |builds: &[&[u8]]| {
            request(Method::DELETE, "/api/v1/thing", builds)
                .body(Body::empty())
                .unwrap()
        };
        assert_refused(send(test_app(None), delete(&[])).await);
        let (status, _, _) = send(test_app(None), delete(&[b"1"])).await;
        assert_eq!(status, StatusCode::METHOD_NOT_ALLOWED);
    }

    #[tokio::test]
    async fn the_check_comes_before_body_parsing() {
        // A wrong content type and a body that fails when it is read. An old
        // build gets "update needed", not an error about its body.
        let post = |builds: &[&[u8]], content_type: &str| {
            let broken =
                futures_util::stream::iter([Err::<Bytes, _>(std::io::Error::other("reset"))]);
            request(Method::POST, "/api/v1/thing", builds)
                .header(header::CONTENT_TYPE, content_type)
                .body(Body::from_stream(broken))
                .unwrap()
        };
        for content_type in ["text/plain", "application/json"] {
            assert_refused(send(test_app(None), post(&[], content_type)).await);
        }
        let (status, _, _) = send(test_app(None), post(&[b"1"], "text/plain")).await;
        assert_eq!(status, StatusCode::UNSUPPORTED_MEDIA_TYPE);
    }

    #[tokio::test]
    async fn the_operations_routes_are_exempt() {
        let builds: [&[&[u8]]; 4] = [&[], &[b"abc"], &[b"1", b"1"], &[b"1"]];
        for path in ["/api/health", "/api/openapi.json"] {
            for builds in builds {
                let app = crate::app(state().with_min_app_build(Some(MINIMUM)));
                let (status, _, _) = get_with(app, path, builds).await;
                assert_eq!(status, StatusCode::OK, "{path} {builds:?}");
            }
        }
    }

    #[tokio::test]
    async fn the_real_router_has_the_check() {
        let app = crate::app(state());
        assert_refused(get_with(app, "/api/v1/auth/session", &[]).await);
    }

    #[tokio::test]
    async fn a_path_outside_the_live_prefix_is_not_checked() {
        assert_reached(get_with(test_app(Some(MINIMUM)), "/api/v10/thing", &[]).await);
        for path in ["/api/v1", "/api/does-not-exist", "/"] {
            let (status, _, _) = get_with(test_app(Some(MINIMUM)), path, &[]).await;
            assert_eq!(status, StatusCode::NOT_FOUND, "{path}");
        }
    }
}
