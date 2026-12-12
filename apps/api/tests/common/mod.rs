//! Helpers that more than one test file uses.

pub mod mailpit;

use std::io::Write;
use std::sync::{Arc, Mutex};

use axum::Router;
use axum::body::Body;
use axum::http::{Request, StatusCode, header};
use http_body_util::BodyExt;
use lettre::Message;
use othertongue_api::config::{MailConfig, SmtpTls};
use othertongue_api::mail::{Budgets, Mailer, RetryPolicy, SendFuture, Transport};
use othertongue_api::state::AppState;
use serde_json::Value;
use sqlx::PgPool;
use tower::ServiceExt;
use tracing_subscriber::fmt::MakeWriter;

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
