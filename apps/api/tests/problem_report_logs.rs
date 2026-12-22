//! The report route logs no report text and no receipt key
//! (`docs/specs/problem-report.md` section 3).
//!
//! This test is alone in its file (its own process), so no other test can
//! change which log events the subscriber sees.

#![allow(clippy::unwrap_used)]

mod common;

use std::num::NonZeroU32;
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};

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
async fn no_text_and_no_receipt_key_reaches_the_log(pool: PgPool) {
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
}
