//! HTTP routes. Each module holds the handlers and types of one area.

mod auth;
mod health;
mod openapi;

use utoipa::OpenApi;
use utoipa_axum::{router::OpenApiRouter, routes};

use crate::auth::role::Role;
use crate::state::AppState;

/// Document header. The paths and schemas come from the routes below.
/// `Role` is listed here as well, so the document has all its values.
///
/// The description names the `OT-App-Build` header. The operations do not list
/// it as a parameter, because then each call of the client would need it
/// (ADR-0015 section 6, rule 4).
#[derive(OpenApi)]
#[openapi(
    info(
        title = "Other Tongue API",
        description = "Other Tongue back end API.\n\n\
            Each request to a path under `/api/v1/` must have the header `OT-App-Build`: \
            the build number of the app, 1 to 15 digits with no leading zero. \
            Without it, or when the build is too old, the response is `400` with the \
            error code `update_required`. See \
            [ADR-0015](https://github.com/dkt01/OtherTongue/blob/main/docs/adr/0015-api-versioning.md)."
    ),
    components(schemas(Role))
)]
struct ApiDoc;

/// All routes of the API, with their full paths. The state is not set yet.
///
/// Register each handler with `routes!`. It adds the route and its OpenAPI
/// entry together, from one `#[utoipa::path]` annotation.
pub(crate) fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::with_openapi(ApiDoc::openapi())
        .routes(routes!(health::health))
        .routes(routes!(openapi::openapi_json))
        .merge(auth::router())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::app_build::UPDATE_REQUIRED_DESCRIPTION;
    use crate::error::ErrorBody;
    use serde_json::Value;

    /// Routes that need no `OT-App-Build` header (ADR-0015 section 1, rule 2).
    const UNVERSIONED: [&str; 2] = ["/api/health", "/api/openapi.json"];

    fn json(document: &utoipa::openapi::OpenApi) -> Value {
        serde_json::to_value(document).unwrap()
    }

    /// Each operation of the document, with its path and method.
    fn operations(document: &Value) -> Vec<(String, &Value)> {
        let mut found = Vec::new();
        for (path, item) in document["paths"].as_object().unwrap() {
            for (method, operation) in item.as_object().unwrap() {
                if operation.get("responses").is_some() {
                    found.push((format!("{method} {path}"), operation));
                }
            }
        }
        found
    }

    /// `/api/v1` operations whose `400` response does not name `update_required`
    /// or does not have an `ErrorBody` as its JSON content.
    fn without_update_required(document: &Value) -> Vec<String> {
        operations(document)
            .into_iter()
            .filter(|(name, operation)| {
                let response = &operation["responses"]["400"];
                let named = response["description"]
                    .as_str()
                    .is_some_and(|text| text.contains("update_required"));
                let error_body = response["content"]["application/json"]["schema"]["$ref"]
                    == "#/components/schemas/ErrorBody";
                name.contains(" /api/v1/") && !(named && error_body)
            })
            .map(|(name, _)| name)
            .collect()
    }

    /// All 4 values are in the document before the first path that sends them
    /// (ADR-0015 section 2, rule 2; `docs/specs/auth.md` section 5.1).
    #[test]
    fn the_role_enum_lists_all_its_values() {
        let document = json(&router().split_for_parts().1);
        assert_eq!(
            document["components"]["schemas"]["Role"]["enum"],
            serde_json::json!(["student", "teacher", "admin", "reviewer"])
        );
    }

    #[test]
    fn the_description_names_the_header_and_links_the_decision() {
        let document = json(&router().split_for_parts().1);
        let description = document["info"]["description"].as_str().unwrap();
        assert!(description.contains("`OT-App-Build`"), "{description}");
        assert!(description.contains("update_required"), "{description}");
        assert!(
            description.contains("docs/adr/0015-api-versioning.md"),
            "{description}"
        );
    }

    #[test]
    fn no_operation_lists_the_header_as_a_parameter() {
        let document = json(&router().split_for_parts().1);
        for (name, operation) in operations(&document) {
            let parameters = operation["parameters"].to_string().to_ascii_lowercase();
            assert!(!parameters.contains("ot-app-build"), "{name}");
        }
    }

    #[test]
    fn every_route_is_versioned_or_a_known_operations_route() {
        let document = json(&router().split_for_parts().1);
        for path in document["paths"].as_object().unwrap().keys() {
            assert!(
                path.starts_with("/api/v1/") || UNVERSIONED.contains(&path.as_str()),
                "{path}: put it under /api/v1/, or amend ADR-0015"
            );
        }
    }

    #[test]
    fn every_versioned_operation_lists_update_required() {
        let document = json(&router().split_for_parts().1);
        assert_eq!(without_update_required(&document), Vec::<String>::new());
    }

    /// No `/api/v1` route exists yet, so this checks the rule on test routes.
    #[test]
    fn the_update_required_rule_finds_a_missing_response() {
        #[utoipa::path(
            get,
            path = "/api/v1/listed",
            responses(
                (status = OK, description = "Done"),
                (status = BAD_REQUEST, description = UPDATE_REQUIRED_DESCRIPTION, body = ErrorBody),
            ),
        )]
        async fn listed() {}

        #[utoipa::path(
            get,
            path = "/api/v1/unlisted",
            responses((status = OK, description = "Done")),
        )]
        async fn unlisted() {}

        #[utoipa::path(
            get,
            path = "/api/v1/without-body",
            responses((status = BAD_REQUEST, description = UPDATE_REQUIRED_DESCRIPTION)),
        )]
        async fn without_body() {}

        let router = OpenApiRouter::<AppState>::new()
            .routes(routes!(listed))
            .routes(routes!(unlisted))
            .routes(routes!(without_body));
        let document = json(&router.split_for_parts().1);
        assert_eq!(
            without_update_required(&document),
            ["get /api/v1/unlisted", "get /api/v1/without-body"]
        );
    }
}
