//! Each security event writes one row of `security_events`
//! (`docs/specs/auth.md` sections 4.6 and 9).

// Helpers outside a `#[test]` function need this.
#![allow(clippy::unwrap_used)]

mod common;

use axum::Router;
use axum::http::StatusCode;
use common::{Reply, json_request, request, send, set_cookie};
use othertongue_api::auth::invite::{self, ValidDays};
use othertongue_api::state::AppState;
use serde_json::json;
use sqlx::PgPool;
use uuid::Uuid;

const PASSWORD: &str = "marker-password-9f3a7c";
const USERNAME: &str = "marker-user-4d1e";

/// The rows as (event, user), oldest first.
async fn events(pool: &PgPool) -> Vec<(String, Option<Uuid>)> {
    sqlx::query_as("SELECT event, user_id FROM security_events ORDER BY id")
        .fetch_all(pool)
        .await
        .unwrap()
}

async fn count(pool: &PgPool, table: &str) -> i64 {
    let query = match table {
        "users" => "SELECT count(*) FROM users",
        "sessions" => "SELECT count(*) FROM sessions",
        "invites" => "SELECT count(*) FROM invites",
        "used invites" => "SELECT count(*) FROM invites WHERE used_at IS NOT NULL",
        other => unreachable!("{other}"),
    };
    sqlx::query_scalar(query).fetch_one(pool).await.unwrap()
}

/// A new invite code. Its `invite_created` row is removed, so a test counts
/// only the rows of the requests.
async fn invite_code(pool: &PgPool) -> String {
    let code = invite::create(pool, ValidDays::default())
        .await
        .unwrap()
        .code;
    sqlx::query("DELETE FROM security_events WHERE event = 'invite_created'")
        .execute(pool)
        .await
        .unwrap();
    code.shown()
}

async fn sign_up(app: &Router, code: &str, username: &str) -> Reply {
    let body = json!({ "invite_code": code, "username": username, "password": PASSWORD });
    send(app.clone(), json_request(&body)).await
}

async fn log_in(app: &Router, username: &str, password: &str) -> Reply {
    let body = json!({ "username": username, "password": password });
    let request = request("POST", "/api/v1/auth/login", Some(&body), None);
    send(app.clone(), request).await
}

async fn log_out(app: &Router, cookie: &str) -> Reply {
    let request = request(
        "POST",
        "/api/v1/auth/logout",
        Some(&json!({})),
        Some(cookie),
    );
    send(app.clone(), request).await
}

fn user_id(reply: &Reply, path: &str) -> Uuid {
    reply
        .body
        .pointer(path)
        .and_then(serde_json::Value::as_str)
        .unwrap()
        .parse()
        .unwrap()
}

fn session_cookie(reply: &Reply) -> String {
    set_cookie(reply, "__Host-ot_session").unwrap().0
}

/// Make each insert into `security_events` fail.
async fn break_the_log(pool: &PgPool) {
    sqlx::query("DROP TABLE security_events")
        .execute(pool)
        .await
        .unwrap();
}

#[sqlx::test]
async fn each_request_writes_one_row_without_a_name_or_a_secret(pool: PgPool) {
    let app = othertongue_api::app(AppState::new(pool.clone()));
    let code = invite_code(&pool).await;

    let signed_up = sign_up(&app, &code, USERNAME).await;
    assert_eq!(signed_up.status, StatusCode::CREATED);
    let id = user_id(&signed_up, "/session/user_id");
    assert_eq!(events(&pool).await, [("sign_up".into(), Some(id))]);

    let wrong = log_in(&app, USERNAME, "marker-wrong-1234").await;
    assert_eq!(wrong.status, StatusCode::UNAUTHORIZED);
    let unknown = log_in(&app, "marker-nobody-81bc", PASSWORD).await;
    assert_eq!(unknown.status, StatusCode::UNAUTHORIZED);
    let right = log_in(&app, USERNAME, PASSWORD).await;
    assert_eq!(right.status, StatusCode::OK);
    let out = log_out(&app, &session_cookie(&right)).await;
    assert_eq!(out.status, StatusCode::NO_CONTENT);
    // A repeat has no session: it is not a sign-out.
    let again = log_out(&app, &session_cookie(&right)).await;
    assert_eq!(again.status, StatusCode::UNAUTHORIZED);

    assert_eq!(
        events(&pool).await,
        [
            ("sign_up".into(), Some(id)),
            ("sign_in_failed".into(), Some(id)),
            ("sign_in_failed".into(), None),
            ("sign_in".into(), Some(id)),
            ("sign_out".into(), Some(id)),
        ]
    );

    // The whole rows as text, so a new column cannot hide a value.
    let rows: Vec<String> = sqlx::query_scalar("SELECT security_events::text FROM security_events")
        .fetch_all(&pool)
        .await
        .unwrap();
    let cookie = session_cookie(&right);
    let token = cookie.split_once('=').unwrap().1;
    for row in &rows {
        for secret in ["marker-", &code, &code.replace('-', ""), token] {
            assert!(!row.contains(secret), "the row has {secret:?}: {row}");
        }
    }
}

#[sqlx::test]
async fn a_refused_sign_up_writes_no_row(pool: PgPool) {
    let app = othertongue_api::app(AppState::new(pool.clone()));
    let first = invite_code(&pool).await;
    assert_eq!(
        sign_up(&app, &first, USERNAME).await.status,
        StatusCode::CREATED
    );
    let second = invite_code(&pool).await;
    sqlx::query("DELETE FROM security_events")
        .execute(&pool)
        .await
        .unwrap();

    // The transaction of this one rolls back on the taken name.
    assert_eq!(
        sign_up(&app, &second, USERNAME).await.status,
        StatusCode::CONFLICT
    );
    assert_eq!(events(&pool).await, []);
}

#[sqlx::test]
async fn a_sign_up_that_cannot_write_its_row_keeps_nothing(pool: PgPool) {
    let app = othertongue_api::app(AppState::new(pool.clone()));
    let code = invite_code(&pool).await;
    break_the_log(&pool).await;

    let reply = sign_up(&app, &code, USERNAME).await;
    assert_eq!(reply.status, StatusCode::INTERNAL_SERVER_ERROR);
    assert!(set_cookie(&reply, "__Host-ot_session").is_none());
    assert_eq!(count(&pool, "users").await, 0);
    assert_eq!(count(&pool, "sessions").await, 0);
    assert_eq!(count(&pool, "used invites").await, 0);
}

#[sqlx::test]
async fn a_failed_insert_stops_a_sign_in_and_changes_no_other_answer(pool: PgPool) {
    let app = othertongue_api::app(AppState::new(pool.clone()));
    let code = invite_code(&pool).await;
    let signed_up = sign_up(&app, &code, USERNAME).await;
    let cookie = session_cookie(&signed_up);
    let before = log_in(&app, "marker-nobody-81bc", PASSWORD).await;
    break_the_log(&pool).await;

    // Sign-in stores the session and the event together.
    let right = log_in(&app, USERNAME, PASSWORD).await;
    assert_eq!(right.status, StatusCode::INTERNAL_SERVER_ERROR);
    assert!(set_cookie(&right, "__Host-ot_session").is_none());
    assert_eq!(count(&pool, "sessions").await, 1);

    for name in [USERNAME, "marker-nobody-81bc"] {
        let failed = log_in(&app, name, "marker-wrong-1234").await;
        assert_eq!(failed.status, before.status, "{name}");
        assert_eq!(failed.body, before.body, "{name}");
    }

    let out = log_out(&app, &cookie).await;
    assert_eq!(out.status, StatusCode::NO_CONTENT);
    assert!(set_cookie(&out, "__Host-ot_session").is_some());
    assert_eq!(count(&pool, "sessions").await, 0);
}

#[sqlx::test]
async fn an_invite_writes_one_row_with_no_user_and_no_code(pool: PgPool) {
    let code = invite::create(&pool, ValidDays::default())
        .await
        .unwrap()
        .code;
    assert_eq!(events(&pool).await, [("invite_created".into(), None)]);
    let row: String = sqlx::query_scalar("SELECT security_events::text FROM security_events")
        .fetch_one(&pool)
        .await
        .unwrap();
    let hash: String = sqlx::query_scalar("SELECT encode(code_hash, 'hex') FROM invites")
        .fetch_one(&pool)
        .await
        .unwrap();
    for secret in [code.shown(), code.shown().replace('-', ""), hash] {
        assert!(!row.contains(&secret), "{row}");
    }
}

#[sqlx::test]
async fn an_invite_that_cannot_write_its_row_is_not_stored(pool: PgPool) {
    break_the_log(&pool).await;
    let error = invite::create(&pool, ValidDays::default())
        .await
        .unwrap_err();
    assert!(error.to_string().contains("Start the API once"), "{error}");
    assert_eq!(count(&pool, "invites").await, 0);
}
