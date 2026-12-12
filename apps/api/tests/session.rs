//! Sign-in, sign-out and sessions against a real database
//! (`docs/specs/auth.md` sections 5.3 to 5.5, 7 and 11).

#![allow(clippy::unwrap_used, clippy::expect_used)]

mod common;

use std::time::{Duration, Instant};

use axum::Router;
use axum::http::{HeaderValue, StatusCode, header};
use common::{Reply, login, request, send, session_cookie, set_cookie, state};
use othertongue_api::auth::cookie::CookieConfig;
use othertongue_api::auth::password::{HashQueue, NewPassword};
use othertongue_api::auth::rate_limits::{Clock, RateLimits};
use othertongue_api::auth::role;
use othertongue_api::auth::username::Username;
use othertongue_api::auth::users;
use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::Uuid;

const PASSWORD: &str = "correct horse battery";
const LOGIN: &str = "/api/v1/auth/login";
const LOGOUT: &str = "/api/v1/auth/logout";
const SESSION: &str = "/api/v1/auth/session";
const SESSION_COOKIE: &str = "__Host-ot_session";
const DEVICE_COOKIE: &str = "__Host-ot_device";

fn app(pool: &PgPool) -> Router {
    othertongue_api::app(state(pool))
}

/// An account that exists with `PASSWORD`, made without the sign-up route.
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

/// The `Cookie` header value for the cookies that `reply` sets.
fn cookie_header(reply: &Reply) -> String {
    let session = set_cookie(reply, SESSION_COOKIE).unwrap().0;
    let device = set_cookie(reply, DEVICE_COOKIE).unwrap().0;
    format!("{session}; {device}")
}

fn error(reply: &Reply) -> &str {
    reply.body["error"].as_str().unwrap_or("<no error>")
}

async fn session_count(pool: &PgPool) -> i64 {
    sqlx::query_scalar("SELECT count(*) FROM sessions")
        .fetch_one(pool)
        .await
        .unwrap()
}

async fn get_session(app: Router, cookie: Option<&str>) -> Reply {
    send(app, request("GET", SESSION, None, cookie)).await
}

#[sqlx::test]
async fn sign_in_gives_the_session_info_and_both_cookies(pool: PgPool) {
    let id = add_user(&pool, "Ravi").await;
    sqlx::query("UPDATE users SET last_sign_in_at = now() - interval '5 days'")
        .execute(&pool)
        .await
        .unwrap();
    let reply = login(app(&pool), "  rAVI ", PASSWORD, None).await;

    assert_eq!(reply.status, StatusCode::OK, "{}", reply.body);
    assert_eq!(reply.headers[header::CACHE_CONTROL], "no-store");
    assert_eq!(
        reply.body,
        json!({
            "user_id": id.to_string(),
            "username": "Ravi",
            "roles": ["student"],
            "recovery_codes_left": 0,
            "deletion_notice": true,
        })
    );
    let recent: bool =
        sqlx::query_scalar("SELECT last_sign_in_at > now() - interval '1 minute' FROM users")
            .fetch_one(&pool)
            .await
            .unwrap();
    assert!(recent, "last_sign_in_at is not set");
    // The database holds hashes, never the tokens.
    let session = set_cookie(&reply, SESSION_COOKIE).unwrap().0;
    let token = session.split_once('=').unwrap().1;
    let stored: Vec<Vec<u8>> = sqlx::query_scalar("SELECT id_hash FROM sessions")
        .fetch_all(&pool)
        .await
        .unwrap();
    assert_eq!(stored.len(), 1);
    assert_eq!(stored[0].len(), 32);
    assert_ne!(stored[0], token.as_bytes());
    let method: String = sqlx::query_scalar("SELECT auth_method FROM sessions")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(method, "password");

    // The cookie works for the session route.
    let current = get_session(app(&pool), Some(&cookie_header(&reply))).await;
    assert_eq!(current.status, StatusCode::OK);
    assert_eq!(current.body, reply.body);
    assert_eq!(current.headers[header::CACHE_CONTROL], "no-store");
}

/// ADR-0004 section 4 and `docs/specs/auth.md` section 7.1.
#[sqlx::test]
async fn the_cookie_attributes_match_adr_0004(pool: PgPool) {
    add_user(&pool, "ravi").await;
    let reply = login(app(&pool), "ravi", PASSWORD, None).await;
    assert_eq!(reply.headers.get_all(header::SET_COOKIE).iter().count(), 2);

    let (_, session) = set_cookie(&reply, SESSION_COOKIE).unwrap();
    let attributes: Vec<&str> = session.split("; ").skip(1).collect();
    assert_eq!(
        attributes,
        [
            "Max-Age=7776000",
            "Path=/",
            "Secure",
            "HttpOnly",
            "SameSite=Lax"
        ]
    );
    let (pair, _) = set_cookie(&reply, SESSION_COOKIE).unwrap();
    assert_eq!(pair.split_once('=').unwrap().1.len(), 43);

    let (_, device) = set_cookie(&reply, DEVICE_COOKIE).unwrap();
    let attributes: Vec<&str> = device.split("; ").skip(1).collect();
    assert_eq!(
        attributes,
        [
            "Max-Age=2592000",
            "Path=/",
            "Secure",
            "HttpOnly",
            "SameSite=Strict"
        ]
    );
    assert!(!session.contains("Domain") && !device.contains("Domain"));
}

#[sqlx::test]
async fn local_development_uses_plain_cookie_names_without_secure(pool: PgPool) {
    add_user(&pool, "ravi").await;
    let origin = "http://localhost:5173";
    let state = state(&pool)
        .with_cookies(CookieConfig::from_origin(origin))
        .with_public_origin(origin);
    let local = othertongue_api::app(state);
    let body = json!({ "username": "ravi", "password": PASSWORD });
    let mut request = request("POST", LOGIN, Some(&body), None);
    request
        .headers_mut()
        .insert(header::ORIGIN, HeaderValue::from_static(origin));
    let reply = send(local.clone(), request).await;
    let (pair, session) = set_cookie(&reply, "ot_session").unwrap();
    assert!(!session.contains("Secure"), "{session}");
    assert!(session.contains("HttpOnly") && session.contains("SameSite=Lax"));
    let (_, device) = set_cookie(&reply, "ot_device").unwrap();
    assert!(device.contains("SameSite=Strict") && !device.contains("Secure"));
    assert!(set_cookie(&reply, SESSION_COOKIE).is_none());
    // The plain name is read here.
    assert_eq!(
        get_session(local.clone(), Some(&pair)).await.status,
        StatusCode::OK
    );
    // The production name is not read here.
    let prefixed = pair.replace("ot_session", SESSION_COOKIE);
    let reply = get_session(local, Some(&prefixed)).await;
    assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
    assert_eq!(error(&reply), "unauthenticated");
}

#[sqlx::test]
async fn production_reads_the_prefixed_cookie_and_not_the_plain_one(pool: PgPool) {
    add_user(&pool, "ravi").await;
    let reply = login(app(&pool), "ravi", PASSWORD, None).await;
    let pair = session_cookie(&reply);
    assert_eq!(
        get_session(app(&pool), Some(&pair)).await.status,
        StatusCode::OK
    );
    let plain = pair.replace(SESSION_COOKIE, "ot_session");
    let reply = get_session(app(&pool), Some(&plain)).await;
    assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
    assert_eq!(error(&reply), "unauthenticated");
}

#[sqlx::test]
async fn a_wrong_password_and_an_unknown_user_get_the_same_answer(pool: PgPool) {
    add_user(&pool, "ravi").await;
    let wrong = login(app(&pool), "ravi", "not the password", None).await;
    let unknown = login(app(&pool), "nobody-here", PASSWORD, None).await;
    // A name that has no canonical form matches no account either.
    let long_name = "x".repeat(300);
    let no_form = login(app(&pool), &long_name, PASSWORD, None).await;
    for reply in [&wrong, &unknown, &no_form] {
        assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
        assert_eq!(error(reply), "invalid_credentials");
        assert!(!reply.headers.contains_key(header::SET_COOKIE));
    }
    assert_eq!(wrong.body, unknown.body);
    assert_eq!(wrong.headers, unknown.headers);
    assert_eq!(wrong.headers, no_form.headers);
    assert_eq!(session_count(&pool).await, 0);
}

#[sqlx::test]
async fn an_account_without_a_password_cannot_sign_in(pool: PgPool) {
    add_user(&pool, "ravi").await;
    sqlx::query("UPDATE users SET password_hash = NULL")
        .execute(&pool)
        .await
        .unwrap();
    let reply = login(app(&pool), "ravi", PASSWORD, None).await;
    assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
    assert_eq!(error(&reply), "invalid_credentials");
}

#[sqlx::test]
async fn each_sign_in_runs_exactly_one_verification_except_a_too_long_password(pool: PgPool) {
    add_user(&pool, "ravi").await;
    let queue = HashQueue::default();
    let app = othertongue_api::app(state(&pool).with_hash_queue(queue.clone()));
    let cases = [
        ("ravi", PASSWORD, StatusCode::OK, 1),
        ("ravi", "not the password", StatusCode::UNAUTHORIZED, 1),
        ("nobody-here", PASSWORD, StatusCode::UNAUTHORIZED, 1),
        // No canonical form: still one verification, against the dummy hash.
        (&"x".repeat(300), PASSWORD, StatusCode::UNAUTHORIZED, 1),
    ];
    for (name, password, status, verifications) in cases {
        let before = queue.verifications();
        let reply = login(app.clone(), name, password, None).await;
        assert_eq!(reply.status, status);
        assert_eq!(queue.verifications() - before, verifications, "{name}");
    }
    // Section 3.2, rule 6: more than 1,024 bytes is wrong and reaches no hash.
    let before = queue.verifications();
    let reply = login(app, "ravi", &"p".repeat(1025), None).await;
    assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
    assert_eq!(queue.verifications(), before);
}

#[sqlx::test]
async fn a_full_hash_queue_gives_503_busy_and_no_session(pool: PgPool) {
    add_user(&pool, "ravi").await;
    let queue = HashQueue::new(0, Duration::from_millis(20));
    let app = othertongue_api::app(state(&pool).with_hash_queue(queue));
    let reply = login(app, "ravi", PASSWORD, None).await;
    assert_eq!(reply.status, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(error(&reply), "busy");
    assert_eq!(reply.headers[header::RETRY_AFTER], "5");
    assert_eq!(session_count(&pool).await, 0);
}

/// Section 5.3, "Timing test".
#[sqlx::test]
async fn an_unknown_user_and_a_wrong_password_take_the_same_time(pool: PgPool) {
    add_user(&pool, "ravi").await;
    let queue = HashQueue::default();
    // Limits that let the 41 requests of this test pass (section 6.5, rule 3).
    let mut limits = RateLimits::alpha1();
    limits.per_ip.max = 100;
    limits.sign_in_delay.free = 100;
    let state = state(&pool)
        .with_rate_limits(limits, Clock::system())
        .with_hash_queue(queue.clone());
    let app = othertongue_api::app(state);
    // The first request pays for set-up (the dummy hash, the first connection).
    othertongue_api::auth::password::warm_up().unwrap();
    login(app.clone(), "ravi", "warm up", None).await;

    let mut unknown = Vec::new();
    let mut wrong = Vec::new();
    let before = queue.verifications();
    for _ in 0..20 {
        let start = Instant::now();
        let reply = login(app.clone(), "nobody-here", "not the password", None).await;
        unknown.push(start.elapsed());
        assert_eq!(reply.status, StatusCode::UNAUTHORIZED);

        let start = Instant::now();
        let reply = login(app.clone(), "ravi", "not the password", None).await;
        wrong.push(start.elapsed());
        assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
    }
    // Each of the 40 requests called verify exactly once.
    assert_eq!(queue.verifications() - before, 40);

    let median = |times: &mut Vec<Duration>| {
        times.sort_unstable();
        (times[9] + times[10]) / 2
    };
    let (unknown, wrong) = (median(&mut unknown), median(&mut wrong));
    let (larger, smaller) = (unknown.max(wrong), unknown.min(wrong));
    assert!(
        (larger - smaller).as_secs_f64() < 0.25 * larger.as_secs_f64(),
        "medians differ by 25% or more: unknown {unknown:?}, wrong {wrong:?}"
    );
}

#[sqlx::test]
async fn an_old_hash_is_replaced_after_a_correct_password(pool: PgPool) {
    use argon2::password_hash::PasswordHasher;
    use argon2::{Algorithm, Argon2, Params, Version};

    add_user(&pool, "ravi").await;
    // The same password with other parameters.
    let old = Argon2::new(
        Algorithm::Argon2id,
        Version::V0x13,
        Params::new(8, 1, 1, Some(32)).unwrap(),
    )
    .hash_password_with_salt(PASSWORD.as_bytes(), &[7; 16])
    .unwrap()
    .to_string();
    sqlx::query("UPDATE users SET password_hash = $1")
        .bind(&old)
        .execute(&pool)
        .await
        .unwrap();

    // A wrong password leaves the hash as it is.
    login(app(&pool), "ravi", "not the password", None).await;
    let stored: String = sqlx::query_scalar("SELECT password_hash FROM users")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(stored, old);

    let reply = login(app(&pool), "ravi", PASSWORD, None).await;
    assert_eq!(reply.status, StatusCode::OK);
    let stored: String = sqlx::query_scalar("SELECT password_hash FROM users")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert!(
        stored.starts_with("$argon2id$v=19$m=19456,t=2,p=1$"),
        "{stored}"
    );
    // The new hash works.
    assert_eq!(
        login(app(&pool), "ravi", PASSWORD, None).await.status,
        StatusCode::OK
    );
}

#[sqlx::test]
async fn the_password_is_compared_in_nfkc_form(pool: PgPool) {
    add_user(&pool, "ravi").await;
    // Full-width letters become the plain ones under NFKC.
    let full_width = "\u{FF43}orrect horse battery";
    assert_eq!(
        login(app(&pool), "ravi", full_width, None).await.status,
        StatusCode::OK
    );
}

/// Section 11: login with an old session cookie.
#[sqlx::test]
async fn sign_in_with_an_old_session_cookie_deletes_the_old_row(pool: PgPool) {
    add_user(&pool, "ravi").await;
    let first = login(app(&pool), "ravi", PASSWORD, None).await;
    let first_cookies = cookie_header(&first);
    assert_eq!(session_count(&pool).await, 1);

    let second = login(app(&pool), "ravi", PASSWORD, Some(&first_cookies)).await;
    assert_eq!(second.status, StatusCode::OK);
    assert_eq!(session_count(&pool).await, 1);
    assert_ne!(session_cookie(&first), session_cookie(&second));
    // The old cookie is dead, the new one works.
    assert_eq!(
        get_session(app(&pool), Some(&first_cookies)).await.status,
        StatusCode::UNAUTHORIZED
    );
    assert_eq!(
        get_session(app(&pool), Some(&cookie_header(&second)))
            .await
            .status,
        StatusCode::OK
    );
    // The old known device is replaced, not kept.
    let devices: i64 = sqlx::query_scalar("SELECT count(*) FROM known_devices")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(devices, 1);
}

#[sqlx::test]
async fn a_failed_sign_in_keeps_the_old_session(pool: PgPool) {
    add_user(&pool, "ravi").await;
    let first = login(app(&pool), "ravi", PASSWORD, None).await;
    let cookies = cookie_header(&first);
    let failed = login(app(&pool), "ravi", "not the password", Some(&cookies)).await;
    assert_eq!(failed.status, StatusCode::UNAUTHORIZED);
    assert_eq!(
        get_session(app(&pool), Some(&cookies)).await.status,
        StatusCode::OK
    );
}

#[sqlx::test]
async fn a_known_device_of_another_user_is_not_replaced(pool: PgPool) {
    add_user(&pool, "ravi").await;
    add_user(&pool, "asha").await;
    let ravi = login(app(&pool), "ravi", PASSWORD, None).await;
    let device = set_cookie(&ravi, DEVICE_COOKIE).unwrap().0;
    let asha = login(app(&pool), "asha", PASSWORD, Some(&device)).await;
    assert_eq!(asha.status, StatusCode::OK);
    let devices: i64 = sqlx::query_scalar("SELECT count(*) FROM known_devices")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(devices, 2);
}

#[sqlx::test]
async fn the_session_route_needs_a_valid_cookie(pool: PgPool) {
    add_user(&pool, "ravi").await;
    let session = "A".repeat(43);
    for cookie in [
        None,
        Some(String::new()),
        Some("__Host-ot_session=short".to_string()),
        // Well formed, but no row.
        Some(format!("{SESSION_COOKIE}={session}")),
        // The device cookie is not a session.
        Some(format!("{DEVICE_COOKIE}={session}")),
        Some(format!("{SESSION_COOKIE}={}", "A".repeat(500))),
    ] {
        let reply = get_session(app(&pool), cookie.as_deref()).await;
        assert_eq!(reply.status, StatusCode::UNAUTHORIZED, "{cookie:?}");
        assert_eq!(error(&reply), "unauthenticated");
        assert_eq!(reply.headers[header::CACHE_CONTROL], "no-store");
    }
    // The device cookie of a real sign-in is no session either.
    let reply = login(app(&pool), "ravi", PASSWORD, None).await;
    let device = set_cookie(&reply, DEVICE_COOKIE).unwrap().0;
    let as_session = device.replace(DEVICE_COOKIE, SESSION_COOKIE);
    assert_eq!(
        get_session(app(&pool), Some(&as_session)).await.status,
        StatusCode::UNAUTHORIZED
    );
}

/// Section 11: a session after 30 days idle.
#[sqlx::test]
async fn a_session_idle_for_30_days_is_refused_and_deleted(pool: PgPool) {
    add_user(&pool, "ravi").await;
    let cookies = cookie_header(&login(app(&pool), "ravi", PASSWORD, None).await);
    // 29 days: the session still works.
    sqlx::query("UPDATE sessions SET last_seen_at = now() - interval '29 days'")
        .execute(&pool)
        .await
        .unwrap();
    assert_eq!(
        get_session(app(&pool), Some(&cookies)).await.status,
        StatusCode::OK
    );
    sqlx::query("UPDATE sessions SET last_seen_at = now() - interval '30 days'")
        .execute(&pool)
        .await
        .unwrap();
    let reply = get_session(app(&pool), Some(&cookies)).await;
    assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
    assert_eq!(error(&reply), "unauthenticated");
    assert_eq!(session_count(&pool).await, 0, "the row is gone");
}

/// Section 11: a session after 90 days.
#[sqlx::test]
async fn a_session_after_90_days_is_refused_and_deleted(pool: PgPool) {
    add_user(&pool, "ravi").await;
    let cookies = cookie_header(&login(app(&pool), "ravi", PASSWORD, None).await);
    // The session is seen all the time, but it is 89 days old: it works.
    sqlx::query(
        "UPDATE sessions SET created_at = now() - interval '89 days',
         expires_at = now() + interval '1 day'",
    )
    .execute(&pool)
    .await
    .unwrap();
    assert_eq!(
        get_session(app(&pool), Some(&cookies)).await.status,
        StatusCode::OK
    );
    sqlx::query(
        "UPDATE sessions SET created_at = now() - interval '90 days',
         expires_at = now()",
    )
    .execute(&pool)
    .await
    .unwrap();
    let reply = get_session(app(&pool), Some(&cookies)).await;
    assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
    assert_eq!(error(&reply), "unauthenticated");
    assert_eq!(session_count(&pool).await, 0, "the row is gone");
}

#[sqlx::test]
async fn last_seen_is_renewed_only_after_an_hour(pool: PgPool) {
    add_user(&pool, "ravi").await;
    let cookies = cookie_header(&login(app(&pool), "ravi", PASSWORD, None).await);
    sqlx::query("UPDATE sessions SET last_seen_at = now() - interval '59 minutes'")
        .execute(&pool)
        .await
        .unwrap();
    get_session(app(&pool), Some(&cookies)).await;
    let idle: bool =
        sqlx::query_scalar("SELECT last_seen_at < now() - interval '58 minutes' FROM sessions")
            .fetch_one(&pool)
            .await
            .unwrap();
    assert!(idle, "renewed too early");

    sqlx::query("UPDATE sessions SET last_seen_at = now() - interval '61 minutes'")
        .execute(&pool)
        .await
        .unwrap();
    get_session(app(&pool), Some(&cookies)).await;
    let renewed: bool =
        sqlx::query_scalar("SELECT last_seen_at > now() - interval '1 minute' FROM sessions")
            .fetch_one(&pool)
            .await
            .unwrap();
    assert!(renewed, "not renewed");
}

#[sqlx::test]
async fn the_roles_are_read_on_each_request(pool: PgPool) {
    let id = add_user(&pool, "ravi").await;
    let cookies = cookie_header(&login(app(&pool), "ravi", PASSWORD, None).await);
    sqlx::query("INSERT INTO user_roles (user_id, role) VALUES ($1, 'reviewer'), ($1, 'teacher')")
        .bind(id)
        .execute(&pool)
        .await
        .unwrap();
    let reply = get_session(app(&pool), Some(&cookies)).await;
    assert_eq!(
        reply.body["roles"],
        json!(["reviewer", "student", "teacher"])
    );
}

#[sqlx::test]
async fn a_verified_email_clears_the_deletion_notice(pool: PgPool) {
    add_user(&pool, "ravi").await;
    sqlx::query("UPDATE users SET email = 'ravi@example.test', email_verified_at = now()")
        .execute(&pool)
        .await
        .unwrap();
    let reply = login(app(&pool), "ravi", PASSWORD, None).await;
    assert_eq!(reply.body["deletion_notice"], false);
}

#[sqlx::test]
async fn sign_out_deletes_the_session_and_clears_its_cookie(pool: PgPool) {
    add_user(&pool, "ravi").await;
    let cookies = cookie_header(&login(app(&pool), "ravi", PASSWORD, None).await);
    let other = login(app(&pool), "ravi", PASSWORD, None).await;
    assert_eq!(session_count(&pool).await, 2);

    let reply = send(
        app(&pool),
        request("POST", LOGOUT, Some(&json!({})), Some(&cookies)),
    )
    .await;
    assert_eq!(reply.status, StatusCode::NO_CONTENT);
    assert_eq!(reply.headers[header::CACHE_CONTROL], "no-store");
    assert_eq!(reply.headers.get_all(header::SET_COOKIE).iter().count(), 1);
    let (_, cleared) = set_cookie(&reply, SESSION_COOKIE).unwrap();
    assert_eq!(
        cleared,
        "__Host-ot_session=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Lax"
    );
    // The known-device cookie stays.
    assert!(set_cookie(&reply, DEVICE_COOKIE).is_none());
    // Only this session ended.
    assert_eq!(session_count(&pool).await, 1);
    assert_eq!(
        get_session(app(&pool), Some(&cookies)).await.status,
        StatusCode::UNAUTHORIZED
    );
    assert_eq!(
        get_session(app(&pool), Some(&cookie_header(&other)))
            .await
            .status,
        StatusCode::OK
    );
    let devices: i64 = sqlx::query_scalar("SELECT count(*) FROM known_devices")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(devices, 2);

    // A repeat has no session any more: `401`, and nothing breaks.
    let again = send(
        app(&pool),
        request("POST", LOGOUT, Some(&json!({})), Some(&cookies)),
    )
    .await;
    assert_eq!(again.status, StatusCode::UNAUTHORIZED);
    assert_eq!(error(&again), "unauthenticated");
}

#[sqlx::test]
async fn sign_out_needs_a_session_and_a_json_body(pool: PgPool) {
    add_user(&pool, "ravi").await;
    let reply = send(app(&pool), request("POST", LOGOUT, Some(&json!({})), None)).await;
    assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
    assert_eq!(error(&reply), "unauthenticated");

    let cookies = cookie_header(&login(app(&pool), "ravi", PASSWORD, None).await);
    // No body: `415`, and the session stays.
    let reply = send(app(&pool), request("POST", LOGOUT, None, Some(&cookies))).await;
    assert_eq!(reply.status, StatusCode::UNSUPPORTED_MEDIA_TYPE);
    assert_eq!(session_count(&pool).await, 1);
    // `GET` is not allowed.
    let reply = send(app(&pool), request("GET", LOGOUT, None, Some(&cookies))).await;
    assert_eq!(reply.status, StatusCode::METHOD_NOT_ALLOWED);
    assert_eq!(session_count(&pool).await, 1);
}

#[sqlx::test]
async fn a_failed_sign_up_starts_no_session(pool: PgPool) {
    use othertongue_api::auth::invite::{self, ValidDays};
    let code = invite::create(&pool, ValidDays::default())
        .await
        .unwrap()
        .code;
    // A weak password, and a name that is taken: no session, no cookie.
    add_user(&pool, "ravi").await;
    for (name, password) in [("asha", "short"), ("ravi", PASSWORD)] {
        let body = json!({ "invite_code": code.shown(), "username": name, "password": password });
        let reply = send(
            app(&pool),
            request("POST", "/api/v1/auth/signup", Some(&body), None),
        )
        .await;
        assert!(!reply.status.is_success());
        assert!(!reply.headers.contains_key(header::SET_COOKIE));
    }
    assert_eq!(session_count(&pool).await, 0);
}

#[sqlx::test]
async fn the_session_of_a_sign_up_works_and_can_end(pool: PgPool) {
    use othertongue_api::auth::invite::{self, ValidDays};
    let code = invite::create(&pool, ValidDays::default())
        .await
        .unwrap()
        .code;
    let body = json!({ "invite_code": code.shown(), "username": "Ravi", "password": PASSWORD });
    let reply = send(
        app(&pool),
        request("POST", "/api/v1/auth/signup", Some(&body), None),
    )
    .await;
    assert_eq!(reply.status, StatusCode::CREATED, "{}", reply.body);
    let cookies = cookie_header(&reply);
    let current = get_session(app(&pool), Some(&cookies)).await;
    assert_eq!(current.status, StatusCode::OK);
    assert_eq!(current.body, reply.body["session"]);
    let logout = send(
        app(&pool),
        request("POST", LOGOUT, Some(&json!({})), Some(&cookies)),
    )
    .await;
    assert_eq!(logout.status, StatusCode::NO_CONTENT);
    // The user signs in again with the same password.
    assert_eq!(
        login(app(&pool), "ravi", PASSWORD, None).await.status,
        StatusCode::OK
    );
}

#[sqlx::test]
async fn a_sign_up_with_a_session_cookie_ends_that_session(pool: PgPool) {
    use othertongue_api::auth::invite::{self, ValidDays};
    add_user(&pool, "asha").await;
    let old = login(app(&pool), "asha", PASSWORD, None).await;
    let old_cookies = cookie_header(&old);
    assert_eq!(session_count(&pool).await, 1);
    let code = invite::create(&pool, ValidDays::default())
        .await
        .unwrap()
        .code;
    let body = json!({ "invite_code": code.shown(), "username": "Ravi", "password": PASSWORD });
    let reply = send(
        app(&pool),
        request(
            "POST",
            "/api/v1/auth/signup",
            Some(&body),
            Some(&old_cookies),
        ),
    )
    .await;
    assert_eq!(reply.status, StatusCode::CREATED, "{}", reply.body);
    // The old session is gone and only the new one is left.
    assert_eq!(session_count(&pool).await, 1);
    let stale = get_session(app(&pool), Some(&old_cookies)).await;
    assert_eq!(stale.status, StatusCode::UNAUTHORIZED);
    let fresh = get_session(app(&pool), Some(&cookie_header(&reply))).await;
    assert_eq!(fresh.status, StatusCode::OK);
}

#[sqlx::test]
async fn sign_in_and_sign_out_from_another_origin_change_nothing(pool: PgPool) {
    add_user(&pool, "ravi").await;
    let cookies = cookie_header(&login(app(&pool), "ravi", PASSWORD, None).await);
    let body = json!({ "username": "ravi", "password": PASSWORD });
    for (path, body, cookie) in [
        (LOGIN, body, None),
        (LOGOUT, json!({}), Some(cookies.as_str())),
    ] {
        let mut request = request("POST", path, Some(&body), cookie);
        request.headers_mut().insert(
            header::ORIGIN,
            HeaderValue::from_static("https://evil.example.test"),
        );
        let reply = send(app(&pool), request).await;
        assert_eq!(reply.status, StatusCode::FORBIDDEN, "{path}");
        assert_eq!(error(&reply), "bad_origin");
        assert!(!reply.headers.contains_key(header::SET_COOKIE), "{path}");
    }
    // No new session, and the old one is still there.
    assert_eq!(session_count(&pool).await, 1);
    let current = get_session(app(&pool), Some(&cookies)).await;
    assert_eq!(current.status, StatusCode::OK);
}

#[sqlx::test]
async fn the_openapi_document_describes_the_session_routes(pool: PgPool) {
    let document = send(
        app(&pool),
        axum::http::Request::builder()
            .uri("/api/openapi.json")
            .body(axum::body::Body::empty())
            .unwrap(),
    )
    .await
    .body;
    let statuses = |path: &str, method: &str| -> Vec<String> {
        let mut found: Vec<String> = document["paths"][path][method]["responses"]
            .as_object()
            .unwrap()
            .keys()
            .cloned()
            .collect();
        found.sort_unstable();
        found
    };
    assert_eq!(
        statuses(LOGIN, "post"),
        [
            "200", "400", "401", "403", "413", "415", "422", "429", "500", "503"
        ]
    );
    assert_eq!(
        statuses(LOGOUT, "post"),
        ["204", "400", "401", "403", "413", "415", "422", "500"]
    );
    assert_eq!(statuses(SESSION, "get"), ["200", "400", "401", "500"]);
    let scheme = &document["components"]["securitySchemes"]["session_cookie"];
    assert_eq!(scheme["type"], "apiKey");
    assert_eq!(scheme["in"], "cookie");
    assert_eq!(scheme["name"], SESSION_COOKIE);
    for (path, method) in [(LOGOUT, "post"), (SESSION, "get")] {
        let security: &Value = &document["paths"][path][method]["security"];
        assert_eq!(security, &json!([{ "session_cookie": [] }]), "{path}");
    }
    assert!(document["paths"][LOGIN]["post"].get("security").is_none());
    for (path, method, schema) in [
        (LOGIN, "post", "SessionInfo"),
        (SESSION, "get", "SessionInfo"),
    ] {
        assert_eq!(
            document["paths"][path][method]["responses"]["200"]["content"]["application/json"]["schema"]
                ["$ref"],
            format!("#/components/schemas/{schema}")
        );
    }
    assert!(
        document["paths"][LOGIN]["post"]["responses"]["200"]["headers"]["Set-Cookie"].is_object()
    );
}
