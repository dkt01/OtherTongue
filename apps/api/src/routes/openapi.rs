//! The OpenAPI document.

use std::sync::LazyLock;

use axum::Json;
use utoipa::openapi::OpenApi;

/// Built once, from the same router that serves the requests.
static DOCUMENT: LazyLock<OpenApi> = LazyLock::new(|| super::router().split_for_parts().1);

/// `GET /api/openapi.json`. Public: it needs no sign-in and gives no user data.
#[utoipa::path(
    get,
    path = "/api/openapi.json",
    responses((status = OK, description = "The OpenAPI 3.1 document of this API", body = Object)),
)]
pub(crate) async fn openapi_json() -> Json<&'static OpenApi> {
    Json(&DOCUMENT)
}
