//! HTTP routes. Each module holds the handlers and types of one area.

// Use the same registration in all builds. Tests also check each handler's
// signature against the annotation for that handler.
macro_rules! routes {
    ($($handler:path),+ $(,)?) => {{
        $(
            #[cfg(test)]
            {
                let registration: utoipa_axum::router::UtoipaMethodRouter<crate::state::AppState> =
                    utoipa_axum::routes!($handler);
                crate::routes::tests::assert_handler_input($handler, &registration.1);
            }
        )+
        utoipa_axum::routes!($($handler),+)
    }};
}

mod auth;
mod auth_email;
mod auth_recovery;
mod contact;
mod health;
mod input;
mod openapi;
mod problem_reports;
mod review;
mod sync;

use utoipa::OpenApi;
use utoipa_axum::router::OpenApiRouter;

use crate::auth::role::Role;
use crate::error::ErrorBody;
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
    components(schemas(Role, ErrorBody)),
    modifiers(&SessionCookie)
)]
struct ApiDoc;

/// The security scheme of the session cookie, for the routes that need a
/// signed-in user.
struct SessionCookie;

impl utoipa::Modify for SessionCookie {
    fn modify(&self, openapi: &mut utoipa::openapi::OpenApi) {
        use utoipa::openapi::security::{ApiKey, ApiKeyValue, SecurityScheme};
        openapi
            .components
            .get_or_insert_with(Default::default)
            .add_security_scheme(
                "session_cookie",
                // The name in production. Local development drops the prefix.
                SecurityScheme::ApiKey(ApiKey::Cookie(ApiKeyValue::with_description(
                    "__Host-ot_session",
                    "The session cookie that sign-up and sign-in set. The browser sends it. \
                 With `http` on localhost the name is `ot_session`.",
                ))),
            );
    }
}

/// Adds the `503 database_unavailable` response to each `/api/v1/` operation
/// that lists a `500`: those touch the database, so they can wait for a
/// connection or run into the statement timeout (`db::is_overload`). An
/// operation with its own `503` keeps it, and its description gets the extra
/// code.
struct DatabaseUnavailable;

const DATABASE_UNAVAILABLE_DESCRIPTION: &str = "`database_unavailable`: no database connection came free in time, or a query took too long. Try again later";

impl utoipa::Modify for DatabaseUnavailable {
    fn modify(&self, openapi: &mut utoipa::openapi::OpenApi) {
        use utoipa::openapi::{ContentBuilder, Ref, RefOr, ResponseBuilder};
        for (path, item) in openapi.paths.paths.iter_mut() {
            if !path.starts_with("/api/v1/") {
                continue;
            }
            let operations = [
                &mut item.get,
                &mut item.put,
                &mut item.post,
                &mut item.delete,
                &mut item.patch,
            ];
            for operation in operations.into_iter().flatten() {
                if !operation.responses.responses.contains_key("500") {
                    continue;
                }
                match operation.responses.responses.get_mut("503") {
                    Some(RefOr::T(response)) => {
                        response.description = format!(
                            "{}. Or {DATABASE_UNAVAILABLE_DESCRIPTION}",
                            response.description.trim_end_matches('.')
                        );
                    }
                    Some(RefOr::Ref(_)) => {}
                    None => {
                        let response = ResponseBuilder::new()
                            .description(DATABASE_UNAVAILABLE_DESCRIPTION)
                            .content(
                                "application/json",
                                ContentBuilder::new()
                                    .schema(Some(Ref::from_schema_name("ErrorBody")))
                                    .build(),
                            )
                            .build();
                        operation
                            .responses
                            .responses
                            .insert("503".to_string(), RefOr::T(response));
                    }
                }
            }
        }
    }
}

/// All routes of the API, with their full paths. `app()` sets the state with
/// `with_state`.
///
/// Register each handler with `routes!`. It adds the route and its OpenAPI
/// entry together, from one `#[utoipa::path]` annotation.
pub(crate) fn router() -> OpenApiRouter<AppState> {
    let mut router = routes();
    // These modifiers need the operations, which are added after ApiDoc.
    utoipa::Modify::modify(&input::InputRejections, router.get_openapi_mut());
    utoipa::Modify::modify(&DatabaseUnavailable, router.get_openapi_mut());
    router
}

fn routes() -> OpenApiRouter<AppState> {
    OpenApiRouter::with_openapi(ApiDoc::openapi())
        .routes(routes!(health::health))
        .routes(routes!(openapi::openapi_json))
        .routes(routes!(contact::contact))
        .merge(auth::router())
        .merge(problem_reports::router())
        .merge(review::router())
        .merge(sync::router())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::app_build::UPDATE_REQUIRED_DESCRIPTION;
    use crate::error::ErrorBody;
    use crate::extract::{ApiJson, ApiPath, ApiQuery};
    use crate::origin::BAD_ORIGIN_DESCRIPTION;
    use axum::body::Body;
    use axum::handler::Handler;
    use axum::http::{Request, StatusCode};
    use serde_json::Value;
    use std::any::type_name;
    use tower::ServiceExt;
    use utoipa::openapi::path::Paths;

    use super::input::Input;

    /// Routes that need no `OT-App-Build` header (ADR-0015 section 1, rule 2).
    const UNVERSIONED: [&str; 2] = ["/api/health", "/api/openapi.json"];

    #[test]
    fn the_clip_body_is_binary() {
        let (_, document) = router().split_for_parts();
        let path = "/api/v1/review/assignments/{assignment_id}/items/{item_id}/audio";
        assert_eq!(
            json(&document)["paths"][path]["get"]["responses"]["200"]["content"]["audio/webm"]["schema"],
            serde_json::json!({ "type": "string", "format": "binary" })
        );
    }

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

    fn documents_input(item: &Value, operation: &Value, input: Input) -> bool {
        let has_parameter = |location: &str| {
            [&item["parameters"], &operation["parameters"]]
                .into_iter()
                .filter_map(Value::as_array)
                .flatten()
                .any(|parameter| parameter["in"] == location)
        };
        match input {
            Input::Json => operation["requestBody"]["content"]
                .as_object()
                .is_some_and(|content| {
                    content.keys().any(|media_type| {
                        media_type == "application/json" || media_type.ends_with("+json")
                    })
                }),
            Input::Path => has_parameter("path"),
            Input::Query => has_parameter("query"),
        }
    }

    pub(super) fn assert_handler_input<H, T>(_: H, paths: &Paths)
    where
        H: Handler<T, AppState>,
    {
        // Axum infers T from the handler arguments. Use fully qualified type
        // names from the same compiler, including extractors inside Result.
        let signature = type_name::<T>();
        let document = serde_json::json!({ "paths": paths });
        for (input, extractor) in [
            (Input::Json, type_name::<ApiJson<()>>()),
            (Input::Path, type_name::<ApiPath<()>>()),
            (Input::Query, type_name::<ApiQuery<()>>()),
        ] {
            let (extractor, _) = extractor.split_once('<').unwrap();
            if !signature
                .split(['(', ')', '<', '>', ',', ' '])
                .any(|ty| ty == extractor)
            {
                continue;
            }
            let marker = serde_json::json!(input);
            for (name, operation) in operations(&document) {
                let (_, path) = name.split_once(' ').unwrap();
                assert!(
                    documents_input(&document["paths"][path], operation, input),
                    "{name}: {marker} input is missing from the OpenAPI annotation"
                );
                assert!(
                    operation[input::INPUT_REJECTIONS]
                        .as_array()
                        .is_some_and(|inputs| inputs.contains(&marker)),
                    "{name}: {marker} input is missing from x-input-rejections"
                );
            }
        }
    }

    /// Take the required errors from the documented input, independent of
    /// the input rejections named in the annotation.
    fn missing_input_rejections(document: &Value) -> Vec<String> {
        const JSON_ERRORS: [(&str, &str); 5] = [
            ("400", "invalid_json"),
            ("400", "bad_request"),
            ("413", "payload_too_large"),
            ("415", "unsupported_media_type"),
            ("422", "invalid_body"),
        ];

        let mut missing = Vec::new();
        for (name, operation) in operations(document) {
            let (_, path) = name.split_once(' ').unwrap();
            let item = &document["paths"][path];
            let mut required = Vec::new();
            if documents_input(item, operation, Input::Json) {
                required.extend(JSON_ERRORS);
            }
            if documents_input(item, operation, Input::Path) || path.contains('{') {
                required.push(("400", "invalid_path"));
            }
            if documents_input(item, operation, Input::Query) {
                required.push(("400", "invalid_query"));
            }
            for (status, code) in required {
                let response = &operation["responses"][status];
                let names_code = response["description"]
                    .as_str()
                    .is_some_and(|text| text.contains(&format!("`{code}`")));
                let has_schema = response["content"]["application/json"]["schema"]["$ref"]
                    == "#/components/schemas/ErrorBody";
                if !names_code || !has_schema {
                    missing.push(format!("{name}: {status} {code}"));
                }
            }
        }
        missing
    }

    #[test]
    fn every_operation_with_input_documents_its_rejections() {
        let document = json(&router().split_for_parts().1);
        assert_eq!(
            document["components"]["schemas"]["ErrorBody"]["properties"]["error"]["type"],
            "string"
        );
        assert_eq!(missing_input_rejections(&document), Vec::<String>::new());
        for (name, operation) in operations(&document) {
            assert!(operation.get(input::INPUT_REJECTIONS).is_none(), "{name}");
        }
    }

    #[test]
    #[should_panic(
        expected = "get /api/v1/undocumented: \"Query\" input is missing from the OpenAPI annotation"
    )]
    fn the_input_rule_finds_an_extractor_with_no_input_declaration_or_marker() {
        #[utoipa::path(
            method(get, head),
            path = "/api/v1/undocumented",
            responses((status = OK, description = "Done")),
        )]
        async fn undocumented(
            _: Result<ApiQuery<std::collections::HashMap<String, String>>, crate::error::ApiError>,
        ) {
        }

        let _router = OpenApiRouter::<AppState>::new().routes(routes!(undocumented));
    }

    #[test]
    fn the_input_rule_finds_missing_codes_and_schemas() {
        let mut document = json(&router().split_for_parts().1);
        let paths = &mut document["paths"];
        paths["/api/v1/review/answers/{client_answer_id}"]["put"]["responses"]["400"]["description"] =
            Value::from("`update_required`, `invalid_path`, `bad_request`");
        paths["/api/v1/review/assignments/{assignment_id}/items/{item_id}/audio"]["get"]["responses"]
            ["400"]["description"] = Value::from("`update_required`");
        paths["/api/v1/auth/signup"]["post"]["responses"]["415"]["content"] = Value::Null;
        paths["/api/v1/sync/events"]["get"]["responses"]["400"]["description"] =
            Value::from("`update_required`");

        let mut missing = missing_input_rejections(&document);
        missing.sort();
        assert_eq!(
            missing,
            [
                "get /api/v1/review/assignments/{assignment_id}/items/{item_id}/audio: 400 invalid_path",
                "get /api/v1/sync/events: 400 invalid_query",
                "post /api/v1/auth/signup: 415 unsupported_media_type",
                "put /api/v1/review/answers/{client_answer_id}: 400 invalid_json",
            ]
        );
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

    /// Every `/api/v1/` operation that lists a `500` has a `503` with an
    /// `ErrorBody` that names `database_unavailable`. The contact route does
    /// not touch the database, and has neither.
    #[test]
    fn every_versioned_operation_lists_database_unavailable() {
        let document = json(&router().split_for_parts().1);
        for (name, operation) in operations(&document) {
            if !name.contains(" /api/v1/") {
                continue;
            }
            if operation["responses"].get("500").is_none() {
                assert!(operation["responses"].get("503").is_none(), "{name}");
                continue;
            }
            let response = &operation["responses"]["503"];
            assert!(
                response["description"]
                    .as_str()
                    .is_some_and(|text| text.contains("database_unavailable")),
                "{name}"
            );
            assert_eq!(
                response["content"]["application/json"]["schema"]["$ref"],
                "#/components/schemas/ErrorBody",
                "{name}"
            );
        }
    }

    #[test]
    fn the_contact_route_has_no_503() {
        let document = json(&router().split_for_parts().1);
        let operation = &document["paths"]["/api/v1/contact"]["get"];
        assert!(operation["responses"].get("503").is_none());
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

    /// The rule on test routes that break it.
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

    /// The `Origin` check covers `/api/v1/` only, so no other operation may
    /// change state.
    #[test]
    fn every_unversioned_operation_is_a_read() {
        let document = json(&router().split_for_parts().1);
        for (name, _) in operations(&document) {
            let reads = name.starts_with("get ") || name.starts_with("head ");
            assert!(
                reads || name.contains(" /api/v1/"),
                "{name}: put it under /api/v1/, so the `Origin` check covers it"
            );
        }
    }

    /// `/api/v1` operations that can change state and whose `403` response
    /// does not name `bad_origin` or does not have an `ErrorBody`.
    fn without_bad_origin(document: &Value) -> Vec<String> {
        operations(document)
            .into_iter()
            .filter(|(name, operation)| {
                let response = &operation["responses"]["403"];
                let named = response["description"]
                    .as_str()
                    .is_some_and(|text| text.contains("`bad_origin`"));
                let error_body = response["content"]["application/json"]["schema"]["$ref"]
                    == "#/components/schemas/ErrorBody";
                let reads = name.starts_with("get ") || name.starts_with("head ");
                !reads && name.contains(" /api/v1/") && !(named && error_body)
            })
            .map(|(name, _)| name)
            .collect()
    }

    #[test]
    fn every_state_changing_operation_lists_bad_origin() {
        let document = json(&router().split_for_parts().1);
        assert_eq!(without_bad_origin(&document), Vec::<String>::new());
    }

    #[test]
    fn the_bad_origin_rule_finds_a_missing_response() {
        #[utoipa::path(
            post,
            path = "/api/v1/listed",
            responses((status = FORBIDDEN, description = BAD_ORIGIN_DESCRIPTION, body = ErrorBody)),
        )]
        async fn listed() {}

        #[utoipa::path(
            post,
            path = "/api/v1/unlisted",
            responses((status = OK, description = "Done")),
        )]
        async fn unlisted() {}

        #[utoipa::path(
            put,
            path = "/api/v1/other-code",
            responses((status = FORBIDDEN, description = "`invalid_invite`", body = ErrorBody)),
        )]
        async fn other_code() {}

        #[utoipa::path(
            delete,
            path = "/api/v1/without-body",
            responses((status = FORBIDDEN, description = BAD_ORIGIN_DESCRIPTION)),
        )]
        async fn without_body() {}

        #[utoipa::path(
            get,
            path = "/api/v1/read",
            responses((status = OK, description = "Done")),
        )]
        async fn read() {}

        let router = OpenApiRouter::<AppState>::new()
            .routes(routes!(listed))
            .routes(routes!(unlisted))
            .routes(routes!(other_code))
            .routes(routes!(without_body))
            .routes(routes!(read));
        let document = json(&router.split_for_parts().1);
        let mut found = without_bad_origin(&document);
        found.sort();
        assert_eq!(
            found,
            [
                "delete /api/v1/without-body",
                "post /api/v1/unlisted",
                "put /api/v1/other-code"
            ]
        );
    }

    /// Each auth operation with a rate limit documents the refusal and its
    /// header (`docs/specs/auth.md` section 6.2). Sign-out has no limit.
    #[test]
    fn every_limited_auth_operation_lists_429_with_retry_after() {
        let document = json(&router().split_for_parts().1);
        let mut limited = 0;
        for (name, operation) in operations(&document) {
            if !name.starts_with("post /api/v1/auth/") {
                continue;
            }
            let response = &operation["responses"]["429"];
            if name == "post /api/v1/auth/logout" {
                assert!(response.is_null(), "{name}");
                continue;
            }
            limited += 1;
            assert!(
                response["description"]
                    .as_str()
                    .is_some_and(|text| text.contains("`rate_limited`")),
                "{name}"
            );
            assert!(response["headers"]["Retry-After"].is_object(), "{name}");
            assert_eq!(
                response["content"]["application/json"]["schema"]["$ref"],
                "#/components/schemas/ErrorBody",
                "{name}"
            );
        }
        assert_eq!(limited, 8);
    }

    /// Routes that need no session (`docs/specs/auth.md` section 7.2). Each
    /// other route must take `CurrentUser`. Add a route here only when it
    /// must work for a user who is not signed in.
    const PUBLIC: [&str; 9] = [
        "get /api/health",
        "get /api/openapi.json",
        "get /api/v1/contact",
        "post /api/v1/auth/signup",
        "post /api/v1/auth/login",
        "post /api/v1/auth/recover",
        "post /api/v1/auth/email/verify",
        "post /api/v1/auth/reset/request",
        "post /api/v1/auth/reset/confirm",
    ];

    /// The operations that are not public and that answer a request without a
    /// session with something else than `401 unauthenticated`.
    async fn without_current_user(router: OpenApiRouter<AppState>) -> Vec<String> {
        let (router, document) = router.split_for_parts();
        let document = json(&document);
        let app = crate::finish(router, crate::tests::state());
        let mut found = Vec::new();
        for (name, _) in operations(&document) {
            if PUBLIC.contains(&name.as_str()) {
                continue;
            }
            let (method, path) = name.split_once(' ').unwrap();
            let mut request = Request::builder()
                .method(method.to_uppercase().as_str())
                .uri(path);
            if path.starts_with("/api/v1/") {
                request = request
                    .header("OT-App-Build", "5000")
                    .header("origin", crate::tests::ORIGIN);
            }
            let request = request
                .header("content-type", "application/json")
                .body(Body::from("{}"))
                .unwrap();
            let response = app.clone().oneshot(request).await.unwrap();
            let status = response.status();
            let bytes = http_body_util::BodyExt::collect(response.into_body())
                .await
                .unwrap()
                .to_bytes();
            let body: serde_json::Value = serde_json::from_slice(&bytes).unwrap_or_default();
            if status != StatusCode::UNAUTHORIZED || body["error"] != "unauthenticated" {
                found.push(name);
            }
        }
        found
    }

    /// Deny by default: each route that is not on the list of public routes
    /// takes `CurrentUser`, so a request without a session gets `401`.
    #[tokio::test]
    async fn each_route_that_is_not_public_needs_a_session() {
        assert_eq!(without_current_user(router()).await, Vec::<String>::new());
        // The routes of the document are the ones that this test checked.
        let document = json(&router().split_for_parts().1);
        let names: Vec<String> = operations(&document).into_iter().map(|(n, _)| n).collect();
        for expected in [
            "post /api/v1/auth/logout",
            "get /api/v1/auth/session",
            "post /api/v1/auth/login",
            "get /api/v1/review/queue",
            "get /api/v1/review/assignments/{assignment_id}/items",
            "get /api/v1/review/assignments/{assignment_id}/items/{item_id}/audio",
            "put /api/v1/review/answers/{client_answer_id}",
            "put /api/v1/review/comments/{client_comment_id}",
        ] {
            assert!(names.iter().any(|n| n == expected), "{expected}");
        }
    }

    #[tokio::test]
    async fn the_public_route_test_finds_a_route_without_current_user() {
        #[utoipa::path(get, path = "/api/v1/open-by-mistake", responses((status = OK, description = "Done")))]
        async fn open_by_mistake() -> &'static str {
            "data"
        }

        #[utoipa::path(get, path = "/api/v1/closed", responses((status = OK, description = "Done")))]
        async fn closed(_user: crate::auth::current_user::CurrentUser) -> &'static str {
            "data"
        }

        let router = OpenApiRouter::<AppState>::new()
            .routes(routes!(open_by_mistake))
            .routes(routes!(closed));
        assert_eq!(
            without_current_user(router).await,
            ["get /api/v1/open-by-mistake"]
        );
    }
}
