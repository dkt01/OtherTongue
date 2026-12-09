//! Request extractors that reject with [`ApiError`].
//!
//! Handlers use these, not `axum::Json`, `Query` or `Path`, for their input.
//! The axum extractors reject with plain text.

use axum::{
    Json,
    extract::{FromRequest, FromRequestParts, Path, Query, Request},
    http::request::Parts,
};
use serde::de::DeserializeOwned;

use crate::error::ApiError;

/// JSON request body. Needs `Content-Type: application/json`.
#[derive(Debug)]
pub struct ApiJson<T>(pub T);

impl<S, T> FromRequest<S> for ApiJson<T>
where
    S: Send + Sync,
    T: DeserializeOwned,
{
    type Rejection = ApiError;

    async fn from_request(request: Request, state: &S) -> Result<Self, ApiError> {
        let Json(value) = Json::<T>::from_request(request, state).await?;
        Ok(Self(value))
    }
}

/// Query string parameters.
#[derive(Debug)]
pub struct ApiQuery<T>(pub T);

impl<S, T> FromRequestParts<S> for ApiQuery<T>
where
    S: Send + Sync,
    T: DeserializeOwned,
{
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, ApiError> {
        let Query(value) = Query::<T>::from_request_parts(parts, state).await?;
        Ok(Self(value))
    }
}

/// Path parameters.
#[derive(Debug)]
pub struct ApiPath<T>(pub T);

impl<S, T> FromRequestParts<S> for ApiPath<T>
where
    S: Send + Sync,
    T: DeserializeOwned + Send,
{
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, ApiError> {
        let Path(value) = Path::<T>::from_request_parts(parts, state).await?;
        Ok(Self(value))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{BODY_LIMIT, finish, tests::state};
    use axum::{
        Router,
        body::{Body, Bytes},
        http::{Method, StatusCode, header},
        routing::{get, post},
    };
    use http_body_util::BodyExt;
    use serde::Deserialize;
    use tower::ServiceExt;

    #[derive(Deserialize)]
    struct Input {
        name: String,
    }

    #[derive(Deserialize)]
    struct Page {
        limit: u32,
    }

    async fn echo_json(ApiJson(input): ApiJson<Input>) -> String {
        input.name
    }

    async fn echo_query(ApiQuery(page): ApiQuery<Page>) -> String {
        page.limit.to_string()
    }

    async fn echo_path(ApiPath(id): ApiPath<u32>) -> String {
        id.to_string()
    }

    async fn panics() -> &'static str {
        panic!("detail-that-must-not-leak")
    }

    /// Test routes behind the same layers as the real application.
    fn test_app() -> Router {
        let router = Router::new()
            .route("/json", post(echo_json))
            .route("/query", get(echo_query))
            .route("/path/{id}", get(echo_path))
            // A server bug: the handler expects a parameter that the route does not have.
            .route("/no-param", get(echo_path))
            .route("/panic", get(panics));
        finish(router, state())
    }

    async fn send(app: Router, request: Request) -> (StatusCode, String, Vec<u8>) {
        let response = app.oneshot(request).await.unwrap();
        let status = response.status();
        let content_type = response
            .headers()
            .get(header::CONTENT_TYPE)
            .map(|v| v.to_str().unwrap().to_owned())
            .unwrap_or_default();
        let body = response.into_body().collect().await.unwrap().to_bytes();
        (status, content_type, body.to_vec())
    }

    fn post_json(content_type: Option<&str>, body: impl Into<Body>) -> Request {
        let mut request = Request::builder().method(Method::POST).uri("/json");
        if let Some(content_type) = content_type {
            request = request.header(header::CONTENT_TYPE, content_type);
        }
        request.body(body.into()).unwrap()
    }

    fn get_request(uri: &str) -> Request {
        Request::builder().uri(uri).body(Body::empty()).unwrap()
    }

    /// A valid body of exactly `len` bytes.
    fn body_of_len(len: usize) -> String {
        let frame = r#"{"name":""}"#.len();
        format!(r#"{{"name":"{}"}}"#, "a".repeat(len - frame))
    }

    async fn assert_error(request: Request, status: StatusCode, code: &str) {
        let (got_status, content_type, body) = send(test_app(), request).await;
        assert_eq!(got_status, status);
        assert_eq!(content_type, "application/json");
        let body: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(body, serde_json::json!({ "error": code }));
    }

    #[tokio::test]
    async fn valid_input_reaches_the_handler() {
        let cases = [
            (
                post_json(Some("application/json"), r#"{"name":"asha"}"#),
                "asha",
            ),
            (get_request("/query?limit=5"), "5"),
            (get_request("/path/7"), "7"),
        ];
        for (request, expected) in cases {
            let (status, _, body) = send(test_app(), request).await;
            assert_eq!(status, StatusCode::OK);
            assert_eq!(body, expected.as_bytes());
        }
    }

    #[tokio::test]
    async fn bad_json_syntax_is_invalid_json() {
        for body in ["{", "", "name=asha", r#"{"name":"a"} x"#] {
            let request = post_json(Some("application/json"), body);
            assert_error(request, StatusCode::BAD_REQUEST, "invalid_json").await;
        }
    }

    #[tokio::test]
    async fn json_of_the_wrong_shape_is_invalid_body() {
        for body in ["{}", r#"{"name":1}"#, "[]", "null"] {
            let request = post_json(Some("application/json"), body);
            assert_error(request, StatusCode::UNPROCESSABLE_ENTITY, "invalid_body").await;
        }
    }

    #[tokio::test]
    async fn wrong_or_missing_content_type_is_unsupported_media_type() {
        for content_type in [
            None,
            Some("text/plain"),
            Some("application/x-www-form-urlencoded"),
        ] {
            let request = post_json(content_type, r#"{"name":"asha"}"#);
            assert_error(
                request,
                StatusCode::UNSUPPORTED_MEDIA_TYPE,
                "unsupported_media_type",
            )
            .await;
        }
    }

    #[tokio::test]
    async fn body_at_the_limit_is_accepted() {
        let request = post_json(Some("application/json"), body_of_len(BODY_LIMIT));
        let (status, _, _) = send(test_app(), request).await;
        assert_eq!(status, StatusCode::OK);
    }

    #[tokio::test]
    async fn body_over_the_limit_is_payload_too_large() {
        let request = post_json(Some("application/json"), body_of_len(BODY_LIMIT + 1));
        assert_error(request, StatusCode::PAYLOAD_TOO_LARGE, "payload_too_large").await;
    }

    #[tokio::test]
    async fn chunked_body_over_the_limit_is_payload_too_large() {
        // A stream has no known length, so the limit applies while the body is read.
        let body = body_of_len(BODY_LIMIT + 1).into_bytes();
        let chunks: Vec<Result<Bytes, std::io::Error>> = body
            .chunks(64 * 1024)
            .map(|chunk| Ok(Bytes::copy_from_slice(chunk)))
            .collect();
        let body = Body::from_stream(futures_util::stream::iter(chunks));
        let request = post_json(Some("application/json"), body);
        assert_error(request, StatusCode::PAYLOAD_TOO_LARGE, "payload_too_large").await;
    }

    #[tokio::test]
    async fn body_that_cannot_be_read_is_bad_request() {
        let broken = futures_util::stream::iter([Err::<Bytes, _>(std::io::Error::other("reset"))]);
        let request = post_json(Some("application/json"), Body::from_stream(broken));
        assert_error(request, StatusCode::BAD_REQUEST, "bad_request").await;
    }

    #[tokio::test]
    async fn bad_query_is_invalid_query() {
        for uri in ["/query", "/query?limit=many", "/query?limit=-1"] {
            assert_error(get_request(uri), StatusCode::BAD_REQUEST, "invalid_query").await;
        }
    }

    #[tokio::test]
    async fn bad_path_parameter_is_invalid_path() {
        for uri in ["/path/abc", "/path/-1", "/path/%FF"] {
            assert_error(get_request(uri), StatusCode::BAD_REQUEST, "invalid_path").await;
        }
    }

    #[tokio::test]
    async fn path_extractor_on_a_route_without_a_parameter_is_internal() {
        assert_error(
            get_request("/no-param"),
            StatusCode::INTERNAL_SERVER_ERROR,
            "internal",
        )
        .await;
    }

    #[tokio::test]
    async fn handler_panic_is_internal_without_the_panic_message() {
        assert_error(
            get_request("/panic"),
            StatusCode::INTERNAL_SERVER_ERROR,
            "internal",
        )
        .await;
    }
}
