//! A refused app build logs its case and no other request data (ADR-0015
//! section 4, rule 7).
//!
//! This test is alone in its file (its own process), so no other test can
//! change which log events the subscriber sees.

#![allow(clippy::unwrap_used, clippy::expect_used)]

mod common;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use common::Capture;
use othertongue_api::state::AppState;
use serde_json::{Value, json};
use tower::ServiceExt;

/// Send one request with the `OT-App-Build` fields `builds`. The path, the
/// query and the other headers hold a marker that must not reach the log.
async fn refuse(builds: &[&str]) {
    let pool = sqlx::PgPool::connect_lazy("postgres://localhost/unused").unwrap();
    let app = othertongue_api::app(AppState::new(pool).with_min_app_build(Some(5000)));
    let mut request = Request::builder()
        .uri("/api/v1/private-path?token=private-query")
        .header("cookie", "session=private-cookie");
    for build in builds {
        request = request.header("OT-App-Build", *build);
    }
    let response = app
        .oneshot(request.body(Body::empty()).unwrap())
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn a_refusal_logs_its_case_and_no_other_request_data() {
    // Each case: the header fields, the text fields and the JSON fields.
    let cases: [(&[&str], &str, Value); 4] = [
        (&[], r#"case="missing""#, json!({ "case": "missing" })),
        (
            &["private-build"],
            r#"case="malformed" length=13"#,
            json!({ "case": "malformed", "length": 13 }),
        ),
        (
            &["7777", "8888"],
            r#"case="repeated""#,
            json!({ "case": "repeated" }),
        ),
        (
            &["4999"],
            r#"case="too_old" build=4999"#,
            json!({ "case": "too_old", "build": 4999 }),
        ),
    ];
    let capture = Capture::default();
    let builder = || {
        tracing_subscriber::fmt()
            .with_max_level(tracing::Level::INFO)
            .with_ansi(false)
            .without_time()
            .with_target(false)
            .with_writer(capture.clone())
    };

    // The whole line is compared, so nothing else can be in it.
    {
        let _guard = tracing::subscriber::set_default(builder().finish());
        for (builds, text, _) in &cases {
            refuse(builds).await;
            assert_eq!(
                capture.take().trim(),
                format!("INFO app build refused {text}")
            );
        }
    }

    // The JSON format, as in production. It adds the `span` and `spans` keys
    // when a request span is current, so the whole object is compared too.
    let _guard = tracing::subscriber::set_default(builder().json().finish());
    for (builds, _, fields) in cases {
        refuse(builds).await;
        let log = capture.take();
        assert!(!log.contains("private"), "{log}");
        let mut expected = json!({ "level": "INFO", "fields": fields });
        expected["fields"]["message"] = json!("app build refused");
        assert_eq!(serde_json::from_str::<Value>(&log).unwrap(), expected);
    }
}
