//! The rate limits on the routes, against a real database
//! (`docs/specs/auth.md` sections 6.1, 6.2 and 11). The values of each limit
//! are tested with a test clock in `src/auth/rate_limits/tests.rs`.

#![allow(clippy::unwrap_used, clippy::expect_used)]

mod common;

use std::net::{IpAddr, SocketAddr};
use std::sync::Arc;
use std::time::Duration;

use axum::Router;
use axum::body::Body;
use axum::extract::ConnectInfo;
use axum::http::{HeaderValue, Request, StatusCode, header};
use common::{Reply, request, send, session_cookie, set_cookie, state};
use lettre::Message;
use othertongue_api::auth::invite::{self, ValidDays};
use othertongue_api::auth::password::{HashQueue, NewPassword};
use othertongue_api::auth::rate_limits::{Clock, Rate, RateLimits};
use othertongue_api::auth::role;
use othertongue_api::auth::username::Username;
use othertongue_api::auth::users;
use othertongue_api::config::{MailConfig, SmtpTls};
use othertongue_api::mail::{Budgets, Mailer, RetryPolicy, SendFuture, Transport};
use othertongue_api::state::AppState;
use serde_json::{Value, json};
use sqlx::PgPool;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use uuid::Uuid;

const PASSWORD: &str = "correct horse battery";
const SIGNUP: &str = "/api/v1/auth/signup";
const LOGIN: &str = "/api/v1/auth/login";
const EMAIL: &str = "/api/v1/auth/email";
const VERIFY: &str = "/api/v1/auth/email/verify";
const REQUEST: &str = "/api/v1/auth/reset/request";
const CONFIRM: &str = "/api/v1/auth/reset/confirm";
/// The address of the proxy in the tests that have one.
const PROXY: &str = "10.0.0.2";

/// A transport that drops each message.
struct NoTransport;

impl Transport for NoTransport {
    fn send<'a>(&'a self, _message: &'a Message) -> SendFuture<'a> {
        Box::pin(async { Ok(()) })
    }
}

fn mail() -> Mailer {
    let config = MailConfig {
        host: "smtp.example.test".into(),
        port: 25,
        tls: SmtpTls::None,
        credentials: None,
        from: "Other Tongue <noreply@mail.example.test>".parse().unwrap(),
        reply_to: None,
        public_origin: common::ORIGIN.into(),
    };
    Mailer::with_transport(
        Arc::new(NoTransport),
        &config,
        Budgets::default(),
        RetryPolicy::default(),
    )
}

/// One server process with the limits `limits` on a test clock.
struct Server {
    app: Router,
    clock: Clock,
    queue: HashQueue,
}

impl Server {
    fn new(pool: &PgPool) -> Self {
        Self::with(state(pool), RateLimits::alpha1())
    }

    fn with(state: AppState, limits: RateLimits) -> Self {
        let clock = Clock::manual();
        let queue = HashQueue::default();
        let state = state
            .with_rate_limits(limits, clock.clone())
            .with_hash_queue(queue.clone());
        Self {
            app: othertongue_api::app(state),
            clock,
            queue,
        }
    }

    /// Send `request` as the client at `ip`, with no proxy between.
    async fn send_as(&self, ip: &str, mut request: Request<Body>) -> Reply {
        let peer = SocketAddr::new(ip.parse::<IpAddr>().unwrap(), 40_000);
        request.extensions_mut().insert(ConnectInfo(peer));
        send(self.app.clone(), request).await
    }

    async fn post(&self, ip: &str, uri: &str, body: &Value) -> Reply {
        self.send_as(ip, request("POST", uri, Some(body), None))
            .await
    }

    async fn login(&self, ip: &str, name: &str, password: &str, cookie: Option<&str>) -> Reply {
        let body = json!({ "username": name, "password": password });
        self.send_as(ip, request("POST", LOGIN, Some(&body), cookie))
            .await
    }

    fn advance(&self, seconds: u64) {
        self.clock.advance(Duration::from_secs(seconds));
    }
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

fn assert_limited(reply: &Reply, retry_after: u64) {
    assert_eq!(
        reply.status,
        StatusCode::TOO_MANY_REQUESTS,
        "{}",
        reply.body
    );
    assert_eq!(reply.body, json!({ "error": "rate_limited" }));
    assert_eq!(
        reply.headers[header::RETRY_AFTER],
        retry_after.to_string().as_str()
    );
    assert_eq!(reply.headers[header::CACHE_CONTROL], "no-store");
    assert!(reply.headers.get(header::SET_COOKIE).is_none());
}

async fn rows(pool: &PgPool, table: &str) -> i64 {
    sqlx::query_scalar(sqlx::AssertSqlSafe(format!("SELECT count(*) FROM {table}")))
        .fetch_one(pool)
        .await
        .unwrap()
}

/// Section 6.2, row "Per IP": the 11th request in a minute to each route.
#[sqlx::test]
async fn each_route_takes_10_requests_a_minute_from_one_client(pool: PgPool) {
    let server = Server::with(state(&pool).with_mail(mail()), RateLimits::alpha1());
    // Bodies that each route refuses cheaply, after the limit.
    let cases = [
        (
            SIGNUP,
            json!({ "invite_code": "x", "username": "a", "password": "p" }),
            StatusCode::UNPROCESSABLE_ENTITY,
        ),
        (VERIFY, json!({ "token": "x" }), StatusCode::BAD_REQUEST),
        (
            CONFIRM,
            json!({ "token": "x", "new_password": "short" }),
            StatusCode::UNPROCESSABLE_ENTITY,
        ),
    ];
    for (uri, body, status) in cases {
        for n in 0..10 {
            let reply = server.post("192.0.2.1", uri, &body).await;
            assert_eq!(reply.status, status, "{uri} {n}: {}", reply.body);
        }
        assert_limited(&server.post("192.0.2.1", uri, &body).await, 60);
        // Another client is not refused.
        let other = server.post("192.0.2.2", uri, &body).await;
        assert_eq!(other.status, status, "{uri}");
        server.advance(60);
        let after = server.post("192.0.2.1", uri, &body).await;
        assert_eq!(after.status, status, "{uri}");
    }

    // Sign-in and the reset request, each with a new name every time.
    for n in 0..10 {
        let reply = server
            .login("192.0.2.1", &format!("nobody{n}"), "wrong", None)
            .await;
        assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
        let reply = server
            .post(
                "192.0.2.1",
                REQUEST,
                &json!({ "username": format!("nobody{n}") }),
            )
            .await;
        assert_eq!(reply.status, StatusCode::ACCEPTED);
    }
    let before = server.queue.verifications();
    assert_limited(
        &server.login("192.0.2.1", "nobody", "wrong", None).await,
        60,
    );
    assert_eq!(
        server.queue.verifications(),
        before,
        "a refusal costs no hash"
    );
    let reply = server
        .post("192.0.2.1", REQUEST, &json!({ "username": "nobody" }))
        .await;
    assert_limited(&reply, 60);
    server.advance(60);
    let reply = server.login("192.0.2.1", "nobody", "wrong", None).await;
    assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
}

#[sqlx::test]
async fn an_x_forwarded_for_from_an_untrusted_address_is_ignored(pool: PgPool) {
    let proxy: IpAddr = PROXY.parse().unwrap();
    let server = Server::with(
        state(&pool).with_trusted_proxy(Some(proxy)),
        RateLimits::alpha1(),
    );
    let verify = |forwarded: String| {
        let body = json!({ "token": "x" });
        let mut request = request("POST", VERIFY, Some(&body), None);
        request.headers_mut().insert(
            "x-forwarded-for",
            HeaderValue::from_str(&forwarded).unwrap(),
        );
        request
    };
    // A client that names a new address each time is still one client.
    for n in 0..10 {
        let reply = server
            .send_as("198.51.100.7", verify(format!("192.0.2.{n}")))
            .await;
        assert_eq!(reply.status, StatusCode::BAD_REQUEST);
    }
    let reply = server
        .send_as("198.51.100.7", verify("192.0.2.99".into()))
        .await;
    assert_limited(&reply, 60);

    // Behind the proxy, the rightmost value is the client. A value that the
    // client put before it changes nothing.
    for n in 0..10 {
        let reply = server
            .send_as(PROXY, verify(format!("203.0.113.{n}, 192.0.2.1")))
            .await;
        assert_eq!(reply.status, StatusCode::BAD_REQUEST, "{n}");
    }
    let reply = server
        .send_as(PROXY, verify("203.0.113.99, 192.0.2.1".into()))
        .await;
    assert_limited(&reply, 60);
    let reply = server.send_as(PROXY, verify("192.0.2.2".into())).await;
    assert_eq!(reply.status, StatusCode::BAD_REQUEST);
}

/// The status of a `POST` of `{"token":"x"}` to the verify route over TCP,
/// with `forwarded` as `X-Forwarded-For`.
async fn over_tcp(address: SocketAddr, forwarded: &str) -> u16 {
    let body = r#"{"token":"x"}"#;
    let text = format!(
        "POST {VERIFY} HTTP/1.1\r\nHost: {address}\r\nConnection: close\r\n\
         OT-App-Build: {}\r\nOrigin: {}\r\nX-Forwarded-For: {forwarded}\r\n\
         Content-Type: application/json\r\nContent-Length: {}\r\n\r\n{body}",
        common::BUILD,
        common::ORIGIN,
        body.len(),
    );
    let mut stream = tokio::net::TcpStream::connect(address).await.unwrap();
    stream.write_all(text.as_bytes()).await.unwrap();
    let mut answer = String::new();
    stream.read_to_string(&mut answer).await.unwrap();
    answer.split(' ').nth(1).unwrap().parse().unwrap()
}

/// Section 6.1, rule 3: the server that `main` runs gives each request the
/// address of its TCP peer.
#[sqlx::test]
async fn the_server_reads_the_peer_address_of_the_connection(pool: PgPool) {
    let mut limits = RateLimits::alpha1();
    limits.per_ip.max = 1;
    for (trusted, second_status) in [(None, 429), (Some("127.0.0.1"), 400)] {
        let state = state(&pool)
            .with_rate_limits(limits, Clock::manual())
            .with_trusted_proxy(trusted.map(|ip| ip.parse().unwrap()));
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        let (stop, stopped) = tokio::sync::oneshot::channel::<()>();
        let server = tokio::spawn(othertongue_api::serve(listener, state, async {
            let _ = stopped.await;
        }));

        assert_eq!(over_tcp(address, "192.0.2.1").await, 400, "{trusted:?}");
        assert_eq!(
            over_tcp(address, "192.0.2.2").await,
            second_status,
            "{trusted:?}"
        );

        stop.send(()).unwrap();
        server.await.unwrap().unwrap();
    }
}

#[sqlx::test]
async fn the_sign_in_delay_refuses_a_right_password_too_and_a_success_clears_it(pool: PgPool) {
    add_user(&pool, "ravi").await;
    let server = Server::new(&pool);
    for _ in 0..5 {
        let reply = server.login("192.0.2.1", "ravi", "wrong", None).await;
        assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
    }
    let before = server.queue.verifications();
    // Another form of the same name is the same key.
    let reply = server.login("192.0.2.1", " RAVI ", PASSWORD, None).await;
    assert_limited(&reply, 1);
    assert_eq!(
        server.queue.verifications(),
        before,
        "a refusal costs no hash"
    );
    assert_eq!(rows(&pool, "sessions").await, 0);

    server.advance(1);
    let reply = server.login("192.0.2.1", "ravi", PASSWORD, None).await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.body);
    for _ in 0..3 {
        let reply = server.login("192.0.2.1", "ravi", "wrong", None).await;
        assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
    }
}

/// A full queue says nothing about the password, so it counts no failure.
#[sqlx::test]
async fn a_busy_hash_queue_counts_no_failure(pool: PgPool) {
    add_user(&pool, "ravi").await;
    let full = HashQueue::new(0, Duration::from_millis(5));
    let app = othertongue_api::app(state(&pool).with_hash_queue(full));
    for _ in 0..8 {
        let reply = common::login(app.clone(), "ravi", "wrong", None).await;
        assert_eq!(reply.status, StatusCode::SERVICE_UNAVAILABLE);
    }
}

/// The `name=value` pair of the known-device cookie that `reply` sets.
fn device_cookie(reply: &Reply) -> String {
    set_cookie(reply, "__Host-ot_device").unwrap().0
}

/// Section 6.2, row "Cap per identifier", with a small cap, and the case of
/// section 11: the device cookie of another user does not pass.
#[sqlx::test]
async fn at_the_cap_only_a_known_device_of_that_account_passes(pool: PgPool) {
    add_user(&pool, "ravi").await;
    add_user(&pool, "asha").await;
    let mut limits = RateLimits::alpha1();
    limits.account_cap = Rate {
        max: 3,
        window: Duration::from_secs(3600),
    };
    let server = Server::with(state(&pool), limits);
    let ravi = server.login("192.0.2.1", "ravi", PASSWORD, None).await;
    let asha = server.login("192.0.2.1", "asha", PASSWORD, None).await;
    let (ravi, asha) = (device_cookie(&ravi), device_cookie(&asha));

    // Failures with the known device do not count toward the cap.
    for _ in 0..3 {
        let reply = server
            .login("192.0.2.2", "ravi", "wrong", Some(&ravi))
            .await;
        assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
    }
    for n in 0..3 {
        let reply = server
            .login(&format!("198.51.100.{n}"), "ravi", "wrong", None)
            .await;
        assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
    }

    let before = server.queue.verifications();
    let made_up = format!("__Host-ot_device={}", "A".repeat(43));
    for cookie in [None, Some(asha.as_str()), Some(made_up.as_str())] {
        let reply = server.login("203.0.113.1", "ravi", PASSWORD, cookie).await;
        assert_limited(&reply, 3600);
    }
    assert_eq!(
        server.queue.verifications(),
        before,
        "a refusal costs no hash"
    );

    // A device that was idle for 30 days is not known.
    sqlx::query("UPDATE known_devices SET last_sign_in_at = now() - interval '30 days'")
        .execute(&pool)
        .await
        .unwrap();
    let reply = server
        .login("203.0.113.1", "ravi", PASSWORD, Some(&ravi))
        .await;
    assert_limited(&reply, 3600);
    sqlx::query("UPDATE known_devices SET last_sign_in_at = now()")
        .execute(&pool)
        .await
        .unwrap();

    let reply = server
        .login("203.0.113.1", "ravi", PASSWORD, Some(&ravi))
        .await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.body);
    server.advance(3600);
    let reply = server.login("203.0.113.1", "ravi", PASSWORD, None).await;
    assert_eq!(reply.status, StatusCode::OK);
}

async fn sign_up(server: &Server, pool: &PgPool, ip: &str, name: &str) -> Reply {
    let code = invite::create(pool, ValidDays::default())
        .await
        .unwrap()
        .code
        .shown();
    let body = json!({ "invite_code": code, "username": name, "password": PASSWORD });
    server.post(ip, SIGNUP, &body).await
}

/// Section 6.2, rows "Sign-up per IP" and "Sign-up, global".
#[sqlx::test]
async fn sign_up_limits_count_the_accounts_made(pool: PgPool) {
    add_user(&pool, "taken").await;
    let mut limits = RateLimits::alpha1();
    limits.sign_up_global.max = 6;
    let server = Server::with(state(&pool), limits);
    // Attempts that make no account do not count.
    for _ in 0..3 {
        let reply = sign_up(&server, &pool, "192.0.2.1", "taken").await;
        assert_eq!(reply.status, StatusCode::CONFLICT);
    }
    for n in 0..5 {
        let reply = sign_up(&server, &pool, "192.0.2.1", &format!("user{n}")).await;
        assert_eq!(reply.status, StatusCode::CREATED, "{}", reply.body);
    }
    let reply = sign_up(&server, &pool, "192.0.2.1", "user5").await;
    assert_limited(&reply, 86_400);

    let reply = sign_up(&server, &pool, "192.0.2.2", "user6").await;
    assert_eq!(reply.status, StatusCode::CREATED);
    let users = rows(&pool, "users").await;
    let reply = sign_up(&server, &pool, "192.0.2.3", "user7").await;
    assert_limited(&reply, 3600);
    assert_eq!(rows(&pool, "users").await, users);

    server.advance(3600);
    let reply = sign_up(&server, &pool, "192.0.2.3", "user7").await;
    assert_eq!(reply.status, StatusCode::CREATED);
    server.advance(86_400);
    let reply = sign_up(&server, &pool, "192.0.2.1", "user8").await;
    assert_eq!(reply.status, StatusCode::CREATED);
}

/// Section 6.2, row "Reset request".
#[sqlx::test]
async fn a_name_or_address_gets_3_reset_requests_an_hour(pool: PgPool) {
    add_user(&pool, "ravi").await;
    let server = Server::with(state(&pool).with_mail(mail()), RateLimits::alpha1());
    // Each request comes from another client: the key is the name or address.
    let mut n = 0;
    let mut ask = async |body: Value| {
        n += 1;
        server.post(&format!("192.0.2.{n}"), REQUEST, &body).await
    };
    // A known name, an unknown one, an address and a malformed address.
    let cases = [
        [
            json!({ "username": "ravi" }),
            json!({ "username": " RAVI " }),
        ],
        [
            json!({ "username": "nobody" }),
            json!({ "username": "Nobody" }),
        ],
        [
            json!({ "email": "ravi@example.test" }),
            json!({ "email": " Ravi@Example.TEST " }),
        ],
        [
            json!({ "email": "not an address" }),
            json!({ "email": "Not An Address " }),
        ],
    ];
    for [first, other_form] in cases {
        for body in [&first, &other_form, &first] {
            let reply = ask(body.clone()).await;
            assert_eq!(reply.status, StatusCode::ACCEPTED, "{body}");
        }
        assert_limited(&ask(other_form).await, 3600);
    }
    server.advance(3600);
    let reply = ask(json!({ "username": "ravi" })).await;
    assert_eq!(reply.status, StatusCode::ACCEPTED);
}

/// Section 6.2, row "Step-up failures", and the order of section 6.4.
#[sqlx::test]
async fn wrong_current_passwords_delay_the_user_on_a_step_up_route(pool: PgPool) {
    add_user(&pool, "ravi").await;
    let server = Server::with(state(&pool).with_mail(mail()), RateLimits::alpha1());
    let cookie = session_cookie(&server.login("192.0.2.1", "ravi", PASSWORD, None).await);
    let change = async |ip: &str, password: &str| {
        let body = json!({ "email": "ravi@example.test", "current_password": password });
        server
            .send_as(ip, request("POST", EMAIL, Some(&body), Some(&cookie)))
            .await
    };
    for _ in 0..5 {
        let reply = change("192.0.2.1", "wrong").await;
        assert_eq!(reply.status, StatusCode::FORBIDDEN, "{}", reply.body);
    }
    let before = server.queue.verifications();
    // The delay is of the user, so another client is refused too.
    assert_limited(&change("192.0.2.2", PASSWORD).await, 1);
    assert_eq!(
        server.queue.verifications(),
        before,
        "a refusal costs no hash"
    );
    server.advance(1);
    let reply = change("192.0.2.1", PASSWORD).await;
    assert_eq!(reply.status, StatusCode::ACCEPTED, "{}", reply.body);

    // The limit of the client comes before the password too: 7 requests above,
    // of which this client sent 6.
    for _ in 0..4 {
        assert_eq!(
            change("192.0.2.1", PASSWORD).await.status,
            StatusCode::ACCEPTED
        );
    }
    assert_limited(&change("192.0.2.1", PASSWORD).await, 59);
    // With no session the answer is `401`, and nothing is counted.
    let body = json!({ "email": "ravi@example.test", "current_password": PASSWORD });
    let reply = server.post("192.0.2.1", EMAIL, &body).await;
    assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
}
