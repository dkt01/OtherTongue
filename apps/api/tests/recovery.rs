//! Recovery codes against a real database (`docs/specs/auth.md` sections 4.3,
//! 5.6 and 11). The security notices and the mailed links are in `email.rs`.

#![allow(clippy::unwrap_used, clippy::expect_used)]

mod common;

use std::collections::HashSet;
use std::time::Duration;

use axum::Router;
use axum::body::Body;
use axum::http::{Request, StatusCode, header};
use common::{Reply, json_request, login, request, send, session_cookie, set_cookie, state};
use othertongue_api::auth::invite::{self, ValidDays};
use othertongue_api::auth::password::{HashQueue, NewPassword};
use othertongue_api::auth::rate_limits::{Clock, RateLimits};
use othertongue_api::auth::role;
use othertongue_api::auth::username::Username;
use othertongue_api::auth::users;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use sqlx::PgPool;
use uuid::Uuid;

const PASSWORD: &str = "correct horse battery";
const NEW_PASSWORD: &str = "staple battery horse 7";
const RECOVER: &str = "/api/v1/auth/recover";
const CODES: &str = "/api/v1/auth/recovery-codes";
const SESSION: &str = "/api/v1/auth/session";

fn app(pool: &PgPool) -> Router {
    othertongue_api::app(state(pool))
}

/// An app whose hash queue has no place: a request that reaches the hash gets
/// `503 busy`.
fn app_without_hash_places(pool: &PgPool) -> Router {
    let state = state(pool).with_hash_queue(HashQueue::new(0, Duration::from_millis(20)));
    othertongue_api::app(state)
}

/// An account that exists with `PASSWORD`, made without the sign-up route. It
/// has no recovery codes.
async fn add_user(pool: &PgPool, name: &str) -> Uuid {
    let hash = HashQueue::default()
        .hash(NewPassword::parse(PASSWORD).unwrap())
        .await
        .unwrap();
    let mut tx = pool.begin().await.unwrap();
    let id = users::create(&mut tx, &Username::parse(name).unwrap(), &hash)
        .await
        .unwrap();
    role::add_sign_up_role(&mut tx, id).await.unwrap();
    tx.commit().await.unwrap();
    id
}

fn error(reply: &Reply) -> &str {
    reply.body["error"].as_str().unwrap_or("<no error>")
}

fn assert_error(reply: &Reply, status: StatusCode, code: &str) {
    assert_eq!(
        (reply.status, error(reply)),
        (status, code),
        "{}",
        reply.body
    );
}

fn codes_of(body: &Value) -> Vec<String> {
    body["recovery_codes"]
        .as_array()
        .unwrap()
        .iter()
        .map(|code| code.as_str().unwrap().to_owned())
        .collect()
}

/// What the database keeps for a code in its shown form.
fn hash_of(shown: &str) -> Vec<u8> {
    Sha256::digest(shown.replace('-', "").as_bytes()).to_vec()
}

async fn stored_hashes(pool: &PgPool, user: Uuid) -> HashSet<Vec<u8>> {
    sqlx::query_scalar("SELECT code_hash FROM recovery_codes WHERE user_id = $1")
        .bind(user)
        .fetch_all(pool)
        .await
        .unwrap()
        .into_iter()
        .collect()
}

async fn count(pool: &PgPool, table: &str) -> i64 {
    let query = match table {
        "recovery_codes" => "SELECT count(*) FROM recovery_codes",
        "sessions" => "SELECT count(*) FROM sessions",
        "known_devices" => "SELECT count(*) FROM known_devices",
        other => unreachable!("{other}"),
    };
    sqlx::query_scalar(query).fetch_one(pool).await.unwrap()
}

async fn events(pool: &PgPool, user: Uuid) -> Vec<String> {
    sqlx::query_scalar("SELECT event FROM security_events WHERE user_id = $1 ORDER BY id")
        .bind(user)
        .fetch_all(pool)
        .await
        .unwrap()
}

/// The `Cookie` header of a new session of `name`.
async fn sign_in(pool: &PgPool, name: &str) -> String {
    let reply = login(app(pool), name, PASSWORD, None).await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.body);
    session_cookie(&reply)
}

async fn get_session(pool: &PgPool, cookie: &str) -> Reply {
    send(app(pool), request("GET", SESSION, None, Some(cookie))).await
}

fn recover_request(name: &str, code: &str, new_password: &str) -> Request<Body> {
    let body = json!({ "username": name, "code": code, "new_password": new_password });
    request("POST", RECOVER, Some(&body), None)
}

async fn recover(app: Router, name: &str, code: &str, new_password: &str) -> Reply {
    send(app, recover_request(name, code, new_password)).await
}

fn renew_request(cookie: Option<&str>, current_password: &str) -> Request<Body> {
    let body = json!({ "current_password": current_password });
    request("POST", CODES, Some(&body), cookie)
}

/// A new set for the account of `cookie`.
async fn new_codes(pool: &PgPool, cookie: &str) -> Vec<String> {
    let reply = send(app(pool), renew_request(Some(cookie), PASSWORD)).await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.body);
    codes_of(&reply.body)
}

/// An account with a set of codes and one session.
async fn user_with_codes(pool: &PgPool, name: &str) -> (Uuid, String, Vec<String>) {
    let user = add_user(pool, name).await;
    let cookie = sign_in(pool, name).await;
    let codes = new_codes(pool, &cookie).await;
    (user, cookie, codes)
}

fn assert_shown_form(codes: &[String]) {
    assert_eq!(codes.len(), 10);
    assert_eq!(codes.iter().collect::<HashSet<_>>().len(), 10);
    for code in codes {
        let groups: Vec<&str> = code.split('-').collect();
        assert_eq!(groups.len(), 4, "{code}");
        assert!(
            groups
                .iter()
                .all(|g| g.len() == 4 && g.bytes().all(|b| matches!(b, b'A'..=b'Z' | b'2'..=b'7'))),
            "{code}"
        );
    }
}

// Sections 4.3 and 5.6: the codes of a sign-up.

#[sqlx::test]
async fn a_sign_up_shows_10_codes_once_and_stores_only_their_hashes(pool: PgPool) {
    let invite = invite::create(&pool, ValidDays::default())
        .await
        .unwrap()
        .code;
    let body = json!({ "invite_code": invite.shown(), "username": "ravi", "password": PASSWORD });
    let reply = send(app(&pool), json_request(&body)).await;
    assert_eq!(reply.status, StatusCode::CREATED, "{}", reply.body);
    assert_eq!(reply.headers[header::CACHE_CONTROL], "no-store");
    assert_eq!(reply.body["session"]["recovery_codes_left"], 10);
    let codes = codes_of(&reply.body);
    assert_shown_form(&codes);

    let user: Uuid = reply.body["session"]["user_id"]
        .as_str()
        .unwrap()
        .parse()
        .unwrap();
    let expected: HashSet<Vec<u8>> = codes.iter().map(|code| hash_of(code)).collect();
    assert_eq!(stored_hashes(&pool, user).await, expected);
    // No row holds the text of a code, in any column.
    let rows: Vec<String> = sqlx::query_scalar("SELECT recovery_codes::text FROM recovery_codes")
        .fetch_all(&pool)
        .await
        .unwrap();
    for code in &codes {
        let plain = code.replace('-', "");
        assert!(rows.iter().all(|row| !row.contains(&plain)));
    }

    // No later response shows the codes.
    let cookie = session_cookie(&reply);
    let session = get_session(&pool, &cookie).await;
    assert_eq!(session.body["recovery_codes_left"], 10);
    assert!(session.body.get("recovery_codes").is_none());
}

// Section 5.6: recover.

#[sqlx::test]
async fn a_code_sets_a_new_password_once_and_ends_all_sessions(pool: PgPool) {
    let (user, first, codes) = user_with_codes(&pool, "Ravi").await;
    let second = sign_in(&pool, "ravi").await;
    add_user(&pool, "asha").await;
    let other = sign_in(&pool, "asha").await;

    // Typed in another way: no `-`, spaces and lowercase.
    let typed = format!(" {} ", codes[3].replace('-', " ").to_lowercase());
    let reply = recover(app(&pool), " rAVI ", &typed, NEW_PASSWORD).await;

    assert_eq!(reply.status, StatusCode::OK, "{}", reply.body);
    assert_eq!(reply.headers[header::CACHE_CONTROL], "no-store");
    assert_eq!(
        reply.body,
        json!({
            "user_id": user.to_string(),
            "username": "Ravi",
            "roles": ["student"],
            "recovery_codes_left": 9,
            "deletion_notice": true,
        })
    );
    assert_eq!(reply.headers.get_all(header::SET_COOKIE).iter().count(), 2);
    assert!(set_cookie(&reply, "__Host-ot_device").is_some());

    // Each old session is gone, the new one works, and the other account
    // keeps its session.
    for cookie in [&first, &second] {
        assert_eq!(
            get_session(&pool, cookie).await.status,
            StatusCode::UNAUTHORIZED
        );
    }
    let new = session_cookie(&reply);
    assert_eq!(get_session(&pool, &new).await.body, reply.body);
    assert_eq!(get_session(&pool, &other).await.status, StatusCode::OK);
    let method: String = sqlx::query_scalar("SELECT auth_method FROM sessions WHERE user_id = $1")
        .bind(user)
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(method, "recovery_code");
    // Only the device of the new session stays.
    let devices: i64 = sqlx::query_scalar("SELECT count(*) FROM known_devices WHERE user_id = $1")
        .bind(user)
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(devices, 1);
    assert!(
        !stored_hashes(&pool, user)
            .await
            .contains(&hash_of(&codes[3]))
    );

    assert_eq!(
        login(app(&pool), "ravi", PASSWORD, None).await.status,
        StatusCode::UNAUTHORIZED
    );
    let signed_in = login(app(&pool), "ravi", NEW_PASSWORD, None).await;
    assert_eq!(signed_in.status, StatusCode::OK);
    assert_eq!(signed_in.body["recovery_codes_left"], 9);

    // The code does not work a second time. The other codes do.
    let again = recover(app(&pool), "ravi", &codes[3], "another long password 9").await;
    assert_error(&again, StatusCode::BAD_REQUEST, "invalid_recovery");
    assert!(again.headers.get(header::SET_COOKIE).is_none());
    let next = recover(app(&pool), "ravi", &codes[4], "another long password 9").await;
    assert_eq!(next.status, StatusCode::OK, "{}", next.body);
    assert_eq!(next.body["recovery_codes_left"], 8);

    assert_eq!(
        events(&pool, user)
            .await
            .iter()
            .filter(|e| *e == "recovery_code_used")
            .count(),
        2
    );
}

#[sqlx::test]
async fn a_wrong_code_of_each_kind_gets_the_same_answer_and_no_hash(pool: PgPool) {
    let (user, cookie, codes) = user_with_codes(&pool, "ravi").await;
    let (_, _, other_codes) = user_with_codes(&pool, "asha").await;
    let used = codes[0].clone();
    assert_eq!(
        recover(app(&pool), "ravi", &used, PASSWORD).await.status,
        StatusCode::OK
    );
    drop(cookie);
    let cookie = sign_in(&pool, "ravi").await;
    let before = stored_hashes(&pool, user).await;

    let cases = [
        // A well formed code that no account has.
        ("ravi", "ABCD-EFGH-JKLM-NPQR"),
        // A used code.
        ("ravi", used.as_str()),
        // A code of another account.
        ("ravi", other_codes[0].as_str()),
        // An unknown user, with a real code of another account.
        ("nobody", codes[1].as_str()),
        // A name that fails the input rules.
        ("", codes[1].as_str()),
        // A wrong format.
        ("ravi", "not-a-code"),
        ("ravi", ""),
    ];
    for (name, code) in cases {
        // The hash queue has no place, so a request that hashed would get 503.
        let reply = recover(app_without_hash_places(&pool), name, code, NEW_PASSWORD).await;
        assert_error(&reply, StatusCode::BAD_REQUEST, "invalid_recovery");
        assert_eq!(reply.body, json!({ "error": "invalid_recovery" }));
        assert!(reply.headers.get(header::SET_COOKIE).is_none());
    }
    assert_eq!(stored_hashes(&pool, user).await, before);
    assert_eq!(get_session(&pool, &cookie).await.status, StatusCode::OK);
}

#[sqlx::test]
async fn a_weak_password_or_a_busy_queue_keeps_the_code(pool: PgPool) {
    let (user, cookie, codes) = user_with_codes(&pool, "ravi").await;

    for weak in ["short", "password1234", &"a".repeat(1025)] {
        let reply = recover(app_without_hash_places(&pool), "ravi", &codes[0], weak).await;
        assert_error(&reply, StatusCode::UNPROCESSABLE_ENTITY, "weak_password");
    }
    let reply = recover(
        app_without_hash_places(&pool),
        "ravi",
        &codes[0],
        NEW_PASSWORD,
    )
    .await;
    assert_error(&reply, StatusCode::SERVICE_UNAVAILABLE, "busy");
    assert_eq!(stored_hashes(&pool, user).await.len(), 10);
    assert_eq!(get_session(&pool, &cookie).await.status, StatusCode::OK);

    // The code still works.
    let reply = recover(app(&pool), "ravi", &codes[0], NEW_PASSWORD).await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.body);
}

#[sqlx::test]
async fn a_body_with_a_missing_field_is_invalid(pool: PgPool) {
    let body = json!({ "username": "ravi", "code": "ABCD-EFGH-JKLM-NPQR" });
    let reply = send(app(&pool), request("POST", RECOVER, Some(&body), None)).await;
    assert_error(&reply, StatusCode::UNPROCESSABLE_ENTITY, "invalid_body");
}

#[sqlx::test]
async fn of_two_requests_with_one_code_only_one_succeeds(pool: PgPool) {
    let (_, _, codes) = user_with_codes(&pool, "ravi").await;

    let (a, b) = tokio::join!(
        recover(app(&pool), "ravi", &codes[0], NEW_PASSWORD),
        recover(app(&pool), "ravi", &codes[0], "another long password 9")
    );

    let mut statuses = [a.status, b.status];
    statuses.sort();
    assert_eq!(statuses, [StatusCode::OK, StatusCode::BAD_REQUEST]);
    assert_eq!(count(&pool, "sessions").await, 1);
    assert_eq!(count(&pool, "known_devices").await, 1);
    assert_eq!(count(&pool, "recovery_codes").await, 9);
}

// Section 5.6: a new set.

#[sqlx::test]
async fn a_new_set_needs_a_session_and_the_current_password(pool: PgPool) {
    let (user, cookie, codes) = user_with_codes(&pool, "ravi").await;
    let before = stored_hashes(&pool, user).await;

    let reply = send(app(&pool), renew_request(None, PASSWORD)).await;
    assert_error(&reply, StatusCode::UNAUTHORIZED, "unauthenticated");

    let reply = send(app(&pool), renew_request(Some(&cookie), "not the password")).await;
    assert_error(&reply, StatusCode::FORBIDDEN, "step_up_failed");
    assert!(reply.body.get("recovery_codes").is_none());
    assert_eq!(stored_hashes(&pool, user).await, before);
    assert_eq!(
        events(&pool, user).await.last().map(String::as_str),
        Some("step_up_failed")
    );

    let reply = send(app(&pool), renew_request(Some(&cookie), PASSWORD)).await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.body);
    assert_eq!(reply.headers[header::CACHE_CONTROL], "no-store");
    assert_eq!(reply.body.as_object().unwrap().len(), 1);
    let new = codes_of(&reply.body);
    assert_shown_form(&new);
    assert_eq!(
        stored_hashes(&pool, user).await,
        new.iter().map(|code| hash_of(code)).collect()
    );
    assert_eq!(
        events(&pool, user).await.last().map(String::as_str),
        Some("recovery_codes_renewed")
    );

    // The old codes stop working; a new one works.
    let old = recover(app(&pool), "ravi", &codes[0], NEW_PASSWORD).await;
    assert_error(&old, StatusCode::BAD_REQUEST, "invalid_recovery");
    let reply = recover(app(&pool), "ravi", &new[0], NEW_PASSWORD).await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.body);
}

#[sqlx::test]
async fn two_new_sets_at_the_same_time_leave_one_set(pool: PgPool) {
    let (user, cookie, _) = user_with_codes(&pool, "ravi").await;

    let (a, b) = tokio::join!(
        send(app(&pool), renew_request(Some(&cookie), PASSWORD)),
        send(app(&pool), renew_request(Some(&cookie), PASSWORD))
    );

    assert_eq!(a.status, StatusCode::OK, "{}", a.body);
    assert_eq!(b.status, StatusCode::OK, "{}", b.body);
    let stored = stored_hashes(&pool, user).await;
    assert_eq!(stored.len(), 10);
    let sets = [a, b].map(|reply| {
        codes_of(&reply.body)
            .iter()
            .map(|code| hash_of(code))
            .collect::<HashSet<_>>()
    });
    assert!(sets.contains(&stored));
}

/// Section 2, rule 10: both routes wait for the lock of the user row, and see
/// what the holder of the lock changed.
async fn wait_for_a_lock_wait(pool: &PgPool) {
    for _ in 0..3000 {
        let waiting: i64 = sqlx::query_scalar(
            "SELECT count(*) FROM pg_stat_activity
             WHERE datname = current_database() AND wait_event_type = 'Lock'",
        )
        .fetch_one(pool)
        .await
        .unwrap();
        if waiting > 0 {
            return;
        }
        tokio::time::sleep(Duration::from_millis(10)).await;
    }
    panic!("no statement waits for a lock");
}

#[sqlx::test]
async fn a_new_set_during_a_password_reset_changes_nothing(pool: PgPool) {
    let (user, cookie, _) = user_with_codes(&pool, "ravi").await;
    let before = stored_hashes(&pool, user).await;
    // A reset ends the sessions while it holds the row lock.
    let mut tx = pool.begin().await.unwrap();
    sqlx::query("SELECT id FROM users WHERE id = $1 FOR UPDATE")
        .bind(user)
        .execute(&mut *tx)
        .await
        .unwrap();
    sqlx::query("DELETE FROM sessions")
        .execute(&mut *tx)
        .await
        .unwrap();
    let attempt = tokio::spawn(send(app(&pool), renew_request(Some(&cookie), PASSWORD)));
    wait_for_a_lock_wait(&pool).await;
    tx.commit().await.unwrap();

    let reply = attempt.await.unwrap();
    assert_error(&reply, StatusCode::UNAUTHORIZED, "unauthenticated");
    assert_eq!(stored_hashes(&pool, user).await, before);
}

#[sqlx::test]
async fn a_recovery_waits_for_the_lock_of_the_user_row(pool: PgPool) {
    let (user, _, codes) = user_with_codes(&pool, "ravi").await;
    // Another change of the account holds the lock and uses the code.
    let mut tx = pool.begin().await.unwrap();
    sqlx::query("SELECT id FROM users WHERE id = $1 FOR UPDATE")
        .bind(user)
        .execute(&mut *tx)
        .await
        .unwrap();
    let request = recover_request("ravi", &codes[0], NEW_PASSWORD);
    let attempt = tokio::spawn(send(app(&pool), request));
    wait_for_a_lock_wait(&pool).await;
    sqlx::query("DELETE FROM recovery_codes")
        .execute(&mut *tx)
        .await
        .unwrap();
    tx.commit().await.unwrap();

    let reply = attempt.await.unwrap();
    assert_error(&reply, StatusCode::BAD_REQUEST, "invalid_recovery");
    assert!(reply.headers.get(header::SET_COOKIE).is_none());
    let signed_in = login(app(&pool), "ravi", PASSWORD, None).await;
    assert_eq!(
        signed_in.status,
        StatusCode::OK,
        "the password did not change"
    );
}

// Section 6.2: the limit of new sets.

#[sqlx::test]
async fn a_user_makes_5_new_sets_a_day(pool: PgPool) {
    let user = add_user(&pool, "ravi").await;
    let cookie = sign_in(&pool, "ravi").await;
    let clock = Clock::manual();
    let app =
        othertongue_api::app(state(&pool).with_rate_limits(RateLimits::alpha1(), clock.clone()));

    // A refused password does not use one of the 5.
    let reply = send(
        app.clone(),
        renew_request(Some(&cookie), "not the password"),
    )
    .await;
    assert_error(&reply, StatusCode::FORBIDDEN, "step_up_failed");
    for n in 0..5 {
        let reply = send(app.clone(), renew_request(Some(&cookie), PASSWORD)).await;
        assert_eq!(reply.status, StatusCode::OK, "{n}: {}", reply.body);
    }
    let before = stored_hashes(&pool, user).await;
    let reply = send(app.clone(), renew_request(Some(&cookie), PASSWORD)).await;
    assert_error(&reply, StatusCode::TOO_MANY_REQUESTS, "rate_limited");
    assert_eq!(reply.headers[header::RETRY_AFTER], "86400");
    assert_eq!(stored_hashes(&pool, user).await, before);

    clock.advance(Duration::from_secs(86_400));
    let reply = send(app, renew_request(Some(&cookie), PASSWORD)).await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.body);
}
