//! `POST /api/v1/review/terms` and the role check of the review routes
//! (`docs/specs/review-portal.md` sections 2.1, 2.6 and 2.9).

// Helpers outside a `#[test]` function need this.
#![allow(clippy::unwrap_used)]

mod common;

use std::time::Duration;

use axum::Router;
use axum::body::Body;
use axum::http::{Request, StatusCode, header};
use common::{PASSWORD, Reply, add_user, login, request, send, session_cookie, state};
use othertongue_api::auth::rate_limits::{Clock, RateLimits};
use othertongue_api::review::reviewers::{self, RoleId};
use othertongue_api::review::terms::REVIEWER_TERMS_VERSION;
use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::Uuid;

const URI: &str = "/api/v1/review/terms";

fn current() -> Value {
    json!({ "terms_version": REVIEWER_TERMS_VERSION })
}

/// The session cookie of a new account.
async fn signed_in(app: &Router, pool: &PgPool, name: &str) -> (Uuid, String) {
    let id = add_user(pool, name).await;
    let reply = login(app.clone(), name, PASSWORD, None).await;
    (id, session_cookie(&reply))
}

/// The session cookie of a new reviewer.
async fn reviewer(app: &Router, pool: &PgPool, name: &str) -> (Uuid, String) {
    let account = signed_in(app, pool, name).await;
    let role_id = RoleId::parse(&format!("ns-{name}")).unwrap();
    reviewers::grant(pool, name, &role_id, false).await.unwrap();
    account
}

async fn accept(app: &Router, cookie: Option<&str>, body: &Value) -> Reply {
    send(app.clone(), request("POST", URI, Some(body), cookie)).await
}

fn assert_error(reply: &Reply, status: StatusCode, code: &str) {
    common::assert_error(reply, status, code);
    assert_eq!(reply.headers[header::CACHE_CONTROL], "no-store");
}

/// The user, version and time of each acceptance.
async fn acceptances(pool: &PgPool) -> Vec<(Uuid, String, String)> {
    sqlx::query_as(
        "SELECT user_id, terms_version, accepted_at::text
         FROM reviewer_terms_acceptances ORDER BY id",
    )
    .fetch_all(pool)
    .await
    .unwrap()
}

#[sqlx::test]
async fn an_acceptance_is_stored_once_with_its_first_time(pool: PgPool) {
    let app = othertongue_api::app(state(&pool));
    let (id, cookie) = reviewer(&app, &pool, "ravi").await;

    let reply = accept(&app, Some(&cookie), &current()).await;
    assert_eq!(reply.status, StatusCode::NO_CONTENT, "{}", reply.body);
    assert_eq!(reply.headers[header::CACHE_CONTROL], "no-store");
    let first = acceptances(&pool).await;
    assert_eq!(first.len(), 1);
    assert_eq!(
        (first[0].0, first[0].1.as_str()),
        (id, REVIEWER_TERMS_VERSION)
    );

    let reply = accept(&app, Some(&cookie), &current()).await;
    assert_eq!(reply.status, StatusCode::NO_CONTENT);
    assert_eq!(acceptances(&pool).await, first);
}

#[sqlx::test]
async fn another_version_and_a_bad_body_store_nothing(pool: PgPool) {
    let app = othertongue_api::app(state(&pool));
    let (_, cookie) = reviewer(&app, &pool, "ravi").await;
    for version in ["", "reviewer-terms-2026-01-01-1", "Reviewer-Terms"] {
        let reply = accept(&app, Some(&cookie), &json!({ "terms_version": version })).await;
        assert_error(
            &reply,
            StatusCode::UNPROCESSABLE_ENTITY,
            "invalid_terms_version",
        );
    }
    for body in [
        json!({}),
        json!({ "terms_version": null }),
        json!({ "terms_version": 1 }),
    ] {
        let reply = accept(&app, Some(&cookie), &body).await;
        assert_error(&reply, StatusCode::UNPROCESSABLE_ENTITY, "invalid_body");
    }
    let large = json!({ "terms_version": "a".repeat(16 * 1024) });
    let reply = accept(&app, Some(&cookie), &large).await;
    assert_error(&reply, StatusCode::PAYLOAD_TOO_LARGE, "payload_too_large");
    assert_eq!(acceptances(&pool).await, []);
}

#[sqlx::test]
async fn the_route_needs_a_session_the_role_and_the_origin(pool: PgPool) {
    let app = othertongue_api::app(state(&pool));
    let reply = accept(&app, None, &current()).await;
    assert_error(&reply, StatusCode::UNAUTHORIZED, "unauthenticated");

    let (_, student) = signed_in(&app, &pool, "asha").await;
    let reply = accept(&app, Some(&student), &current()).await;
    assert_error(&reply, StatusCode::FORBIDDEN, "forbidden");

    // A revoke has effect on the next request of the same session.
    let (_, cookie) = reviewer(&app, &pool, "ravi").await;
    reviewers::revoke(&pool, "ravi").await.unwrap();
    let reply = accept(&app, Some(&cookie), &current()).await;
    assert_error(&reply, StatusCode::FORBIDDEN, "forbidden");

    let (_, other) = reviewer(&app, &pool, "devi").await;
    let mut request = request("POST", URI, Some(&current()), Some(&other));
    request
        .headers_mut()
        .insert(header::ORIGIN, "https://evil.example".parse().unwrap());
    let reply = send(app.clone(), request).await;
    assert_error(&reply, StatusCode::FORBIDDEN, "bad_origin");
    assert_eq!(acceptances(&pool).await, []);
}

/// Each review route of the OpenAPI document refuses a student (ADR-0016
/// section 3, rule 4). A new route is checked with no change to this test.
#[sqlx::test]
async fn each_review_route_refuses_a_student(pool: PgPool) {
    let app = othertongue_api::app(state(&pool));
    let (_, cookie) = signed_in(&app, &pool, "asha").await;
    let get = |uri: &str| Request::builder().uri(uri).body(Body::empty()).unwrap();
    let document = send(app.clone(), get("/api/openapi.json")).await.body;

    let mut checked = 0;
    for (path, item) in document["paths"].as_object().unwrap() {
        if !path.starts_with("/api/v1/review/") {
            continue;
        }
        // Any UUID serves for a path parameter: the role check comes first.
        let uri: Vec<&str> = path
            .split('/')
            .map(|part| {
                if part.starts_with('{') {
                    "01937a4e-1c2d-7e3f-8a4b-5c6d7e8f9a0b"
                } else {
                    part
                }
            })
            .collect();
        for method in item.as_object().unwrap().keys() {
            let body = json!({});
            let body = (method != "get").then_some(&body);
            let request = request(&method.to_uppercase(), &uri.join("/"), body, Some(&cookie));
            let reply = send(app.clone(), request).await;
            assert_error(&reply, StatusCode::FORBIDDEN, "forbidden");
            checked += 1;
        }
    }
    assert!(checked >= 5);
}

#[sqlx::test]
async fn a_reviewer_gets_120_writes_each_minute(pool: PgPool) {
    let clock = Clock::manual();
    let state = state(&pool).with_rate_limits(RateLimits::alpha1(), clock.clone());
    let app = othertongue_api::app(state);
    let (id, cookie) = reviewer(&app, &pool, "ravi").await;
    let (_, other) = reviewer(&app, &pool, "asha").await;

    // A request that the check before the limit refuses does not count.
    let reply = accept(&app, Some(&cookie), &json!({})).await;
    assert_eq!(reply.status, StatusCode::UNPROCESSABLE_ENTITY);
    // A request that the handler refuses counts, and so does a repeat.
    let reply = accept(&app, Some(&cookie), &json!({ "terms_version": "old" })).await;
    assert_eq!(reply.status, StatusCode::UNPROCESSABLE_ENTITY);
    for _ in 0..119 {
        let reply = accept(&app, Some(&cookie), &current()).await;
        assert_eq!(reply.status, StatusCode::NO_CONTENT, "{}", reply.body);
    }

    let reply = accept(&app, Some(&cookie), &current()).await;
    assert_error(&reply, StatusCode::TOO_MANY_REQUESTS, "rate_limited");
    assert_eq!(reply.headers[header::RETRY_AFTER], "60");
    let logged: Vec<(Option<Uuid>, String)> = sqlx::query_as(
        "SELECT user_id, limit_name FROM security_events WHERE event = 'rate_limited'",
    )
    .fetch_all(&pool)
    .await
    .unwrap();
    assert_eq!(logged, [(Some(id), "review_writes".to_owned())]);

    // The limit is for each user.
    let reply = accept(&app, Some(&other), &current()).await;
    assert_eq!(reply.status, StatusCode::NO_CONTENT);

    clock.advance(Duration::from_secs(60));
    let reply = accept(&app, Some(&cookie), &current()).await;
    assert_eq!(reply.status, StatusCode::NO_CONTENT);
}
