//! Problem reports against a real database (`docs/specs/problem-report.md`).

#![allow(clippy::unwrap_used, clippy::expect_used)]

mod common;

use std::num::NonZeroU32;
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use axum::Router;
use axum::body::Body;
use axum::http::{Request, StatusCode, header};
use common::{Reply, add_user, login, request, send, session_cookie, state};
use othertongue_api::auth::rate_limits::{Clock, RateLimits};
use othertongue_api::error::ApiError;
use othertongue_api::reports::{Issue, Outcome, PublishFuture, Publisher, ReportConfig, store};
use othertongue_api::state::AppState;
use serde_json::{Value, json};
use sqlx::PgPool;
use tokio::sync::Semaphore;
use tokio::time::Instant;
use uuid::Uuid;

const URI: &str = "/api/v1/problem-reports";
const HOUR_MS: u64 = 60 * 60 * 1000;

/// A publisher that records each issue. It answers when `gate` has a permit.
#[derive(Debug)]
struct Stub {
    sent: Mutex<Vec<Issue>>,
    outcome: Mutex<Outcome>,
    gate: Semaphore,
}

impl Publisher for Stub {
    fn publish<'a>(&'a self, issue: &'a Issue, _: Instant) -> PublishFuture<'a> {
        Box::pin(async move {
            self.sent.lock().unwrap().push(issue.clone());
            self.gate.acquire().await.unwrap().forget();
            *self.outcome.lock().unwrap()
        })
    }
}

impl Stub {
    fn new(permits: usize) -> Arc<Self> {
        Arc::new(Self {
            sent: Mutex::default(),
            outcome: Mutex::new(Outcome::Created(NonZeroU32::new(42).unwrap())),
            gate: Semaphore::new(permits),
        })
    }

    fn calls(&self) -> usize {
        self.sent.lock().unwrap().len()
    }
}

fn config(stub: &Arc<Stub>) -> ReportConfig {
    ReportConfig {
        publisher: Some(stub.clone()),
        builds: &[5000],
        lessons: None,
    }
}

fn server(pool: &PgPool, stub: &Arc<Stub>) -> AppState {
    state(pool).with_reports(config(stub))
}

fn app(pool: &PgPool, stub: &Arc<Stub>) -> Router {
    othertongue_api::app(server(pool, stub))
}

/// The ID and the session cookie of a new account.
async fn user(pool: &PgPool, name: &str) -> (Uuid, String) {
    let id = add_user(pool, name).await;
    let app = othertongue_api::app(state(pool));
    let reply = login(app, name, common::PASSWORD, None).await;
    (id, session_cookie(&reply))
}

fn now_ms() -> u64 {
    let since = SystemTime::now().duration_since(UNIX_EPOCH).unwrap();
    u64::try_from(since.as_millis()).unwrap()
}

/// A UUIDv7 of the time `ms`, unique by `n`.
fn id_at(ms: u64, n: u32) -> Uuid {
    let value = (u128::from(ms) << 80) | (7 << 76) | (8 << 60) | u128::from(n);
    Uuid::from_u128(value)
}

fn id(n: u32) -> Uuid {
    id_at(now_ms(), n)
}

fn report(id: Uuid) -> Value {
    json!({
        "submission_id": id,
        "category": "app_bug",
        "text": "The button does nothing.",
        "screen": "dictionary",
    })
}

fn with(mut body: Value, field: &str, value: Value) -> Value {
    body[field] = value;
    body
}

async fn post(app: &Router, cookie: &str, body: &Value) -> Reply {
    send(app.clone(), request("POST", URI, Some(body), Some(cookie))).await
}

#[track_caller]
fn assert_reply(reply: &Reply, status: u16, code: &str) {
    assert_eq!(reply.status.as_u16(), status, "{}", reply.body);
    assert_eq!(reply.body, json!({ "error": code }));
    assert_eq!(reply.headers[header::CACHE_CONTROL], "no-store");
}

#[track_caller]
fn assert_created(reply: &Reply) {
    assert_eq!(reply.status, StatusCode::CREATED, "{}", reply.body);
    assert_eq!(reply.body, json!({ "issue_number": 42 }));
    assert_eq!(reply.headers[header::CACHE_CONTROL], "no-store");
}

fn retry_after(reply: &Reply) -> u64 {
    assert_reply(reply, 429, "rate_limited");
    let value = reply.headers[header::RETRY_AFTER].to_str().unwrap();
    value.parse().unwrap()
}

/// The numbers of receipts and of service attempts.
async fn rows(pool: &PgPool) -> (i64, i64) {
    sqlx::query_as(
        "SELECT (SELECT count(*) FROM report_receipts), (SELECT count(*) FROM report_attempts)",
    )
    .fetch_one(pool)
    .await
    .unwrap()
}

async fn add_receipt(pool: &PgPool, user: Uuid, id: Uuid, age_secs: i32, state: &str) {
    sqlx::query(
        "INSERT INTO report_receipts (user_id, submission_id, reserved_at, state, issue_number)
         VALUES ($1, $2, now() - make_interval(secs => $3), $4,
                 CASE WHEN $4 = 'created' THEN 42 END)",
    )
    .bind(user)
    .bind(id)
    .bind(f64::from(age_secs))
    .bind(state)
    .execute(pool)
    .await
    .unwrap();
}

async fn add_attempts(pool: &PgPool, count: i32, age_secs: i32) {
    sqlx::query(
        "INSERT INTO report_attempts
         SELECT now() - make_interval(secs => $2) FROM generate_series(1, $1)",
    )
    .bind(count)
    .bind(f64::from(age_secs))
    .execute(pool)
    .await
    .unwrap();
}

/// Wait until the publisher has `calls` calls.
async fn called(stub: &Stub, calls: usize) {
    tokio::time::timeout(Duration::from_secs(5), async {
        while stub.calls() < calls {
            tokio::task::yield_now().await;
        }
    })
    .await
    .unwrap();
}

#[sqlx::test]
async fn a_complete_report_gives_the_issue_of_the_spec(pool: PgPool) {
    let stub = Stub::new(2);
    let app = app(&pool, &stub);
    let (_, cookie) = user(&pool, "asha").await;
    let body = json!({
        "submission_id": id(1),
        "category": "content_error",
        "text": " \r\nThe audio says **akka**.\r\n\r\n```\r\n\t<b># not markup</b>\r ",
        "screen": "lesson",
        "lesson_id": "te-lesson-anusvara",
        "email": "ignored@example.com",
    });
    assert_created(&post(&app, &cookie, &body).await);
    let other = with(report(id(2)), "category", json!("other"));
    assert_created(&post(&app, &cookie, &other).await);

    let sent = stub.sent.lock().unwrap().clone();
    assert_eq!(
        serde_json::to_value(&sent[0]).unwrap(),
        json!({
            "title": "In-app report: Content error",
            "body": "Category: Content error\nApp build: 5000\nLesson: te-lesson-anusvara\n\n    \
                The audio says **akka**.\n    \n    ```\n    \t<b># not markup</b>",
            "labels": ["in-app-report", "content-error"],
        })
    );
    assert_eq!(sent[1].title, "In-app report: Other");
    assert_eq!(sent[1].labels, ["in-app-report"]);
    assert!(sent[1].body.contains("\nScreen: Dictionary\n"));
}

#[sqlx::test]
async fn a_build_that_is_not_public_shows_as_unknown(pool: PgPool) {
    let stub = Stub::new(3);
    let (_, cookie) = user(&pool, "asha").await;
    let reports = ReportConfig {
        builds: &[1],
        ..config(&stub)
    };
    let app = othertongue_api::app(state(&pool).with_reports(reports));
    for (n, category, label) in [(1, "app_bug", "bug"), (2, "accessibility", "accessibility")] {
        let body = with(report(id(n)), "category", json!(category));
        assert_created(&post(&app, &cookie, &body).await);
        let issue = stub.sent.lock().unwrap().pop().unwrap();
        assert!(
            issue.body.contains("\nApp build: unknown\n"),
            "{}",
            issue.body
        );
        assert!(!issue.body.contains("5000"));
        assert_eq!(issue.labels, ["in-app-report", label]);
    }
}

#[sqlx::test]
async fn with_no_publisher_reports_are_unavailable(pool: PgPool) {
    let app = othertongue_api::app(state(&pool));
    let (_, cookie) = user(&pool, "asha").await;
    let reply = post(&app, &cookie, &report(id(1))).await;
    assert_reply(&reply, 503, "report_unavailable");
    // Nothing is spent.
    assert_eq!(rows(&pool).await, (0, 0));
}

#[sqlx::test]
async fn the_checks_run_in_their_order(pool: PgPool) {
    let stub = Stub::new(1);
    let app = app(&pool, &stub);
    let (_, cookie) = user(&pool, "asha").await;
    let raw = |build: &str, origin: &str, cookie: &str, kind: &str, body: String| {
        Request::builder()
            .method("POST")
            .uri(URI)
            .header("OT-App-Build", build)
            .header(header::ORIGIN, origin)
            .header(header::COOKIE, cookie)
            .header(header::CONTENT_TYPE, kind)
            .body(Body::from(body))
            .unwrap()
    };
    let origin = common::ORIGIN;
    let json_type = "application/json";
    let large = "x".repeat(16 * 1024 + 1);
    let cases = [
        (
            raw("x", "null", "", "text/plain", large.clone()),
            400,
            "update_required",
        ),
        (
            raw("1", "null", "", "text/plain", large.clone()),
            403,
            "bad_origin",
        ),
        (
            raw("1", origin, "", "text/plain", large.clone()),
            401,
            "unauthenticated",
        ),
        (
            raw("1", origin, &cookie, "text/plain", large.clone()),
            415,
            "unsupported_media_type",
        ),
        (
            raw("1", origin, &cookie, json_type, large),
            413,
            "payload_too_large",
        ),
        (
            raw("1", origin, &cookie, json_type, "{".to_owned()),
            400,
            "invalid_json",
        ),
    ];
    for (request, status, code) in cases {
        assert_reply(&send(app.clone(), request).await, status, code);
    }
    // A body of exactly 16 KiB passes.
    let mut body = report(id(1)).to_string();
    body.push_str(&" ".repeat(16 * 1024 - body.len()));
    assert_created(&send(app.clone(), raw("1", origin, &cookie, json_type, body)).await);
    assert_eq!(stub.calls(), 1);
}

#[sqlx::test]
async fn each_bad_field_is_refused(pool: PgPool) {
    let stub = Stub::new(100);
    let (_, cookie) = user(&pool, "asha").await;
    let base = report(id(1));
    let lesson = with(base.clone(), "screen", json!("lesson"));
    let mut bad = vec![json!([]), json!(null)];
    for field in ["submission_id", "category", "text", "screen"] {
        let mut missing = base.clone();
        missing.as_object_mut().unwrap().remove(field);
        bad.push(missing);
        bad.push(with(base.clone(), field, json!(7)));
        bad.push(with(base.clone(), field, json!("x y")));
    }
    // "x y" is a valid text.
    bad.retain(|body| body["text"] != "x y");
    bad.extend([
        with(base.clone(), "submission_id", json!(Uuid::new_v4())),
        with(
            base.clone(),
            "submission_id",
            json!(id_at(now_ms() + 6 * 60_000, 1)),
        ),
        with(base.clone(), "text", json!(" \r\n\t ")),
        with(base.clone(), "text", json!("é".repeat(2001))),
        with(base.clone(), "lesson_id", json!("te-lesson-anusvara")),
        with(lesson.clone(), "lesson_id", json!("te-lesson-nowhere")),
        with(lesson.clone(), "lesson_id", json!("te-akka")),
        with(lesson.clone(), "lesson_id", json!(1)),
    ]);
    // Each request is from a new server, so the request limit does not apply.
    for body in bad {
        let reply = post(&app(&pool, &stub), &cookie, &body).await;
        assert_reply(&reply, 422, "invalid_body");
    }
    assert_eq!((stub.calls(), rows(&pool).await), (0, (0, 0)));

    // The limits of the fields that pass.
    let good = [
        with(
            base.clone(),
            "text",
            json!(format!("  {}\n", "é".repeat(2000))),
        ),
        with(
            report(id_at(now_ms() + 4 * 60_000, 2)),
            "lesson_id",
            json!(null),
        ),
        with(
            report(id_at(now_ms() - 23 * HOUR_MS, 3)),
            "screen",
            json!("lesson"),
        ),
    ];
    for body in good {
        assert_created(&post(&app(&pool, &stub), &cookie, &body).await);
    }
}

#[sqlx::test]
async fn private_text_is_refused_and_not_sent(pool: PgPool) {
    let stub = Stub::new(1);
    let app = app(&pool, &stub);
    let (_, cookie) = user(&pool, "asha").await;
    for text in [
        "asha@example.com",
        "+91 98765 43210",
        "10.0.0.1",
        "https://x.test",
        "@octocat",
        "Bearer abcDEF123456ghiJKL",
        "-----BEGIN PRIVATE KEY-----",
        "a\u{202e}b",
    ] {
        let body = with(report(id(1)), "text", json!(text));
        assert_reply(
            &post(&app, &cookie, &body).await,
            422,
            "private_report_text",
        );
    }
    assert_eq!((stub.calls(), rows(&pool).await), (0, (0, 0)));
    // The learner removes the detail and uses the same ID.
    assert_created(&post(&app, &cookie, &report(id(1))).await);
}

#[sqlx::test]
async fn twelve_requests_a_minute_pass_and_count_repeats(pool: PgPool) {
    let stub = Stub::new(1);
    let clock = Clock::manual();
    let server = server(&pool, &stub).with_rate_limits(RateLimits::alpha1(), clock.clone());
    let app = othertongue_api::app(server);
    let (_, cookie) = user(&pool, "asha").await;
    let (_, second) = user(&pool, "ravi").await;
    let body = report(id(1));
    assert_created(&post(&app, &cookie, &body).await);
    for _ in 0..10 {
        assert_created(&post(&app, &cookie, &body).await);
    }
    assert_reply(&post(&app, &cookie, &json!({})).await, 422, "invalid_body");
    assert_eq!(retry_after(&post(&app, &cookie, &body).await), 60);
    // Each account has its own count.
    assert_reply(&post(&app, &second, &json!({})).await, 422, "invalid_body");
    clock.advance(Duration::from_secs(60));
    assert_created(&post(&app, &cookie, &body).await);
    assert_eq!(stub.calls(), 1);
}

#[sqlx::test]
async fn an_account_starts_three_reports_an_hour_also_at_once(pool: PgPool) {
    let stub = Stub::new(100);
    let app = app(&pool, &stub);
    let (_, cookie) = user(&pool, "asha").await;
    let mut tasks = tokio::task::JoinSet::new();
    for n in 0..8 {
        let (app, cookie) = (app.clone(), cookie.clone());
        tasks.spawn(async move { post(&app, &cookie, &report(id(n))).await });
    }
    let replies = tasks.join_all().await;
    let created = replies.iter().filter(|r| r.status == 201).count();
    assert_eq!((created, stub.calls(), rows(&pool).await), (3, 3, (3, 3)));
    for reply in replies.iter().filter(|r| r.status != 201) {
        assert!((3590..=3600).contains(&retry_after(reply)));
    }
    sqlx::query("UPDATE report_receipts SET reserved_at = reserved_at - interval '1 hour'")
        .execute(&pool)
        .await
        .unwrap();
    assert_created(&post(&app, &cookie, &report(id(9))).await);
}

#[sqlx::test]
async fn the_service_starts_twenty_reports_a_day_also_at_once(pool: PgPool) {
    let stub = Stub::new(100);
    let app = app(&pool, &stub);
    add_attempts(&pool, 19, 2 * 3600).await;
    add_attempts(&pool, 5, 25 * 3600).await;
    let mut cookies = Vec::new();
    for name in ["asha", "ravi", "sita", "gopi"] {
        cookies.push(user(&pool, name).await.1);
    }
    let mut tasks = tokio::task::JoinSet::new();
    for (n, cookie) in (0..).zip(cookies) {
        let app = app.clone();
        tasks.spawn(async move { post(&app, &cookie, &report(id(n))).await });
    }
    let replies = tasks.join_all().await;
    let created = replies.iter().filter(|r| r.status == 201).count();
    assert_eq!((created, stub.calls()), (1, 1));
    for reply in replies.iter().filter(|r| r.status != 201) {
        // The oldest counted attempt is 2 hours old.
        assert!((22 * 3600 - 60..=22 * 3600).contains(&retry_after(reply)));
    }
}

#[sqlx::test]
async fn a_repeat_gets_the_recorded_result_and_no_second_call(pool: PgPool) {
    let stub = Stub::new(3);
    let (user_id, cookie) = user(&pool, "asha").await;
    let first = app(&pool, &stub);
    let body = with(
        with(report(id(1)), "screen", json!("lesson")),
        "lesson_id",
        json!("te-lesson-anusvara"),
    );
    assert_created(&post(&first, &cookie, &body).await);
    for (n, outcome, code) in [
        (2, Outcome::Refused, "report_unavailable"),
        (3, Outcome::Unknown, "report_outcome_unknown"),
    ] {
        *stub.outcome.lock().unwrap() = outcome;
        let body = report(id(n));
        for _ in 0..2 {
            assert_reply(&post(&first, &cookie, &body).await, 503, code);
        }
    }
    // A new server: after a restart, with the lesson gone and no publisher.
    let restarted = othertongue_api::app(state(&pool).with_reports(ReportConfig {
        publisher: None,
        builds: &[],
        lessons: Some(&[]),
    }));
    assert_created(&post(&restarted, &cookie, &body).await);
    // The ID is too old for a new attempt, but its receipt still exists.
    let old = id_at(now_ms() - 30 * HOUR_MS, 4);
    add_receipt(&pool, user_id, old, 60, "created").await;
    assert_created(&post(&restarted, &cookie, &json!({ "submission_id": old })).await);
    assert_eq!(stub.calls(), 3);
}

#[sqlx::test]
async fn one_id_sent_at_once_makes_one_call(pool: PgPool) {
    let stub = Stub::new(100);
    let app = app(&pool, &stub);
    let (_, cookie) = user(&pool, "asha").await;
    let body = report(id(1));
    let mut tasks = tokio::task::JoinSet::new();
    for _ in 0..8 {
        let (app, cookie, body) = (app.clone(), cookie.clone(), body.clone());
        tasks.spawn(async move { post(&app, &cookie, &body).await });
    }
    for reply in tasks.join_all().await {
        assert!(reply.status == 201 || reply.status == 409, "{}", reply.body);
    }
    assert_eq!((stub.calls(), rows(&pool).await), (1, (1, 1)));
}

/// The ID can expire after the check of the route and before the reservation.
#[sqlx::test]
async fn the_reservation_refuses_an_expired_id(pool: PgPool) {
    let (user_id, _) = user(&pool, "asha").await;
    let old = id_at(now_ms() - 25 * HOUR_MS, 1);
    let refused = store::reserve(&pool, user_id, old).await;
    assert!(matches!(refused, Err(ApiError::ReportOutcomeUnknown)));
    assert_eq!(rows(&pool).await, (0, 0));
    // An account that was deleted after its session check.
    let gone = store::reserve(&pool, Uuid::new_v4(), id(2)).await;
    assert!(matches!(gone, Err(ApiError::Unauthenticated)));
    assert_eq!(rows(&pool).await, (0, 0));
}

#[sqlx::test]
async fn an_expired_id_with_no_receipt_has_an_unknown_outcome(pool: PgPool) {
    let stub = Stub::new(1);
    let app = app(&pool, &stub);
    let (_, cookie) = user(&pool, "asha").await;
    let old = id_at(now_ms() - 25 * HOUR_MS, 1);
    // The other fields are not read.
    for body in [report(old), json!({ "submission_id": old })] {
        let reply = post(&app, &cookie, &body).await;
        assert_reply(&reply, 503, "report_outcome_unknown");
    }
    assert_eq!((stub.calls(), rows(&pool).await), (0, (0, 0)));
}

#[sqlx::test]
async fn a_running_request_is_pending_and_outlives_its_client(pool: PgPool) {
    let stub = Stub::new(0);
    let app = app(&pool, &stub);
    let (_, cookie) = user(&pool, "asha").await;
    let body = report(id(1));
    let first = tokio::spawn({
        let (app, cookie, body) = (app.clone(), cookie.clone(), body.clone());
        async move { post(&app, &cookie, &body).await }
    });
    called(&stub, 1).await;
    assert_reply(&post(&app, &cookie, &body).await, 409, "report_pending");
    // The client goes away. The create request still ends and is recorded.
    first.abort();
    assert!(first.await.is_err());
    stub.gate.add_permits(1);
    // Read the table, so the request limit does not apply to the wait.
    tokio::time::timeout(Duration::from_secs(5), async {
        let created = "SELECT EXISTS (SELECT 1 FROM report_receipts WHERE state = 'created')";
        while !sqlx::query_scalar::<_, bool>(created)
            .fetch_one(&pool)
            .await
            .unwrap()
        {
            tokio::task::yield_now().await;
        }
    })
    .await
    .unwrap();
    assert_created(&post(&app, &cookie, &body).await);
    assert_eq!(stub.calls(), 1);
}

#[sqlx::test]
async fn a_stranded_reservation_has_an_unknown_outcome(pool: PgPool) {
    let stub = Stub::new(1);
    let app = app(&pool, &stub);
    let (user_id, cookie) = user(&pool, "asha").await;
    add_receipt(&pool, user_id, id(1), 11, "pending").await;
    add_receipt(&pool, user_id, id(2), 1, "pending").await;
    let stranded = post(&app, &cookie, &report(id_of(&pool, 11).await)).await;
    assert_reply(&stranded, 503, "report_outcome_unknown");
    let running = post(&app, &cookie, &report(id_of(&pool, 1).await)).await;
    assert_reply(&running, 409, "report_pending");
    assert_eq!(stub.calls(), 0);
}

/// The ID of the receipt that was added with this age in seconds.
async fn id_of(pool: &PgPool, age: i32) -> Uuid {
    sqlx::query_scalar(
        "SELECT submission_id FROM report_receipts
         ORDER BY abs(extract(epoch FROM now() - reserved_at) - $1) LIMIT 1",
    )
    .bind(age)
    .fetch_one(pool)
    .await
    .unwrap()
}

/// This test takes the 10 seconds of the deadline.
#[sqlx::test]
async fn a_publisher_that_does_not_answer_gives_an_unknown_outcome(pool: PgPool) {
    let stub = Stub::new(0);
    let app = app(&pool, &stub);
    let (_, cookie) = user(&pool, "asha").await;
    let body = report(id(1));
    for _ in 0..2 {
        let reply = post(&app, &cookie, &body).await;
        assert_reply(&reply, 503, "report_outcome_unknown");
    }
    assert_eq!(stub.calls(), 1);
}

#[sqlx::test]
async fn account_deletion_removes_receipts_and_keeps_the_allowance(pool: PgPool) {
    let stub = Stub::new(1);
    let app = app(&pool, &stub);
    let (user_id, cookie) = user(&pool, "asha").await;
    assert_created(&post(&app, &cookie, &report(id(1))).await);
    sqlx::query("DELETE FROM users WHERE id = $1")
        .bind(user_id)
        .execute(&pool)
        .await
        .unwrap();
    assert_eq!(rows(&pool).await, (0, 1));
}

#[sqlx::test]
async fn the_cleanup_keeps_what_still_counts(pool: PgPool) {
    let (user_id, _) = user(&pool, "asha").await;
    let ago = |hours: u64, n| id_at(now_ms() - hours * HOUR_MS, n);
    let day = 24 * 3600;
    // Both windows ended: removed.
    add_receipt(&pool, user_id, ago(25, 1), day + 60, "created").await;
    // The reservation is old, but the ID can still start an attempt.
    let young = id_at(now_ms() - 24 * HOUR_MS + 120_000, 2);
    add_receipt(&pool, user_id, young, day + 60, "unknown").await;
    // The ID is old, but the reservation is young.
    add_receipt(&pool, user_id, ago(30, 3), day - 60, "unavailable").await;
    add_attempts(&pool, 2, day + 60).await;
    add_attempts(&pool, 1, day - 60).await;

    let removed = othertongue_api::auth::session::cleanup(&pool)
        .await
        .unwrap();
    assert_eq!((removed.report_receipts, removed.report_attempts), (1, 2));
    assert_eq!(rows(&pool).await, (2, 1));
}
