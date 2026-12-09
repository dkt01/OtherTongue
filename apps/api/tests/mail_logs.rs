//! The mail module logs user IDs only: no address, no token, no SMTP error text.
//!
//! This test is alone in its file (its own process), so no other test can
//! change which log events the subscriber sees.

#![allow(clippy::unwrap_used, clippy::expect_used)]

use std::io::Write;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use lettre::Message;
use othertongue_api::config::{MailConfig, SmtpTls};
use othertongue_api::mail::{
    Budgets, Mail, Mailer, RetryPolicy, SendFailure, SendFuture, Transport,
};
use uuid::Uuid;

const TOKEN: &str = "tok3n-SECRET_value";
const ADDRESS: &str = "Someone.Private@Example.test";

/// Answers from a script, then `Ok`. Counts the attempts.
struct Scripted {
    script: Mutex<Vec<Result<(), SendFailure>>>,
    attempts: Mutex<usize>,
}

impl Transport for Scripted {
    fn send<'a>(&'a self, _message: &'a Message) -> SendFuture<'a> {
        Box::pin(async move {
            *self.attempts.lock().unwrap() += 1;
            let mut script = self.script.lock().unwrap();
            if script.is_empty() {
                Ok(())
            } else {
                script.remove(0)
            }
        })
    }
}

/// A writer that keeps what the log layer prints.
#[derive(Clone, Default)]
struct Capture(Arc<Mutex<Vec<u8>>>);

impl Write for Capture {
    fn write(&mut self, buf: &[u8]) -> std::io::Result<usize> {
        self.0.lock().unwrap().extend_from_slice(buf);
        Ok(buf.len())
    }
    fn flush(&mut self) -> std::io::Result<()> {
        Ok(())
    }
}

impl<'a> tracing_subscriber::fmt::MakeWriter<'a> for Capture {
    type Writer = Capture;
    fn make_writer(&'a self) -> Capture {
        self.clone()
    }
}

#[tokio::test]
async fn logs_hold_no_address_and_no_token() {
    let capture = Capture::default();
    let subscriber = tracing_subscriber::fmt()
        .with_max_level(tracing::Level::TRACE)
        .with_ansi(false)
        .with_writer(capture.clone())
        .finish();
    let _guard = tracing::subscriber::set_default(subscriber);

    let transport = Arc::new(Scripted {
        script: Mutex::new(vec![
            Err(SendFailure::Temporary {
                code: Some("451".into()),
            }),
            Ok(()),
            Err(SendFailure::Permanent {
                code: Some("550".into()),
            }),
        ]),
        attempts: Mutex::new(0),
    });
    let config = MailConfig {
        host: "smtp.example.test".into(),
        port: 25,
        tls: SmtpTls::None,
        credentials: None,
        from: "noreply@mail.example.test".parse().unwrap(),
        reply_to: None,
        public_origin: "https://app.example.test".into(),
    };
    let budgets = Budgets {
        per_destination_hour: 2,
        ..Budgets::default()
    };
    let retry = RetryPolicy {
        delays: vec![Duration::from_millis(5); 2],
    };
    let mailer = Mailer::with_transport(transport.clone(), &config, budgets, retry);
    let user = Uuid::from_u128(1);

    mailer
        .send(user, ADDRESS, Mail::Reset { token: TOKEN })
        .unwrap();
    mailer
        .send(user, ADDRESS, Mail::Verification { token: TOKEN })
        .unwrap();
    // Refused by a limit, and refused as invalid.
    mailer
        .send(user, ADDRESS, Mail::Reset { token: TOKEN })
        .unwrap();
    mailer
        .send(user, "Bad Address@", Mail::Reset { token: TOKEN })
        .unwrap();
    for _ in 0..400 {
        if *transport.attempts.lock().unwrap() >= 3 {
            break;
        }
        tokio::time::sleep(Duration::from_millis(5)).await;
    }
    tokio::time::sleep(Duration::from_millis(50)).await;

    let log = String::from_utf8(capture.0.lock().unwrap().clone()).unwrap();
    for expected in [
        "mail sent",
        "will retry",
        "refused for good",
        "mail not queued",
    ] {
        assert!(log.contains(expected), "log lacks {expected:?}: {log}");
    }
    assert!(log.contains(&user.to_string()), "{log}");
    for secret in [
        TOKEN,
        "Someone",
        "someone",
        "example.test",
        "Bad Address",
        "451 ",
        "550 ",
    ] {
        assert!(!log.contains(secret), "log shows {secret:?}: {log}");
    }
}
