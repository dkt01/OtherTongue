//! A refused app build logs its case and no other request data (ADR-0015
//! section 4, rule 7).
//!
//! This test is alone in its file (its own process), so no other test can
//! change which log events the subscriber sees.

#![allow(clippy::unwrap_used, clippy::expect_used)]

use std::io::Write;
use std::sync::{Arc, Mutex};

use axum::body::Body;
use axum::http::{Request, StatusCode};
use othertongue_api::state::AppState;
use tower::ServiceExt;

/// A writer that keeps what the log layer prints.
#[derive(Clone, Default)]
struct Capture(Arc<Mutex<Vec<u8>>>);

impl Capture {
    /// The text logged since the last call.
    fn take(&self) -> String {
        String::from_utf8(std::mem::take(&mut *self.0.lock().unwrap())).unwrap()
    }
}

impl Write for Capture {
    fn write(&mut self, buf: &[u8]) -> std::io::Result<usize> {
        self.0.lock().unwrap().extend_from_slice(buf);
        Ok(buf.len())
    }
    fn flush(&mut self) -> std::io::Result<()> {
        Ok(())
    }
}

impl<'a> tracing_subscriber::fmt::MakeWriter<'a> for Capture {
    type Writer = Capture;
    fn make_writer(&'a self) -> Capture {
        self.clone()
    }
}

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
    let capture = Capture::default();
    let subscriber = tracing_subscriber::fmt()
        .with_max_level(tracing::Level::INFO)
        .with_ansi(false)
        .without_time()
        .with_target(false)
        .with_writer(capture.clone())
        .finish();
    let _guard = tracing::subscriber::set_default(subscriber);

    // The whole line is compared, so nothing else can be in it.
    let cases: [(&[&str], &str); 4] = [
        (&[], r#"case="missing""#),
        (&["private-build"], r#"case="malformed" length=13"#),
        (&["7777", "8888"], r#"case="repeated""#),
        (&["4999"], r#"case="too_old" build=4999"#),
    ];
    for (builds, fields) in cases {
        refuse(builds).await;
        let log = capture.take();
        assert_eq!(log.trim(), format!("INFO app build refused {fields}"));
    }
}
