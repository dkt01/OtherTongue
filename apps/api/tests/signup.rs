//! `POST /api/v1/auth/signup` against a real database (`docs/specs/auth.md`
//! sections 5.2 and 11).

#![allow(clippy::unwrap_used, clippy::expect_used)]

mod common;

use std::time::Duration;

use axum::Router;
use axum::body::Body;
use axum::http::{HeaderValue, Request, StatusCode, header};
use common::{BUILD, ORIGIN, Reply, error, json_request, send, set_cookie, state};
use othertongue_api::auth::invite::{self, InviteCode, ValidDays};
use othertongue_api::auth::password::HashQueue;
use serde_json::{Value, json};
use sqlx::PgPool;

const PASSWORD: &str = "correct horse battery";

fn app(pool: &PgPool) -> Router {
    othertongue_api::app(state(pool))
}

/// An app whose hash queue has no place: a request that reaches the hash gets
/// `503 busy`. A request that fails an input rule never reaches it.
fn app_without_hash_places(pool: &PgPool) -> Router {
    let state = state(pool).with_hash_queue(HashQueue::new(0, Duration::from_millis(20)));
    othertongue_api::app(state)
}

async fn new_invite(pool: &PgPool) -> InviteCode {
    invite::create(pool, ValidDays::default())
        .await
        .unwrap()
        .code
}

fn request_body(invite: &str, username: &str, password: &str) -> Value {
    json!({ "invite_code": invite, "username": username, "password": password })
}

async fn sign_up(app: Router, invite: &InviteCode, username: &str, password: &str) -> Reply {
    send(
        app,
        json_request(&request_body(&invite.shown(), username, password)),
    )
    .await
}

/// A pool that gets no connection in time answers `503 database_unavailable`.
#[sqlx::test]
async fn a_pool_with_no_free_connection_gives_503_database_unavailable(pool: PgPool) {
    let invite = new_invite(&pool).await;
    let small = sqlx::postgres::PgPoolOptions::new()
        .max_connections(1)
        .acquire_timeout(Duration::from_millis(500))
        .connect_with((*pool.connect_options()).clone())
        .await
        .unwrap();
    let _held = small.acquire().await.unwrap();
    let reply = sign_up(app(&small), &invite, "ravi", PASSWORD).await;
    assert_eq!(reply.status, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(error(&reply), "database_unavailable");
    assert_eq!(user_count(&pool).await, 0);
}

async fn user_count(pool: &PgPool) -> i64 {
    sqlx::query_scalar("SELECT count(*) FROM users")
        .fetch_one(pool)
        .await
        .unwrap()
}

async fn invite_is_used(pool: &PgPool) -> bool {
    sqlx::query_scalar("SELECT bool_and(used_at IS NOT NULL) FROM invites")
        .fetch_one(pool)
        .await
        .unwrap()
}

#[sqlx::test]
async fn a_valid_sign_up_makes_the_account_with_the_student_role_and_uses_the_invite(pool: PgPool) {
    let invite = new_invite(&pool).await;
    let reply = sign_up(app(&pool), &invite, "  Ravi ", PASSWORD).await;

    assert_eq!(reply.status, StatusCode::CREATED, "{}", reply.body);
    // The sign-up starts a session: both cookies (section 5.1, after uei.37).
    assert_eq!(reply.headers.get_all(header::SET_COOKIE).iter().count(), 2);
    assert!(set_cookie(&reply, "__Host-ot_session").is_some());
    assert!(set_cookie(&reply, "__Host-ot_device").is_some());
    assert_eq!(
        sqlx::query_scalar::<_, i64>("SELECT count(*) FROM sessions")
            .fetch_one(&pool)
            .await
            .unwrap(),
        1
    );
    assert_eq!(reply.headers[header::CACHE_CONTROL], "no-store");
    let session = &reply.body["session"];
    assert_eq!(session["username"], "Ravi");
    assert_eq!(session["roles"], json!(["student"]));
    assert_eq!(session["deletion_notice"], true);
    assert_eq!(session["recovery_codes_left"], 10);
    assert_eq!(reply.body["recovery_codes"].as_array().unwrap().len(), 10);
    assert_eq!(reply.body.as_object().unwrap().len(), 2);

    let user_id: uuid::Uuid = session["user_id"].as_str().unwrap().parse().unwrap();
    // The new account has exactly the role student.
    let roles: Vec<String> = sqlx::query_scalar("SELECT role FROM user_roles WHERE user_id = $1")
        .bind(user_id)
        .fetch_all(&pool)
        .await
        .unwrap();
    assert_eq!(roles, ["student"]);
    let (canonical, hash): (String, String) =
        sqlx::query_as("SELECT username_canonical, password_hash FROM users WHERE id = $1")
            .bind(user_id)
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!(canonical, "ravi");
    assert!(
        hash.starts_with("$argon2id$v=19$m=19456,t=2,p=1$"),
        "{hash}"
    );
    assert!(!hash.contains(PASSWORD));
    let used_by: Option<uuid::Uuid> = sqlx::query_scalar("SELECT used_by FROM invites")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(used_by, Some(user_id));
}

#[sqlx::test]
async fn an_email_is_optional_and_kept_as_pending(pool: PgPool) {
    let invite = new_invite(&pool).await;
    let mut body = request_body(&invite.shown(), "ravi", PASSWORD);
    body["email"] = json!(" Ravi@Example.TEST ");
    let reply = send(app(&pool), json_request(&body)).await;
    assert_eq!(reply.status, StatusCode::CREATED, "{}", reply.body);
    let (email, pending): (Option<String>, Option<String>) =
        sqlx::query_as("SELECT email, pending_email FROM users")
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!(email, None);
    assert_eq!(pending.as_deref(), Some("ravi@example.test"));

    // A null address is the same as a missing one.
    let invite = new_invite(&pool).await;
    let mut body = request_body(&invite.shown(), "asha", PASSWORD);
    body["email"] = Value::Null;
    let reply = send(app(&pool), json_request(&body)).await;
    assert_eq!(reply.status, StatusCode::CREATED, "{}", reply.body);
}

#[sqlx::test]
async fn a_bad_email_gives_422_and_keeps_the_invite(pool: PgPool) {
    let invite = new_invite(&pool).await;
    let mut body = request_body(&invite.shown(), "ravi", PASSWORD);
    body["email"] = json!("not an address");
    let reply = send(app_without_hash_places(&pool), json_request(&body)).await;
    assert_eq!(reply.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(error(&reply), "invalid_email");
    assert_eq!(user_count(&pool).await, 0);
    assert!(!invite_is_used(&pool).await);
}

#[sqlx::test]
async fn a_used_invite_gives_403_and_makes_no_account(pool: PgPool) {
    let invite = new_invite(&pool).await;
    let first = sign_up(app(&pool), &invite, "ravi", PASSWORD).await;
    assert_eq!(first.status, StatusCode::CREATED);
    let second = sign_up(app(&pool), &invite, "asha", PASSWORD).await;
    assert_eq!(second.status, StatusCode::FORBIDDEN);
    assert_eq!(error(&second), "invalid_invite");
    assert_eq!(user_count(&pool).await, 1);
}

#[sqlx::test]
async fn an_expired_invite_gives_403(pool: PgPool) {
    let invite = new_invite(&pool).await;
    sqlx::query("UPDATE invites SET expires_at = now() - interval '1 second'")
        .execute(&pool)
        .await
        .unwrap();
    let reply = sign_up(app(&pool), &invite, "ravi", PASSWORD).await;
    assert_eq!(reply.status, StatusCode::FORBIDDEN);
    assert_eq!(error(&reply), "invalid_invite");
    assert_eq!(user_count(&pool).await, 0);
}

/// A wrong value, an unknown code and a wrong format give the same answer,
/// and none of them reaches the hash.
#[sqlx::test]
async fn an_unknown_or_malformed_invite_code_gives_the_same_403(pool: PgPool) {
    let _real = new_invite(&pool).await;
    let long = "A".repeat(200);
    for code in [
        "ABCD-EFGH-IJKL-MNOP-QRST-UVWX-27",
        "",
        "short",
        "0000-0000-0000-0000-0000-0000-00",
        &long,
    ] {
        let reply = send(
            app_without_hash_places(&pool),
            json_request(&request_body(code, "ravi", PASSWORD)),
        )
        .await;
        assert_eq!(reply.status, StatusCode::FORBIDDEN, "{code}");
        assert_eq!(reply.body, json!({ "error": "invalid_invite" }), "{code}");
    }
    assert_eq!(user_count(&pool).await, 0);
}

#[sqlx::test]
async fn a_short_password_gives_422_and_keeps_the_invite(pool: PgPool) {
    let invite = new_invite(&pool).await;
    let reply = sign_up(
        app_without_hash_places(&pool),
        &invite,
        "ravi",
        "elevenchars",
    )
    .await;
    assert_eq!(reply.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(error(&reply), "weak_password");
    assert_eq!(user_count(&pool).await, 0);
    assert!(!invite_is_used(&pool).await);
}

/// The queue has no place, so a call of the hash would give `503 busy`.
#[sqlx::test]
async fn a_1025_byte_password_gives_422_and_no_hash(pool: PgPool) {
    let invite = new_invite(&pool).await;
    let long = "a1".repeat(512) + "b";
    assert_eq!(long.len(), 1025);
    let reply = sign_up(app_without_hash_places(&pool), &invite, "ravi", &long).await;
    assert_eq!(reply.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(error(&reply), "weak_password");
    assert_eq!(user_count(&pool).await, 0);
}

#[sqlx::test]
async fn a_breached_password_in_uppercase_gives_422_and_no_hash(pool: PgPool) {
    let listed = include_str!("../data/breached-passwords.txt")
        .lines()
        .find(|line| line.len() >= 12 && line.chars().all(|c| c.is_ascii_lowercase()))
        .unwrap();
    let invite = new_invite(&pool).await;
    for password in [listed.to_string(), listed.to_uppercase()] {
        let reply = sign_up(app_without_hash_places(&pool), &invite, "ravi", &password).await;
        assert_eq!(reply.status, StatusCode::UNPROCESSABLE_ENTITY, "{password}");
        assert_eq!(error(&reply), "weak_password");
    }
    assert!(!invite_is_used(&pool).await);
}

#[sqlx::test]
async fn a_full_hash_queue_gives_503_busy_and_keeps_the_invite(pool: PgPool) {
    let invite = new_invite(&pool).await;
    let request = json_request(&request_body(&invite.shown(), "ravi", PASSWORD));
    let reply = send(app_without_hash_places(&pool), request).await;
    assert_eq!(reply.status, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(error(&reply), "busy");
    assert_eq!(reply.headers[header::RETRY_AFTER], "5");
    assert_eq!(user_count(&pool).await, 0);
    assert!(!invite_is_used(&pool).await);
}

#[sqlx::test]
async fn a_taken_username_gives_409_and_keeps_the_invite(pool: PgPool) {
    let first = new_invite(&pool).await;
    assert_eq!(
        sign_up(app(&pool), &first, "Straße", PASSWORD).await.status,
        StatusCode::CREATED
    );
    let second = new_invite(&pool).await;
    for name in ["STRASSE", "strasse"] {
        let reply = sign_up(app(&pool), &second, name, PASSWORD).await;
        assert_eq!(reply.status, StatusCode::CONFLICT, "{name}");
        assert_eq!(error(&reply), "username_taken");
    }
    // The second invite is unused, and the account has no role of its own.
    let used: i64 = sqlx::query_scalar("SELECT count(*) FROM invites WHERE used_at IS NOT NULL")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(used, 1);
    assert_eq!(user_count(&pool).await, 1);
    // The invite still works with another name.
    let reply = sign_up(app(&pool), &second, "asha", PASSWORD).await;
    assert_eq!(reply.status, StatusCode::CREATED);
}

/// A name that looks like another one is taken too (the skeleton).
#[sqlx::test]
async fn a_look_alike_of_an_existing_name_gives_409(pool: PgPool) {
    let invite = new_invite(&pool).await;
    sign_up(app(&pool), &invite, "paypal", PASSWORD).await;
    let invite = new_invite(&pool).await;
    let reply = sign_up(app(&pool), &invite, "paypa1", PASSWORD).await;
    assert_eq!(reply.status, StatusCode::CONFLICT);
}

/// The wait for the row lock of the first transaction is proven in
/// `auth::invite` (unit tests); this test proves the route's end result.
#[sqlx::test]
async fn two_sign_ups_with_one_invite_at_the_same_time_give_one_account(pool: PgPool) {
    let invite = new_invite(&pool).await;
    let (a, b) = tokio::join!(
        sign_up(app(&pool), &invite, "ravi", PASSWORD),
        sign_up(app(&pool), &invite, "asha", PASSWORD),
    );
    let mut statuses = [a.status, b.status];
    statuses.sort();
    assert_eq!(statuses, [StatusCode::CREATED, StatusCode::FORBIDDEN]);
    assert_eq!(user_count(&pool).await, 1);
    let roles: i64 = sqlx::query_scalar("SELECT count(*) FROM user_roles")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(roles, 1);
    let used_by: Option<uuid::Uuid> = sqlx::query_scalar("SELECT used_by FROM invites")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert!(used_by.is_some());
}

/// Names that `docs/specs/auth.md` section 11 lists. Each gives
/// `422 invalid_username`, and no hash (the queue has no place).
#[sqlx::test]
async fn reserved_names_and_their_look_alikes_give_422(pool: PgPool) {
    let invite = new_invite(&pool).await;
    for name in [
        "admin",
        "ADMIN",
        // Cyrillic a, p and i: the same skeleton as `api`.
        "\u{0430}\u{0440}\u{0456}",
        "adm1n",
        "r00t",
        "adrnin",
        "he1p",
        // Telugu and Latin together.
        "రవిkumar",
    ] {
        let reply = sign_up(app_without_hash_places(&pool), &invite, name, PASSWORD).await;
        assert_eq!(reply.status, StatusCode::UNPROCESSABLE_ENTITY, "{name}");
        assert_eq!(error(&reply), "invalid_username", "{name}");
    }
    assert_eq!(user_count(&pool).await, 0);
    assert!(!invite_is_used(&pool).await);
}

#[sqlx::test]
async fn a_telugu_only_username_is_accepted(pool: PgPool) {
    let invite = new_invite(&pool).await;
    let reply = sign_up(app(&pool), &invite, "రవి", PASSWORD).await;
    assert_eq!(reply.status, StatusCode::CREATED, "{}", reply.body);
    assert_eq!(reply.body["session"]["username"], "రవి");
}

/// The response was lost and the app sends the same body again: the invite is
/// used by this very name, so the answer is `409 username_taken` (ADR-0004
/// section 9), not `403`.
#[sqlx::test]
async fn the_same_body_twice_gives_201_then_409(pool: PgPool) {
    let invite = new_invite(&pool).await;
    let first = sign_up(app(&pool), &invite, "Ravi", PASSWORD).await;
    assert_eq!(first.status, StatusCode::CREATED);
    let second = sign_up(app(&pool), &invite, "Ravi", PASSWORD).await;
    assert_eq!(second.status, StatusCode::CONFLICT);
    assert_eq!(second.body, json!({ "error": "username_taken" }));
    assert_eq!(user_count(&pool).await, 1);

    // The same invite with another name is still a wrong code.
    let other = sign_up(app(&pool), &invite, "asha", PASSWORD).await;
    assert_eq!(other.status, StatusCode::FORBIDDEN);
    // A new invite and the same name is a taken name.
    let again = new_invite(&pool).await;
    let third = sign_up(app(&pool), &again, "ravi", PASSWORD).await;
    assert_eq!(third.status, StatusCode::CONFLICT);
    assert_eq!(user_count(&pool).await, 1);
}

#[sqlx::test]
async fn a_body_of_more_than_16_kib_gives_413(pool: PgPool) {
    let invite = new_invite(&pool).await;
    let mut body = request_body(&invite.shown(), "ravi", PASSWORD);
    body["padding"] = json!("x".repeat(16 * 1024));
    let reply = send(app(&pool), json_request(&body)).await;
    assert_eq!(reply.status, StatusCode::PAYLOAD_TOO_LARGE);
    assert_eq!(error(&reply), "payload_too_large");
    assert_eq!(reply.headers[header::CACHE_CONTROL], "no-store");
    assert_eq!(user_count(&pool).await, 0);
}

#[sqlx::test]
async fn a_bad_body_gives_the_common_errors_with_no_store(pool: PgPool) {
    let not_json = Request::builder()
        .method("POST")
        .uri("/api/v1/auth/signup")
        .header("OT-App-Build", BUILD)
        .header(header::ORIGIN, ORIGIN)
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from("{not json"))
        .unwrap();
    let reply = send(app(&pool), not_json).await;
    assert_eq!(error(&reply), "invalid_json");
    assert_eq!(reply.headers[header::CACHE_CONTROL], "no-store");

    let no_type = Request::builder()
        .method("POST")
        .uri("/api/v1/auth/signup")
        .header("OT-App-Build", BUILD)
        .header(header::ORIGIN, ORIGIN)
        .body(Body::from("{}"))
        .unwrap();
    let reply = send(app(&pool), no_type).await;
    assert_eq!(reply.status, StatusCode::UNSUPPORTED_MEDIA_TYPE);
    assert_eq!(error(&reply), "unsupported_media_type");

    let missing = send(app(&pool), json_request(&json!({ "username": "ravi" }))).await;
    assert_eq!(missing.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(error(&missing), "invalid_body");
}

#[sqlx::test]
async fn a_get_to_the_sign_up_path_gives_a_json_405_with_no_store(pool: PgPool) {
    let request = Request::builder()
        .method("GET")
        .uri("/api/v1/auth/signup")
        .header("OT-App-Build", BUILD)
        .body(Body::empty())
        .unwrap();
    let reply = send(app(&pool), request).await;
    assert_eq!(reply.status, StatusCode::METHOD_NOT_ALLOWED);
    assert_eq!(reply.body, json!({ "error": "method_not_allowed" }));
    assert_eq!(reply.headers[header::CACHE_CONTROL], "no-store");
}

#[sqlx::test]
async fn an_old_app_build_gets_update_required_before_anything_else(pool: PgPool) {
    let invite = new_invite(&pool).await;
    let state = state(&pool).with_min_app_build(Some(5001));
    let reply = send(
        othertongue_api::app(state),
        json_request(&request_body(&invite.shown(), "ravi", PASSWORD)),
    )
    .await;
    assert_eq!(reply.status, StatusCode::BAD_REQUEST);
    assert_eq!(error(&reply), "update_required");
    assert_eq!(user_count(&pool).await, 0);
}

/// Another origin, or none, is refused before the body and the invite.
#[sqlx::test]
async fn sign_up_from_another_origin_is_refused_and_keeps_the_invite(pool: PgPool) {
    let invite = new_invite(&pool).await;
    let body = request_body(&invite.shown(), "ravi", PASSWORD);
    for origin in [Some("https://evil.example.test"), Some("null"), None] {
        let mut request = json_request(&body);
        request.headers_mut().remove(header::ORIGIN);
        if let Some(origin) = origin {
            request
                .headers_mut()
                .insert(header::ORIGIN, HeaderValue::from_static(origin));
        }
        let reply = send(app(&pool), request).await;
        assert_eq!(reply.status, StatusCode::FORBIDDEN, "{origin:?}");
        assert_eq!(error(&reply), "bad_origin");
        assert_eq!(reply.headers[header::CACHE_CONTROL], "no-store");
        assert!(!reply.headers.contains_key(header::SET_COOKIE));
    }
    assert_eq!(user_count(&pool).await, 0);
    // The same request from the app still works with the invite.
    let reply = send(app(&pool), json_request(&body)).await;
    assert_eq!(reply.status, StatusCode::CREATED);
}

/// The `Origin` check runs before the body is read (section 2, rule 3).
#[sqlx::test]
async fn a_request_without_an_origin_gets_bad_origin_before_the_body_checks(pool: PgPool) {
    let request = Request::builder()
        .method("POST")
        .uri("/api/v1/auth/signup")
        .header("OT-App-Build", BUILD)
        .header(header::CONTENT_TYPE, "text/plain")
        .body(Body::from("not json"))
        .unwrap();
    let reply = send(app(&pool), request).await;
    assert_eq!(reply.status, StatusCode::FORBIDDEN);
    assert_eq!(error(&reply), "bad_origin");
}

/// The annotation must match the behavior (code rule: OpenAPI).
#[sqlx::test]
async fn the_openapi_document_describes_sign_up(pool: PgPool) {
    let request = Request::builder()
        .uri("/api/openapi.json")
        .body(Body::empty())
        .unwrap();
    let document = send(app(&pool), request).await.body;
    let operation = &document["paths"]["/api/v1/auth/signup"]["post"];
    let mut statuses: Vec<&str> = operation["responses"]
        .as_object()
        .unwrap()
        .keys()
        .map(String::as_str)
        .collect();
    statuses.sort_unstable();
    assert_eq!(
        statuses,
        [
            "201", "400", "403", "409", "413", "415", "422", "429", "500", "503"
        ]
    );
    let description = operation["description"].as_str().unwrap();
    assert!(description.contains("session cookie"));
    assert_eq!(
        operation["responses"]["503"]["headers"]["Retry-After"]["schema"]["type"],
        "integer"
    );
    assert_eq!(
        document["components"]["schemas"]["SessionInfo"]["properties"]["roles"]["items"]["$ref"],
        "#/components/schemas/Role"
    );
    assert_eq!(
        operation["requestBody"]["content"]["application/json"]["schema"]["$ref"],
        "#/components/schemas/SignupRequest"
    );
    let required: Vec<&str> = document["components"]["schemas"]["SignupRequest"]["required"]
        .as_array()
        .unwrap()
        .iter()
        .map(|v| v.as_str().unwrap())
        .collect();
    assert!(required.contains(&"invite_code") && !required.contains(&"email"));
}
