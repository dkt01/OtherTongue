//! The review write routes log no text of an answer or a comment
//! (`docs/specs/review-portal.md` section 2.1, rule 7).
//!
//! This test is alone in its file (its own process), so no other test can
//! change which log events the subscriber sees.

#![allow(clippy::unwrap_used)]

mod common;

use axum::http::StatusCode;
use common::review::reviewer;
use common::{Capture, state};
use serde_json::json;
use sqlx::PgPool;

const MARKER: &str = "marker-text-7c2e";

#[sqlx::test]
async fn no_text_of_a_reviewer_reaches_the_log(pool: PgPool) {
    let capture = Capture::default();
    let _guard = tracing::subscriber::set_default(
        tracing_subscriber::fmt()
            .with_max_level(tracing::Level::TRACE)
            .with_ansi(false)
            .with_writer(capture.clone())
            .finish(),
    );
    let app = othertongue_api::app(state(&pool));
    let ravi = reviewer(&app, &pool, "ravi", "900").await;
    let other = |text: String| json!({ "kind": "other", "text": text });

    // A stored answer, its repeat, a conflict, a refused text, a refused
    // choice and a refused body, then the same for a comment.
    let mut statuses = Vec::new();
    for (n, body) in [
        (1, other(MARKER.to_owned())),
        (1, other(MARKER.to_owned())),
        (1, other(format!("{MARKER} changed"))),
        (2, other(format!("{MARKER}\u{202e}"))),
        (2, json!({ "kind": "choice", "choice": MARKER })),
        (2, json!({ "kind": "not_sure", "text": MARKER })),
    ] {
        statuses.push(ravi.answer(&app, n, 1, body).await.status);
    }
    ravi.mark(1).await;
    statuses.push(ravi.comment(&app, 3, 1, MARKER).await.status);
    statuses.push(ravi.comment(&app, 3, 1, "changed").await.status);
    let refused = format!("{MARKER}\u{202e}");
    statuses.push(ravi.comment(&app, 4, 1, &refused).await.status);
    assert_eq!(
        statuses,
        [201, 200, 409, 422, 422, 422, 201, 409, 422].map(|s| StatusCode::from_u16(s).unwrap())
    );

    let log = capture.take();
    assert!(log.contains("review answer stored"), "{log}");
    assert!(log.contains("review comment stored"), "{log}");
    assert!(log.contains(&format!("user_id={}", ravi.id)), "{log}");
    let assignment = format!("assignment_id={}", ravi.assignment);
    assert!(log.contains(&assignment), "{log}");
    assert!(!log.contains("marker-"), "the log has a text:\n{log}");
}
