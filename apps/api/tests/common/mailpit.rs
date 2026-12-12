//! A [Mailpit](https://mailpit.axllent.org) server for the mail tests. See
//! docs/building.md, "Mail tests".

#![allow(clippy::unwrap_used, clippy::expect_used)]

use std::time::Duration;

use othertongue_api::config::{MailConfig, SmtpTls};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;
use uuid::Uuid;

#[allow(dead_code)]
pub struct Server {
    pub host: String,
    pub smtp_port: u16,
    pub http_port: u16,
}

/// The Mailpit settings, or `None` to skip the test on a developer machine.
#[allow(dead_code)]
pub fn server() -> Option<Server> {
    let Ok(host) = std::env::var("OT_TEST_SMTP_HOST") else {
        assert!(
            std::env::var_os("CI").is_none(),
            "OT_TEST_SMTP_HOST is not set, but CI is: the Mailpit service container is missing"
        );
        eprintln!("SKIPPED: OT_TEST_SMTP_HOST is not set (no Mailpit); see docs/building.md");
        return None;
    };
    let port = |var: &str, default: u16| {
        std::env::var(var).map_or(default, |v| v.parse().expect("test port is a number"))
    };
    Some(Server {
        host,
        smtp_port: port("OT_TEST_SMTP_PORT", 1025),
        http_port: port("OT_TEST_MAILPIT_HTTP_PORT", 8025),
    })
}

#[allow(dead_code)]
pub fn config(server: &Server) -> MailConfig {
    MailConfig {
        host: server.host.clone(),
        port: server.smtp_port,
        tls: SmtpTls::None,
        credentials: None,
        from: "Other Tongue <noreply@mail.example.test>".parse().unwrap(),
        reply_to: Some("help@example.test".parse().unwrap()),
        public_origin: "https://app.example.test".into(),
    }
}

/// An address that no other test uses.
#[allow(dead_code)]
pub fn unique_address(tag: &str) -> String {
    format!("{tag}-{}@example.test", Uuid::new_v4().simple())
}

/// GET `path` from the Mailpit API as JSON. HTTP/1.0 gives an unchunked body.
#[allow(dead_code)]
pub async fn api(server: &Server, path: &str) -> serde_json::Value {
    let mut stream = TcpStream::connect((server.host.as_str(), server.http_port))
        .await
        .expect("connect to the Mailpit API");
    let request = format!("GET {path} HTTP/1.0\r\nHost: mailpit\r\n\r\n");
    stream.write_all(request.as_bytes()).await.unwrap();
    let mut response = Vec::new();
    stream.read_to_end(&mut response).await.unwrap();
    let text = String::from_utf8(response).unwrap();
    let (head, body) = text.split_once("\r\n\r\n").expect("HTTP response");
    assert!(
        head.starts_with("HTTP/1.1 200") || head.starts_with("HTTP/1.0 200"),
        "{head}"
    );
    serde_json::from_str(body).unwrap()
}

/// The messages for `address`, once at least `count` have arrived.
#[allow(dead_code)]
pub async fn messages_for(server: &Server, address: &str, count: usize) -> Vec<serde_json::Value> {
    for _ in 0..200 {
        let found = api(server, &format!("/api/v1/search?query=to%3A{address}")).await;
        let list = found["messages"].as_array().unwrap().clone();
        if list.len() >= count {
            let mut full = Vec::new();
            for m in list {
                let id = m["ID"].as_str().unwrap();
                full.push(api(server, &format!("/api/v1/message/{id}")).await);
            }
            return full;
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    panic!("fewer than {count} mails arrived for the address");
}
