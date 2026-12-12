//! Email verification and password reset against a real database
//! (`docs/specs/auth.md` sections 5.7 to 5.10 and 11). The mail module runs
//! with a transport that keeps each message.

#![allow(clippy::unwrap_used, clippy::expect_used)]

mod common;

use std::sync::{Arc, Mutex};
use std::time::Duration;

use axum::http::{HeaderValue, StatusCode, header};
use common::{Reply, login, request, send, session_cookie, set_cookie, state};
use lettre::Message;
use othertongue_api::auth::invite::{self, ValidDays};
use othertongue_api::auth::password::{HashQueue, NewPassword};
use othertongue_api::auth::role;
use othertongue_api::auth::username::Username;
use othertongue_api::auth::users;
use othertongue_api::config::{MailConfig, SmtpTls};
use othertongue_api::mail::{Budgets, Mail, Mailer, RetryPolicy, SendFuture, Transport};
use othertongue_api::state::AppState;
use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::Uuid;

const PASSWORD: &str = "correct horse battery";
const NEW_PASSWORD: &str = "staple battery horse 7";
const EMAIL: &str = "/api/v1/auth/email";
const VERIFY: &str = "/api/v1/auth/email/verify";
const REQUEST: &str = "/api/v1/auth/reset/request";
const CONFIRM: &str = "/api/v1/auth/reset/confirm";
const RECOVER: &str = "/api/v1/auth/recover";
const CODES: &str = "/api/v1/auth/recovery-codes";
const SESSION: &str = "/api/v1/auth/session";

const VERIFICATION: &str = "Confirm your email address for Other Tongue";
const RESET: &str = "Reset your Other Tongue password";
const IN_USE: &str = "Someone used your email address on Other Tongue";
const RESET_NOTICE: &str = "Security notice: Your password was reset";
const CHANGE_NOTICE: &str = "Security notice: Your email address changed";
const CODE_USED_NOTICE: &str = "Security notice: A recovery code was used";
const NEW_CODES_NOTICE: &str = "Security notice: You have new recovery codes";

/// A message as the SMTP server would get it.
#[derive(Debug, Clone)]
struct Sent {
    to: String,
    subject: String,
    body: String,
}

impl Sent {
    /// The token of the link in the body.
    fn token(&self) -> String {
        let (_, rest) = self.body.split_once("#token=").expect("a link");
        rest.chars()
            .take_while(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_'))
            .collect()
    }
}

/// A transport that keeps each message.
#[derive(Clone, Default)]
struct Outbox(Arc<Mutex<Vec<Sent>>>);

impl Transport for Outbox {
    fn send<'a>(&'a self, message: &'a Message) -> SendFuture<'a> {
        Box::pin(async move {
            // Undo the line breaks of headers and of quoted-printable text.
            let raw = String::from_utf8_lossy(&message.formatted())
                .replace("=\r\n", "")
                .replace("=3D", "=")
                .replace("\r\n ", " ");
            let subject = raw
                .lines()
                .find_map(|line| line.strip_prefix("Subject: "))
                .unwrap_or_default()
                .to_owned();
            self.0.lock().unwrap().push(Sent {
                to: message.envelope().to()[0].to_string(),
                subject,
                body: raw,
            });
            Ok(())
        })
    }
}

fn mail_config() -> MailConfig {
    MailConfig {
        host: "smtp.example.test".into(),
        port: 25,
        tls: SmtpTls::None,
        credentials: None,
        from: "Other Tongue <noreply@mail.example.test>".parse().unwrap(),
        reply_to: None,
        public_origin: common::ORIGIN.into(),
    }
}

/// Budgets that no test reaches, unless it sets its own.
fn wide() -> Budgets {
    Budgets {
        per_destination_hour: 100,
        per_user_hour: 100,
        reset_day: 1000,
        verification_day: 1000,
        notice_day: 1000,
        notice_user_day: 100,
    }
}

struct Harness {
    pool: PgPool,
    state: AppState,
    outbox: Outbox,
}

impl Harness {
    fn new(pool: &PgPool) -> Self {
        Self::with_budgets(pool, wide())
    }

    fn with_budgets(pool: &PgPool, budgets: Budgets) -> Self {
        let outbox = Outbox::default();
        let mailer = Mailer::with_transport(
            Arc::new(outbox.clone()),
            &mail_config(),
            budgets,
            RetryPolicy::default(),
        );
        Self {
            pool: pool.clone(),
            state: state(pool).with_mail(mailer),
            outbox,
        }
    }

    async fn post(&self, path: &str, body: Value, cookie: Option<&str>) -> Reply {
        post(&self.state, path, body, cookie).await
    }

    /// The messages that were sent since the last call. It waits for the
    /// reset tasks, then sends one more mail and waits for it: the mail module
    /// delivers in order, so each earlier mail is there.
    async fn mails(&self) -> Vec<Sent> {
        self.state.reset_tasks.wait_idle().await;
        let marker = format!("marker-{}@example.test", Uuid::new_v4().simple());
        self.state
            .mail
            .send(Uuid::new_v4(), &marker, Mail::AddressInUse)
            .unwrap();
        for _ in 0..1000 {
            {
                let mut sent = self.outbox.0.lock().unwrap();
                if sent.iter().any(|mail| mail.to == marker) {
                    let mut found = std::mem::take(&mut *sent);
                    found.retain(|mail| mail.to != marker);
                    return found;
                }
            }
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
        panic!("the marker mail did not arrive");
    }

    /// The one message that was sent since the last call.
    async fn mail(&self) -> Sent {
        let mut mails = self.mails().await;
        assert_eq!(mails.len(), 1, "{mails:?}");
        mails.remove(0)
    }

    async fn no_mail(&self) {
        let mails = self.mails().await;
        assert!(mails.is_empty(), "{mails:?}");
    }

    /// Ask for a reset link for `name` and read the token from the mail.
    async fn reset_token(&self, name: &str) -> String {
        let reply = self.post(REQUEST, json!({ "username": name }), None).await;
        assert_eq!(reply.status, StatusCode::ACCEPTED, "{}", reply.body);
        self.mail().await.token()
    }

    /// Sign in and give the `Cookie` header of the session.
    async fn cookie(&self, name: &str) -> String {
        let app = othertongue_api::app(self.state.clone());
        let reply = login(app, name, PASSWORD, None).await;
        assert_eq!(reply.status, StatusCode::OK, "{}", reply.body);
        session_cookie(&reply)
    }

    /// `POST /api/v1/auth/email` with the right password.
    async fn set_email(&self, cookie: &str, address: &str) -> Reply {
        let body = json!({ "email": address, "current_password": PASSWORD });
        self.post(EMAIL, body, Some(cookie)).await
    }

    async fn verify(&self, token: &str) -> Reply {
        self.post(VERIFY, json!({ "token": token }), None).await
    }

    async fn confirm(&self, token: &str, password: &str) -> Reply {
        let body = json!({ "token": token, "new_password": password });
        self.post(CONFIRM, body, None).await
    }

    async fn sign_up(&self, name: &str, address: &str) -> Reply {
        let invite = invite::create(&self.pool, ValidDays::default())
            .await
            .unwrap()
            .code;
        let body = json!({
            "invite_code": invite.shown(), "username": name,
            "password": PASSWORD, "email": address,
        });
        self.post("/api/v1/auth/signup", body, None).await
    }

    async fn count(&self, table: &str) -> i64 {
        let query = match table {
            "email_tokens" => "SELECT count(*) FROM email_tokens",
            "sessions" => "SELECT count(*) FROM sessions",
            "known_devices" => "SELECT count(*) FROM known_devices",
            other => panic!("unknown table {other}"),
        };
        sqlx::query_scalar(query)
            .fetch_one(&self.pool)
            .await
            .unwrap()
    }

    /// The verified and the pending address of an account.
    async fn addresses(&self, user: Uuid) -> (Option<String>, Option<String>) {
        sqlx::query_as("SELECT email, pending_email FROM users WHERE id = $1")
            .bind(user)
            .fetch_one(&self.pool)
            .await
            .unwrap()
    }

    async fn events(&self, user: Uuid) -> Vec<String> {
        sqlx::query_scalar("SELECT event FROM security_events WHERE user_id = $1 ORDER BY id")
            .bind(user)
            .fetch_all(&self.pool)
            .await
            .unwrap()
    }

    async fn expire_tokens(&self) {
        sqlx::query("UPDATE email_tokens SET expires_at = now()")
            .execute(&self.pool)
            .await
            .unwrap();
    }
}

async fn post(state: &AppState, path: &str, body: Value, cookie: Option<&str>) -> Reply {
    let app = othertongue_api::app(state.clone());
    send(app, request("POST", path, Some(&body), cookie)).await
}

/// An account with `PASSWORD`, and with `email` as its verified address.
async fn add_user(pool: &PgPool, name: &str, email: Option<&str>) -> Uuid {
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
    if let Some(email) = email {
        sqlx::query("UPDATE users SET email = $2, email_verified_at = now() WHERE id = $1")
            .bind(id)
            .bind(email)
            .execute(pool)
            .await
            .unwrap();
    }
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

fn user_id(reply: &Reply) -> Uuid {
    reply.body["session"]["user_id"]
        .as_str()
        .unwrap()
        .parse()
        .unwrap()
}

// Section 5.7: verification at sign-up.

#[sqlx::test]
async fn a_sign_up_with_an_email_mails_a_link_that_verifies_once(pool: PgPool) {
    let h = Harness::new(&pool);
    let reply = h.sign_up("ravi", " Ravi@Example.TEST ").await;
    assert_eq!(reply.status, StatusCode::CREATED, "{}", reply.body);
    let user = user_id(&reply);
    let mail = h.mail().await;
    assert_eq!(mail.to, "ravi@example.test");
    assert_eq!(mail.subject, VERIFICATION);
    assert!(mail.body.contains("/verify-email#token="), "{}", mail.body);
    let token = mail.token();

    // The database holds the hash, never the token, for 30 minutes.
    let (hash, thirty): (Vec<u8>, bool) = sqlx::query_as(
        "SELECT token_hash, expires_at - created_at = interval '30 minutes' FROM email_tokens",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(hash.len(), 32);
    assert_ne!(hash, token.as_bytes());
    assert!(thirty);

    let done = h.verify(&token).await;
    assert_eq!(done.status, StatusCode::NO_CONTENT, "{}", done.body);
    assert_eq!(done.headers[header::CACHE_CONTROL], "no-store");
    assert_eq!(
        h.addresses(user).await,
        (Some("ravi@example.test".into()), None)
    );
    // No old address, so no notice.
    h.no_mail().await;
    let session = send(
        othertongue_api::app(h.state.clone()),
        request("GET", SESSION, None, Some(&session_cookie(&reply))),
    )
    .await;
    assert_eq!(session.body["deletion_notice"], false);
    assert_eq!(h.events(user).await, ["sign_up", "email_verified"]);

    // The token works once.
    assert_error(
        &h.verify(&token).await,
        StatusCode::BAD_REQUEST,
        "invalid_token",
    );
}

#[sqlx::test]
async fn a_sign_up_with_the_address_of_another_account_tells_that_account(pool: PgPool) {
    add_user(&pool, "asha", Some("asha@example.test")).await;
    let h = Harness::new(&pool);
    let reply = h.sign_up("ravi", "ASHA@example.test").await;
    // The answer is the same as for a free address.
    assert_eq!(reply.status, StatusCode::CREATED, "{}", reply.body);
    let mail = h.mail().await;
    assert_eq!(
        (mail.to.as_str(), mail.subject.as_str()),
        ("asha@example.test", IN_USE)
    );
    assert!(!mail.body.contains("#token="));
    assert_eq!(h.count("email_tokens").await, 0);
    assert_eq!(
        h.addresses(user_id(&reply)).await,
        (None, Some("asha@example.test".into()))
    );
}

#[sqlx::test]
async fn a_sign_up_without_mail_keeps_the_address_and_makes_no_token(pool: PgPool) {
    add_user(&pool, "asha", Some("asha@example.test")).await;
    let mut h = Harness::new(&pool);
    h.state = state(&pool);
    for (name, address) in [("ravi", "ravi@example.test"), ("sita", "asha@example.test")] {
        let reply = h.sign_up(name, address).await;
        assert_eq!(reply.status, StatusCode::CREATED, "{}", reply.body);
        assert_eq!(
            h.addresses(user_id(&reply)).await,
            (None, Some(address.into()))
        );
    }
    assert_eq!(h.count("email_tokens").await, 0);
}

#[sqlx::test]
async fn a_refused_mail_does_not_change_the_answer(pool: PgPool) {
    let h = Harness::with_budgets(
        &pool,
        Budgets {
            verification_day: 0,
            ..wide()
        },
    );
    let reply = h.sign_up("ravi", "ravi@example.test").await;
    assert_eq!(reply.status, StatusCode::CREATED, "{}", reply.body);
    let cookie = session_cookie(&reply);
    let again = h.set_email(&cookie, "ravi@example.test").await;
    assert_eq!(again.status, StatusCode::ACCEPTED, "{}", again.body);
    h.no_mail().await;
}

// Section 5.8: add or change the address.

#[sqlx::test]
async fn the_email_route_sets_the_pending_address_and_ends_the_old_links(pool: PgPool) {
    let user = add_user(&pool, "ravi", Some("old@example.test")).await;
    let h = Harness::new(&pool);
    let cookie = h.cookie("ravi").await;
    let reset = h.reset_token("ravi").await;

    let reply = h.set_email(&cookie, " New@Example.test ").await;
    assert_eq!(reply.status, StatusCode::ACCEPTED, "{}", reply.body);
    assert_eq!(reply.headers[header::CACHE_CONTROL], "no-store");
    assert_eq!(reply.body, Value::Null);
    let first = h.mail().await;
    assert_eq!(
        (first.to.as_str(), first.subject.as_str()),
        ("new@example.test", VERIFICATION)
    );
    // The old address stays until the new one is verified.
    assert_eq!(
        h.addresses(user).await,
        (
            Some("old@example.test".into()),
            Some("new@example.test".into())
        )
    );
    assert_error(
        &h.confirm(&reset, NEW_PASSWORD).await,
        StatusCode::BAD_REQUEST,
        "invalid_token",
    );

    // A repeat sends a new link, and the earlier one stops.
    let again = h.set_email(&cookie, "new@example.test").await;
    assert_eq!(again.status, StatusCode::ACCEPTED, "{}", again.body);
    let second = h.mail().await.token();
    assert_eq!(h.count("email_tokens").await, 1);
    assert_error(
        &h.verify(&first.token()).await,
        StatusCode::BAD_REQUEST,
        "invalid_token",
    );

    assert_eq!(h.verify(&second).await.status, StatusCode::NO_CONTENT);
    let notice = h.mail().await;
    assert_eq!(
        (notice.to.as_str(), notice.subject.as_str()),
        ("old@example.test", CHANGE_NOTICE)
    );
    assert_eq!(
        h.addresses(user).await,
        (Some("new@example.test".into()), None)
    );
    assert_eq!(
        h.events(user).await,
        [
            "sign_in",
            "email_change_requested",
            "email_change_requested",
            "email_verified"
        ]
    );
}

#[sqlx::test]
async fn the_email_route_answers_the_same_for_an_address_in_use(pool: PgPool) {
    add_user(&pool, "asha", Some("asha@example.test")).await;
    let user = add_user(&pool, "ravi", None).await;
    let h = Harness::new(&pool);
    let cookie = h.cookie("ravi").await;

    let free = h.set_email(&cookie, "ravi@example.test").await;
    h.mail().await;
    let taken = h.set_email(&cookie, "asha@example.test").await;
    assert_eq!(taken.status, free.status);
    assert_eq!(taken.body, free.body);
    let mail = h.mail().await;
    assert_eq!(
        (mail.to.as_str(), mail.subject.as_str()),
        ("asha@example.test", IN_USE)
    );
    // The link to the earlier address is gone, and no new one exists.
    assert_eq!(h.count("email_tokens").await, 0);
    assert_eq!(
        h.addresses(user).await.1.as_deref(),
        Some("asha@example.test")
    );
}

#[sqlx::test]
async fn the_email_route_checks_the_session_the_input_mail_and_the_password(pool: PgPool) {
    let user = add_user(&pool, "ravi", None).await;
    let h = Harness::new(&pool);
    let cookie = h.cookie("ravi").await;
    let body = json!({ "email": "ravi@example.test", "current_password": PASSWORD });

    let reply = h.post(EMAIL, body.clone(), None).await;
    assert_error(&reply, StatusCode::UNAUTHORIZED, "unauthenticated");

    let reply = h.set_email(&cookie, "not an address").await;
    assert_error(&reply, StatusCode::UNPROCESSABLE_ENTITY, "invalid_email");

    let reply = h
        .post(
            EMAIL,
            json!({ "email": "ravi@example.test" }),
            Some(&cookie),
        )
        .await;
    assert_error(&reply, StatusCode::UNPROCESSABLE_ENTITY, "invalid_body");

    let mut cross = request("POST", EMAIL, Some(&body), Some(&cookie));
    cross.headers_mut().insert(
        header::ORIGIN,
        HeaderValue::from_static("https://evil.example.test"),
    );
    let reply = send(othertongue_api::app(h.state.clone()), cross).await;
    assert_error(&reply, StatusCode::FORBIDDEN, "bad_origin");

    // Without mail: 503 before any hash work.
    let off = state(&pool).with_hash_queue(HashQueue::new(0, Duration::from_millis(20)));
    let reply = post(&off, EMAIL, body.clone(), Some(&cookie)).await;
    assert_error(&reply, StatusCode::SERVICE_UNAVAILABLE, "email_unavailable");

    // A full hash queue.
    let busy = h
        .state
        .clone()
        .with_hash_queue(HashQueue::new(0, Duration::from_millis(20)));
    let reply = post(&busy, EMAIL, body, Some(&cookie)).await;
    assert_error(&reply, StatusCode::SERVICE_UNAVAILABLE, "busy");
    assert_eq!(reply.headers[header::RETRY_AFTER], "5");

    let wrong = json!({ "email": "ravi@example.test", "current_password": NEW_PASSWORD });
    let reply = h.post(EMAIL, wrong, Some(&cookie)).await;
    assert_error(&reply, StatusCode::FORBIDDEN, "step_up_failed");

    assert_eq!(h.addresses(user).await, (None, None));
    assert_eq!(h.count("email_tokens").await, 0);
    assert_eq!(h.events(user).await, ["sign_in", "step_up_failed"]);
    h.no_mail().await;
}

// Section 5.9: verify.

#[sqlx::test]
async fn a_wrong_expired_or_misused_verify_token_gets_one_answer(pool: PgPool) {
    let user = add_user(&pool, "ravi", Some("old@example.test")).await;
    let h = Harness::new(&pool);
    let reset = h.reset_token("ravi").await;
    // A reset token is not a verify token.
    for token in [
        "",
        "short",
        &"A".repeat(43),
        &"A".repeat(129),
        &"+".repeat(43),
        &reset,
    ] {
        assert_error(
            &h.verify(token).await,
            StatusCode::BAD_REQUEST,
            "invalid_token",
        );
    }

    let cookie = h.cookie("ravi").await;
    h.set_email(&cookie, "new@example.test").await;
    let token = h.mail().await.token();
    h.expire_tokens().await;
    assert_error(
        &h.verify(&token).await,
        StatusCode::BAD_REQUEST,
        "invalid_token",
    );
    assert_eq!(
        h.addresses(user).await.0.as_deref(),
        Some("old@example.test")
    );
}

#[sqlx::test]
async fn a_token_for_an_address_that_no_longer_waits_stays_and_fails(pool: PgPool) {
    let user = add_user(&pool, "ravi", None).await;
    let h = Harness::new(&pool);
    let cookie = h.cookie("ravi").await;
    h.set_email(&cookie, "ravi@example.test").await;
    let token = h.mail().await.token();
    sqlx::query("UPDATE users SET pending_email = 'other@example.test'")
        .execute(&pool)
        .await
        .unwrap();

    assert_error(
        &h.verify(&token).await,
        StatusCode::BAD_REQUEST,
        "invalid_token",
    );
    assert_eq!(h.count("email_tokens").await, 1);
    assert_eq!(h.addresses(user).await.0, None);
}

/// `docs/specs/auth.md` section 11.
#[sqlx::test]
async fn of_two_accounts_that_verify_one_address_the_second_fails(pool: PgPool) {
    add_user(&pool, "ravi", None).await;
    let asha = add_user(&pool, "asha", None).await;
    let h = Harness::new(&pool);
    let mut tokens = Vec::new();
    for name in ["ravi", "asha"] {
        let cookie = h.cookie(name).await;
        let reply = h.set_email(&cookie, "shared@example.test").await;
        assert_eq!(reply.status, StatusCode::ACCEPTED);
        tokens.push(h.mail().await.token());
    }

    assert_eq!(h.verify(&tokens[0]).await.status, StatusCode::NO_CONTENT);
    assert_error(
        &h.verify(&tokens[1]).await,
        StatusCode::BAD_REQUEST,
        "invalid_token",
    );
    assert_eq!(
        h.addresses(asha).await,
        (None, Some("shared@example.test".into()))
    );
    // The token is spent only on success.
    assert_eq!(h.count("email_tokens").await, 1);
}

// Section 5.10: reset request.

#[sqlx::test]
async fn a_reset_request_needs_exactly_one_field(pool: PgPool) {
    let h = Harness::new(&pool);
    for body in [
        json!({ "username": "ravi", "email": "ravi@example.test" }),
        json!({}),
        json!({ "username": null }),
        json!({ "username": 5 }),
    ] {
        let reply = h.post(REQUEST, body, None).await;
        assert_error(&reply, StatusCode::UNPROCESSABLE_ENTITY, "invalid_body");
    }
    h.no_mail().await;
}

#[sqlx::test]
async fn a_reset_request_answers_the_same_for_each_account(pool: PgPool) {
    add_user(&pool, "Ravi", Some("ravi@example.test")).await;
    let pending = add_user(&pool, "asha", None).await;
    sqlx::query("UPDATE users SET pending_email = 'asha@example.test' WHERE id = $1")
        .bind(pending)
        .execute(&pool)
        .await
        .unwrap();
    let h = Harness::new(&pool);
    // No match: unknown names and addresses, an account with no verified
    // address, a pending address, and input that breaks the rules.
    for body in [
        json!({ "username": "nobody" }),
        json!({ "username": "asha" }),
        json!({ "username": "x".repeat(300) }),
        json!({ "email": "nobody@example.test" }),
        json!({ "email": "asha@example.test" }),
        json!({ "email": "not an address" }),
    ] {
        let reply = h.post(REQUEST, body.clone(), None).await;
        assert_eq!(reply.status, StatusCode::ACCEPTED, "{body}");
        assert_eq!(reply.body, Value::Null, "{body}");
        h.no_mail().await;
    }
    assert_eq!(h.count("email_tokens").await, 0);

    for body in [
        json!({ "username": "  rAVI " }),
        json!({ "email": " RAVI@example.test " }),
    ] {
        let reply = h.post(REQUEST, body.clone(), None).await;
        assert_eq!(reply.status, StatusCode::ACCEPTED, "{body}");
        assert_eq!(reply.body, Value::Null, "{body}");
        let mail = h.mail().await;
        assert_eq!(
            (mail.to.as_str(), mail.subject.as_str()),
            ("ravi@example.test", RESET)
        );
        assert!(
            mail.body.contains("/reset-password#token="),
            "{}",
            mail.body
        );
    }
    // A new request replaces the open token.
    assert_eq!(h.count("email_tokens").await, 1);
}

#[sqlx::test]
async fn a_reset_request_without_mail_gives_503_for_each_account(pool: PgPool) {
    add_user(&pool, "ravi", Some("ravi@example.test")).await;
    let off = state(&pool);
    for name in ["ravi", "nobody"] {
        let reply = post(&off, REQUEST, json!({ "username": name }), None).await;
        assert_error(&reply, StatusCode::SERVICE_UNAVAILABLE, "email_unavailable");
    }
}

#[sqlx::test]
async fn a_refused_reset_mail_keeps_the_link_that_the_user_has(pool: PgPool) {
    add_user(&pool, "ravi", Some("ravi@example.test")).await;
    let h = Harness::with_budgets(
        &pool,
        Budgets {
            per_user_hour: 1,
            ..wide()
        },
    );
    let token = h.reset_token("ravi").await;
    let reply = h.post(REQUEST, json!({ "username": "ravi" }), None).await;
    assert_eq!(reply.status, StatusCode::ACCEPTED);
    h.no_mail().await;
    assert_eq!(h.confirm(&token, NEW_PASSWORD).await.status, StatusCode::OK);
}

// Section 5.10: reset confirm.

#[sqlx::test]
async fn a_reset_sets_the_password_and_ends_all_sessions(pool: PgPool) {
    let user = add_user(&pool, "Ravi", Some("ravi@example.test")).await;
    let other = add_user(&pool, "asha", None).await;
    let h = Harness::new(&pool);
    let first = h.cookie("ravi").await;
    let second = h.cookie("ravi").await;
    let others = h.cookie("asha").await;
    let token = h.reset_token("ravi").await;

    let reply = h.confirm(&token, NEW_PASSWORD).await;

    assert_eq!(reply.status, StatusCode::OK, "{}", reply.body);
    assert_eq!(reply.headers[header::CACHE_CONTROL], "no-store");
    assert_eq!(
        reply.body,
        json!({
            "user_id": user.to_string(),
            "username": "Ravi",
            "roles": ["student"],
            "recovery_codes_left": 0,
            "deletion_notice": false,
        })
    );
    assert!(set_cookie(&reply, "__Host-ot_device").is_some());
    let new = session_cookie(&reply);
    for (cookie, status) in [
        (&first, StatusCode::UNAUTHORIZED),
        (&second, StatusCode::UNAUTHORIZED),
        (&new, StatusCode::OK),
        (&others, StatusCode::OK),
    ] {
        let app = othertongue_api::app(h.state.clone());
        let reply = send(app, request("GET", SESSION, None, Some(cookie))).await;
        assert_eq!(reply.status, status);
    }
    let (methods, devices): (Vec<String>, i64) = sqlx::query_as(
        "SELECT array_agg(auth_method),
                (SELECT count(*) FROM known_devices WHERE user_id = $1)
         FROM sessions WHERE user_id = $1",
    )
    .bind(user)
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!((methods, devices), (vec!["email_reset".to_owned()], 1));
    let others_left: i64 = sqlx::query_scalar("SELECT count(*) FROM sessions WHERE user_id = $1")
        .bind(other)
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(others_left, 1);

    let notice = h.mail().await;
    assert_eq!(
        (notice.to.as_str(), notice.subject.as_str()),
        ("ravi@example.test", RESET_NOTICE)
    );
    let app = othertongue_api::app(h.state.clone());
    let old = login(app.clone(), "ravi", PASSWORD, None).await;
    assert_error(&old, StatusCode::UNAUTHORIZED, "invalid_credentials");
    let fresh = login(app, "ravi", NEW_PASSWORD, None).await;
    assert_eq!(fresh.status, StatusCode::OK);
    assert!(h.events(user).await.contains(&"password_reset".to_owned()));

    // The token works once.
    assert_error(
        &h.confirm(&token, NEW_PASSWORD).await,
        StatusCode::BAD_REQUEST,
        "invalid_token",
    );
}

/// A person who had the old password cannot move the address after the reset.
#[sqlx::test]
async fn a_reset_ends_the_open_verify_link_and_the_pending_address(pool: PgPool) {
    let user = add_user(&pool, "ravi", Some("ravi@example.test")).await;
    let h = Harness::new(&pool);
    let cookie = h.cookie("ravi").await;
    let reply = h.set_email(&cookie, "other@example.test").await;
    assert_eq!(reply.status, StatusCode::ACCEPTED, "{}", reply.body);
    let verify = h.mail().await.token();
    let reset = h.reset_token("ravi").await;

    assert_eq!(h.confirm(&reset, NEW_PASSWORD).await.status, StatusCode::OK);

    assert_error(
        &h.verify(&verify).await,
        StatusCode::BAD_REQUEST,
        "invalid_token",
    );
    assert_eq!(
        h.addresses(user).await,
        (Some("ravi@example.test".to_owned()), None)
    );
    assert_eq!(h.count("email_tokens").await, 0);
}

#[sqlx::test]
async fn a_weak_password_or_a_full_queue_does_not_spend_the_token(pool: PgPool) {
    add_user(&pool, "ravi", Some("ravi@example.test")).await;
    let h = Harness::new(&pool);
    let token = h.reset_token("ravi").await;

    let reply = h.confirm(&token, "too short").await;
    assert_error(&reply, StatusCode::UNPROCESSABLE_ENTITY, "weak_password");

    let busy = h
        .state
        .clone()
        .with_hash_queue(HashQueue::new(0, Duration::from_millis(20)));
    let body = json!({ "token": token, "new_password": NEW_PASSWORD });
    let reply = post(&busy, CONFIRM, body, None).await;
    assert_error(&reply, StatusCode::SERVICE_UNAVAILABLE, "busy");

    assert_eq!(h.confirm(&token, NEW_PASSWORD).await.status, StatusCode::OK);
}

#[sqlx::test]
async fn a_wrong_expired_or_misused_reset_token_costs_no_hash(pool: PgPool) {
    add_user(&pool, "ravi", None).await;
    let h = Harness::new(&pool);
    let cookie = h.cookie("ravi").await;
    h.set_email(&cookie, "ravi@example.test").await;
    let verify = h.mail().await.token();
    // A request that reaches the hash gets `503 busy`.
    let no_hash = h
        .state
        .clone()
        .with_hash_queue(HashQueue::new(0, Duration::from_millis(20)));
    let confirm = async |token: &str| {
        let body = json!({ "token": token, "new_password": NEW_PASSWORD });
        post(&no_hash, CONFIRM, body, None).await
    };
    for token in ["", "short", &"A".repeat(43), &"A".repeat(129), &verify] {
        assert_error(
            &confirm(token).await,
            StatusCode::BAD_REQUEST,
            "invalid_token",
        );
    }

    assert_eq!(h.verify(&verify).await.status, StatusCode::NO_CONTENT);
    let token = h.reset_token("ravi").await;
    h.expire_tokens().await;
    assert_error(
        &confirm(&token).await,
        StatusCode::BAD_REQUEST,
        "invalid_token",
    );
}

/// `docs/specs/auth.md` section 11.
#[sqlx::test]
async fn a_reset_token_fails_after_an_address_change(pool: PgPool) {
    add_user(&pool, "ravi", Some("old@example.test")).await;
    let h = Harness::new(&pool);
    let token = h.reset_token("ravi").await;
    // The token stays in the table: only the address of the account changes.
    sqlx::query("UPDATE users SET email = 'new@example.test'")
        .execute(&pool)
        .await
        .unwrap();

    let reply = h.confirm(&token, NEW_PASSWORD).await;
    assert_error(&reply, StatusCode::BAD_REQUEST, "invalid_token");
    let app = othertongue_api::app(h.state.clone());
    assert_eq!(
        login(app, "ravi", PASSWORD, None).await.status,
        StatusCode::OK
    );
}

#[sqlx::test]
async fn of_two_confirms_with_one_token_only_one_succeeds(pool: PgPool) {
    add_user(&pool, "ravi", Some("ravi@example.test")).await;
    let h = Harness::new(&pool);
    let token = h.reset_token("ravi").await;

    let (a, b) = tokio::join!(
        h.confirm(&token, NEW_PASSWORD),
        h.confirm(&token, "another long password 9")
    );

    let mut statuses = [a.status, b.status];
    statuses.sort();
    assert_eq!(statuses, [StatusCode::OK, StatusCode::BAD_REQUEST]);
    assert_eq!(h.count("sessions").await, 1);
    assert_eq!(h.count("known_devices").await, 1);
}

// A password reset that runs while another request is in progress.

/// Wait until a statement of this database waits for a row lock.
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
async fn a_sign_in_with_the_old_password_during_a_reset_starts_no_session(pool: PgPool) {
    let user = add_user(&pool, "ravi", None).await;
    let h = Harness::new(&pool);
    // The change of the password holds the row lock.
    let mut tx = pool.begin().await.unwrap();
    sqlx::query("UPDATE users SET password_hash = 'changed' WHERE id = $1")
        .bind(user)
        .execute(&mut *tx)
        .await
        .unwrap();
    let app = othertongue_api::app(h.state.clone());
    let attempt = tokio::spawn(async move { login(app, "ravi", PASSWORD, None).await });
    wait_for_a_lock_wait(&pool).await;
    tx.commit().await.unwrap();

    let reply = attempt.await.unwrap();
    assert_error(&reply, StatusCode::UNAUTHORIZED, "invalid_credentials");
    assert_eq!(h.count("sessions").await, 0);
}

#[sqlx::test]
async fn an_address_change_during_a_reset_changes_nothing(pool: PgPool) {
    let user = add_user(&pool, "ravi", None).await;
    let h = Harness::new(&pool);
    let cookie = h.cookie("ravi").await;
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
    let state = h.state.clone();
    let attempt = tokio::spawn(async move {
        let body = json!({ "email": "evil@example.test", "current_password": PASSWORD });
        post(&state, EMAIL, body, Some(&cookie)).await
    });
    wait_for_a_lock_wait(&pool).await;
    tx.commit().await.unwrap();

    let reply = attempt.await.unwrap();
    assert_error(&reply, StatusCode::UNAUTHORIZED, "unauthenticated");
    assert_eq!(h.addresses(user).await, (None, None));
    assert_eq!(h.count("email_tokens").await, 0);
    h.no_mail().await;
}

// Section 5.6: recovery codes, their notices and the mailed links.

/// A new set of codes for the account of `cookie`.
async fn new_codes(h: &Harness, cookie: &str) -> Vec<String> {
    let body = json!({ "current_password": PASSWORD });
    let reply = h.post(CODES, body, Some(cookie)).await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.body);
    reply.body["recovery_codes"]
        .as_array()
        .unwrap()
        .iter()
        .map(|code| code.as_str().unwrap().to_owned())
        .collect()
}

#[sqlx::test]
async fn a_recovery_ends_the_mailed_links_and_sends_the_notices(pool: PgPool) {
    let user = add_user(&pool, "ravi", Some("ravi@example.test")).await;
    let h = Harness::new(&pool);
    let cookie = h.cookie("ravi").await;

    let codes = new_codes(&h, &cookie).await;
    let notice = h.mail().await;
    assert_eq!(notice.to, "ravi@example.test");
    assert_eq!(notice.subject, NEW_CODES_NOTICE);
    for code in &codes {
        assert!(
            !notice.body.contains(code.as_str()),
            "a code is in the mail"
        );
    }

    // A person with the old password asked to move the address.
    let reply = h.set_email(&cookie, "evil@example.test").await;
    assert_eq!(reply.status, StatusCode::ACCEPTED, "{}", reply.body);
    let verify = h.mail().await.token();
    let reset = h.reset_token("ravi").await;

    let body = json!({ "username": "ravi", "code": codes[0], "new_password": NEW_PASSWORD });
    let reply = h.post(RECOVER, body, None).await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.body);
    assert_eq!(reply.body["deletion_notice"], false);
    let notice = h.mail().await;
    assert_eq!(notice.to, "ravi@example.test");
    assert_eq!(notice.subject, CODE_USED_NOTICE);

    assert_eq!(h.count("email_tokens").await, 0);
    assert_eq!(
        h.addresses(user).await,
        (Some("ravi@example.test".into()), None)
    );
    assert_error(
        &h.verify(&verify).await,
        StatusCode::BAD_REQUEST,
        "invalid_token",
    );
    assert_error(
        &h.confirm(&reset, "another long password 9").await,
        StatusCode::BAD_REQUEST,
        "invalid_token",
    );
}

#[sqlx::test]
async fn an_account_without_a_verified_address_gets_no_notice(pool: PgPool) {
    add_user(&pool, "ravi", None).await;
    let h = Harness::new(&pool);
    let cookie = h.cookie("ravi").await;
    let reply = h.set_email(&cookie, "ravi@example.test").await;
    assert_eq!(reply.status, StatusCode::ACCEPTED, "{}", reply.body);
    assert_eq!(h.mail().await.subject, VERIFICATION);

    let codes = new_codes(&h, &cookie).await;
    let body = json!({ "username": "ravi", "code": codes[0], "new_password": NEW_PASSWORD });
    let reply = h.post(RECOVER, body, None).await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.body);
    assert_eq!(reply.body["deletion_notice"], true);
    h.no_mail().await;
}
