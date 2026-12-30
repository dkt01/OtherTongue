//! Shared OpenAPI responses for request extractors.

use serde::{Deserialize, Serialize};
use utoipa::openapi::path::Operation;
use utoipa::openapi::{ContentBuilder, OpenApi, Ref, RefOr, ResponseBuilder};

use crate::error::ApiError;

pub(super) const INPUT_REJECTIONS: &str = "x-input-rejections";

/// In each path annotation, list all extractors that read input. The marker
/// is removed when the router adds the corresponding responses.
#[derive(Clone, Copy, Deserialize, Serialize)]
pub(super) enum Input {
    Json,
    Query,
    Path,
}

impl Input {
    fn rejections(self) -> &'static [(ApiError, &'static str)] {
        static JSON: &[(ApiError, &str)] = &[
            (ApiError::InvalidJson, "the body is not valid JSON"),
            (ApiError::BadRequest, "the body cannot be read"),
            (ApiError::PayloadTooLarge, "the body exceeds the size limit"),
            (
                ApiError::UnsupportedMediaType,
                "the `Content-Type` is missing or does not specify JSON",
            ),
            (
                ApiError::InvalidBody,
                "the JSON does not match the expected fields or types",
            ),
        ];
        static QUERY: &[(ApiError, &str)] =
            &[(ApiError::InvalidQuery, "the query parameters are invalid")];
        static PATH: &[(ApiError, &str)] =
            &[(ApiError::InvalidPath, "a path parameter is invalid")];

        match self {
            Self::Json => JSON,
            Self::Query => QUERY,
            Self::Path => PATH,
        }
    }
}

pub(super) struct InputRejections;

impl utoipa::Modify for InputRejections {
    fn modify(&self, openapi: &mut OpenApi) {
        for item in openapi.paths.paths.values_mut() {
            let operations = [
                &mut item.get,
                &mut item.put,
                &mut item.post,
                &mut item.delete,
                &mut item.options,
                &mut item.head,
                &mut item.patch,
                &mut item.trace,
            ];
            for operation in operations.into_iter().flatten() {
                let Some(marker) = operation
                    .extensions
                    .as_mut()
                    .and_then(|extensions| extensions.remove(INPUT_REJECTIONS))
                else {
                    continue;
                };
                if let Ok(inputs) = serde_json::from_value::<Vec<Input>>(marker) {
                    for input in inputs {
                        for (error, explanation) in input.rejections() {
                            add_rejection(operation, error, explanation);
                        }
                    }
                }
            }
        }
    }
}

fn add_rejection(operation: &mut Operation, error: &ApiError, explanation: &str) {
    let (status, code) = error.status_and_code();
    let code = format!("`{code}`");
    let description = format!("{code}: {explanation}");
    let response = operation
        .responses
        .responses
        .entry(status.as_str().to_owned());
    let response = response.or_insert_with(|| {
        RefOr::T(
            ResponseBuilder::new()
                .description(&description)
                .content(
                    "application/json",
                    ContentBuilder::new()
                        .schema(Some(Ref::from_schema_name("ErrorBody")))
                        .build(),
                )
                .build(),
        )
    });
    // Keep route-specific descriptions, headers, and content.
    if let RefOr::T(response) = response
        && !response.description.contains(&code)
    {
        response.description = format!(
            "{}. Or {description}",
            response.description.trim_end_matches('.')
        );
    }
}
