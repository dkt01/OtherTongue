//! What a refusal of a rate limit writes (`docs/specs/auth.md` section 9).
//!
//! This test is alone in its file (its own process): the security log
//! remembers its rows for the whole process, and no other test may change
//! which log events the subscriber sees.

#![allow(clippy::unwrap_used)]

mod common;

use common::{Capture, login, mail, request, send, session_cookie, state};
use othertongue_api::auth::password::{HashQueue, NewPassword};
use othertongue_api::auth::rate_limits::{Clock, RateLimits};
use othertongue_api::auth::username::Username;
use othertongue_api::auth::users;
use serde_json::json;
use sqlx::PgPool;
use uuid::Uuid;

const PASSWORD: &str = "correct horse battery";

#[sqlx::test]
async fn a_refusal_writes_one_row_a_minute_and_a_line_without_the_key(pool: PgPool) {
    let hash = HashQueue::default()
        .hash(NewPassword::parse(PASSWORD).unwrap())
        .await
        .unwrap();
    let mut conn = pool.acquire().await.unwrap();
    let user_id = users::create(&mut conn, &Username::parse("ravikumar").unwrap(), &hash)
        .await
        .unwrap();
    drop(conn);

    let mut limits = RateLimits::alpha1();
    limits.sign_in_delay.free = 1;
    limits.step_up_delay.free = 1;
    let state = state(&pool)
        .with_mail(mail())
        .with_rate_limits(limits, Clock::manual());
    let app = othertongue_api::app(state);
    let cookie = session_cookie(&login(app.clone(), "ravikumar", PASSWORD, None).await);

    let capture = Capture::default();
    let _guard = tracing::subscriber::set_default(
        tracing_subscriber::fmt()
            .with_max_level(tracing::Level::INFO)
            .with_ansi(false)
            .with_writer(capture.clone())
            .finish(),
    );

    // An anonymous refusal has no user, although the name is of an account.
    let reply = login(app.clone(), "ravikumar", "wrong password", None).await;
    assert_eq!(reply.status.as_u16(), 401);
    capture.take();
    for _ in 0..3 {
        let reply = login(app.clone(), "ravikumar", "wrong password", None).await;
        assert_eq!(reply.status.as_u16(), 429);
    }
    let lines = capture.take();
    assert_eq!(lines.matches("security: event=").count(), 3, "{lines}");
    assert!(lines.contains(r#"limit="sign_in_delay""#), "{lines}");
    for secret in ["ravikumar", "wrong password", "0.0.0.0", "user_id"] {
        assert!(!lines.contains(secret), "{secret}: {lines}");
    }

    // A refusal with a session names the user.
    let body = json!({ "email": "r@example.test", "current_password": "wrong password" });
    for expected in [403, 429] {
        let reply = send(
            app.clone(),
            request("POST", "/api/v1/auth/email", Some(&body), Some(&cookie)),
        )
        .await;
        assert_eq!(reply.status.as_u16(), expected, "{}", reply.body);
    }
    let lines = capture.take();
    assert!(lines.contains(r#"limit="step_up_delay""#), "{lines}");
    for secret in ["r@example.test", "wrong password"] {
        assert!(!lines.contains(secret), "{secret}: {lines}");
    }

    let rows: Vec<(Option<Uuid>, String)> = sqlx::query_as(
        "SELECT user_id, limit_name FROM security_events WHERE event = 'rate_limited' ORDER BY id",
    )
    .fetch_all(&pool)
    .await
    .unwrap();
    assert_eq!(
        rows,
        [
            (None, "sign_in_delay".to_owned()),
            (Some(user_id), "step_up_delay".to_owned()),
        ]
    );
}
