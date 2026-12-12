//! A security event that cannot be stored goes to the log at `error`
//! (`docs/specs/auth.md` section 9).
//!
//! This test is alone in its file (its own process), so no other test can
//! change which log events the subscriber sees.

#![allow(clippy::unwrap_used, clippy::expect_used)]

mod common;

use axum::http::StatusCode;
use common::{Capture, request, send};
use othertongue_api::state::AppState;
use serde_json::json;
use sqlx::PgPool;

#[sqlx::test]
async fn a_row_that_cannot_be_stored_is_logged_at_error(pool: PgPool) {
    let capture = Capture::default();
    let _guard = tracing::subscriber::set_default(
        tracing_subscriber::fmt()
            .with_max_level(tracing::Level::INFO)
            .with_ansi(false)
            .with_writer(capture.clone())
            .finish(),
    );
    sqlx::query("DROP TABLE security_events")
        .execute(&pool)
        .await
        .unwrap();
    let app = othertongue_api::app(AppState::new(pool.clone()));

    let body = json!({ "username": "marker-nobody", "password": "marker-password-9f3a7c" });
    let request = request("POST", "/api/v1/auth/login", Some(&body), None);
    assert_eq!(send(app, request).await.status, StatusCode::UNAUTHORIZED);

    let log = capture.take();
    let error = log
        .lines()
        .find(|line| line.contains("cannot store a security event"))
        .expect("an error line");
    assert!(error.contains("ERROR"), "{error}");
    assert!(error.contains("sign_in_failed"), "{error}");
    // The security line is still there, and neither line names the input.
    assert!(log.contains("security: event="), "{log}");
    assert!(!log.contains("marker-"), "{log}");
}
