//! The report route and the GitHub publisher log no report text, receipt
//! key, App key or token (`docs/specs/problem-report.md` section 3).
//!
//! This test is alone in its file (its own process), so no other test can
//! change which log events the subscriber sees.

#![allow(clippy::unwrap_used)]

mod common;

use std::num::NonZeroU32;
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};

use common::github::{Answer, Stub as GitHub, TEST_DER_B64, TOKEN};
use common::{Capture, add_user, login, request, send, session_cookie, state};
use othertongue_api::reports::{Issue, Outcome, PublishFuture, Publisher, ReportConfig};
use serde_json::json;
use sqlx::PgPool;
use uuid::Uuid;

const MARKER: &str = "marker-text-91ab";

#[derive(Debug)]
struct Stub;

impl Publisher for Stub {
    fn publish<'a>(&'a self, _: &'a Issue, _: tokio::time::Instant) -> PublishFuture<'a> {
        Box::pin(async { Outcome::Created(NonZeroU32::MIN) })
    }
}

#[sqlx::test]
async fn no_text_receipt_key_app_key_or_token_reaches_the_log(pool: PgPool) {
    add_user(&pool, "asha").await;
    let app = othertongue_api::app(state(&pool).with_reports(ReportConfig {
        publisher: Some(Arc::new(Stub)),
        ..ReportConfig::default()
    }));
    let signed_in = login(app.clone(), "asha", common::PASSWORD, None).await;
    let cookie = session_cookie(&signed_in);
    let capture = Capture::default();
    let _guard = tracing::subscriber::set_default(
        tracing_subscriber::fmt()
            .with_max_level(tracing::Level::TRACE)
            .with_ansi(false)
            .with_writer(capture.clone())
            .finish(),
    );
    let since = SystemTime::now().duration_since(UNIX_EPOCH).unwrap();
    let id = Uuid::from_u128((since.as_millis() << 80) | (7 << 76) | (8 << 60) | 0x5e11);

    // Refused, sent and repeated.
    for text in [
        format!("{MARKER}@example.com"),
        MARKER.to_owned(),
        MARKER.to_owned(),
    ] {
        let body = json!({
            "submission_id": id, "category": "other", "text": text, "screen": "other",
        });
        let uri = "/api/v1/problem-reports";
        send(
            app.clone(),
            request("POST", uri, Some(&body), Some(&cookie)),
        )
        .await;
    }

    let log = capture.take();
    assert!(log.contains("problem report"), "{log}");
    assert!(log.contains("outcome=\"created\""), "{log}");
    assert!(!log.contains(MARKER), "{log}");
    assert!(!log.contains(&id.to_string()), "{log}");
    assert!(!log.contains(&id.simple().to_string()), "{log}");

    // The GitHub publisher logs no key, no token and no text, also when
    // GitHub refuses and its answer repeats them.
    let github = GitHub::start().await;
    let publisher = github.publisher();
    let issue = Issue {
        title: "In-app report: Other".to_owned(),
        body: MARKER.to_owned(),
        labels: vec!["in-app-report"],
    };
    let deadline = || tokio::time::Instant::now() + std::time::Duration::from_secs(10);
    for answer in [
        Answer::Reply(422, format!("{MARKER} {TOKEN}")),
        Answer::Reply(201, format!("{MARKER} {TOKEN}")),
        Answer::Reply(201, r#"{"number":7}"#.to_owned()),
    ] {
        github.answer_create(answer);
        publisher.publish(&issue, deadline()).await;
    }
    let log = capture.take();
    assert!(log.contains("lacks labels"), "{log}");
    let jwt = github.seen()[0].headers["authorization"]
        .to_str()
        .unwrap()
        .replace("Bearer ", "");
    for secret in [MARKER, TOKEN, &jwt, &TEST_DER_B64[..40]] {
        assert!(!log.contains(secret), "{log}");
    }

    // A failure before the create request names its step only.
    github.answer_token(Answer::Reply(201, format!("{MARKER} {TOKEN}")));
    github.publisher().publish(&issue, deadline()).await;
    let log = capture.take();
    assert!(log.contains("step=\"token_reply\""), "{log}");
    for secret in [MARKER, TOKEN, &TEST_DER_B64[..40]] {
        assert!(!log.contains(secret), "{log}");
    }
}
