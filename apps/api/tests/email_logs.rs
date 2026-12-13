//! The email and reset routes log no address, no token, no username and no
//! password (`docs/specs/auth.md` section 2, rule 8).
//!
//! This test is alone in its file (its own process), so no other test can
//! change which log events the subscriber sees.

#![allow(clippy::unwrap_used, clippy::expect_used)]

mod common;

use std::sync::{Arc, Mutex};

use axum::http::StatusCode;
use common::{Capture, request, send, session_cookie, state};
use lettre::Message;
use othertongue_api::auth::invite::{self, ValidDays};
use othertongue_api::config::{MailConfig, SmtpTls};
use othertongue_api::mail::{Budgets, Mailer, RetryPolicy, SendFuture, Transport};
use othertongue_api::state::AppState;
use serde_json::{Value, json};
use sqlx::PgPool;

const PASSWORD: &str = "marker-password-9f3a7c";
const NEW_PASSWORD: &str = "marker-password-new-5b2e";
const USERNAME: &str = "marker-user-4d1e";
const EMAIL: &str = "marker-email-77aa@example.test";

/// A transport that keeps the token of each link.
#[derive(Clone, Default)]
struct Tokens(Arc<Mutex<Vec<String>>>);

impl Transport for Tokens {
    fn send<'a>(&'a self, message: &'a Message) -> SendFuture<'a> {
        Box::pin(async move {
            let raw = String::from_utf8_lossy(&message.formatted())
                .replace("=\r\n", "")
                .replace("=3D", "=");
            if let Some((_, rest)) = raw.split_once("#token=") {
                let token: String = rest
                    .chars()
                    .take_while(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_'))
                    .collect();
                self.0.lock().unwrap().push(token);
            }
            Ok(())
        })
    }
}

impl Tokens {
    async fn next(&self) -> String {
        for _ in 0..1000 {
            if let Some(token) = self.0.lock().unwrap().pop() {
                return token;
            }
            tokio::time::sleep(std::time::Duration::from_millis(5)).await;
        }
        panic!("no link arrived");
    }
}

async fn post(state: &AppState, path: &str, body: Value, cookie: Option<&str>) -> common::Reply {
    let app = othertongue_api::app(state.clone());
    send(app, request("POST", path, Some(&body), cookie)).await
}

#[sqlx::test]
async fn no_address_token_or_password_reaches_the_log(pool: PgPool) {
    let capture = Capture::default();
    let _guard = tracing::subscriber::set_default(
        tracing_subscriber::fmt()
            .with_max_level(tracing::Level::TRACE)
            .with_ansi(false)
            .with_writer(capture.clone())
            .finish(),
    );
    let tokens = Tokens::default();
    let config = MailConfig {
        host: "smtp.example.test".into(),
        port: 25,
        tls: SmtpTls::None,
        credentials: None,
        from: "Other Tongue <noreply@mail.example.test>".parse().unwrap(),
        reply_to: None,
        public_origin: common::ORIGIN.into(),
    };
    let mailer = Mailer::with_transport(
        Arc::new(tokens.clone()),
        &config,
        Budgets::default(),
        RetryPolicy::default(),
    );
    let state = state(&pool).with_mail(mailer);
    let code = invite::create(&pool, ValidDays::default())
        .await
        .unwrap()
        .code;
    let body = json!({ "invite_code": code.shown(), "username": USERNAME, "password": PASSWORD });
    let signed_up = post(&state, "/api/v1/auth/signup", body, None).await;
    assert_eq!(signed_up.status, StatusCode::CREATED);
    let cookie = session_cookie(&signed_up);

    let body = json!({ "email": EMAIL, "current_password": PASSWORD });
    let reply = post(&state, "/api/v1/auth/email", body, Some(&cookie)).await;
    assert_eq!(reply.status, StatusCode::ACCEPTED);
    let verify = tokens.next().await;
    let body = json!({ "token": verify });
    let reply = post(&state, "/api/v1/auth/email/verify", body.clone(), None).await;
    assert_eq!(reply.status, StatusCode::NO_CONTENT);
    let reply = post(&state, "/api/v1/auth/email/verify", body, None).await;
    assert_eq!(reply.status, StatusCode::BAD_REQUEST);

    let body = json!({ "email": EMAIL });
    let reply = post(&state, "/api/v1/auth/reset/request", body, None).await;
    assert_eq!(reply.status, StatusCode::ACCEPTED);
    state.reset_tasks.wait_idle().await;
    let reset = tokens.next().await;
    let body = json!({ "token": reset, "new_password": NEW_PASSWORD });
    let reply = post(&state, "/api/v1/auth/reset/confirm", body, None).await;
    assert_eq!(reply.status, StatusCode::OK);

    let log = capture.take();
    // The test sees the log at all, and the security lines.
    for event in ["email_change_requested", "email_verified", "password_reset"] {
        assert!(log.contains(event), "no {event} line:\n{log}");
    }
    for secret in [
        PASSWORD,
        NEW_PASSWORD,
        USERNAME,
        EMAIL,
        "marker-",
        &verify,
        &reset,
    ] {
        assert!(!log.contains(secret), "the log has {secret:?}:\n{log}");
    }
}
