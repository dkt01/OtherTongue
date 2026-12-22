//! The GitHub App publisher against a stub GitHub server
//! (`docs/specs/problem-report.md` sections 2 to 4).

#![allow(clippy::unwrap_used, clippy::expect_used)]

mod common;

use std::num::NonZeroU32;
use std::sync::LazyLock;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use axum::Router;
use common::github::{Answer, Stub, TEST_DER_B64, TOKEN, app_config, created, pem};
use common::{Reply, add_user, login, request, send, session_cookie, state};
use data_encoding::{BASE64, BASE64URL_NOPAD};
use othertongue_api::config::GitHubAppKey;
use othertongue_api::reports::github::GitHubPublisher;
use othertongue_api::reports::{Issue, Outcome, Publisher};
use ring::signature::{KeyPair, RSA_PKCS1_2048_8192_SHA256, RsaKeyPair, UnparsedPublicKey};
use serde_json::{Value, json};
use sqlx::PgPool;
use tokio::time::Instant;
use uuid::Uuid;

/// An app whose reports go to `stub`, and a signed-in learner.
async fn server(pool: &PgPool, stub: &Stub) -> (Router, String) {
    add_user(pool, "asha").await;
    let app = othertongue_api::app(state(pool).with_reports(stub.reports()));
    let reply = login(app.clone(), "asha", common::PASSWORD, None).await;
    let cookie = session_cookie(&reply);
    (app, cookie)
}

/// Send report number `n`. The same `n` gives the same submission ID.
async fn post(app: &Router, cookie: &str, n: u32) -> Reply {
    static START: LazyLock<u128> = LazyLock::new(|| {
        let since = SystemTime::now().duration_since(UNIX_EPOCH).unwrap();
        since.as_millis()
    });
    let id = Uuid::from_u128((*START << 80) | (7 << 76) | (8 << 60) | u128::from(n));
    let body = json!({
        "submission_id": id,
        "category": "app_bug",
        "text": "The button does nothing.",
        "screen": "dictionary",
    });
    let uri = "/api/v1/problem-reports";
    send(app.clone(), request("POST", uri, Some(&body), Some(cookie))).await
}

#[track_caller]
fn assert_reply(reply: &Reply, status: u16, body: Value) {
    assert_eq!(reply.status.as_u16(), status, "{}", reply.body);
    assert_eq!(reply.body, body);
}

fn issue() -> Issue {
    Issue {
        title: "In-app report: Other".to_owned(),
        body: "text".to_owned(),
        labels: vec!["in-app-report"],
    }
}

fn soon(seconds: u64) -> Instant {
    Instant::now() + Duration::from_secs(seconds)
}

fn sorted(mut names: Vec<String>) -> Vec<String> {
    names.sort();
    names
}

#[sqlx::test]
async fn one_report_makes_one_create_request_with_the_listed_fields(pool: PgPool) {
    let stub = Stub::start().await;
    let (app, cookie) = server(&pool, &stub).await;

    let reply = post(&app, &cookie, 1).await;
    assert_reply(&reply, 201, json!({ "issue_number": 42 }));
    // The same ID asks for the outcome. It sends nothing.
    let reply = post(&app, &cookie, 1).await;
    assert_eq!(stub.create_requests(), 1);
    assert_reply(&reply, 201, json!({ "issue_number": 42 }));

    let seen = stub.seen();
    assert_eq!(seen.len(), 2);
    let [token, create] = [&seen[0], &seen[1]];
    assert_eq!(token.method, "POST");
    assert_eq!(token.path, "/app/installations/12345/access_tokens");
    assert_eq!(create.method, "POST");
    assert_eq!(create.path, "/repos/dkt01/OtherTongue/issues");
    for request in [token, create] {
        assert_eq!(request.headers["host"], "api.github.com");
        let names = request.headers.keys().map(ToString::to_string).collect();
        assert_eq!(
            sorted(names),
            [
                "accept",
                "authorization",
                "content-length",
                "content-type",
                "host",
                "user-agent",
                "x-github-api-version"
            ]
        );
    }
    assert_eq!(
        serde_json::from_str::<Value>(&token.body).unwrap(),
        json!({ "repositories": ["OtherTongue"], "permissions": { "issues": "write" } })
    );
    assert_eq!(create.headers["authorization"], format!("Bearer {TOKEN}"));
    assert_eq!(
        serde_json::from_str::<Value>(&create.body).unwrap(),
        json!({
            "title": "In-app report: App bug",
            "body": "Category: App bug\nApp build: unknown\nScreen: Dictionary\n\n    The button does nothing.",
            "labels": ["in-app-report", "bug"],
        })
    );

    // The App JWT: signed with the key, for at most 10 minutes.
    let authorization = token.headers["authorization"].to_str().unwrap();
    let jwt = authorization.strip_prefix("Bearer ").unwrap();
    let (signed, signature) = jwt.rsplit_once('.').unwrap();
    let der = BASE64.decode(TEST_DER_B64.trim().as_bytes()).unwrap();
    let key = RsaKeyPair::from_der(&der).unwrap();
    UnparsedPublicKey::new(&RSA_PKCS1_2048_8192_SHA256, key.public_key().as_ref())
        .verify(
            signed.as_bytes(),
            &BASE64URL_NOPAD.decode(signature.as_bytes()).unwrap(),
        )
        .unwrap();
    let decode = |part: &str| -> Value {
        serde_json::from_slice(&BASE64URL_NOPAD.decode(part.as_bytes()).unwrap()).unwrap()
    };
    let (header, claims) = signed.split_once('.').unwrap();
    assert_eq!(decode(header), json!({ "alg": "RS256", "typ": "JWT" }));
    let claims = decode(claims);
    assert_eq!(claims["iss"], "Iv23liEXAMPLE");
    let lifetime = claims["exp"].as_u64().unwrap() - claims["iat"].as_u64().unwrap();
    assert!(lifetime <= 600, "{lifetime}");
}

#[sqlx::test]
async fn each_answer_to_the_create_request_gives_its_result(pool: PgPool) {
    let stub = Stub::start().await;
    let (app, cookie) = server(&pool, &stub).await;
    let unavailable = json!({ "error": "report_unavailable" });
    let unknown = json!({ "error": "report_outcome_unknown" });
    let reply = |status, body: &str| Answer::Reply(status, body.to_owned());
    // One account can start 3 reports an hour, so these are 3.
    let cases = [
        (reply(422, "{}"), &unavailable),
        (reply(502, "{}"), &unknown),
        (Answer::Disconnect, &unknown),
    ];
    for (n, (answer, expected)) in (1..).zip(cases) {
        stub.answer_create(answer);
        assert_reply(&post(&app, &cookie, n).await, 503, expected.clone());
        assert_eq!(stub.create_requests(), n as usize, "no retry");
        // The receipt holds the result, and the repeat sends nothing.
        assert_reply(&post(&app, &cookie, n).await, 503, expected.clone());
        assert_eq!(stub.create_requests(), n as usize);
    }
}

#[tokio::test]
async fn an_answer_that_confirms_nothing_is_not_retried_or_followed() {
    let reply = |status, body: &str| Answer::Reply(status, body.to_owned());
    for (answer, expected) in [
        (reply(403, "{}"), Outcome::Refused),
        (reply(404, "{}"), Outcome::Refused),
        (reply(408, "{}"), Outcome::Unknown),
        (reply(500, "{}"), Outcome::Unknown),
        (reply(200, r#"{"number":42}"#), Outcome::Unknown),
        (reply(301, "{}"), Outcome::Unknown),
        (reply(307, "{}"), Outcome::Unknown),
        (reply(201, "not json"), Outcome::Unknown),
        (reply(201, r#"{"number":0}"#), Outcome::Unknown),
        (Answer::Disconnect, Outcome::Unknown),
    ] {
        let stub = Stub::start().await;
        stub.answer_create(answer.clone());
        let outcome = stub.publisher().publish(&issue(), soon(10)).await;
        assert_eq!(outcome, expected, "{answer:?}");
        assert_eq!(stub.create_requests(), 1, "{answer:?}");
        assert_eq!(stub.seen().len(), 2, "{answer:?}");
    }
}

#[sqlx::test]
async fn a_refused_or_expired_token_is_replaced_for_the_next_report_only(pool: PgPool) {
    let stub = Stub::start().await;
    let (app, cookie) = server(&pool, &stub).await;
    stub.answer_create(Answer::Reply(401, "{}".to_owned()));
    let reply = post(&app, &cookie, 1).await;
    assert_reply(&reply, 503, json!({ "error": "report_unavailable" }));
    assert_eq!((stub.token_requests(), stub.create_requests()), (1, 1));

    stub.answer_create(created(&["in-app-report", "bug"]));
    let reply = post(&app, &cookie, 2).await;
    assert_reply(&reply, 201, json!({ "issue_number": 42 }));
    assert_eq!((stub.token_requests(), stub.create_requests()), (2, 2));
}

#[tokio::test]
async fn a_token_is_used_again_until_it_is_old() {
    let stub = Stub::start().await;
    let publisher = stub.publisher();
    for _ in 0..2 {
        publisher.publish(&issue(), soon(10)).await;
    }
    assert_eq!(stub.token_requests(), 1);
    tokio::time::pause();
    tokio::time::advance(Duration::from_secs(51 * 60)).await;
    tokio::time::resume();
    publisher.publish(&issue(), soon(10)).await;
    assert_eq!((stub.token_requests(), stub.create_requests()), (2, 3));
}

#[tokio::test]
async fn with_no_token_no_create_request_goes() {
    for answer in [
        Answer::Reply(401, "{}".to_owned()),
        Answer::Reply(500, "{}".to_owned()),
        Answer::Reply(201, "not json".to_owned()),
        Answer::Reply(201, r#"{"token":"a\nb"}"#.to_owned()),
        Answer::Disconnect,
        Answer::Hang,
    ] {
        let stub = Stub::start().await;
        stub.answer_token(answer.clone());
        let outcome = stub.publisher().publish(&issue(), soon(2)).await;
        assert_eq!(outcome, Outcome::Refused, "{answer:?}");
        assert_eq!(stub.create_requests(), 0, "{answer:?}");
    }
}

#[tokio::test]
async fn a_server_that_cannot_be_reached_is_a_refusal() {
    // The port is free again after the drop.
    let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let address = listener.local_addr().unwrap();
    drop(listener);
    let publisher = GitHubPublisher::for_stub(&app_config(), address).unwrap();
    let outcome = publisher.publish(&issue(), soon(10)).await;
    assert_eq!(outcome, Outcome::Refused);
}

#[tokio::test]
async fn a_timeout_after_the_create_request_is_unknown() {
    let stub = Stub::start().await;
    stub.answer_create(Answer::Hang);
    let outcome = stub.publisher().publish(&issue(), soon(3)).await;
    assert_eq!(outcome, Outcome::Unknown);
    assert_eq!(stub.create_requests(), 1);
}

#[tokio::test]
async fn a_create_request_does_not_start_at_the_deadline() {
    let stub = Stub::start().await;
    let publisher = stub.publisher();
    let outcome = publisher.publish(&issue(), Instant::now()).await;
    assert_eq!(outcome, Outcome::Refused);
    assert_eq!(stub.seen().len(), 0);
}

#[tokio::test]
async fn a_create_request_does_not_start_close_to_the_deadline() {
    let stub = Stub::start().await;
    let publisher = stub.publisher();
    let deadline = Instant::now() + Duration::from_millis(900);
    let outcome = publisher.publish(&issue(), deadline).await;
    assert_eq!(outcome, Outcome::Refused);
    assert_eq!(stub.seen().len(), 0);
}

#[tokio::test]
async fn an_issue_without_its_labels_counts_as_created() {
    let stub = Stub::start().await;
    stub.answer_create(created(&[]));
    let outcome = stub.publisher().publish(&issue(), soon(10)).await;
    assert_eq!(outcome, Outcome::Created(NonZeroU32::new(42).unwrap()));
    assert_eq!(stub.create_requests(), 1);
}

#[test]
fn a_bad_key_and_a_far_stub_are_refused_and_no_key_is_shown() {
    let mut config = app_config();
    let publisher = GitHubPublisher::new(&config).unwrap();
    let shown = format!("{publisher:?} {config:?}");
    assert!(!shown.contains(&TEST_DER_B64[..40]), "{shown}");

    let far = "192.0.2.1:80".parse().unwrap();
    assert!(GitHubPublisher::for_stub(&config, far).is_err());

    for bad in [
        "not a key".to_owned(),
        TEST_DER_B64.to_owned(),
        pem().replace("MII", "AAA"),
    ] {
        config.key = GitHubAppKey::new(bad);
        let error = GitHubPublisher::new(&config).unwrap_err().to_string();
        assert!(error.contains("OT_GITHUB_APP_KEY_FILE"), "{error}");
        assert!(!error.contains(&TEST_DER_B64[..40]), "{error}");
    }
}
