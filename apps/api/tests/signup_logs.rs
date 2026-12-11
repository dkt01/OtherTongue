//! A sign-up logs no password, no invite code, no username and no email
//! address (`docs/specs/auth.md` section 2, rule 8).
//!
//! This test is alone in its file (its own process), so no other test can
//! change which log events the subscriber sees.

#![allow(clippy::unwrap_used, clippy::expect_used)]

mod common;

use axum::body::Body;
use axum::http::{Request, StatusCode, header};
use common::Capture;
use othertongue_api::auth::invite::{self, ValidDays};
use othertongue_api::state::AppState;
use serde_json::json;
use sqlx::PgPool;
use tower::ServiceExt;

const PASSWORD: &str = "marker-password-9f3a7c";
const USERNAME: &str = "marker-user-4d1e";
const EMAIL: &str = "marker-email-77aa@example.test";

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
    let app = othertongue_api::app(AppState::new(pool.clone()));
    let code = invite::create(&pool, ValidDays::default())
        .await
        .unwrap()
        .code;
    let shown = code.shown();
    let plain = shown.replace('-', "");

    let second = invite::create(&pool, ValidDays::default())
        .await
        .unwrap()
        .code;
    let second_shown = second.shown();
    let attempts = [
        // The success.
        json!({ "invite_code": shown, "username": USERNAME, "password": PASSWORD, "email": EMAIL }),
        // The invite is used now.
        json!({ "invite_code": shown, "username": "other-name", "password": PASSWORD }),
        // A taken name, with a new invite.
        json!({ "invite_code": second_shown, "username": USERNAME, "password": PASSWORD }),
        // A weak password, and a bad email.
        json!({ "invite_code": shown, "username": "third-name", "password": "marker-sh" }),
        json!({ "invite_code": shown, "username": "third-name", "password": PASSWORD, "email": "marker-bad-email" }),
    ];
    let mut statuses = Vec::new();
    for body in attempts {
        let request = Request::builder()
            .method("POST")
            .uri("/api/v1/auth/signup")
            .header("OT-App-Build", "5000")
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(body.to_string()))
            .unwrap();
        statuses.push(app.clone().oneshot(request).await.unwrap().status());
    }
    assert_eq!(
        statuses,
        [
            StatusCode::CREATED,
            StatusCode::FORBIDDEN,
            StatusCode::CONFLICT,
            StatusCode::UNPROCESSABLE_ENTITY,
            StatusCode::UNPROCESSABLE_ENTITY,
        ]
    );

    let log = capture.take();
    // The test sees the log at all, and the one security line.
    assert!(
        log.contains("event=\"sign_up\"") || log.contains("event=sign_up"),
        "{log}"
    );
    assert!(log.contains("user_id="), "{log}");
    for secret in [
        PASSWORD,
        "marker-sh",
        USERNAME,
        EMAIL,
        "marker-bad-email",
        "marker-",
        &plain,
        &shown,
        &second_shown,
        &second_shown.replace('-', ""),
    ] {
        assert!(!log.contains(secret), "the log has {secret:?}:\n{log}");
    }
}
