//! Each limit of `docs/specs/auth.md` section 6.2, with the values of the
//! server and a test clock: the refusal, the wait and the end of the window.

use std::net::IpAddr;

use super::*;

fn server() -> (Limiter, Clock) {
    let clock = Clock::manual();
    (Limiter::new(RateLimits::alpha1(), clock.clone()), clock)
}

fn ip(n: u32) -> ClientIp {
    ClientIp::new(IpAddr::from(std::net::Ipv4Addr::from_bits(0x0a00_0000 + n)))
}

fn user(n: u128) -> Uuid {
    Uuid::from_u128(n)
}

fn seconds(n: u64) -> Duration {
    Duration::from_secs(n)
}

fn refusal(limit: &'static str, retry_after: u64) -> Refused {
    Refused { limit, retry_after }
}

/// The refusal of a sign-in, if the limits refuse it. An attempt that passes
/// is dropped, so it counts nothing.
fn sign_in_refusal(limiter: &Limiter, name: &str, from: ClientIp) -> Option<Refused> {
    limiter.sign_in(name, from, false).err()
}

fn fail_sign_in(limiter: &Limiter, name: &str, from: ClientIp) {
    limiter.sign_in(name, from, false).unwrap().failed();
}

#[test]
fn the_values_are_those_of_section_6_2() {
    let limits = RateLimits::alpha1();
    let rate = |max, window| Rate {
        max,
        window: seconds(window),
    };
    let delay = Delay {
        free: 5,
        window: seconds(15 * 60),
        first: seconds(1),
        max: seconds(15 * 60),
    };
    assert_eq!(limits.per_ip, rate(10, 60));
    assert_eq!(limits.sign_in_delay, delay);
    assert_eq!(limits.account_cap, rate(100, 3600));
    assert_eq!(limits.sign_up_per_ip, rate(5, 86_400));
    assert_eq!(limits.sign_up_global, rate(20, 3600));
    assert_eq!(limits.reset_request, rate(3, 3600));
    assert_eq!(limits.step_up_delay, delay);
    assert_eq!(limits.recovery_sets, rate(5, 86_400));
    assert_eq!(limits.sign_in_alert, rate(1000, 3600));
    assert_eq!(limits.review_writes, rate(120, 60));
    assert_eq!(limits.review_clips, rate(60, 60));
    assert_eq!(limits.review_clips_at_once, 4);
    assert_eq!(Limiter::default().limits(), limits);
}

#[test]
fn a_client_gets_10_requests_a_minute_on_each_route() {
    let (limiter, clock) = server();
    let routes = [
        Route::SignUp,
        Route::Login,
        Route::Recover,
        Route::RecoveryCodes,
        Route::Email,
        Route::VerifyEmail,
        Route::ResetRequest,
        Route::ResetConfirm,
    ];
    for route in routes {
        for n in 0..10 {
            assert_eq!(limiter.request(route, ip(1)), Ok(()), "{route:?} {n}");
        }
        assert_eq!(limiter.request(route, ip(1)), Err(refusal("per_ip", 60)));
        // Another client has its own count.
        assert_eq!(limiter.request(route, ip(2)), Ok(()));
    }
    clock.advance(seconds(59));
    assert_eq!(
        limiter.request(Route::Login, ip(1)),
        Err(refusal("per_ip", 1))
    );
    clock.advance(seconds(1));
    // The refused requests did not count.
    for _ in 0..10 {
        assert_eq!(limiter.request(Route::Login, ip(1)), Ok(()));
    }
}

#[test]
fn the_sign_in_delay_starts_after_5_failures_and_doubles_up_to_15_minutes() {
    let (limiter, clock) = server();
    for _ in 0..4 {
        fail_sign_in(&limiter, "ravi", ip(1));
        assert_eq!(sign_in_refusal(&limiter, "ravi", ip(1)), None);
    }
    for wait in [1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 900] {
        fail_sign_in(&limiter, "ravi", ip(1));
        assert_eq!(
            sign_in_refusal(&limiter, "ravi", ip(1)),
            Some(refusal("sign_in_delay", wait))
        );
        clock.advance(seconds(wait - 1));
        assert_eq!(
            sign_in_refusal(&limiter, "ravi", ip(1)),
            Some(refusal("sign_in_delay", 1))
        );
        // Another name and another client have no delay.
        assert_eq!(sign_in_refusal(&limiter, "asha", ip(1)), None);
        assert_eq!(sign_in_refusal(&limiter, "ravi", ip(2)), None);
        clock.advance(seconds(1));
        assert_eq!(sign_in_refusal(&limiter, "ravi", ip(1)), None);
        // The cap of the name is another limit: keep it out of this test.
        limiter.lock().0.account.clear();
    }
    // The refusal of 15 minutes and the window of the last failure end
    // together, so the entry ends and the failures start again (section 6).
    for _ in 0..4 {
        fail_sign_in(&limiter, "ravi", ip(1));
        assert_eq!(sign_in_refusal(&limiter, "ravi", ip(1)), None);
    }
}

#[test]
fn a_successful_sign_in_clears_the_delay_of_its_pair() {
    let (limiter, clock) = server();
    for _ in 0..5 {
        fail_sign_in(&limiter, "ravi", ip(1));
    }
    clock.advance(seconds(1));
    limiter.sign_in("ravi", ip(1), false).unwrap().succeeded();
    for _ in 0..4 {
        fail_sign_in(&limiter, "ravi", ip(1));
        assert_eq!(sign_in_refusal(&limiter, "ravi", ip(1)), None);
    }
}

#[test]
fn a_failure_counts_for_15_minutes() {
    let (limiter, clock) = server();
    for _ in 0..4 {
        fail_sign_in(&limiter, "ravi", ip(1));
    }
    clock.advance(seconds(15 * 60));
    for _ in 0..4 {
        fail_sign_in(&limiter, "ravi", ip(1));
        assert_eq!(sign_in_refusal(&limiter, "ravi", ip(1)), None);
    }
}

#[test]
fn the_delay_starts_again_after_15_minutes_without_a_failure() {
    let (limiter, clock) = server();
    for _ in 0..7 {
        fail_sign_in(&limiter, "ravi", ip(1));
        clock.advance(seconds(10));
    }
    clock.advance(seconds(15 * 60));
    for _ in 0..5 {
        fail_sign_in(&limiter, "ravi", ip(1));
    }
    assert_eq!(
        sign_in_refusal(&limiter, "ravi", ip(1)),
        Some(refusal("sign_in_delay", 1))
    );
}

/// 100 failures of `name`, each from another client.
fn fill_the_cap(limiter: &Limiter, name: &str) {
    for n in 0..100 {
        fail_sign_in(limiter, name, ip(1000 + n));
    }
}

#[test]
fn the_cap_refuses_a_name_for_the_rest_of_the_hour() {
    let (limiter, clock) = server();
    fill_the_cap(&limiter, "ravi");
    assert_eq!(
        sign_in_refusal(&limiter, "ravi", ip(1)),
        Some(refusal("account_cap", 3600))
    );
    assert_eq!(sign_in_refusal(&limiter, "asha", ip(1)), None);
    clock.advance(seconds(3599));
    assert_eq!(
        sign_in_refusal(&limiter, "ravi", ip(1)),
        Some(refusal("account_cap", 1))
    );
    clock.advance(seconds(1));
    assert_eq!(sign_in_refusal(&limiter, "ravi", ip(1)), None);
}

#[test]
fn a_known_device_passes_the_cap_and_does_not_count_toward_it() {
    let (limiter, clock) = server();
    // 200 failures with a known device count nothing for the cap.
    for n in 0..200 {
        limiter.sign_in("ravi", ip(n), true).unwrap().failed();
    }
    assert_eq!(sign_in_refusal(&limiter, "ravi", ip(500)), None);
    fill_the_cap(&limiter, "ravi");
    assert!(sign_in_refusal(&limiter, "ravi", ip(500)).is_some());
    // The known device is not refused by the cap, but its failures count
    // toward the delay.
    for _ in 0..5 {
        limiter.sign_in("ravi", ip(500), true).unwrap().failed();
    }
    assert_eq!(
        limiter.sign_in("ravi", ip(500), true).err(),
        Some(refusal("sign_in_delay", 1))
    );
    // Without the device, the longer of the two waits is the answer.
    assert_eq!(
        sign_in_refusal(&limiter, "ravi", ip(500)),
        Some(refusal("account_cap", 3600))
    );
    clock.advance(seconds(1));
    assert!(limiter.sign_in("ravi", ip(500), true).is_ok());
}

#[test]
fn a_client_makes_5_accounts_a_day_and_a_refused_attempt_counts_nothing() {
    let (limiter, clock) = server();
    for _ in 0..30 {
        drop(limiter.sign_up(ip(1)).unwrap());
    }
    for _ in 0..5 {
        limiter.sign_up(ip(1)).unwrap().made();
    }
    assert_eq!(
        limiter.sign_up(ip(1)).err(),
        Some(refusal("sign_up_per_ip", 86_400))
    );
    assert!(limiter.sign_up(ip(2)).is_ok());
    clock.advance(seconds(86_399));
    assert_eq!(
        limiter.sign_up(ip(1)).err(),
        Some(refusal("sign_up_per_ip", 1))
    );
    clock.advance(seconds(1));
    assert!(limiter.sign_up(ip(1)).is_ok());
}

#[test]
fn all_clients_make_20_accounts_an_hour() {
    let (limiter, clock) = server();
    for n in 0..20 {
        limiter.sign_up(ip(n)).unwrap().made();
    }
    assert_eq!(
        limiter.sign_up(ip(100)).err(),
        Some(refusal("sign_up_global", 3600))
    );
    clock.advance(seconds(3600));
    assert!(limiter.sign_up(ip(100)).is_ok());
}

#[test]
fn a_name_gets_3_reset_requests_an_hour() {
    let (limiter, clock) = server();
    for _ in 0..3 {
        assert_eq!(limiter.reset_request("username:ravi"), Ok(()));
    }
    assert_eq!(
        limiter.reset_request("username:ravi"),
        Err(refusal("reset_request", 3600))
    );
    assert_eq!(limiter.reset_request("username:asha"), Ok(()));
    clock.advance(seconds(3600));
    assert_eq!(limiter.reset_request("username:ravi"), Ok(()));
}

#[test]
fn wrong_current_passwords_get_the_doubling_delay() {
    let (limiter, clock) = server();
    for _ in 0..5 {
        limiter.step_up(user(1)).unwrap().failed();
    }
    assert_eq!(
        limiter.step_up(user(1)).err(),
        Some(refusal("step_up_delay", 1))
    );
    assert!(limiter.step_up(user(2)).is_ok());
    clock.advance(seconds(1));
    limiter.step_up(user(1)).unwrap().failed();
    assert_eq!(
        limiter.step_up(user(1)).err(),
        Some(refusal("step_up_delay", 2))
    );
    // The end of the window: 15 minutes after the last failure.
    clock.advance(seconds(15 * 60));
    for _ in 0..4 {
        limiter.step_up(user(1)).unwrap().failed();
        assert!(limiter.step_up(user(1)).is_ok());
    }
    // A correct password clears the count.
    limiter.step_up(user(1)).unwrap().succeeded();
    for _ in 0..4 {
        limiter.step_up(user(1)).unwrap().failed();
    }
    assert!(limiter.step_up(user(1)).is_ok());
}

#[test]
fn a_user_gets_5_new_sets_of_recovery_codes_a_day() {
    let (limiter, clock) = server();
    for _ in 0..10 {
        drop(limiter.recovery_set(user(1)).unwrap());
    }
    for _ in 0..5 {
        limiter.recovery_set(user(1)).unwrap().made();
    }
    assert_eq!(
        limiter.recovery_set(user(1)).err(),
        Some(refusal("recovery_sets", 86_400))
    );
    assert!(limiter.recovery_set(user(2)).is_ok());
    clock.advance(seconds(86_400));
    assert!(limiter.recovery_set(user(1)).is_ok());
}

/// Requests that run at the same time cannot pass a limit together: a running
/// one holds a place.
#[test]
fn running_requests_hold_a_place_until_they_end() {
    let (limiter, _clock) = server();

    let running: Vec<_> = (0..5)
        .map(|_| limiter.sign_in("ravi", ip(1), false).unwrap())
        .collect();
    assert_eq!(
        sign_in_refusal(&limiter, "ravi", ip(1)),
        Some(refusal("sign_in_delay", 1))
    );
    drop(running);
    assert_eq!(sign_in_refusal(&limiter, "ravi", ip(1)), None);

    let running: Vec<_> = (0..100)
        .map(|n| limiter.sign_in("asha", ip(n), false).unwrap())
        .collect();
    assert_eq!(
        sign_in_refusal(&limiter, "asha", ip(200)),
        Some(refusal("account_cap", 1))
    );
    drop(running);
    assert_eq!(sign_in_refusal(&limiter, "asha", ip(200)), None);

    let running: Vec<_> = (0..5).map(|_| limiter.sign_up(ip(1)).unwrap()).collect();
    assert_eq!(
        limiter.sign_up(ip(1)).err(),
        Some(refusal("sign_up_per_ip", 1))
    );
    drop(running);

    let running: Vec<_> = (0..5).map(|_| limiter.step_up(user(1)).unwrap()).collect();
    assert!(limiter.step_up(user(1)).is_err());
    drop(running);
    assert!(limiter.step_up(user(1)).is_ok());

    let running: Vec<_> = (0..5)
        .map(|_| limiter.recovery_set(user(1)).unwrap())
        .collect();
    assert!(limiter.recovery_set(user(1)).is_err());
    drop(running);
}

/// After the first delay, one attempt runs at a time.
#[test]
fn after_a_delay_one_attempt_runs_at_a_time() {
    let (limiter, clock) = server();
    for _ in 0..5 {
        fail_sign_in(&limiter, "ravi", ip(1));
    }
    clock.advance(seconds(1));
    let one = limiter.sign_in("ravi", ip(1), false).unwrap();
    assert!(sign_in_refusal(&limiter, "ravi", ip(1)).is_some());
    drop(one);
    assert_eq!(sign_in_refusal(&limiter, "ravi", ip(1)), None);
}

#[test]
fn entries_that_ended_are_removed_every_10_minutes() {
    let (limiter, clock) = server();
    limiter.request(Route::Login, ip(1)).unwrap();
    limiter.reset_request("username:ravi").unwrap();
    fail_sign_in(&limiter, "ravi", ip(1));
    limiter.step_up(user(1)).unwrap().failed();
    limiter.sign_up(ip(1)).unwrap().made();
    limiter.recovery_set(user(1)).unwrap().made();

    // Ten minutes: the minute window and the empty entry are over.
    clock.advance(SWEEP_EVERY);
    {
        let (state, _) = limiter.lock();
        assert!(state.per_ip.is_empty());
        assert_eq!(state.recovery_sets.len(), 1);
        assert_eq!(state.sign_in.len(), 1);
        assert_eq!(state.account.len(), 1);
    }
    // A day: all windows are over.
    clock.advance(DAY);
    let (state, _) = limiter.lock();
    assert!(state.sign_in.is_empty());
    assert!(state.account.is_empty());
    assert!(state.sign_up_per_ip.is_empty());
    assert!(state.reset_request.is_empty());
    assert!(state.step_up.is_empty());
    assert!(state.recovery_sets.is_empty());
}

/// A request that counts nothing leaves no entry until the next sweep.
#[test]
fn a_dropped_request_leaves_no_entry() {
    let (limiter, _clock) = server();
    drop(limiter.sign_in("ravi", ip(1), false).unwrap());
    drop(limiter.sign_up(ip(1)).unwrap());
    drop(limiter.step_up(user(1)).unwrap());
    drop(limiter.recovery_set(user(1)).unwrap());
    {
        let (state, _) = limiter.lock();
        assert!(state.sign_in.is_empty());
        assert!(state.account.is_empty());
        assert!(state.sign_up_per_ip.is_empty());
        assert!(state.step_up.is_empty());
        assert!(state.recovery_sets.is_empty());
    }
    // An entry that holds a failure stays.
    fail_sign_in(&limiter, "ravi", ip(1));
    drop(limiter.sign_in("ravi", ip(1), false).unwrap());
    let (state, _) = limiter.lock();
    assert_eq!(state.sign_in.len(), 1);
    assert_eq!(state.account.len(), 1);
}

/// A refusal makes no entry, so a refused flood does not grow the memory.
#[test]
fn a_refused_request_adds_no_entry() {
    let (limiter, _clock) = server();
    for n in 0..20 {
        limiter.sign_up(ip(n)).unwrap().made();
    }
    for n in 100..200 {
        assert!(limiter.sign_up(ip(n)).is_err());
    }
    assert_eq!(limiter.lock().0.sign_up_per_ip.len(), 20);
}

#[test]
fn a_user_runs_4_clip_reads_at_once() {
    let (limiter, _) = server();
    let mut slots: Vec<ClipSlot> = (0..4)
        .map(|_| limiter.review_clip_slot(user(1)).unwrap())
        .collect();
    assert_eq!(
        limiter.review_clip_slot(user(1)).err(),
        Some(refusal("review_clips_at_once", 1))
    );
    assert!(limiter.review_clip_slot(user(2)).is_ok());
    slots.pop();
    slots.push(limiter.review_clip_slot(user(1)).unwrap());
    assert!(limiter.review_clip_slot(user(1)).is_err());
    drop(slots);
    assert!(limiter.lock().0.clips_running.is_empty());
}
