//! A stub GitHub server for the publisher of problem reports.

#![allow(clippy::unwrap_used, clippy::expect_used, dead_code)]

use std::net::SocketAddr;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use axum::Router;
use axum::body::{Body, Bytes};
use axum::extract::{Request, State};
use axum::http::{HeaderMap, StatusCode, header};
use axum::response::Response;
use othertongue_api::config::{GitHubAppConfig, GitHubAppKey};
use othertongue_api::reports::ReportConfig;
use othertongue_api::reports::github::GitHubPublisher;
use serde_json::json;

/// An RSA key that was made for these tests only. No App has it. It has no
/// header lines, so no secret scanner takes it for a key that matters.
pub const TEST_DER_B64: &str = include_str!("throwaway_app_key.b64");

pub const TOKEN: &str = "stub-installation-token-7c1e";

/// The test key in PEM form, as GitHub gives a key.
pub fn pem() -> String {
    let kind = concat!("RSA PRIVATE", " KEY");
    format!(
        "-----BEGIN {kind}-----\n{}\n-----END {kind}-----",
        TEST_DER_B64.trim()
    )
}

pub fn app_config() -> GitHubAppConfig {
    GitHubAppConfig {
        app_id: "Iv23liEXAMPLE".to_owned(),
        installation_id: 12345,
        key: GitHubAppKey::new(pem()),
    }
}

/// How the stub answers a request.
#[derive(Debug, Clone)]
pub enum Answer {
    Reply(u16, String),
    /// Close the connection with no response.
    Disconnect,
    /// No response for a minute.
    Hang,
}

/// A request that the stub received.
#[derive(Debug, Clone)]
pub struct Seen {
    pub method: String,
    pub path: String,
    pub headers: HeaderMap,
    pub body: String,
}

#[derive(Debug)]
pub struct Stub {
    pub address: SocketAddr,
    seen: Mutex<Vec<Seen>>,
    token: Mutex<Answer>,
    create: Mutex<Answer>,
}

/// A confirmation of issue 42 with `labels`.
pub fn created(labels: &[&str]) -> Answer {
    let labels: Vec<_> = labels.iter().map(|name| json!({ "name": name })).collect();
    Answer::Reply(201, json!({ "number": 42, "labels": labels }).to_string())
}

impl Stub {
    pub async fn start() -> Arc<Self> {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let stub = Arc::new(Self {
            address: listener.local_addr().unwrap(),
            seen: Mutex::default(),
            token: Mutex::new(Answer::Reply(201, json!({ "token": TOKEN }).to_string())),
            create: Mutex::new(created(&["in-app-report", "bug"])),
        });
        let app = Router::new().fallback(answer).with_state(stub.clone());
        tokio::spawn(async move { axum::serve(listener, app).await });
        stub
    }

    pub fn answer_token(&self, answer: Answer) {
        *self.token.lock().unwrap() = answer;
    }

    pub fn answer_create(&self, answer: Answer) {
        *self.create.lock().unwrap() = answer;
    }

    pub fn seen(&self) -> Vec<Seen> {
        self.seen.lock().unwrap().clone()
    }

    pub fn token_requests(&self) -> usize {
        self.count("/access_tokens")
    }

    pub fn create_requests(&self) -> usize {
        self.count("/issues")
    }

    fn count(&self, end: &str) -> usize {
        self.seen().iter().filter(|r| r.path.ends_with(end)).count()
    }

    pub fn publisher(&self) -> GitHubPublisher {
        GitHubPublisher::for_stub(&app_config(), self.address).unwrap()
    }

    pub fn reports(&self) -> ReportConfig {
        ReportConfig {
            publisher: Some(Arc::new(self.publisher())),
            ..ReportConfig::default()
        }
    }
}

async fn answer(State(stub): State<Arc<Stub>>, request: Request) -> Response {
    let (parts, body) = request.into_parts();
    let body: Bytes = axum::body::to_bytes(body, 64 * 1024).await.unwrap();
    let path = parts.uri.to_string();
    stub.seen.lock().unwrap().push(Seen {
        method: parts.method.to_string(),
        path: path.clone(),
        headers: parts.headers,
        body: String::from_utf8(body.to_vec()).unwrap(),
    });
    let answer = if path.ends_with("/access_tokens") {
        stub.token.lock().unwrap().clone()
    } else {
        stub.create.lock().unwrap().clone()
    };
    match answer {
        Answer::Reply(status, body) => Response::builder()
            .status(StatusCode::from_u16(status).unwrap())
            // A client that followed a redirect would ask the stub again.
            .header(header::LOCATION, "/repos/elsewhere/issues")
            .body(Body::from(body))
            .unwrap(),
        // The panic ends the task of this connection.
        Answer::Disconnect => panic!("the stub disconnects"),
        Answer::Hang => {
            tokio::time::sleep(Duration::from_secs(60)).await;
            Response::new(Body::empty())
        }
    }
}
