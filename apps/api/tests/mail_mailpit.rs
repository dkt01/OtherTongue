//! Mail module against a real SMTP server: Mailpit (<https://mailpit.axllent.org>).
//!
//! Set `OT_TEST_SMTP_HOST` (and, when they differ from the defaults,
//! `OT_TEST_SMTP_PORT`, default 1025, and `OT_TEST_MAILPIT_HTTP_PORT`, default
//! 8025). See docs/building.md, "Mail tests". Without `OT_TEST_SMTP_HOST` the
//! tests print a message and pass when run on a developer machine. When `CI`
//! is set, they fail instead, so CI cannot skip them by mistake.

#![allow(clippy::unwrap_used, clippy::expect_used)]

mod common;

use std::time::Duration;

use common::mailpit::{Server, config, messages_for, server, unique_address};
use othertongue_api::mail::{Budgets, Mail, Mailer, NoticeKind, Outcome, Refusal};
use uuid::Uuid;

const TOKEN: &str = "Zm9vYmFy-tok3n_value";

fn start(server: &Server, budgets: Budgets) -> Mailer {
    Mailer::with_transport(
        std::sync::Arc::new(
            othertongue_api::mail::SmtpTransport::new(&config(server)).expect("transport"),
        ),
        &config(server),
        budgets,
        othertongue_api::mail::RetryPolicy::default(),
    )
}

fn assert_common(m: &serde_json::Value, to: &str) {
    assert_eq!(m["To"][0]["Address"], to);
    assert_eq!(m["From"]["Address"], "noreply@mail.example.test");
    assert_eq!(m["From"]["Name"], "Other Tongue");
    assert_eq!(m["ReplyTo"][0]["Address"], "help@example.test");
}

#[tokio::test]
async fn reset_mail_arrives_with_the_link_in_the_fragment() {
    let Some(server) = server() else { return };
    let mailer = start(&server, Budgets::default());
    let to = unique_address("reset");
    let out = mailer.send(Uuid::new_v4(), &to, Mail::Reset { token: TOKEN });
    assert_eq!(out.unwrap(), Outcome::Queued);

    let mails = messages_for(&server, &to, 1).await;
    let m = &mails[0];
    assert_common(m, &to);
    assert_eq!(m["Subject"], "Reset your Other Tongue password");
    let link = format!("https://app.example.test/reset-password#token={TOKEN}");
    assert!(m["Text"].as_str().unwrap().contains(&link), "{m}");
    assert!(
        m["HTML"]
            .as_str()
            .unwrap()
            .contains(&format!("href=\"{link}\"")),
        "{m}"
    );
}

#[tokio::test]
async fn verification_mail_arrives_with_the_link_in_the_fragment() {
    let Some(server) = server() else { return };
    let mailer = start(&server, Budgets::default());
    let to = unique_address("verify");
    mailer
        .send(Uuid::new_v4(), &to, Mail::Verification { token: TOKEN })
        .unwrap();

    let m = &messages_for(&server, &to, 1).await[0];
    assert_common(m, &to);
    assert_eq!(m["Subject"], "Confirm your email address for Other Tongue");
    let link = format!("https://app.example.test/verify-email#token={TOKEN}");
    assert!(m["Text"].as_str().unwrap().contains(&link), "{m}");
}

#[tokio::test]
async fn security_notices_and_the_address_in_use_notice_arrive_without_a_link() {
    let Some(server) = server() else { return };
    let mailer = start(&server, Budgets::default());
    let cases = [
        (
            Mail::SecurityNotice(NoticeKind::PasswordChanged),
            "Security notice: Your password changed",
        ),
        (
            Mail::SecurityNotice(NoticeKind::PasswordReset),
            "Security notice: Your password was reset",
        ),
        (
            Mail::SecurityNotice(NoticeKind::RecoveryCodeUsed),
            "Security notice: A recovery code was used",
        ),
        (
            Mail::SecurityNotice(NoticeKind::RecoveryCodesRenewed),
            "Security notice: You have new recovery codes",
        ),
        (
            Mail::SecurityNotice(NoticeKind::AddressChanged),
            "Security notice: Your email address changed",
        ),
        (
            Mail::AddressInUse,
            "Someone used your email address on Other Tongue",
        ),
    ];
    for (mail, subject) in cases {
        let to = unique_address("notice");
        mailer.send(Uuid::new_v4(), &to, mail).unwrap();
        let m = &messages_for(&server, &to, 1).await[0];
        assert_common(m, &to);
        assert_eq!(m["Subject"], subject);
        assert!(!m["Text"].as_str().unwrap().contains("http"), "{m}");
    }
}

#[tokio::test]
async fn the_hourly_limit_for_one_address_stops_the_fourth_mail() {
    let Some(server) = server() else { return };
    let mailer = start(&server, Budgets::default());
    let to = unique_address("limit");
    let user = Uuid::new_v4();
    for _ in 0..3 {
        let out = mailer.send(user, &to, Mail::Reset { token: TOKEN });
        assert_eq!(out.unwrap(), Outcome::Queued);
    }
    let out = mailer.send(user, &to, Mail::Reset { token: TOKEN });
    assert_eq!(out.unwrap(), Outcome::Refused(Refusal::DestinationHourly));

    messages_for(&server, &to, 3).await;
    tokio::time::sleep(Duration::from_millis(300)).await;
    assert_eq!(messages_for(&server, &to, 3).await.len(), 3);
}

#[tokio::test]
async fn a_server_that_is_down_is_retried_then_dropped_without_blocking_the_caller() {
    // Nothing listens on this port, so every attempt is a temporary failure.
    let dead = Server {
        host: "127.0.0.1".into(),
        smtp_port: 1,
        http_port: 0,
    };
    let mailer = Mailer::with_transport(
        std::sync::Arc::new(othertongue_api::mail::SmtpTransport::new(&config(&dead)).unwrap()),
        &config(&dead),
        Budgets::default(),
        othertongue_api::mail::RetryPolicy {
            delays: vec![Duration::from_millis(10)],
        },
    );
    let started = std::time::Instant::now();
    let out = mailer.send(Uuid::new_v4(), &unique_address("down"), Mail::AddressInUse);
    assert_eq!(out.unwrap(), Outcome::Queued);
    assert!(started.elapsed() < Duration::from_secs(1));
}
