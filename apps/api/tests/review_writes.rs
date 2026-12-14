//! `PUT /api/v1/review/answers/{client_answer_id}` and
//! `PUT /api/v1/review/comments/{client_comment_id}`
//! (`docs/specs/review-portal.md` sections 2.1, 2.5, 2.8, 2.9, 4.2 and 7).

// Helpers outside a `#[test]` function need this.
#![allow(clippy::unwrap_used)]

mod common;

use std::time::Duration;

use axum::Router;
use axum::http::{StatusCode, header};
use common::review::{Reviewer, answer_uri, comment_uri, key, load, reviewer};
use common::{
    PASSWORD, Reply, add_user, login, request, send, session_cookie, state, wait_for_a_lock_wait,
};
use othertongue_api::auth::rate_limits::{Clock, RateLimits};
use othertongue_api::review::reviewers;
use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::Uuid;

fn app(pool: &PgPool) -> Router {
    othertongue_api::app(state(pool))
}

fn yes() -> Value {
    json!({ "kind": "choice", "choice": "yes" })
}

fn not_sure() -> Value {
    json!({ "kind": "not_sure" })
}

fn assert_error(reply: &Reply, status: StatusCode, code: &str) {
    common::assert_error(reply, status, code);
    assert_eq!(reply.headers[header::CACHE_CONTROL], "no-store");
}

fn assert_stored(reply: &Reply, status: StatusCode) {
    assert_eq!(reply.status, status, "{}", reply.body);
    assert_eq!(reply.headers[header::CACHE_CONTROL], "no-store");
}

/// An answer row, in insert order.
#[derive(Debug, PartialEq, sqlx::FromRow)]
struct Row {
    client_answer_id: Uuid,
    position: i32,
    kind: String,
    choice: Option<String>,
    text: Option<String>,
    replaces: Option<Uuid>,
    forked: bool,
}

async fn answers(pool: &PgPool) -> Vec<Row> {
    sqlx::query_as(
        "SELECT a.client_answer_id, i.position, a.kind, a.choice, a.text, a.replaces, a.forked
         FROM review_answers a JOIN review_items i ON i.id = a.item_id
         ORDER BY a.seq",
    )
    .fetch_all(pool)
    .await
    .unwrap()
}

async fn comment_count(pool: &PgPool) -> i64 {
    sqlx::query_scalar("SELECT count(*) FROM review_comments")
        .fetch_one(pool)
        .await
        .unwrap()
}

fn uuid(n: u32) -> Uuid {
    key(n).parse().unwrap()
}

#[sqlx::test]
async fn an_answer_is_stored_once_and_a_repeat_gets_the_same_result(pool: PgPool) {
    let app = app(&pool);
    let ravi = reviewer(&app, &pool, "ravi", "900").await;
    let item = ravi.item(1).await;

    let reply = ravi.answer(&app, 1, 1, yes()).await;
    assert_stored(&reply, StatusCode::CREATED);
    assert_eq!(
        reply.body,
        json!({ "client_answer_id": key(1), "item_id": item, "latest": true })
    );
    assert_eq!(
        answers(&pool).await,
        [Row {
            client_answer_id: uuid(1),
            position: 1,
            kind: "choice".to_owned(),
            choice: Some("yes".to_owned()),
            text: None,
            replaces: None,
            forked: false,
        }]
    );

    // A missing field is the same as null, and an unknown field is ignored.
    let again = json!({
        "kind": "choice", "choice": "yes", "text": null, "replaces": null, "extra": 1
    });
    let reply = ravi.answer(&app, 1, 1, again).await;
    assert_stored(&reply, StatusCode::OK);
    assert_eq!(reply.body["latest"], true);

    for (position, other) in [
        (1, json!({ "kind": "choice", "choice": "no" })),
        (1, not_sure()),
        (
            1,
            json!({ "kind": "choice", "choice": "yes", "replaces": key(9) }),
        ),
        (3, yes()),
    ] {
        let reply = ravi.answer(&app, 1, position, other).await;
        assert_error(&reply, StatusCode::CONFLICT, "idempotency_conflict");
    }
    assert_eq!(answers(&pool).await.len(), 1);
    assert_eq!(comment_count(&pool).await, 0);
}

#[sqlx::test]
async fn a_row_that_does_not_replace_the_latest_one_is_forked(pool: PgPool) {
    let app = app(&pool);
    let ravi = reviewer(&app, &pool, "ravi", "900").await;
    let with = |replaces: Option<u32>| json!({ "kind": "not_sure", "replaces": replaces.map(key) });

    // The first row of a pair with a base that the server does not have.
    ravi.answer(&app, 1, 2, with(Some(9))).await;
    // Two tabs from the same base.
    ravi.answer(&app, 2, 1, with(None)).await;
    ravi.answer(&app, 3, 1, with(Some(2))).await;
    ravi.answer(&app, 4, 1, with(Some(2))).await;
    // It replaces the forked row in the normal way.
    ravi.answer(&app, 5, 1, with(Some(4))).await;
    // No base, but a row is there.
    ravi.answer(&app, 6, 1, with(None)).await;

    let forked: Vec<bool> = answers(&pool).await.iter().map(|row| row.forked).collect();
    assert_eq!(forked, [true, false, false, true, false, true]);

    // A repeat of a replaced answer says that it is not the latest, and it
    // changes nothing.
    let reply = ravi.answer(&app, 3, 1, with(Some(2))).await;
    assert_stored(&reply, StatusCode::OK);
    assert_eq!(reply.body["latest"], false);
    assert_eq!(answers(&pool).await.len(), 6);
}

#[sqlx::test]
async fn the_texts_follow_the_input_rules(pool: PgPool) {
    let app = app(&pool);
    let ravi = reviewer(&app, &pool, "ravi", "900").await;
    let telugu = "\u{c24}";
    let other = |text: &str| json!({ "kind": "other", "text": text });
    let free = |text: &str| json!({ "kind": "text", "text": text });

    // The stored text is NFC and trimmed. ZWNJ and ZWJ stay, also at the end.
    let limit = telugu.repeat(1000);
    let accepted = [
        (1, other(" \u{c15}\u{c46}\u{c56} "), "\u{c15}\u{c48}"),
        (1, other(&limit), limit.as_str()),
        (4, free("\u{c15}\u{200c}\u{c37}"), "\u{c15}\u{200c}\u{c37}"),
        (4, free("\u{c15}\u{200d}\u{c37}"), "\u{c15}\u{200d}\u{c37}"),
        (4, free("\u{c15}\u{200c}"), "\u{c15}\u{200c}"),
    ];
    for (n, (position, body, stored)) in (1..).zip(accepted) {
        let reply = ravi.answer(&app, n, position, body.clone()).await;
        assert_stored(&reply, StatusCode::CREATED);
        let row = answers(&pool).await.pop().unwrap();
        assert_eq!(row.text.as_deref(), Some(stored));
        // The repeat is compared after the same rules.
        let reply = ravi.answer(&app, n, position, body).await;
        assert_stored(&reply, StatusCode::OK);
    }
    let rows = answers(&pool).await.len();

    let too_long = telugu.repeat(1001);
    let mut refused = vec![
        (1, other(&too_long)),
        (1, other("  Not sure. ")),
        (1, other("?")),
        (1, other("-")),
        (1, other("")),
        (4, free("\u{200c}\u{200d}")),
        (4, free("unknown")),
        (4, free("Skipped.")),
        (1, json!({ "kind": "choice", "choice": "yes\u{202e}" })),
    ];
    for c in [
        '\n',
        '\t',
        '\u{0}',
        '\u{202e}',
        '\u{2066}',
        '\u{200b}',
        '\u{feff}',
        '\u{ad}',
        '\u{2028}',
        '\u{200f}',
        '\u{2060}',
        '\u{e0041}',
    ] {
        refused.push((4, free(&format!("a{c}b"))));
    }
    for (position, body) in refused {
        let reply = ravi.answer(&app, 100, position, body).await;
        assert_error(&reply, StatusCode::UNPROCESSABLE_ENTITY, "invalid_text");
    }
    assert_eq!(answers(&pool).await.len(), rows);

    // The same rules for a comment.
    ravi.mark(2).await;
    for bad in ["", "not sure", "a\nb", "a\u{202e}b", &too_long] {
        let reply = ravi.comment(&app, 101, 2, bad).await;
        assert_error(&reply, StatusCode::UNPROCESSABLE_ENTITY, "invalid_text");
    }
    assert_eq!(comment_count(&pool).await, 0);
    let reply = ravi.comment(&app, 101, 2, " \u{c15}\u{c46}\u{c56} ").await;
    assert_stored(&reply, StatusCode::CREATED);
    let stored: String = sqlx::query_scalar("SELECT text FROM review_comments")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(stored, "\u{c15}\u{c48}");
}

#[sqlx::test]
async fn each_kind_fits_only_some_rows(pool: PgPool) {
    let app = app(&pool);
    let ravi = reviewer(&app, &pool, "ravi", "900").await;
    let text = "we type tatayya only";

    // Position 1 has choices, position 4 has none.
    for (position, body) in [
        (1, json!({ "kind": "choice", "choice": "maybe" })),
        (1, json!({ "kind": "choice", "choice": "Yes" })),
        (
            1,
            json!({ "kind": "choice", "choice": "yes", "text": text }),
        ),
        (1, json!({ "kind": "text", "text": text })),
        (4, json!({ "kind": "other", "text": text })),
        (4, yes()),
    ] {
        let reply = ravi.answer(&app, 1, position, body).await;
        assert_error(&reply, StatusCode::UNPROCESSABLE_ENTITY, "invalid_choice");
    }

    // A field that the kind does not take, a missing one and a wrong type.
    for body in [
        json!({ "kind": "not_sure", "text": text }),
        json!({ "kind": "skipped", "choice": "yes" }),
        json!({ "kind": "choice" }),
        json!({ "kind": "choice", "text": text }),
        json!({ "kind": "other" }),
        json!({ "kind": "other", "choice": "yes", "text": text }),
        json!({ "kind": "maybe" }),
        json!({}),
        json!({ "kind": "not_sure", "replaces": "no-uuid" }),
    ] {
        let reply = ravi.answer(&app, 1, 1, body).await;
        assert_error(&reply, StatusCode::UNPROCESSABLE_ENTITY, "invalid_body");
    }

    let large = "a".repeat(17 * 1024);
    let body = json!({ "kind": "text", "text": large });
    let reply = ravi.answer(&app, 1, 4, body).await;
    assert_error(&reply, StatusCode::PAYLOAD_TOO_LARGE, "payload_too_large");
    let reply = ravi.comment(&app, 1, 4, &large).await;
    assert_error(&reply, StatusCode::PAYLOAD_TOO_LARGE, "payload_too_large");
    let body = json!({ "text": "x" });
    let reply = ravi.put(&app, &comment_uri(&key(1)), &body).await;
    assert_error(&reply, StatusCode::UNPROCESSABLE_ENTITY, "invalid_body");
    assert_eq!(answers(&pool).await, []);

    // Each kind that fits. The `no` choice takes a text.
    for (n, (position, body)) in (1..).zip([
        (1, json!({ "kind": "choice", "choice": "no", "text": text })),
        (1, json!({ "kind": "choice", "choice": "no" })),
        (1, json!({ "kind": "other", "text": "taatayya" })),
        (1, not_sure()),
        (1, json!({ "kind": "skipped" })),
        (4, json!({ "kind": "text", "text": text })),
        (4, not_sure()),
        (4, json!({ "kind": "skipped" })),
    ]) {
        let reply = ravi.answer(&app, n, position, body).await;
        assert_stored(&reply, StatusCode::CREATED);
    }
    let first = answers(&pool).await.remove(0);
    assert_eq!(
        (first.choice.as_deref(), first.text.as_deref()),
        (Some("no"), Some(text))
    );
}

#[sqlx::test]
async fn a_key_in_another_form_is_an_invalid_path(pool: PgPool) {
    let app = app(&pool);
    let ravi = reviewer(&app, &pool, "ravi", "900").await;
    let answer = ravi.body(1, yes()).await;
    let comment = ravi.body(1, json!({ "text": "x" })).await;
    let v7 = key(1);
    for bad in [
        "1".to_owned(),
        v7.to_uppercase(),
        v7.replace('-', ""),
        Uuid::new_v4().to_string(),
    ] {
        let reply = ravi.put(&app, &answer_uri(&bad), &answer).await;
        assert_error(&reply, StatusCode::BAD_REQUEST, "invalid_path");
        let reply = ravi.put(&app, &comment_uri(&bad), &comment).await;
        assert_error(&reply, StatusCode::BAD_REQUEST, "invalid_path");
    }
    assert_eq!(answers(&pool).await, []);
}

#[sqlx::test]
async fn the_writes_need_a_session_the_role_the_origin_and_the_terms(pool: PgPool) {
    let app = app(&pool);
    let ravi = reviewer(&app, &pool, "ravi", "900").await;
    add_user(&pool, "asha").await;
    let student = session_cookie(&login(app.clone(), "asha", PASSWORD, None).await);
    let routes = [
        (answer_uri(&key(1)), ravi.body(1, yes()).await),
        (
            comment_uri(&key(1)),
            ravi.body(1, json!({ "text": "x" })).await,
        ),
    ];
    for (uri, body) in &routes {
        let reply = send(app.clone(), request("PUT", uri, Some(body), None)).await;
        assert_error(&reply, StatusCode::UNAUTHORIZED, "unauthenticated");
        let as_student = request("PUT", uri, Some(body), Some(&student));
        let reply = send(app.clone(), as_student).await;
        assert_error(&reply, StatusCode::FORBIDDEN, "forbidden");
        let mut foreign = request("PUT", uri, Some(body), Some(&ravi.cookie));
        foreign
            .headers_mut()
            .insert(header::ORIGIN, "https://evil.example".parse().unwrap());
        let reply = send(app.clone(), foreign).await;
        assert_error(&reply, StatusCode::FORBIDDEN, "bad_origin");
    }

    // An acceptance of another version is not one of the current version.
    sqlx::query("UPDATE reviewer_terms_acceptances SET terms_version = 'old'")
        .execute(&pool)
        .await
        .unwrap();
    for (uri, body) in &routes {
        let reply = ravi.put(&app, uri, body).await;
        assert_error(&reply, StatusCode::FORBIDDEN, "terms_required");
    }

    // A revoke has effect on the next request of the same session.
    reviewers::revoke(&pool, "ravi").await.unwrap();
    for (uri, body) in &routes {
        let reply = ravi.put(&app, uri, body).await;
        assert_error(&reply, StatusCode::FORBIDDEN, "forbidden");
    }
    assert_eq!(answers(&pool).await, []);
    assert_eq!(comment_count(&pool).await, 0);
}

#[sqlx::test]
async fn another_reviewers_assignment_is_not_found(pool: PgPool) {
    let app = app(&pool);
    let ravi = reviewer(&app, &pool, "ravi", "900").await;
    let asha = reviewer(&app, &pool, "asha", "901").await;
    asha.mark(2).await;

    // A body that names the assignment and the item of another user.
    let body = asha.body(1, yes()).await;
    let reply = ravi.put(&app, &answer_uri(&key(1)), &body).await;
    assert_error(&reply, StatusCode::NOT_FOUND, "not_found");
    let body = asha.body(2, json!({ "text": "x" })).await;
    let reply = ravi.put(&app, &comment_uri(&key(1)), &body).await;
    assert_error(&reply, StatusCode::NOT_FOUND, "not_found");

    // An own assignment with the item of another set, and IDs that do not exist.
    for (assignment, item) in [
        (ravi.assignment, asha.item(1).await),
        (ravi.assignment, Uuid::new_v4()),
        (Uuid::new_v4(), ravi.item(1).await),
    ] {
        let mut body = yes();
        body["assignment_id"] = json!(assignment);
        body["item_id"] = json!(item);
        let reply = ravi.put(&app, &answer_uri(&key(1)), &body).await;
        assert_error(&reply, StatusCode::NOT_FOUND, "not_found");
    }
    assert_eq!(answers(&pool).await, []);

    // The keys are for each user.
    let reply = ravi.answer(&app, 1, 1, yes()).await;
    assert_stored(&reply, StatusCode::CREATED);
    let reply = asha.answer(&app, 1, 1, not_sure()).await;
    assert_stored(&reply, StatusCode::CREATED);
}

#[sqlx::test]
async fn a_closed_set_takes_no_new_write_and_answers_a_repeat(pool: PgPool) {
    let app = app(&pool);
    let ravi = reviewer(&app, &pool, "ravi", "900").await;
    ravi.answer(&app, 1, 1, yes()).await;
    ravi.mark(2).await;
    ravi.comment(&app, 2, 2, "first").await;
    ravi.close().await;

    let reply = ravi.answer(&app, 3, 1, not_sure()).await;
    assert_error(&reply, StatusCode::CONFLICT, "set_closed");
    let reply = ravi.comment(&app, 3, 2, "second").await;
    assert_error(&reply, StatusCode::CONFLICT, "set_closed");
    // The closed set comes before the exported item and the missing mark.
    let reply = ravi.answer(&app, 3, 2, not_sure()).await;
    assert_error(&reply, StatusCode::CONFLICT, "set_closed");
    let reply = ravi.comment(&app, 3, 1, "second").await;
    assert_error(&reply, StatusCode::CONFLICT, "set_closed");

    let reply = ravi.answer(&app, 1, 1, yes()).await;
    assert_stored(&reply, StatusCode::OK);
    let reply = ravi.comment(&app, 2, 2, "first").await;
    assert_stored(&reply, StatusCode::OK);
    let reply = ravi.answer(&app, 1, 1, not_sure()).await;
    assert_error(&reply, StatusCode::CONFLICT, "idempotency_conflict");
    assert_eq!(answers(&pool).await.len(), 1);
    assert_eq!(comment_count(&pool).await, 1);
}

#[sqlx::test]
async fn an_exported_item_takes_comments_and_no_new_answer(pool: PgPool) {
    let app = app(&pool);
    let ravi = reviewer(&app, &pool, "ravi", "900").await;
    ravi.answer(&app, 1, 1, yes()).await;

    let reply = ravi.comment(&app, 1, 1, "too early").await;
    assert_error(&reply, StatusCode::CONFLICT, "item_not_exported");
    ravi.mark(1).await;

    let reply = ravi.answer(&app, 2, 1, not_sure()).await;
    assert_error(&reply, StatusCode::CONFLICT, "item_exported");
    // The exported item comes before the choice check.
    let maybe = json!({ "kind": "choice", "choice": "maybe" });
    let reply = ravi.answer(&app, 2, 1, maybe).await;
    assert_error(&reply, StatusCode::CONFLICT, "item_exported");
    // A repeat of an answer that the server stored before the export.
    let reply = ravi.answer(&app, 1, 1, yes()).await;
    assert_stored(&reply, StatusCode::OK);
    assert_eq!(answers(&pool).await.len(), 1);

    let item = ravi.item(1).await;
    let reply = ravi.comment(&app, 1, 1, "fix 1").await;
    assert_stored(&reply, StatusCode::CREATED);
    assert_eq!(
        reply.body,
        json!({ "client_comment_id": key(1), "item_id": item })
    );
    let reply = ravi.comment(&app, 1, 1, " fix 1 ").await;
    assert_stored(&reply, StatusCode::OK);
    let reply = ravi.comment(&app, 1, 1, "another").await;
    assert_error(&reply, StatusCode::CONFLICT, "idempotency_conflict");

    for n in 2..=20 {
        let reply = ravi.comment(&app, n, 1, &format!("fix {n}")).await;
        assert_stored(&reply, StatusCode::CREATED);
    }
    let reply = ravi.comment(&app, 21, 1, "fix 21").await;
    assert_error(&reply, StatusCode::CONFLICT, "comment_limit");
    let reply = ravi.comment(&app, 20, 1, "fix 20").await;
    assert_stored(&reply, StatusCode::OK);
    assert_eq!(comment_count(&pool).await, 20);

    // The limit is for each item.
    ravi.mark(2).await;
    let reply = ravi.comment(&app, 21, 2, "fix 21").await;
    assert_stored(&reply, StatusCode::CREATED);
}

/// The answer, comment and terms routes share one limit.
#[sqlx::test]
async fn the_writes_of_a_reviewer_share_a_limit(pool: PgPool) {
    let clock = Clock::manual();
    let state = state(&pool).with_rate_limits(RateLimits::alpha1(), clock.clone());
    let app = othertongue_api::app(state);
    let ravi = reviewer(&app, &pool, "ravi", "900").await;

    // A request that a check before the limit refuses does not count.
    let reply = ravi.answer(&app, 1, 1, json!({})).await;
    assert_eq!(reply.status, StatusCode::UNPROCESSABLE_ENTITY);
    // A request that the handler refuses counts, and so does a repeat.
    let reply = ravi.comment(&app, 1, 1, "too early").await;
    assert_eq!(reply.status, StatusCode::CONFLICT);
    let reply = ravi.answer(&app, 1, 1, yes()).await;
    assert_stored(&reply, StatusCode::CREATED);
    for _ in 0..118 {
        let reply = ravi.answer(&app, 1, 1, yes()).await;
        assert_stored(&reply, StatusCode::OK);
    }

    let reply = ravi.answer(&app, 2, 1, yes()).await;
    assert_error(&reply, StatusCode::TOO_MANY_REQUESTS, "rate_limited");
    assert_eq!(reply.headers[header::RETRY_AFTER], "60");
    let reply = ravi.comment(&app, 2, 1, "x").await;
    assert_error(&reply, StatusCode::TOO_MANY_REQUESTS, "rate_limited");
    assert_eq!(answers(&pool).await.len(), 1);
    let logged: Vec<(Option<Uuid>, String)> = sqlx::query_as(
        "SELECT user_id, limit_name FROM security_events WHERE event = 'rate_limited'",
    )
    .fetch_all(&pool)
    .await
    .unwrap();
    assert_eq!(logged, [(Some(ravi.id), "review_writes".to_owned())]);

    clock.advance(Duration::from_secs(60));
    let reply = ravi.answer(&app, 2, 1, not_sure()).await;
    assert_stored(&reply, StatusCode::CREATED);
}

/// A transaction that holds the lock of the assignment, as an export or a close
/// does (section 2.1, rule 9).
async fn lock(pool: &PgPool, ravi: &Reviewer) -> sqlx::Transaction<'static, sqlx::Postgres> {
    let mut tx = pool.begin().await.unwrap();
    sqlx::query("SELECT id FROM review_assignments WHERE id = $1 FOR UPDATE")
        .bind(ravi.assignment)
        .execute(&mut *tx)
        .await
        .unwrap();
    tx
}

/// Send a `PUT`, and run it until a statement waits for a lock.
async fn put_that_waits(
    pool: &PgPool,
    app: &Router,
    ravi: &Reviewer,
    uri: &str,
    body: &Value,
) -> tokio::task::JoinHandle<Reply> {
    let request = request("PUT", uri, Some(body), Some(&ravi.cookie));
    let task = tokio::spawn(send(app.clone(), request));
    wait_for_a_lock_wait(pool).await;
    task
}

#[sqlx::test]
async fn an_answer_waits_for_an_export_that_holds_the_lock(pool: PgPool) {
    let app = app(&pool);
    let ravi = reviewer(&app, &pool, "ravi", "900").await;
    let item = ravi.item(1).await;
    let body = ravi.body(1, yes()).await;

    let mut tx = lock(&pool, &ravi).await;
    let task = put_that_waits(&pool, &app, &ravi, &answer_uri(&key(1)), &body).await;
    sqlx::query(
        "INSERT INTO review_exported_marks (assignment_id, item_id, export_id)
         VALUES ($1, $2, gen_random_uuid())",
    )
    .bind(ravi.assignment)
    .bind(item)
    .execute(&mut *tx)
    .await
    .unwrap();
    tx.commit().await.unwrap();

    let reply = task.await.unwrap();
    assert_error(&reply, StatusCode::CONFLICT, "item_exported");
    assert_eq!(answers(&pool).await, []);
}

#[sqlx::test]
async fn a_write_waits_for_a_close_that_holds_the_lock(pool: PgPool) {
    let app = app(&pool);
    let ravi = reviewer(&app, &pool, "ravi", "900").await;
    ravi.mark(2).await;
    let routes = [
        (answer_uri(&key(1)), ravi.body(1, yes()).await),
        (
            comment_uri(&key(1)),
            ravi.body(2, json!({ "text": "x" })).await,
        ),
    ];
    for (uri, body) in routes {
        let mut tx = lock(&pool, &ravi).await;
        let task = put_that_waits(&pool, &app, &ravi, &uri, &body).await;
        sqlx::query("UPDATE review_sets SET closed_at = now()")
            .execute(&mut *tx)
            .await
            .unwrap();
        tx.commit().await.unwrap();

        let reply = task.await.unwrap();
        assert_error(&reply, StatusCode::CONFLICT, "set_closed");
        sqlx::query("UPDATE review_sets SET closed_at = NULL")
            .execute(&pool)
            .await
            .unwrap();
    }
    assert_eq!(answers(&pool).await, []);
    assert_eq!(comment_count(&pool).await, 0);
}

/// A request with the same key for another assignment holds another lock. So
/// the unique key of the table decides.
#[sqlx::test]
async fn the_same_key_at_the_same_time_for_two_assignments_is_a_conflict(pool: PgPool) {
    let app = app(&pool);
    let ravi = reviewer(&app, &pool, "ravi", "900").await;
    let second = load(&pool, "901", "ravi").await;
    let body = ravi.body(1, yes()).await;

    let mut tx = pool.begin().await.unwrap();
    sqlx::query(
        "INSERT INTO review_answers (user_id, client_answer_id, assignment_id, item_id,
             language_id, kind, forked, created_at)
         SELECT s.user_id, $2, s.id, i.id, i.language_id, 'not_sure', false, clock_timestamp()
         FROM review_assignments s JOIN review_items i ON i.set_id = s.set_id
         WHERE s.id = $1 AND i.position = 1",
    )
    .bind(second)
    .bind(uuid(1))
    .execute(&mut *tx)
    .await
    .unwrap();
    let task = put_that_waits(&pool, &app, &ravi, &answer_uri(&key(1)), &body).await;
    tx.commit().await.unwrap();

    let reply = task.await.unwrap();
    assert_error(&reply, StatusCode::CONFLICT, "idempotency_conflict");
    assert_eq!(answers(&pool).await.len(), 1);
}

#[sqlx::test]
async fn the_same_answer_twice_at_the_same_time_is_stored_once(pool: PgPool) {
    let app = app(&pool);
    let ravi = reviewer(&app, &pool, "ravi", "900").await;
    let body = ravi.body(1, yes()).await;
    let uri = answer_uri(&key(1));
    let send_one = || {
        let request = request("PUT", &uri, Some(&body), Some(&ravi.cookie));
        tokio::spawn(send(app.clone(), request))
    };

    let (first, second) = (send_one(), send_one());
    let mut statuses = [first.await.unwrap().status, second.await.unwrap().status];
    statuses.sort();
    assert_eq!(statuses, [StatusCode::OK, StatusCode::CREATED]);
    assert_eq!(answers(&pool).await.len(), 1);
}
