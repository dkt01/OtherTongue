//! Tests of the mailer with a fake transport. The tests against a real SMTP
//! server (Mailpit) are in `apps/api/tests/mail_mailpit.rs`.

use std::collections::VecDeque;
use std::sync::{Arc, Mutex};

use super::*;
use crate::config::SmtpTls;

/// Records every message and answers from a script. When the script is empty it answers `Ok`.
#[derive(Default)]
struct Fake {
    script: Mutex<VecDeque<Result<(), SendFailure>>>,
    sent: Mutex<Vec<String>>,
    attempts: Mutex<usize>,
}

impl Transport for Fake {
    fn send<'a>(&'a self, message: &'a Message) -> SendFuture<'a> {
        Box::pin(async move {
            *self.attempts.lock().unwrap() += 1;
            let answer = self.script.lock().unwrap().pop_front().unwrap_or(Ok(()));
            if answer.is_ok() {
                let raw = String::from_utf8_lossy(&message.formatted()).into_owned();
                self.sent.lock().unwrap().push(raw);
            }
            answer
        })
    }
}

impl Fake {
    fn with_script(script: Vec<Result<(), SendFailure>>) -> Arc<Self> {
        Arc::new(Self {
            script: Mutex::new(script.into()),
            ..Self::default()
        })
    }

    fn sent(&self) -> Vec<String> {
        self.sent.lock().unwrap().clone()
    }

    fn attempts(&self) -> usize {
        *self.attempts.lock().unwrap()
    }
}

fn config(reply_to: Option<&str>) -> MailConfig {
    MailConfig {
        host: "smtp.example.test".into(),
        port: 25,
        tls: SmtpTls::None,
        credentials: None,
        from: "Other Tongue <noreply@mail.example.test>".parse().unwrap(),
        reply_to: reply_to.map(|r| r.parse().unwrap()),
        public_origin: "https://app.example.test".into(),
    }
}

fn fast_retry(n: usize) -> RetryPolicy {
    RetryPolicy {
        delays: vec![Duration::from_millis(5); n],
    }
}

fn mailer(fake: &Arc<Fake>, budgets: Budgets, retry: RetryPolicy) -> Mailer {
    Mailer::with_transport(
        fake.clone(),
        &config(Some("help@example.test")),
        budgets,
        retry,
    )
}

async fn wait_for(what: &str, done: impl Fn() -> bool) {
    for _ in 0..400 {
        if done() {
            return;
        }
        tokio::time::sleep(Duration::from_millis(5)).await;
    }
    panic!("timed out waiting for {what}");
}

fn user(n: u128) -> UserId {
    Uuid::from_u128(n)
}

const TOKEN: &str = "tok3n-SECRET_value";
const ADDRESS: &str = "Someone.Private@Example.test";

/// The decoded text of a sent message (quoted-printable lines are joined).
fn unfolded(raw: &str) -> String {
    raw.replace("=\r\n", "").replace("=3D", "=")
}

#[tokio::test]
async fn disabled_mailer_answers_email_unavailable() {
    let mailer = Mailer::disabled();
    assert!(!mailer.is_available());
    assert!(matches!(
        mailer.ensure_available(),
        Err(ApiError::EmailUnavailable)
    ));
    let result = mailer.send(user(1), ADDRESS, Mail::Reset { token: TOKEN });
    assert!(matches!(result, Err(ApiError::EmailUnavailable)));
}

#[tokio::test]
async fn every_mail_type_reaches_the_right_recipient_with_the_right_subject() {
    let fake = Fake::with_script(vec![]);
    let mailer = mailer(&fake, Budgets::default(), fast_retry(0));
    assert!(mailer.is_available());
    let cases = [
        (
            Mail::Reset { token: TOKEN },
            "Reset your Other Tongue password",
        ),
        (
            Mail::Verification { token: TOKEN },
            "Confirm your email address",
        ),
        (
            Mail::SecurityNotice(NoticeKind::PasswordChanged),
            "Security notice: Your password changed",
        ),
        (Mail::AddressInUse, "Someone used your email address"),
    ];
    for (n, (mail, _)) in cases.iter().enumerate() {
        let to = format!("user{n}@example.test");
        assert_eq!(
            mailer.send(user(n as u128), &to, *mail).unwrap(),
            Outcome::Queued
        );
    }
    wait_for("the mails", || fake.sent().len() == cases.len()).await;
    let sent = fake.sent();
    for (n, (_, subject)) in cases.iter().enumerate() {
        let raw = unfolded(
            sent.iter()
                .find(|m| m.contains(&format!("user{n}@example.test")))
                .unwrap(),
        );
        assert!(raw.contains(&format!("To: user{n}@example.test")), "{raw}");
        assert!(raw.contains(subject), "{raw}");
        assert!(raw.contains("Other Tongue") && raw.contains("<noreply@mail.example.test>"));
        assert!(raw.contains("Reply-To: help@example.test"));
        assert!(raw.contains("text/plain") && raw.contains("text/html"));
    }
    let reset = unfolded(sent.iter().find(|m| m.contains("user0@")).unwrap());
    assert!(reset.contains(&format!(
        "https://app.example.test/reset-password#token={TOKEN}"
    )));
}

#[tokio::test]
async fn invalid_and_hostile_addresses_are_refused() {
    let fake = Fake::with_script(vec![]);
    let mailer = mailer(&fake, Budgets::default(), fast_retry(0));
    for bad in [
        "",
        "nobody",
        "a@b@c",
        "a@x.test\r\nBcc: evil@x.test",
        "<a@x.test>",
    ] {
        assert_eq!(
            mailer.send(user(1), bad, Mail::AddressInUse).unwrap(),
            Outcome::Refused(Refusal::InvalidAddress),
            "{bad:?}"
        );
    }
    tokio::time::sleep(Duration::from_millis(30)).await;
    assert_eq!(fake.attempts(), 0);
}

#[tokio::test]
async fn limits_are_enforced_before_anything_is_sent() {
    let fake = Fake::with_script(vec![]);
    let mailer = mailer(&fake, Budgets::default(), fast_retry(0));
    for _ in 0..3 {
        let out = mailer.send(user(1), ADDRESS, Mail::Reset { token: TOKEN });
        assert_eq!(out.unwrap(), Outcome::Queued);
    }
    // The address is compared in lowercase.
    let out = mailer.send(
        user(1),
        &ADDRESS.to_lowercase(),
        Mail::Reset { token: TOKEN },
    );
    assert_eq!(out.unwrap(), Outcome::Refused(Refusal::DestinationHourly));
    wait_for("3 mails", || fake.sent().len() == 3).await;
    tokio::time::sleep(Duration::from_millis(30)).await;
    assert_eq!(fake.sent().len(), 3);
}

#[tokio::test]
async fn reset_budget_is_used_up_but_notices_still_go() {
    let budgets = Budgets {
        reset_day: 2,
        ..Budgets::default()
    };
    let fake = Fake::with_script(vec![]);
    let mailer = mailer(&fake, budgets, fast_retry(0));
    for n in 0..2 {
        let to = format!("u{n}@example.test");
        let out = mailer.send(user(n), &to, Mail::Reset { token: TOKEN });
        assert_eq!(out.unwrap(), Outcome::Queued);
    }
    let out = mailer.send(user(5), "u5@example.test", Mail::Reset { token: TOKEN });
    assert_eq!(out.unwrap(), Outcome::Refused(Refusal::DailyBudget));
    let out = mailer.send(user(5), "u5@example.test", Mail::AddressInUse);
    assert_eq!(out.unwrap(), Outcome::Refused(Refusal::DailyBudget));
    let out = mailer.send(
        user(5),
        "u5@example.test",
        Mail::Verification { token: TOKEN },
    );
    assert_eq!(out.unwrap(), Outcome::Queued);
    let notice = Mail::SecurityNotice(NoticeKind::PasswordReset);
    assert_eq!(
        mailer.send(user(5), "u5@example.test", notice).unwrap(),
        Outcome::Queued
    );
    wait_for("4 mails", || fake.sent().len() == 4).await;
}

#[tokio::test]
async fn a_temporary_failure_is_retried_until_it_works() {
    let temporary = || {
        Err(SendFailure::Temporary {
            code: Some("451".into()),
        })
    };
    let fake = Fake::with_script(vec![temporary(), temporary()]);
    let mailer = mailer(&fake, Budgets::default(), fast_retry(3));
    mailer
        .send(user(1), ADDRESS, Mail::Reset { token: TOKEN })
        .unwrap();
    wait_for("the mail", || fake.sent().len() == 1).await;
    assert_eq!(fake.attempts(), 3);
}

#[tokio::test]
async fn retries_stop_after_the_last_wait() {
    let temporary = || Err(SendFailure::Temporary { code: None });
    let fake = Fake::with_script(vec![temporary(); 10]);
    let mailer = mailer(&fake, Budgets::default(), fast_retry(2));
    mailer
        .send(user(1), ADDRESS, Mail::Reset { token: TOKEN })
        .unwrap();
    wait_for("3 attempts", || fake.attempts() == 3).await;
    tokio::time::sleep(Duration::from_millis(50)).await;
    assert_eq!(fake.attempts(), 3);
    assert!(fake.sent().is_empty());
}

#[tokio::test]
async fn a_permanent_failure_is_not_retried() {
    let fake = Fake::with_script(vec![Err(SendFailure::Permanent {
        code: Some("550".into()),
    })]);
    let mailer = mailer(&fake, Budgets::default(), fast_retry(3));
    mailer
        .send(user(1), ADDRESS, Mail::Reset { token: TOKEN })
        .unwrap();
    wait_for("the attempt", || fake.attempts() == 1).await;
    tokio::time::sleep(Duration::from_millis(50)).await;
    assert_eq!(fake.attempts(), 1);
}

#[tokio::test]
async fn send_does_not_wait_for_a_slow_transport() {
    struct Slow;
    impl Transport for Slow {
        fn send<'a>(&'a self, _: &'a Message) -> SendFuture<'a> {
            Box::pin(async {
                tokio::time::sleep(Duration::from_secs(30)).await;
                Ok(())
            })
        }
    }
    let mailer = Mailer::with_transport(
        Arc::new(Slow),
        &config(None),
        Budgets::default(),
        fast_retry(0),
    );
    let started = Instant::now();
    mailer
        .send(user(1), ADDRESS, Mail::Reset { token: TOKEN })
        .unwrap();
    assert!(started.elapsed() < Duration::from_secs(1));
}

#[tokio::test]
async fn a_full_queue_counts_nothing_against_the_limits() {
    let fake = Fake::with_script(vec![]);
    let budgets = Budgets {
        per_user_hour: 2,
        ..Budgets::default()
    };
    // The sender task does not run until this test awaits, so the queue of 1 stays full.
    let mailer = Mailer::with_queue_size(fake.clone(), &config(None), budgets, fast_retry(0), 1);
    let send = |to: &str| mailer.send(user(1), to, Mail::Reset { token: TOKEN });
    assert_eq!(send("a@example.test").unwrap(), Outcome::Queued);
    assert_eq!(
        send("b@example.test").unwrap(),
        Outcome::Refused(Refusal::QueueFull)
    );
    assert_eq!(
        send("c@example.test").unwrap(),
        Outcome::Refused(Refusal::QueueFull)
    );
    wait_for("the first mail", || fake.sent().len() == 1).await;
    // Only one mail counted, so the user still has one of the 2 an hour.
    assert_eq!(send("d@example.test").unwrap(), Outcome::Queued);
    wait_for("the second mail", || fake.sent().len() == 2).await;
}

#[tokio::test]
async fn a_mail_that_waits_for_a_retry_does_not_block_other_mail() {
    // The first 4 attempts fail and wait a long time. The 5th mail must still go.
    let temporary = || Err(SendFailure::Temporary { code: None });
    let fake = Fake::with_script(vec![temporary(), temporary(), temporary(), temporary()]);
    let retry = RetryPolicy {
        delays: vec![Duration::from_secs(600)],
    };
    let mailer = mailer(&fake, Budgets::default(), retry);
    for n in 0..5 {
        mailer
            .send(
                user(n),
                &format!("u{n}@example.test"),
                Mail::Reset { token: TOKEN },
            )
            .unwrap();
    }
    wait_for("the fifth mail", || fake.sent().len() == 1).await;
}
