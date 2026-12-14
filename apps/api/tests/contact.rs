//! `GET /api/v1/contact`: the public contact address (`OT_CONTACT_EMAIL`).

// Helpers outside a `#[test]` function need this.
#![allow(clippy::unwrap_used)]

mod common;

use axum::body::Body;
use axum::http::{Request, StatusCode, header};
use common::{ORIGIN, Reply};
use othertongue_api::config::Config;
use othertongue_api::state::AppState;
use serde_json::json;

const CONTACT: &str = "/api/v1/contact";

/// The state of a server that started with `value` in `OT_CONTACT_EMAIL`. The
/// pool never connects, so the route cannot read the database.
fn state_with(value: Option<&str>) -> AppState {
    let config = Config::from_lookup(
        |name| match name {
            "OT_CONTACT_EMAIL" => value.map(ToOwned::to_owned),
            "OT_DATABASE_URL_FILE" => Some("database_url".to_owned()),
            "OT_PUBLIC_ORIGIN" => Some(ORIGIN.to_owned()),
            _ => None,
        },
        |_| Ok("postgres://localhost/unused".to_owned()),
    )
    .unwrap();
    let pool = sqlx::PgPool::connect_lazy("postgres://localhost/unused").unwrap();
    AppState::new(pool)
        .with_public_origin(config.public_origin)
        .with_contact_email(config.contact_email)
}

async fn get(state: AppState, build: &str, cookie: Option<&str>) -> Reply {
    let mut request = Request::get(CONTACT).header("OT-App-Build", build);
    if let Some(cookie) = cookie {
        request = request.header(header::COOKIE, cookie);
    }
    common::send(
        othertongue_api::app(state),
        request.body(Body::empty()).unwrap(),
    )
    .await
}

#[tokio::test]
async fn it_gives_the_address_without_a_session() {
    let reply = get(state_with(Some(" Help@Example.net ")), "5000", None).await;
    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(reply.body, json!({ "contact_email": "help@example.net" }));
    assert_eq!(reply.headers[header::CACHE_CONTROL], "no-store");
    assert!(!reply.headers.contains_key(header::SET_COOKIE));
}

#[tokio::test]
async fn it_gives_null_when_the_setting_is_not_set_or_empty() {
    for value in [None, Some(""), Some("   ")] {
        let reply = get(state_with(value), "5000", None).await;
        assert_eq!(reply.status, StatusCode::OK, "{value:?}");
        assert_eq!(reply.body, json!({ "contact_email": null }), "{value:?}");
    }
}

/// A person with an old or bad session cookie is not signed in, and still gets
/// the address.
#[tokio::test]
async fn a_bad_session_cookie_does_not_matter() {
    let state = state_with(Some("help@example.net"));
    let reply = get(state, "5000", Some("__Host-ot_session=not-a-token")).await;
    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(reply.body, json!({ "contact_email": "help@example.net" }));
}

#[tokio::test]
async fn an_old_app_build_gets_update_required_and_no_address() {
    let state = state_with(Some("help@example.net")).with_min_app_build(Some(10));
    let reply = get(state, "9", None).await;
    assert_eq!(reply.status, StatusCode::BAD_REQUEST);
    assert_eq!(reply.body, json!({ "error": "update_required" }));
}
