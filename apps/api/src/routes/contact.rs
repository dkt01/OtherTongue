//! The public contact address.

use axum::{Json, extract::State};
use serde::Serialize;
use utoipa::ToSchema;

use crate::app_build::UPDATE_REQUIRED_DESCRIPTION;
use crate::error::ErrorBody;
use crate::state::AppState;

/// Response body of `GET /api/v1/contact`.
#[derive(Debug, Serialize, ToSchema)]
pub(crate) struct Contact {
    /// The address that a person can write to, or null when the server has no
    /// address.
    #[schema(required = true)]
    contact_email: Option<String>,
}

/// The contact address of this server. Public: it needs no sign-in, because the
/// privacy page shows the address before sign-in. It gives no user data.
#[utoipa::path(
    get,
    path = "/api/v1/contact",
    responses(
        (status = OK, description = "The contact address", body = Contact),
        (status = BAD_REQUEST, description = UPDATE_REQUIRED_DESCRIPTION, body = ErrorBody),
    ),
)]
pub(crate) async fn contact(State(state): State<AppState>) -> Json<Contact> {
    Json(Contact {
        contact_email: state
            .contact_email
            .as_ref()
            .map(|email| email.as_str().to_owned()),
    })
}
