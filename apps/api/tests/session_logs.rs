//! Sign-in and sign-out log the security events and no secret
//! (`docs/specs/auth.md` sections 2, rule 8, and 9).
//!
//! This test is alone in its file (its own process), so no other test can
//! change which log events the subscriber sees.

#![allow(clippy::unwrap_used, clippy::expect_used)]

mod common;

use axum::http::StatusCode;
use common::{Capture, request, send, set_cookie};
use othertongue_api::auth::password::{HashQueue, NewPassword};
use othertongue_api::auth::role;
use othertongue_api::auth::username::Username;
use othertongue_api::auth::users;
use othertongue_api::state::AppState;
use serde_json::json;
use sqlx::PgPool;

const PASSWORD: &str = "marker-password-9f3a7c";
const USERNAME: &str = "marker-user-4d1e";
const UNKNOWN: &str = "marker-nobody-81bc";

#[sqlx::test]
async fn no_secret_reaches_the_log(pool: PgPool) {
    let capture = Capture::default();
    let _guard = tracing::subscriber::set_default(
        tracing_subscriber::fmt()
            .with_max_level(tracing::Level::TRACE)
            .with_ansi(false)
            .with_writer(capture.clone())
            .finish(),
    );
    let hash = HashQueue::default()
        .hash(NewPassword::parse(PASSWORD).unwrap())
        .await
        .unwrap();
    let mut tx = pool.begin().await.unwrap();
    let id = users::create(&mut tx, &Username::parse(USERNAME).unwrap(), &hash)
        .await
        .unwrap();
    role::add_sign_up_role(&mut tx, id).await.unwrap();
    tx.commit().await.unwrap();
    let app = othertongue_api::app(AppState::new(pool.clone()));

    let login = |name: &str, password: &str| {
        let body = json!({ "username": name, "password": password });
        send(
            app.clone(),
            request("POST", "/api/v1/auth/login", Some(&body), None),
        )
    };
    assert_eq!(
        login(USERNAME, "marker-wrong-1234").await.status,
        StatusCode::UNAUTHORIZED
    );
    assert_eq!(
        login(UNKNOWN, PASSWORD).await.status,
        StatusCode::UNAUTHORIZED
    );
    let reply = login(USERNAME, PASSWORD).await;
    assert_eq!(reply.status, StatusCode::OK);
    let session = set_cookie(&reply, "__Host-ot_session").unwrap().0;
    let device = set_cookie(&reply, "__Host-ot_device").unwrap().0;
    let cookies = format!("{session}; {device}");
    let logout = send(
        app.clone(),
        request(
            "POST",
            "/api/v1/auth/logout",
            Some(&json!({})),
            Some(&cookies),
        ),
    )
    .await;
    assert_eq!(logout.status, StatusCode::NO_CONTENT);

    let log = capture.take();
    // The failure of a known account names it; the failure of an unknown name
    // names nobody.
    let failed: Vec<&str> = log
        .lines()
        .filter(|line| line.contains("sign_in_failed"))
        .collect();
    assert_eq!(failed.len(), 2, "{log}");
    assert!(
        failed[0].contains(&format!("user_id={id}")),
        "{}",
        failed[0]
    );
    assert!(!failed[1].contains("user_id"), "{}", failed[1]);
    let events: Vec<&str> = log
        .lines()
        .filter(|line| line.contains("security"))
        .filter_map(|line| line.split("event=").nth(1))
        .map(|rest| rest.split_whitespace().next().unwrap().trim_matches('"'))
        .collect();
    assert_eq!(
        events,
        ["sign_in_failed", "sign_in_failed", "sign_in", "sign_out"]
    );
    assert!(log.contains(&format!("user_id={id}")), "{log}");
    for secret in [
        PASSWORD,
        "marker-wrong-1234",
        USERNAME,
        UNKNOWN,
        "marker-",
        session.split_once('=').unwrap().1,
        device.split_once('=').unwrap().1,
    ] {
        assert!(!log.contains(secret), "the log has {secret:?}:\n{log}");
    }
}
