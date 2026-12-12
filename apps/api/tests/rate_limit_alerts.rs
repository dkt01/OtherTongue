//! The two alert lines of the rate limits (`docs/specs/auth.md` section 6.2).
//!
//! This test is alone in its file (its own process): no other test may change
//! which log events the subscriber sees.

#![allow(clippy::unwrap_used)]

mod common;

use std::net::{IpAddr, Ipv4Addr};
use std::time::Duration;

use common::Capture;
use othertongue_api::auth::rate_limits::{Clock, Limiter, RateLimits};
use othertongue_api::client_ip::ClientIp;

const SIGN_IN_ALERT: &str = "many failed sign-ins in the last hour";
const SIGN_UP_ALERT: &str = "the global sign-up limit is reached";
const HOUR: Duration = Duration::from_secs(60 * 60);

fn ip(n: u8) -> ClientIp {
    ClientIp::new(IpAddr::V4(Ipv4Addr::new(192, 0, 2, n)))
}

/// Count `count` failed sign-ins, each of another name.
fn fail(limiter: &Limiter, count: usize) {
    for n in 0..count {
        let name = format!("name{n}");
        limiter.sign_in(&name, ip(1), false).unwrap().failed();
    }
}

#[test]
fn each_alert_goes_to_the_log_once_an_hour() {
    let mut limits = RateLimits::alpha1();
    limits.sign_in_alert.max = 3;
    limits.sign_up_global.max = 2;
    let clock = Clock::manual();
    let limiter = Limiter::new(limits, clock.clone());

    let capture = Capture::default();
    let _guard = tracing::subscriber::set_default(
        tracing_subscriber::fmt()
            .with_ansi(false)
            .with_writer(capture.clone())
            .finish(),
    );

    // Failed sign-ins: more than the threshold, not at it.
    for _ in 0..2 {
        fail(&limiter, 3);
        assert_eq!(capture.take(), "");
        fail(&limiter, 1);
        let line = capture.take();
        assert!(line.contains("ERROR"), "{line}");
        assert!(line.contains(SIGN_IN_ALERT), "{line}");
        assert!(line.contains("threshold=3"), "{line}");
        // It refuses nothing, and it does not repeat within the hour.
        fail(&limiter, 3);
        assert_eq!(capture.take(), "");
        clock.advance(HOUR);
    }

    // Sign-up: running requests hold both places, and no account exists yet.
    let running = [
        limiter.sign_up(ip(1)).unwrap(),
        limiter.sign_up(ip(2)).unwrap(),
    ];
    assert!(limiter.sign_up(ip(3)).is_err());
    assert_eq!(capture.take(), "");

    for place in running {
        place.made();
    }
    assert!(limiter.sign_up(ip(3)).is_err());
    let line = capture.take();
    assert!(line.contains("ERROR"), "{line}");
    assert!(line.contains(SIGN_UP_ALERT), "{line}");
    assert!(limiter.sign_up(ip(3)).is_err());
    assert_eq!(capture.take(), "");

    // The next hour has its own alert.
    clock.advance(HOUR);
    for n in 4..6 {
        limiter.sign_up(ip(n)).unwrap().made();
    }
    assert!(limiter.sign_up(ip(6)).is_err());
    assert!(capture.take().contains(SIGN_UP_ALERT));
}
