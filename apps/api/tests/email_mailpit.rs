//! The email flows from end to end with a real SMTP server: verify an
//! address, then reset the password with the mailed links. It needs Mailpit,
//! as `mail_mailpit.rs` does (docs/building.md, "Mail tests").

#![allow(clippy::unwrap_used, clippy::expect_used)]

mod common;

use axum::http::StatusCode;
use common::mailpit::{Server, config, messages_for, server, unique_address};
use common::{login, request, send, session_cookie, state};
use othertongue_api::auth::invite::{self, ValidDays};
use othertongue_api::mail::Mailer;
use othertongue_api::state::AppState;
use serde_json::{Value, json};
use sqlx::PgPool;

async fn post(state: &AppState, path: &str, body: Value) -> common::Reply {
    let app = othertongue_api::app(state.clone());
    send(app, request("POST", path, Some(&body), None)).await
}

/// The token of the newest mail with `subject` to `address`.
async fn token(server: &Server, address: &str, count: usize, subject: &str, path: &str) -> String {
    let mails = messages_for(server, address, count).await;
    let mail = mails
        .iter()
        .find(|mail| mail["Subject"] == subject)
        .unwrap_or_else(|| panic!("no mail {subject:?}: {mails:?}"));
    let text = mail["Text"].as_str().unwrap();
    let start = format!("{}{path}#token=", common::ORIGIN);
    let (_, rest) = text.split_once(&start).expect("a link in the fragment");
    rest.split_whitespace().next().unwrap().to_owned()
}

#[sqlx::test]
async fn the_mailed_links_verify_an_address_and_reset_the_password(pool: PgPool) {
    let Some(server) = server() else { return };
    let mailer = Mailer::start(&config(&server)).unwrap();
    let state = state(&pool).with_mail(mailer);
    let address = unique_address("flow");
    let code = invite::create(&pool, ValidDays::default())
        .await
        .unwrap()
        .code;
    let body = json!({
        "invite_code": code.shown(), "username": "ravi",
        "password": "correct horse battery", "email": address,
    });
    let signed_up = post(&state, "/api/v1/auth/signup", body).await;
    assert_eq!(signed_up.status, StatusCode::CREATED, "{}", signed_up.body);

    let verify = token(
        &server,
        &address,
        1,
        "Confirm your email address for Other Tongue",
        "/verify-email",
    )
    .await;
    let reply = post(
        &state,
        "/api/v1/auth/email/verify",
        json!({ "token": verify }),
    )
    .await;
    assert_eq!(reply.status, StatusCode::NO_CONTENT, "{}", reply.body);

    let reply = post(
        &state,
        "/api/v1/auth/reset/request",
        json!({ "email": address }),
    )
    .await;
    assert_eq!(reply.status, StatusCode::ACCEPTED, "{}", reply.body);
    let reset = token(
        &server,
        &address,
        2,
        "Reset your Other Tongue password",
        "/reset-password",
    )
    .await;
    let body = json!({ "token": reset, "new_password": "staple battery horse 7" });
    let reply = post(&state, "/api/v1/auth/reset/confirm", body).await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.body);
    assert!(session_cookie(&reply).starts_with("__Host-ot_session="));

    let app = othertongue_api::app(state.clone());
    let fresh = login(app, "ravi", "staple battery horse 7", None).await;
    assert_eq!(fresh.status, StatusCode::OK);
    let mails = messages_for(&server, &address, 3).await;
    assert!(
        mails
            .iter()
            .any(|mail| mail["Subject"] == "Security notice: Your password was reset"),
        "{mails:?}"
    );
}
