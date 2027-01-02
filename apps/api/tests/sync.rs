//! Event sync against a real database (ADR-0002, "Sync protocol";
//! `docs/specs/sync.md`).

#![allow(clippy::unwrap_used, clippy::expect_used)]

mod common;

use std::time::Duration;

use axum::Router;
use axum::body::Body;
use axum::http::{Request, StatusCode, header};
use common::{BUILD, ORIGIN, Reply, request, send, state};
use othertongue_api::auth::cookie::RequestCookies;
use othertongue_api::auth::session::{self, AuthMethod};
use othertongue_api::sync::EventType;
use serde_json::{Map, Value, json};
use sqlx::{PgPool, Postgres, Transaction};
use uuid::Uuid;

const SYNC: &str = "/api/v1/sync/events";
const DEVICE: &str = "3f2b8c1e-9d4a-4f6b-a1c2-d3e4f5a6b7c8";
const TIME: &str = "2026-01-15T10:20:30.456Z";

/// `{ "n": 0 to 10 }` and no other field. A made-up type for the tests of the
/// sync rules. The tests of the real types use the types of the server.
fn counted(payload: &Map<String, Value>) -> bool {
    payload.len() == 1
        && payload
            .get("n")
            .and_then(Value::as_u64)
            .is_some_and(|n| n <= 10)
}

const TYPES: &[EventType] = &[EventType {
    name: "test.counted",
    v: 1,
    check: counted,
}];

/// One server process: clones of the router share the rate counters.
fn app(pool: &PgPool) -> Router {
    othertongue_api::app(state(pool).with_event_types(TYPES))
}

/// A server with the event types of the server, not [`TYPES`].
fn server_app(pool: &PgPool) -> Router {
    othertongue_api::app(state(pool))
}

/// An account with a session.
struct User {
    id: Uuid,
    cookie: String,
}

async fn user(pool: &PgPool, name: &str) -> User {
    // The account is from 2026-01-01, so TIME is inside the limits.
    let id: Uuid = sqlx::query_scalar(
        "INSERT INTO users (username_display, username_canonical, username_skeleton, created_at)
         VALUES ($1, $1, $1, '2026-01-01T00:00:00Z') RETURNING id",
    )
    .bind(name)
    .fetch_one(pool)
    .await
    .unwrap();
    session_of(pool, id).await
}

/// A new session of the user `id`.
async fn session_of(pool: &PgPool, id: Uuid) -> User {
    let mut conn = pool.acquire().await.unwrap();
    let started = session::start(
        &mut conn,
        id,
        AuthMethod::Password,
        &RequestCookies::default(),
    )
    .await
    .unwrap();
    User {
        id,
        cookie: format!("__Host-ot_session={}", started.session.expose()),
    }
}

/// A new UUIDv7. `n` makes it unique.
fn id(n: u32) -> String {
    format!("01912345-6789-7abc-8def-{n:012x}")
}

fn event(user: &User, n: u32) -> Value {
    json!({
        "id": id(n),
        "userId": user.id.to_string(),
        "deviceId": DEVICE,
        "type": "test.counted",
        "v": 1,
        "occurredAt": TIME,
        "payload": { "n": n % 11 },
    })
}

fn with(mut event: Value, field: &str, value: Value) -> Value {
    event[field] = value;
    event
}

async fn push(app: &Router, user: &User, events: &[Value]) -> Reply {
    let body = json!({ "events": events });
    send(
        app.clone(),
        request("POST", SYNC, Some(&body), Some(&user.cookie)),
    )
    .await
}

async fn pull(app: &Router, user: &User, query: &str) -> Reply {
    let uri = format!("{SYNC}{query}");
    send(app.clone(), request("GET", &uri, None, Some(&user.cookie))).await
}

fn ids(events: &Value) -> Vec<String> {
    events
        .as_array()
        .unwrap()
        .iter()
        .map(|e| e["id"].as_str().unwrap().to_owned())
        .collect()
}

fn sequences(events: &Value) -> Vec<i64> {
    events
        .as_array()
        .unwrap()
        .iter()
        .map(|e| e["serverSeq"].as_i64().unwrap())
        .collect()
}

#[track_caller]
fn assert_pushed(reply: &Reply, accepted: &[u32], duplicates: &[u32], rejected: &[(u32, &str)]) {
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.body);
    let rejected: Vec<Value> = rejected
        .iter()
        .map(|(n, reason)| json!({ "id": id(*n), "reason": reason }))
        .collect();
    assert_eq!(
        reply.body,
        json!({
            "accepted": accepted.iter().map(|n| id(*n)).collect::<Vec<_>>(),
            "duplicates": duplicates.iter().map(|n| id(*n)).collect::<Vec<_>>(),
            "rejected": rejected,
        })
    );
}

#[track_caller]
fn assert_error(reply: &Reply, status: StatusCode, code: &str) {
    assert_eq!(reply.status, status, "{}", reply.body);
    assert_eq!(reply.body, json!({ "error": code }));
}

/// Stored events of all users, and the counter of `user`.
async fn stored(pool: &PgPool, user: &User) -> (i64, i64) {
    sqlx::query_as("SELECT (SELECT count(*) FROM user_events), event_seq FROM users WHERE id = $1")
        .bind(user.id)
        .fetch_one(pool)
        .await
        .unwrap()
}

/// Put `count` events into the log of `user`, received `age` ago.
async fn fill(pool: &PgPool, user: &User, count: i64, age: &str) {
    sqlx::query(
        "INSERT INTO user_events
             (user_id, id, server_seq, device_id, type, v, client_occurred_at,
              occurred_at, received_at, payload)
         SELECT $1, gen_random_uuid(), s.last + g, gen_random_uuid(), 'test.counted', 1,
                '2026-01-15T10:20:30.456Z', now(), now() - $3::interval, '{\"n\":1}'
         FROM generate_series(1, $2) g,
              (SELECT event_seq AS last FROM users WHERE id = $1) s",
    )
    .bind(user.id)
    .bind(count)
    .bind(age)
    .execute(pool)
    .await
    .unwrap();
    sqlx::query("UPDATE users SET event_seq = event_seq + $2 WHERE id = $1")
        .bind(user.id)
        .bind(count)
        .execute(pool)
        .await
        .unwrap();
}

fn retry_after(reply: &Reply) -> u64 {
    reply.headers[header::RETRY_AFTER]
        .to_str()
        .unwrap()
        .parse()
        .unwrap()
}

#[sqlx::test]
async fn pushed_events_come_back_in_a_pull(pool: PgPool) {
    let app = app(&pool);
    let ravi = user(&pool, "ravi").await;
    let events = [
        event(&ravi, 1),
        with(event(&ravi, 2), "serverSeq", json!(999)),
    ];
    let reply = push(&app, &ravi, &events).await;
    assert_pushed(&reply, &[1, 2], &[], &[]);
    assert_eq!(reply.headers[header::CACHE_CONTROL], "no-store");

    let reply = pull(&app, &ravi, "").await;
    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(reply.headers[header::CACHE_CONTROL], "no-store");
    let expected = |n: u32, seq: i64| with(event(&ravi, n), "serverSeq", json!(seq));
    assert_eq!(
        reply.body,
        json!({ "events": [expected(1, 1), expected(2, 2)], "cursor": 2, "hasMore": false })
    );
    // Nothing after the cursor: the cursor stays.
    let reply = pull(&app, &ravi, "?after=2").await;
    assert_eq!(
        reply.body,
        json!({ "events": [], "cursor": 2, "hasMore": false })
    );
}

#[sqlx::test]
async fn an_empty_push_is_accepted(pool: PgPool) {
    let app = app(&pool);
    let ravi = user(&pool, "ravi").await;
    assert_pushed(&push(&app, &ravi, &[]).await, &[], &[], &[]);
}

#[sqlx::test]
async fn pages_follow_the_cursor(pool: PgPool) {
    let app = app(&pool);
    let ravi = user(&pool, "ravi").await;
    let events: Vec<Value> = (1..=5).map(|n| event(&ravi, n)).collect();
    push(&app, &ravi, &events).await;

    let mut after = 0;
    let mut pages = Vec::new();
    loop {
        let reply = pull(&app, &ravi, &format!("?after={after}&limit=2")).await;
        after = reply.body["cursor"].as_i64().unwrap();
        pages.push(sequences(&reply.body["events"]));
        if reply.body["hasMore"] == false {
            break;
        }
    }
    assert_eq!(pages, [vec![1, 2], vec![3, 4], vec![5]]);
    // A page that ends at the last event has no more.
    let reply = pull(&app, &ravi, "?after=3&limit=2").await;
    assert_eq!(reply.body["hasMore"], false);
}

#[sqlx::test]
async fn a_page_has_at_most_500_events(pool: PgPool) {
    let app = app(&pool);
    let ravi = user(&pool, "ravi").await;
    fill(&pool, &ravi, 501, "1 hour").await;
    for query in ["", "?limit=500", "?limit=501", "?limit=4294967295"] {
        let reply = pull(&app, &ravi, query).await;
        assert_eq!(
            reply.body["events"].as_array().unwrap().len(),
            500,
            "{query}"
        );
        assert_eq!(reply.body["cursor"], 500);
        assert_eq!(reply.body["hasMore"], true);
    }
    let reply = pull(&app, &ravi, "?after=500").await;
    assert_eq!(sequences(&reply.body["events"]), [501]);
    assert_eq!(reply.body["hasMore"], false);
}

#[sqlx::test]
async fn a_bad_query_is_refused(pool: PgPool) {
    let app = app(&pool);
    let ravi = user(&pool, "ravi").await;
    for query in [
        "?limit=0",
        "?limit=-1",
        "?after=-1",
        "?after=x",
        "?after=9223372036854775808",
    ] {
        let reply = pull(&app, &ravi, query).await;
        assert_error(&reply, StatusCode::BAD_REQUEST, "invalid_query");
    }
}

#[sqlx::test]
async fn a_repeated_push_gets_duplicates_and_stores_nothing(pool: PgPool) {
    let app = app(&pool);
    let ravi = user(&pool, "ravi").await;
    let events = [event(&ravi, 1), event(&ravi, 2)];
    assert_pushed(&push(&app, &ravi, &events).await, &[1, 2], &[], &[]);
    assert_pushed(&push(&app, &ravi, &events).await, &[], &[1, 2], &[]);
    // Old and new events in one push, and the same event twice.
    let events = [event(&ravi, 2), event(&ravi, 3), event(&ravi, 3)];
    assert_pushed(&push(&app, &ravi, &events).await, &[3], &[2, 3], &[]);
    assert_eq!(stored(&pool, &ravi).await, (3, 3));
}

/// A stored event stays a duplicate after a server with other schemas starts.
#[sqlx::test]
async fn a_duplicate_is_acknowledged_without_its_schema(pool: PgPool) {
    let ravi = user(&pool, "ravi").await;
    push(&app(&pool), &ravi, &[event(&ravi, 1)]).await;
    let without_types = othertongue_api::app(state(&pool));
    let reply = push(&without_types, &ravi, &[event(&ravi, 1)]).await;
    assert_pushed(&reply, &[], &[1], &[]);
}

#[sqlx::test]
async fn the_same_id_with_other_content_is_a_conflict(pool: PgPool) {
    let app = app(&pool);
    let ravi = user(&pool, "ravi").await;
    push(&app, &ravi, &[event(&ravi, 1)]).await;
    let changes = [
        ("deviceId", json!("11111111-2222-4333-8444-555555555555")),
        ("type", json!("test.other")),
        ("v", json!(2)),
        ("occurredAt", json!("2026-01-15T10:20:30.457Z")),
        ("payload", json!({ "n": 2 })),
        ("payload", json!({ "n": 1, "score": 3 })),
    ];
    for (field, value) in changes {
        let changed = with(event(&ravi, 1), field, value);
        let reply = push(&app, &ravi, &[changed]).await;
        assert_pushed(&reply, &[], &[], &[(1, "id_conflict")]);
    }
    let reply = pull(&app, &ravi, "").await;
    assert_eq!(reply.body["events"][0]["payload"], json!({ "n": 1 }));
    assert_eq!(stored(&pool, &ravi).await, (1, 1));
}

#[sqlx::test]
async fn ids_are_unique_for_each_user_only(pool: PgPool) {
    let app = app(&pool);
    let ravi = user(&pool, "ravi").await;
    let asha = user(&pool, "asha").await;
    assert_pushed(&push(&app, &ravi, &[event(&ravi, 1)]).await, &[1], &[], &[]);
    assert_pushed(&push(&app, &asha, &[event(&asha, 1)]).await, &[1], &[], &[]);
}

#[sqlx::test]
async fn a_bad_event_is_rejected_and_the_others_are_stored(pool: PgPool) {
    let app = app(&pool);
    let ravi = user(&pool, "ravi").await;
    let events = [
        event(&ravi, 1),
        with(event(&ravi, 2), "type", json!("lesson.started")),
        with(event(&ravi, 3), "v", json!(2)),
        with(event(&ravi, 4), "payload", json!({ "n": 11 })),
        with(event(&ravi, 5), "payload", json!({ "n": -1 })),
        with(event(&ravi, 6), "payload", json!({ "n": 1, "extra": 1 })),
        with(event(&ravi, 7), "payload", json!({ "n": "\u{0}" })),
        with(event(&ravi, 8), "extra", json!(true)),
        with(
            event(&ravi, 9),
            "occurredAt",
            json!("2026-02-30T10:00:00.000Z"),
        ),
        with(
            event(&ravi, 10),
            "payload",
            json!({ "n": "x".repeat(4096) }),
        ),
        with(
            event(&ravi, 11),
            "userId",
            json!(Uuid::from_u128(1).to_string()),
        ),
        with(event(&ravi, 12), "type", json!("a\u{0}")),
        event(&ravi, 13),
    ];
    let reply = push(&app, &ravi, &events).await;
    assert_pushed(
        &reply,
        &[1, 13],
        &[],
        &[
            (2, "unknown_type_or_version"),
            (3, "unknown_type_or_version"),
            (4, "invalid_payload"),
            (5, "invalid_payload"),
            (6, "invalid_payload"),
            (7, "invalid_payload"),
            (8, "invalid_event"),
            (9, "invalid_event"),
            (10, "too_large"),
            (11, "wrong_user"),
            (12, "invalid_event"),
        ],
    );
    let reply = pull(&app, &ravi, "").await;
    assert_eq!(ids(&reply.body["events"]), [id(1), id(13)]);
    assert_eq!(sequences(&reply.body["events"]), [1, 2]);
}

const LESSON_TYPES: [&str; 3] = ["lesson.started", "lesson.completed", "lesson.reset"];

/// An event of `kind` v1.
fn typed(user: &User, n: u32, kind: &str, payload: Value) -> Value {
    with(
        with(event(user, n), "type", json!(kind)),
        "payload",
        payload,
    )
}

#[sqlx::test]
async fn the_server_accepts_the_lesson_events(pool: PgPool) {
    let app = server_app(&pool);
    let ravi = user(&pool, "ravi").await;
    let events: Vec<Value> = (1..)
        .zip(LESSON_TYPES)
        .map(|(n, kind)| typed(&ravi, n, kind, json!({ "lessonId": "te-1" })))
        .collect();
    assert_pushed(&push(&app, &ravi, &events).await, &[1, 2, 3], &[], &[]);
    assert_pushed(&push(&app, &ravi, &events).await, &[], &[1, 2, 3], &[]);

    let reply = pull(&app, &ravi, "").await;
    let expected: Vec<Value> = (1..)
        .zip(events)
        .map(|(seq, event)| with(event, "serverSeq", json!(seq)))
        .collect();
    assert_eq!(reply.body["events"], json!(expected));
}

/// An extra field or a value out of range is a permanent rejection.
#[sqlx::test]
async fn a_bad_lesson_payload_is_invalid(pool: PgPool) {
    let app = server_app(&pool);
    let ravi = user(&pool, "ravi").await;
    let payloads = [
        json!({ "lessonId": "te-1", "score": 80 }),
        json!({ "lessonId": "Te-Lesson-1" }),
        json!({ "lessonId": "a".repeat(65) }),
        json!({ "lessonId": "" }),
        json!({ "lessonId": 1 }),
        json!({}),
    ];
    for kind in LESSON_TYPES {
        let events: Vec<Value> = (1..)
            .zip(&payloads)
            .map(|(n, payload)| typed(&ravi, n, kind, payload.clone()))
            .collect();
        let rejected: Vec<(u32, &str)> = (1..)
            .zip(&payloads)
            .map(|(n, _)| (n, "invalid_payload"))
            .collect();
        assert_pushed(&push(&app, &ravi, &events).await, &[], &[], &rejected);
    }
    assert_eq!(stored(&pool, &ravi).await, (0, 0));
}

/// `docs/specs/progress.md` section 2, server rules 1 to 3.
#[sqlx::test]
async fn an_event_needs_a_real_time_in_the_full_form(pool: PgPool) {
    let app = server_app(&pool);
    let ravi = user(&pool, "ravi").await;
    let times = [
        "2026-12-08T04:25:00Z",
        "2026-02-30T10:00:00.000Z",
        "2026-12-08T24:00:00.000Z",
        "2026-12-08T10:00:60.000Z",
        // A digit that is not ASCII.
        "2026-12-0\u{0c6e}T10:00:00.000Z",
    ];
    let good = [
        ("lesson.completed", json!({ "lessonId": "te-1" })),
        ("srs.reviewed", review()),
    ];
    for (kind, payload) in good {
        let events: Vec<Value> = (1..)
            .zip(times)
            .map(|(n, time)| {
                let event = typed(&ravi, n, kind, payload.clone());
                with(event, "occurredAt", json!(time))
            })
            .collect();
        let rejected: Vec<(u32, &str)> = (1..)
            .zip(times)
            .map(|(n, _)| (n, "invalid_event"))
            .collect();
        assert_pushed(&push(&app, &ravi, &events).await, &[], &[], &rejected);
    }
    assert_eq!(stored(&pool, &ravi).await, (0, 0));
}

/// An `srs.reviewed` v1 payload.
fn review() -> Value {
    json!({
        "itemRef": "te-word-1",
        "quizType": "recall",
        "promptFacet": "gloss",
        "answerFacet": "script",
        "grade": "hint",
        "lessonId": "te-1",
    })
}

#[sqlx::test]
async fn the_server_accepts_srs_reviewed(pool: PgPool) {
    let app = server_app(&pool);
    let ravi = user(&pool, "ravi").await;
    let events = [typed(&ravi, 1, "srs.reviewed", review())];
    assert_pushed(&push(&app, &ravi, &events).await, &[1], &[], &[]);
    assert_pushed(&push(&app, &ravi, &events).await, &[], &[1], &[]);

    let reply = pull(&app, &ravi, "").await;
    let expected = with(events[0].clone(), "serverSeq", json!(1));
    assert_eq!(reply.body["events"], json!([expected]));
}

/// A payload that breaks the schema is a permanent rejection, and the event is
/// not stored. The unit tests in `sync/schemas.rs` cover each rule.
#[sqlx::test]
async fn a_bad_srs_payload_is_invalid_and_not_stored(pool: PgPool) {
    let app = server_app(&pool);
    let ravi = user(&pool, "ravi").await;
    let mut missing = review();
    missing.as_object_mut().unwrap().remove("lessonId");
    let payloads = [
        with(review(), "score", json!(80)),
        missing,
        with(review(), "grade", json!("skipped")),
        with(review(), "quizType", json!("typing")),
        with(review(), "itemRef", json!("Te Word")),
        // The two facets are equal.
        with(review(), "promptFacet", json!("script")),
        // `recall` needs the answer facet `script`.
        with(review(), "answerFacet", json!("romanization")),
        json!({}),
    ];
    let events: Vec<Value> = (1..)
        .zip(&payloads)
        .map(|(n, payload)| typed(&ravi, n, "srs.reviewed", payload.clone()))
        .collect();
    let rejected: Vec<(u32, &str)> = (1..)
        .zip(&payloads)
        .map(|(n, _)| (n, "invalid_payload"))
        .collect();
    assert_pushed(&push(&app, &ravi, &events).await, &[], &[], &rejected);
    assert_eq!(stored(&pool, &ravi).await, (0, 0));
}

/// An `srs.reviewed` v2 payload: an answer that used letter names.
fn review_v2() -> Value {
    json!({
        "itemRef": "te-letter-1",
        "quizType": "recognition",
        "promptFacet": "script",
        "answerFacet": "romanization",
        "grade": "correct",
        "lessonId": "te-1",
        "variant": "non-visual",
    })
}

/// An `srs.reviewed` v2 event.
fn typed_v2(user: &User, n: u32, payload: Value) -> Value {
    with(typed(user, n, "srs.reviewed", payload), "v", json!(2))
}

#[sqlx::test]
async fn the_server_accepts_srs_reviewed_v2(pool: PgPool) {
    let app = server_app(&pool);
    let ravi = user(&pool, "ravi").await;
    let events = [typed_v2(&ravi, 1, review_v2())];
    assert_pushed(&push(&app, &ravi, &events).await, &[1], &[], &[]);
    assert_pushed(&push(&app, &ravi, &events).await, &[], &[1], &[]);

    let reply = pull(&app, &ravi, "").await;
    let expected = with(events[0].clone(), "serverSeq", json!(1));
    assert_eq!(reply.body["events"], json!([expected]));
}

/// Each version has its own schema: v2 needs `variant`, and v1 refuses it.
#[sqlx::test]
async fn a_bad_srs_v2_payload_is_invalid_and_not_stored(pool: PgPool) {
    let app = server_app(&pool);
    let ravi = user(&pool, "ravi").await;
    let mut missing = review_v2();
    missing.as_object_mut().unwrap().remove("variant");
    let payloads = [
        missing,
        with(review_v2(), "variant", json!("visual")),
        with(review_v2(), "score", json!(80)),
        with(review_v2(), "quizType", json!("recall")),
        // Neither facet is `script`.
        with(review_v2(), "promptFacet", json!("audio")),
        // Both facets are `script`.
        with(review_v2(), "answerFacet", json!("script")),
    ];
    let mut events: Vec<Value> = (1..)
        .zip(&payloads)
        .map(|(n, payload)| typed_v2(&ravi, n, payload.clone()))
        .collect();
    // A v2 payload sent as v1: v1 takes no `variant`.
    let last = u32::try_from(events.len()).unwrap() + 1;
    events.push(typed(&ravi, last, "srs.reviewed", review_v2()));
    let rejected: Vec<(u32, &str)> = (1..=last).map(|n| (n, "invalid_payload")).collect();
    assert_pushed(&push(&app, &ravi, &events).await, &[], &[], &rejected);
    assert_eq!(stored(&pool, &ravi).await, (0, 0));
}

/// The scheduler of the app does not compare the copies of one `id`, so the
/// server must reject a later copy with other content
/// (`docs/specs/spaced-repetition.md` section 4).
#[sqlx::test]
async fn a_review_with_the_same_id_and_another_payload_is_a_conflict(pool: PgPool) {
    let app = server_app(&pool);
    let ravi = user(&pool, "ravi").await;
    let first = typed(&ravi, 1, "srs.reviewed", review());
    assert_pushed(
        &push(&app, &ravi, std::slice::from_ref(&first)).await,
        &[1],
        &[],
        &[],
    );
    // A good payload and a bad payload.
    for grade in ["wrong", "skipped"] {
        let payload = with(review(), "grade", json!(grade));
        let other = typed(&ravi, 1, "srs.reviewed", payload);
        let reply = push(&app, &ravi, &[other]).await;
        assert_pushed(&reply, &[], &[], &[(1, "id_conflict")]);
    }
    let reply = pull(&app, &ravi, "").await;
    let expected = with(first, "serverSeq", json!(1));
    assert_eq!(reply.body["events"], json!([expected]));
    assert_eq!(stored(&pool, &ravi).await, (1, 1));
}

/// A type or a version with no schema on the server is retryable, so the app
/// keeps the event (`docs/specs/progress.md` section 2, server rules 5 and 7).
#[sqlx::test]
async fn a_type_without_a_schema_is_retryable(pool: PgPool) {
    let app = server_app(&pool);
    let ravi = user(&pool, "ravi").await;
    let lesson = json!({ "lessonId": "te-1" });
    let events = [
        with(typed(&ravi, 1, "lesson.completed", lesson), "v", json!(2)),
        with(typed(&ravi, 2, "onboarding.done", json!({})), "v", json!(2)),
        with(
            typed(
                &ravi,
                3,
                "feature.unlocked",
                json!({ "feature": "dictionary" }),
            ),
            "v",
            json!(2),
        ),
        with(typed(&ravi, 4, "srs.reviewed", review()), "v", json!(3)),
        event(&ravi, 5),
    ];
    let rejected: Vec<(u32, &str)> = (1..=5).map(|n| (n, "unknown_type_or_version")).collect();
    assert_pushed(&push(&app, &ravi, &events).await, &[], &[], &rejected);
    assert_eq!(stored(&pool, &ravi).await, (0, 0));
}

#[sqlx::test]
async fn onboarding_and_feature_payloads_are_checked(pool: PgPool) {
    let app = server_app(&pool);
    let ravi = user(&pool, "ravi").await;
    let events = [
        typed(&ravi, 1, "onboarding.done", json!({})),
        typed(
            &ravi,
            2,
            "feature.unlocked",
            json!({ "feature": "dictionary" }),
        ),
        typed(&ravi, 3, "onboarding.done", json!({ "extra": true })),
        typed(
            &ravi,
            4,
            "feature.unlocked",
            json!({ "feature": "dictionary", "extra": true }),
        ),
        typed(
            &ravi,
            5,
            "feature.unlocked",
            json!({ "feature": "typing-preview" }),
        ),
        typed(&ravi, 6, "feature.unlocked", json!({})),
    ];
    assert_pushed(
        &push(&app, &ravi, &events).await,
        &[1, 2],
        &[],
        &[
            (3, "invalid_payload"),
            (4, "invalid_payload"),
            (5, "invalid_payload"),
            (6, "invalid_payload"),
        ],
    );
    assert_eq!(stored(&pool, &ravi).await, (2, 2));
}

/// `docs/specs/progress.md` section 8, the `release.seen` cases.
#[sqlx::test]
async fn the_server_accepts_release_seen(pool: PgPool) {
    let app = server_app(&pool);
    let ravi = user(&pool, "ravi").await;
    let events: Vec<Value> = (1..)
        .zip(["0.1.0-alpha.3", "0.1.0", "9999.9999.9999-alpha.9999"])
        .map(|(n, version)| typed(&ravi, n, "release.seen", json!({ "version": version })))
        .collect();
    assert_pushed(&push(&app, &ravi, &events).await, &[1, 2, 3], &[], &[]);
    assert_pushed(&push(&app, &ravi, &events).await, &[], &[1, 2, 3], &[]);

    let reply = pull(&app, &ravi, "").await;
    let expected: Vec<Value> = (1..)
        .zip(events)
        .map(|(seq, event)| with(event, "serverSeq", json!(seq)))
        .collect();
    assert_eq!(reply.body["events"], json!(expected));
}

/// A missing field, an extra field, a bad form and a too long value are
/// permanent rejections. Another version of the type is retryable.
#[sqlx::test]
async fn a_bad_release_seen_payload_is_invalid_and_not_stored(pool: PgPool) {
    let app = server_app(&pool);
    let ravi = user(&pool, "ravi").await;
    let payloads = [
        json!({}),
        json!({ "version": "0.1.0", "extra": true }),
        json!({ "version": "v0.1.0" }),
        json!({ "version": "0.1.0-beta.1" }),
        json!({ "version": "0.1.0\n" }),
        json!({ "version": "10000.0.0" }),
        json!({ "version": "9999.9999.9999-alpha.10000" }),
        json!({ "version": 1 }),
    ];
    let events: Vec<Value> = (1..)
        .zip(&payloads)
        .map(|(n, payload)| typed(&ravi, n, "release.seen", payload.clone()))
        .collect();
    let rejected: Vec<(u32, &str)> = (1..)
        .zip(&payloads)
        .map(|(n, _)| (n, "invalid_payload"))
        .collect();
    assert_pushed(&push(&app, &ravi, &events).await, &[], &[], &rejected);

    let payload = json!({ "version": "0.1.0" });
    let newer = with(typed(&ravi, 20, "release.seen", payload), "v", json!(2));
    let reply = push(&app, &ravi, &[newer]).await;
    assert_pushed(&reply, &[], &[], &[(20, "unknown_type_or_version")]);
    assert_eq!(stored(&pool, &ravi).await, (0, 0));
}

/// `docs/specs/progress.md` section 8, the `setting.changed` cases. A second
/// session of the same user is the second device.
#[sqlx::test]
async fn a_second_device_pulls_the_setting_changed_events(pool: PgPool) {
    let app = server_app(&pool);
    let ravi = user(&pool, "ravi").await;
    let payloads = [
        json!({ "dailyGoal": 0 }),
        json!({ "dailyGoal": 10 }),
        json!({ "dailyGoal": 20 }),
        json!({ "dailyGoal": 30 }),
        json!({ "showDayCount": true }),
        json!({ "showDayCount": false }),
        json!({ "dayNoteSeen": true }),
    ];
    let events: Vec<Value> = (1..)
        .zip(payloads)
        .map(|(n, payload)| typed(&ravi, n, "setting.changed", payload))
        .collect();
    let numbers = [1, 2, 3, 4, 5, 6, 7];
    assert_pushed(&push(&app, &ravi, &events).await, &numbers, &[], &[]);
    assert_pushed(&push(&app, &ravi, &events).await, &[], &numbers, &[]);

    let second = session_of(&pool, ravi.id).await;
    assert_ne!(second.cookie, ravi.cookie);
    let reply = pull(&app, &second, "").await;
    let expected: Vec<Value> = (1..)
        .zip(events)
        .map(|(seq, event)| with(event, "serverSeq", json!(seq)))
        .collect();
    assert_eq!(reply.body["events"], json!(expected));
}

/// Each bad payload is a permanent rejection. Another version of the type is
/// retryable.
#[sqlx::test]
async fn a_bad_setting_changed_payload_is_invalid_and_not_stored(pool: PgPool) {
    let app = server_app(&pool);
    let ravi = user(&pool, "ravi").await;
    let payloads = [
        json!({}),
        json!({ "dailyGoal": 10, "showDayCount": true }),
        json!({ "dailyGoal": 10, "extra": true }),
        json!({ "dailyGoal": 15 }),
        json!({ "dailyGoal": "20" }),
        json!({ "dailyGoal": null }),
        json!({ "showDayCount": 0 }),
        json!({ "showDayCount": "false" }),
        json!({ "dayNoteSeen": false }),
    ];
    let events: Vec<Value> = (1..)
        .zip(&payloads)
        .map(|(n, payload)| typed(&ravi, n, "setting.changed", payload.clone()))
        .collect();
    let rejected: Vec<(u32, &str)> = (1..)
        .zip(&payloads)
        .map(|(n, _)| (n, "invalid_payload"))
        .collect();
    assert_pushed(&push(&app, &ravi, &events).await, &[], &[], &rejected);

    let payload = json!({ "dailyGoal": 10 });
    let newer = with(typed(&ravi, 20, "setting.changed", payload), "v", json!(2));
    let reply = push(&app, &ravi, &[newer]).await;
    assert_pushed(&reply, &[], &[], &[(20, "unknown_type_or_version")]);
    assert_eq!(stored(&pool, &ravi).await, (0, 0));
}

/// ADR-0002 question Q1.
#[sqlx::test]
async fn the_time_of_an_event_is_limited_and_the_sent_time_is_compared(pool: PgPool) {
    let app = app(&pool);
    let ravi = user(&pool, "ravi").await;
    let late = with(
        event(&ravi, 1),
        "occurredAt",
        json!("9999-12-31T23:59:59.999Z"),
    );
    let early = with(
        event(&ravi, 2),
        "occurredAt",
        json!("0001-01-01T00:00:00.000Z"),
    );
    let events = [late, early, event(&ravi, 3)];
    assert_pushed(&push(&app, &ravi, &events).await, &[1, 2, 3], &[], &[]);
    // The client sends the same times again: duplicates, not conflicts.
    assert_pushed(&push(&app, &ravi, &events).await, &[], &[1, 2, 3], &[]);

    let reply = pull(&app, &ravi, "").await;
    let upper: String = sqlx::query_scalar(
        r#"SELECT to_char(date_trunc('milliseconds', received_at + interval '5 minutes')
                          AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
           FROM user_events WHERE server_seq = 1"#,
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(reply.body["events"][0]["occurredAt"], upper);
    // The account was made on 2026-01-01.
    assert_eq!(
        reply.body["events"][1]["occurredAt"],
        "2025-01-01T00:00:00.000Z"
    );
    assert_eq!(reply.body["events"][2]["occurredAt"], TIME);
}

/// guest-mode.md case 33: guest progress keeps times up to 365 days before the
/// account creation.
#[sqlx::test]
async fn a_time_up_to_365_days_before_the_account_creation_is_kept(pool: PgPool) {
    let app = app(&pool);
    // The account was made on 2026-01-01.
    let ravi = user(&pool, "ravi").await;
    let events = [
        // 364 days before.
        with(
            event(&ravi, 1),
            "occurredAt",
            json!("2025-01-02T00:00:00.000Z"),
        ),
        // 366 days before.
        with(
            event(&ravi, 2),
            "occurredAt",
            json!("2024-12-31T00:00:00.000Z"),
        ),
    ];
    assert_pushed(&push(&app, &ravi, &events).await, &[1, 2], &[], &[]);

    let reply = pull(&app, &ravi, "").await;
    assert_eq!(
        reply.body["events"][0]["occurredAt"],
        "2025-01-02T00:00:00.000Z"
    );
    assert_eq!(
        reply.body["events"][1]["occurredAt"],
        "2025-01-01T00:00:00.000Z"
    );
}

#[sqlx::test]
async fn a_push_has_at_most_100_events(pool: PgPool) {
    let app = app(&pool);
    let ravi = user(&pool, "ravi").await;
    let events: Vec<Value> = (1..=101).map(|n| event(&ravi, n)).collect();
    let reply = push(&app, &ravi, &events).await;
    assert_error(&reply, StatusCode::PAYLOAD_TOO_LARGE, "payload_too_large");
    assert_eq!(stored(&pool, &ravi).await, (0, 0));
    let reply = push(&app, &ravi, &events[..100]).await;
    assert_eq!(reply.body["accepted"].as_array().unwrap().len(), 100);
}

#[sqlx::test]
async fn a_body_over_512_kib_is_refused(pool: PgPool) {
    let app = app(&pool);
    let ravi = user(&pool, "ravi").await;
    let large = with(
        event(&ravi, 1),
        "payload",
        json!({ "n": "x".repeat(512 * 1024) }),
    );
    let reply = push(&app, &ravi, &[large]).await;
    assert_error(&reply, StatusCode::PAYLOAD_TOO_LARGE, "payload_too_large");
}

#[sqlx::test]
async fn a_bad_request_stores_nothing(pool: PgPool) {
    let app = app(&pool);
    let ravi = user(&pool, "ravi").await;
    let post = |content_type: &str, body: String| {
        Request::builder()
            .method("POST")
            .uri(SYNC)
            .header("OT-App-Build", BUILD)
            .header(header::ORIGIN, ORIGIN)
            .header(header::COOKIE, &ravi.cookie)
            .header(header::CONTENT_TYPE, content_type)
            .body(Body::from(body))
            .unwrap()
    };
    let good = json!({ "events": [event(&ravi, 1)] }).to_string();
    let reply = send(app.clone(), post("text/plain", good)).await;
    assert_error(
        &reply,
        StatusCode::UNSUPPORTED_MEDIA_TYPE,
        "unsupported_media_type",
    );
    let reply = send(app.clone(), post("application/json", "{".into())).await;
    assert_error(&reply, StatusCode::BAD_REQUEST, "invalid_json");

    let mut no_id = event(&ravi, 2);
    no_id.as_object_mut().unwrap().remove("id");
    for body in [
        json!({}),
        json!({ "events": {} }),
        json!({ "events": [event(&ravi, 1), 7] }),
        json!({ "events": [event(&ravi, 1), no_id] }),
        json!({ "events": [with(event(&ravi, 1), "id", json!(5))] }),
        json!({ "events": [event(&ravi, 1)], "userId": ravi.id.to_string() }),
    ] {
        let reply = send(app.clone(), post("application/json", body.to_string())).await;
        assert_error(&reply, StatusCode::UNPROCESSABLE_ENTITY, "invalid_body");
    }
    assert_eq!(stored(&pool, &ravi).await, (0, 0));
}

#[sqlx::test]
async fn both_routes_need_a_session(pool: PgPool) {
    let app = app(&pool);
    let body = json!({ "events": [] });
    for cookie in [None, Some("__Host-ot_session=not-a-token")] {
        for (method, body) in [("POST", Some(&body)), ("GET", None)] {
            let reply = send(app.clone(), request(method, SYNC, body, cookie)).await;
            assert_error(&reply, StatusCode::UNAUTHORIZED, "unauthenticated");
            assert_eq!(reply.headers[header::CACHE_CONTROL], "no-store");
        }
    }
}

#[sqlx::test]
async fn a_user_cannot_read_or_change_the_events_of_another_user(pool: PgPool) {
    let app = app(&pool);
    let ravi = user(&pool, "ravi").await;
    let asha = user(&pool, "asha").await;
    push(&app, &ravi, &[event(&ravi, 1)]).await;

    let empty = json!({ "events": [], "cursor": 0, "hasMore": false });
    for query in [
        String::new(),
        format!("?userId={}", ravi.id),
        format!("?user_id={}", ravi.id),
    ] {
        assert_eq!(pull(&app, &asha, &query).await.body, empty, "{query}");
    }
    // Asha sends an event in the name of Ravi.
    let reply = push(&app, &asha, &[event(&ravi, 2)]).await;
    assert_pushed(&reply, &[], &[], &[(2, "wrong_user")]);
    assert_eq!(stored(&pool, &ravi).await, (1, 1));
}

#[sqlx::test]
async fn deleting_a_user_deletes_the_events(pool: PgPool) {
    let ravi = user(&pool, "ravi").await;
    push(&app(&pool), &ravi, &[event(&ravi, 1)]).await;
    sqlx::query("DELETE FROM users WHERE id = $1")
        .bind(ravi.id)
        .execute(&pool)
        .await
        .unwrap();
    let count: i64 = sqlx::query_scalar("SELECT count(*) FROM user_events")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(count, 0);
}

/// Lock the row of `user`, as a push of another API process does.
async fn lock(pool: &PgPool, user: &User) -> Transaction<'static, Postgres> {
    let mut tx = pool.begin().await.unwrap();
    sqlx::query("SELECT 1 FROM users WHERE id = $1 FOR NO KEY UPDATE")
        .bind(user.id)
        .execute(&mut *tx)
        .await
        .unwrap();
    tx
}

/// Run `request` until it waits for a database lock. It must not finish first.
async fn until_blocked(pool: &PgPool, request: &mut (impl Future<Output = Reply> + Unpin)) {
    let waits = async {
        loop {
            let blocked: i64 = sqlx::query_scalar(
                "SELECT count(*) FROM pg_stat_activity
                 WHERE datname = current_database() AND wait_event_type = 'Lock'",
            )
            .fetch_one(pool)
            .await
            .unwrap();
            if blocked > 0 {
                return;
            }
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
    };
    tokio::select! {
        reply = request => panic!("did not wait for the lock: {}", reply.body),
        () = waits => {}
    }
}

/// A push waits while another transaction of the same user holds the lock, and
/// only then looks for duplicates and takes sequence numbers. So a higher number
/// never commits before a lower one, also with two API processes. The
/// transaction here does what a first push of event 1 does, and has not
/// committed yet.
#[sqlx::test]
async fn the_pushes_of_one_user_wait_for_each_other(pool: PgPool) {
    let app = app(&pool);
    let ravi = user(&pool, "ravi").await;
    let mut tx = lock(&pool, &ravi).await;
    sqlx::query("UPDATE users SET event_seq = 1 WHERE id = $1")
        .bind(ravi.id)
        .execute(&mut *tx)
        .await
        .unwrap();
    sqlx::query(
        "INSERT INTO user_events
             (user_id, id, server_seq, device_id, type, v, client_occurred_at,
              occurred_at, payload)
         VALUES ($1, $2::uuid, 1, $3::uuid, 'test.counted', 1, $4, now(), '{\"n\":1}')",
    )
    .bind(ravi.id)
    .bind(id(1))
    .bind(DEVICE)
    .bind(TIME)
    .execute(&mut *tx)
    .await
    .unwrap();

    let events = [event(&ravi, 1), event(&ravi, 2)];
    let mut waiting = std::pin::pin!(push(&app, &ravi, &events));
    until_blocked(&pool, &mut waiting).await;
    tx.commit().await.unwrap();
    assert_pushed(&waiting.await, &[2], &[1], &[]);
    let reply = pull(&app, &ravi, "").await;
    assert_eq!(sequences(&reply.body["events"]), [1, 2]);
}

/// The pushes of one user cannot use up the database connections: only one push
/// takes a connection, and the others are refused before that.
#[sqlx::test]
async fn many_pushes_of_one_user_leave_connections_for_others(pool: PgPool) {
    let app = app(&pool);
    let ravi = user(&pool, "ravi").await;
    let asha = user(&pool, "asha").await;
    let tx = lock(&pool, &ravi).await;
    let events = [event(&ravi, 1)];
    let mut first = std::pin::pin!(push(&app, &ravi, &events));
    until_blocked(&pool, &mut first).await;

    let connections = pool.options().get_max_connections();
    let others = async {
        let more = (0..=connections).map(|_| push(&app, &ravi, &events));
        let more = futures_util::future::join_all(more).await;
        (more, push(&app, &asha, &[event(&asha, 1)]).await)
    };
    let (more, of_asha) = tokio::select! {
        biased;
        reply = &mut first => panic!("the first push ended first: {}", reply.body),
        replies = others => replies,
    };
    for reply in &more {
        assert_error(reply, StatusCode::TOO_MANY_REQUESTS, "rate_limited");
        assert_eq!(retry_after(reply), 1);
    }
    assert_pushed(&of_asha, &[1], &[], &[]);

    tx.rollback().await.unwrap();
    assert_pushed(&first.await, &[1], &[], &[]);
    // The slot is free again.
    assert_pushed(&push(&app, &ravi, &events).await, &[], &[1], &[]);
}

/// `SET LOCAL lock_timeout`: a push does not hold its connection for a long time.
#[sqlx::test]
async fn a_push_that_waits_too_long_for_the_lock_is_told_to_try_again(pool: PgPool) {
    let app = app(&pool);
    let ravi = user(&pool, "ravi").await;
    let tx = lock(&pool, &ravi).await;
    let events = [event(&ravi, 1)];
    let waited = tokio::time::timeout(Duration::from_secs(8), push(&app, &ravi, &events));
    let reply = waited.await.expect("no lock timeout");
    assert_error(&reply, StatusCode::TOO_MANY_REQUESTS, "rate_limited");
    assert_eq!(retry_after(&reply), 1);
    tx.rollback().await.unwrap();
    assert_eq!(stored(&pool, &ravi).await, (0, 0));
    let row: (String, Option<String>, Option<Uuid>) =
        sqlx::query_as("SELECT event, limit_name, user_id FROM security_events")
            .fetch_one(&pool)
            .await
            .unwrap();
    let expected = (
        "rate_limited".into(),
        Some("sync_lock".into()),
        Some(ravi.id),
    );
    assert_eq!(row, expected);
    assert_pushed(&push(&app, &ravi, &events).await, &[1], &[], &[]);
}

/// Each push here goes to its own router, as to another API process, so only the
/// database makes them wait. Each pull runs beside two pushes, and the log grows
/// after it: a reader that follows the cursor must skip no event.
#[sqlx::test]
async fn pushes_at_the_same_time_skip_no_event(pool: PgPool) {
    let reader = app(&pool);
    let ravi = user(&pool, "ravi").await;
    let batches: Vec<Vec<Value>> = (0..8)
        .map(|batch| (1..=10).map(|n| event(&ravi, batch * 10 + n)).collect())
        .collect();
    let mut seen = Vec::new();
    let mut after = 0;
    for pair in batches.chunks(2) {
        let (first, second) = (app(&pool), app(&pool));
        let query = format!("?after={after}&limit=7");
        let (a, b, page) = tokio::join!(
            push(&first, &ravi, &pair[0]),
            push(&second, &ravi, &pair[1]),
            pull(&reader, &ravi, &query),
        );
        for reply in [a, b] {
            assert_eq!(reply.status, StatusCode::OK, "{}", reply.body);
            assert_eq!(reply.body["accepted"].as_array().unwrap().len(), 10);
        }
        after = page.body["cursor"].as_i64().unwrap();
        seen.extend(sequences(&page.body["events"]));
    }
    loop {
        let reply = pull(&reader, &ravi, &format!("?after={after}&limit=7")).await;
        after = reply.body["cursor"].as_i64().unwrap();
        seen.extend(sequences(&reply.body["events"]));
        if reply.body["hasMore"] == false {
            break;
        }
    }
    assert_eq!(seen, (1..=80).collect::<Vec<i64>>());
}

/// As above: four API processes, so only the database makes the pushes wait.
#[sqlx::test]
async fn the_same_push_twice_at_once_stores_each_event_once(pool: PgPool) {
    let apps: Vec<Router> = (0..4).map(|_| app(&pool)).collect();
    let ravi = user(&pool, "ravi").await;
    let events: Vec<Value> = (1..=20).map(|n| event(&ravi, n)).collect();
    let replies =
        futures_util::future::join_all(apps.iter().map(|app| push(app, &ravi, &events))).await;
    let mut accepted = 0;
    let mut duplicates = 0;
    for reply in replies {
        assert_eq!(reply.status, StatusCode::OK, "{}", reply.body);
        accepted += reply.body["accepted"].as_array().unwrap().len();
        duplicates += reply.body["duplicates"].as_array().unwrap().len();
    }
    assert_eq!((accepted, duplicates), (20, 60));
    assert_eq!(stored(&pool, &ravi).await, (20, 20));
}

/// One push holds different events with the same `id`: the first one wins.
#[sqlx::test]
async fn a_repeated_id_in_one_push_is_compared_with_the_first(pool: PgPool) {
    let app = app(&pool);
    let ravi = user(&pool, "ravi").await;
    let other = with(event(&ravi, 1), "payload", json!({ "n": 2 }));
    let events = [event(&ravi, 1), other, event(&ravi, 1), event(&ravi, 2)];
    let reply = push(&app, &ravi, &events).await;
    assert_pushed(&reply, &[1, 2], &[1], &[(1, "id_conflict")]);
    let reply = pull(&app, &ravi, "").await;
    assert_eq!(sequences(&reply.body["events"]), [1, 2]);
    assert_eq!(reply.body["events"][0]["payload"], json!({ "n": 1 }));
}

#[sqlx::test]
async fn a_user_can_push_and_pull_60_times_each_minute(pool: PgPool) {
    let app = app(&pool);
    let ravi = user(&pool, "ravi").await;
    let asha = user(&pool, "asha").await;
    for n in 1..=60 {
        assert_eq!(push(&app, &ravi, &[]).await.status, StatusCode::OK, "{n}");
    }
    let reply = push(&app, &ravi, &[event(&ravi, 1)]).await;
    assert_error(&reply, StatusCode::TOO_MANY_REQUESTS, "rate_limited");
    assert!((1..=60).contains(&retry_after(&reply)));
    assert_eq!(reply.headers[header::CACHE_CONTROL], "no-store");
    assert_eq!(stored(&pool, &ravi).await, (0, 0));

    // Pull has its own count, and each user has their own.
    for n in 1..=60 {
        assert_eq!(pull(&app, &ravi, "").await.status, StatusCode::OK, "{n}");
    }
    let reply = pull(&app, &ravi, "").await;
    assert_error(&reply, StatusCode::TOO_MANY_REQUESTS, "rate_limited");
    assert!((1..=60).contains(&retry_after(&reply)));
    assert_eq!(push(&app, &asha, &[]).await.status, StatusCode::OK);
    assert_eq!(pull(&app, &asha, "").await.status, StatusCode::OK);
}

#[sqlx::test]
async fn a_push_over_the_daily_quota_stores_nothing(pool: PgPool) {
    let app = app(&pool);
    let ravi = user(&pool, "ravi").await;
    // Events older than 24 hours do not count.
    fill(&pool, &ravi, 50, "25 hours").await;
    fill(&pool, &ravi, 1, "23 hours").await;
    fill(&pool, &ravi, 9_998, "1 hour").await;
    let at_quota = (50 + 10_000, 50 + 10_000);

    // Two new events: one does not fit, so none is stored.
    let events = [event(&ravi, 1), event(&ravi, 2)];
    let reply = push(&app, &ravi, &events).await;
    assert_error(&reply, StatusCode::TOO_MANY_REQUESTS, "rate_limited");
    // The oldest event leaves the 24 hours in 1 hour.
    let wait = retry_after(&reply);
    assert!((3500..=3600).contains(&wait), "{wait}");
    assert_eq!(stored(&pool, &ravi).await, (at_quota.0 - 1, at_quota.1 - 1));

    // One new event reaches the quota exactly.
    assert_pushed(&push(&app, &ravi, &events[..1]).await, &[1], &[], &[]);
    assert_eq!(stored(&pool, &ravi).await, at_quota);

    // At the quota, a duplicate is still acknowledged.
    assert_pushed(&push(&app, &ravi, &events[..1]).await, &[], &[1], &[]);
    // Two events must leave first: the second oldest leaves in 23 hours.
    let reply = push(&app, &ravi, &[event(&ravi, 2), event(&ravi, 3)]).await;
    assert_error(&reply, StatusCode::TOO_MANY_REQUESTS, "rate_limited");
    let wait = retry_after(&reply);
    assert!((82_700..=82_800).contains(&wait), "{wait}");
    assert_eq!(stored(&pool, &ravi).await, at_quota);

    // Another user has their own quota.
    let asha = user(&pool, "asha").await;
    assert_pushed(&push(&app, &asha, &[event(&asha, 1)]).await, &[1], &[], &[]);
}

/// ADR-0015 section 2, rule 2: the list of reasons is complete.
#[sqlx::test]
async fn the_openapi_document_lists_the_reasons_the_form_and_429(pool: PgPool) {
    let reply = send(app(&pool), request("GET", "/api/openapi.json", None, None)).await;
    assert_eq!(
        reply.body["components"]["schemas"]["RejectReason"]["enum"],
        json!([
            "id_conflict",
            "invalid_event",
            "invalid_payload",
            "too_large",
            "unknown_type_or_version",
            "wrong_user",
        ])
    );
    let schemas = &reply.body["components"]["schemas"];
    for name in ["NewEvent", "PushRequest"] {
        assert_eq!(schemas[name]["additionalProperties"], false, "{name}");
    }
    assert!(schemas["NewEvent"]["properties"]["serverSeq"].is_object());
    let required = schemas["NewEvent"]["required"].as_array().unwrap();
    assert!(!required.contains(&json!("serverSeq")), "{required:?}");
    let paths = &reply.body["paths"][SYNC];
    assert!(paths["get"]["responses"]["429"].is_object());
    assert!(paths["post"]["responses"]["429"].is_object());
}
