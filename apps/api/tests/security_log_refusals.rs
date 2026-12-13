//! Each refusal of a rate limit has a log line, but the database gets at most
//! one row for each limit and user in a minute (`docs/specs/auth.md` section 9,
//! rule 4).
//!
//! This test is alone in its file (its own process), so no other test can
//! change which log events the subscriber sees or what the module remembers.

#![allow(clippy::unwrap_used)]

mod common;

use common::Capture;
use othertongue_api::auth::security_log::{self, Event};
use sqlx::PgPool;

#[sqlx::test]
async fn repeated_refusals_write_one_row_and_a_line_each(pool: PgPool) {
    let capture = Capture::default();
    let _guard = tracing::subscriber::set_default(
        tracing_subscriber::fmt()
            .with_max_level(tracing::Level::INFO)
            .with_ansi(false)
            .with_writer(capture.clone())
            .finish(),
    );
    let refusal = Event::RateLimited { limit: "per_ip" };
    for _ in 0..50 {
        security_log::record(&pool, refusal, None).await;
    }

    let lines = capture.take();
    assert_eq!(lines.matches("security: event=").count(), 50, "{lines}");
    let rows: i64 = sqlx::query_scalar("SELECT count(*) FROM security_events")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(rows, 1);

    // A refusal with no row does not use the database: with no table there is
    // no error line.
    sqlx::query("DROP TABLE security_events")
        .execute(&pool)
        .await
        .unwrap();
    capture.take();
    security_log::record(&pool, refusal, None).await;
    let lines = capture.take();
    assert!(!lines.contains("cannot store"), "{lines}");
    assert!(lines.contains("security: event="), "{lines}");
}
