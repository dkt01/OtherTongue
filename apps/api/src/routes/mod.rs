//! HTTP routes. Each module holds the handlers and types of one area.

mod health;
mod openapi;

use utoipa::OpenApi;
use utoipa_axum::{router::OpenApiRouter, routes};

use crate::state::AppState;

/// Document header. The paths and schemas come from the routes below.
#[derive(OpenApi)]
#[openapi(info(title = "Other Tongue API"))]
struct ApiDoc;

/// All routes of the API, with their full paths. The state is not set yet.
///
/// Register each handler with `routes!`. It adds the route and its OpenAPI
/// entry together, from one `#[utoipa::path]` annotation.
pub(crate) fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::with_openapi(ApiDoc::openapi())
        .routes(routes!(health::health))
        .routes(routes!(openapi::openapi_json))
}
