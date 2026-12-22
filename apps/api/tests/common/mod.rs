//! Helpers that more than one test file uses.

pub mod github;
pub mod mailpit;
pub mod review;

use std::io::Write;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use axum::Router;
use axum::body::Body;
use axum::http::{Request, StatusCode, header};
use http_body_util::BodyExt;
use lettre::Message;
use othertongue_api::auth::password::{HashQueue, NewPassword};
use othertongue_api::auth::role;
use othertongue_api::auth::username::Username;
use othertongue_api::auth::users;
use othertongue_api::config::{MailConfig, SmtpTls};
use othertongue_api::mail::{Budgets, Mailer, RetryPolicy, SendFuture, Transport};
use othertongue_api::state::AppState;
use serde_json::Value;
use sqlx::PgPool;
use tower::ServiceExt;
use tracing_subscriber::fmt::MakeWriter;
use uuid::Uuid;

/// Every `/api/v1/` request needs the `OT-App-Build` header (ADR-0015
/// section 4).
#[allow(dead_code)]
pub const BUILD: &str = "5000";

/// The origin of the app in tests. A state-changing request needs it in the
/// `Origin` header, and the state of the app must have it.
#[allow(dead_code)]
pub const ORIGIN: &str = "https://app.example.test";

/// The state that the server has for `pool`, with the public origin that the
/// requests of these helpers name.
#[allow(dead_code)]
pub fn state(pool: &PgPool) -> AppState {
    AppState::new(pool.clone()).with_public_origin(ORIGIN)
}

/// The password of the accounts that [`add_user`] makes.
#[allow(dead_code)]
pub const PASSWORD: &str = "correct horse battery";

/// An account that exists with [`PASSWORD`] and the sign-up role, made without
/// the sign-up route. It has no recovery codes.
#[allow(dead_code)]
pub async fn add_user(pool: &PgPool, name: &str) -> Uuid {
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

/// A file with the URL of the database of `pool`, like the secret file of the
/// container. The test removes it.
#[allow(dead_code)]
pub fn url_file(pool: &PgPool) -> PathBuf {
    let database = pool.connect_options().get_database().unwrap().to_string();
    let mut url = url::Url::parse(&std::env::var("DATABASE_URL").unwrap()).unwrap();
    url.set_path(&database);
    // The name of the test database is unique, so tests do not share a file.
    let path = std::env::temp_dir().join(format!("othertongue-{database}.url"));
    std::fs::write(&path, url.as_str()).unwrap();
    path
}

/// A transport that drops each message.
struct NoTransport;

impl Transport for NoTransport {
    fn send<'a>(&'a self, _message: &'a Message) -> SendFuture<'a> {
        Box::pin(async { Ok(()) })
    }
}

/// A mailer that is on and sends nothing.
#[allow(dead_code)]
pub fn mail() -> Mailer {
    let config = MailConfig {
        host: "smtp.example.test".into(),
        port: 25,
        tls: SmtpTls::None,
        credentials: None,
        from: "Other Tongue <noreply@mail.example.test>".parse().unwrap(),
        reply_to: None,
        public_origin: ORIGIN.into(),
    };
    Mailer::with_transport(
        Arc::new(NoTransport),
        &config,
        Budgets::default(),
        RetryPolicy::default(),
    )
}

/// A response, read in full.
#[allow(dead_code)]
pub struct Reply {
    pub status: StatusCode,
    pub headers: header::HeaderMap,
    pub body: Value,
}

/// Send one request to the app and read the answer. `Null` is the body when
/// it is not JSON.
#[allow(dead_code)]
pub async fn send(app: Router, request: Request<Body>) -> Reply {
    let response = app.oneshot(request).await.unwrap();
    let (parts, body) = response.into_parts();
    let bytes = body.collect().await.unwrap().to_bytes();
    Reply {
        status: parts.status,
        headers: parts.headers,
        body: serde_json::from_slice(&bytes).unwrap_or(Value::Null),
    }
}

/// A `POST /api/v1/auth/signup` request with a JSON body.
#[allow(dead_code)]
pub fn json_request(body: &Value) -> Request<Body> {
    Request::builder()
        .method("POST")
        .uri("/api/v1/auth/signup")
        .header("OT-App-Build", BUILD)
        .header(header::ORIGIN, ORIGIN)
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(body.to_string()))
        .unwrap()
}

/// A request to an `/api/v1/` route. `cookie` is the value of the `Cookie`
/// header. A body is sent as JSON. The request has the `Origin` of the app.
#[allow(dead_code)]
pub fn request(
    method: &str,
    uri: &str,
    body: Option<&Value>,
    cookie: Option<&str>,
) -> Request<Body> {
    let mut builder = Request::builder()
        .method(method)
        .uri(uri)
        .header("OT-App-Build", BUILD)
        .header(header::ORIGIN, ORIGIN);
    if let Some(cookie) = cookie {
        builder = builder.header(header::COOKIE, cookie);
    }
    match body {
        Some(body) => builder
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(body.to_string())),
        None => builder.body(Body::empty()),
    }
    .unwrap()
}

/// The `name=value` pair of the `Set-Cookie` header for `name`, and the whole
/// header text.
#[allow(dead_code)]
pub fn set_cookie(reply: &Reply, name: &str) -> Option<(String, String)> {
    reply
        .headers
        .get_all(header::SET_COOKIE)
        .iter()
        .filter_map(|value| value.to_str().ok())
        .find(|text| text.starts_with(&format!("{name}=")))
        .map(|text| {
            let pair = text.split(';').next().unwrap_or_default().to_owned();
            (pair, text.to_owned())
        })
}

/// `POST /api/v1/auth/login`, with `cookie` as the `Cookie` header.
#[allow(dead_code)]
pub async fn login(app: Router, name: &str, password: &str, cookie: Option<&str>) -> Reply {
    let body = serde_json::json!({ "username": name, "password": password });
    send(
        app,
        request("POST", "/api/v1/auth/login", Some(&body), cookie),
    )
    .await
}

/// The `name=value` pair of the session cookie that `reply` sets.
#[allow(dead_code)]
pub fn session_cookie(reply: &Reply) -> String {
    set_cookie(reply, "__Host-ot_session").unwrap().0
}

/// The error code of an answer.
#[allow(dead_code)]
pub fn error(reply: &Reply) -> &str {
    reply.body["error"].as_str().unwrap_or("<no error>")
}

/// Assert the status and the error code of an answer.
#[allow(dead_code)]
pub fn assert_error(reply: &Reply, status: StatusCode, code: &str) {
    assert_eq!(
        (reply.status, error(reply)),
        (status, code),
        "{}",
        reply.body
    );
}

/// The recovery codes of an answer.
#[allow(dead_code)]
pub fn codes_of(body: &Value) -> Vec<String> {
    body["recovery_codes"]
        .as_array()
        .unwrap()
        .iter()
        .map(|code| code.as_str().unwrap().to_owned())
        .collect()
}

/// Wait until a statement of this database waits for a row lock.
#[allow(dead_code)]
pub async fn wait_for_a_lock_wait(pool: &PgPool) {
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

/// A writer that keeps what the log layer prints.
#[allow(dead_code)]
#[derive(Clone, Default)]
pub struct Capture(Arc<Mutex<Vec<u8>>>);

#[allow(dead_code)]
impl Capture {
    /// The text logged since the last call.
    pub fn take(&self) -> String {
        String::from_utf8(std::mem::take(&mut *self.0.lock().unwrap())).unwrap()
    }
}

impl Write for Capture {
    fn write(&mut self, buf: &[u8]) -> std::io::Result<usize> {
        self.0.lock().unwrap().extend_from_slice(buf);
        Ok(buf.len())
    }
    fn flush(&mut self) -> std::io::Result<()> {
        Ok(())
    }
}

impl<'a> MakeWriter<'a> for Capture {
    type Writer = Capture;
    fn make_writer(&'a self) -> Capture {
        self.clone()
    }
}
