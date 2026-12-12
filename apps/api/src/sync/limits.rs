//! Request rate limits of the sync routes (ADR-0002 question Q8).
//!
//! The counters are in memory and slide: a request counts for 60 seconds after
//! it is accepted. They reset when the API restarts. A refused request counts
//! nothing. The daily event quota is in the database ([`super::store`]).

use std::collections::{HashMap, VecDeque};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::{Duration, Instant};

use uuid::Uuid;

/// Push requests that one user can make each minute.
pub const PUSH_PER_MINUTE: usize = 60;
/// Pull requests that one user can make each minute.
pub const PULL_PER_MINUTE: usize = 60;

const WINDOW: Duration = Duration::from_secs(60);
/// Remove the users with no request left after this many requests.
const GC_EVERY: u64 = 256;

/// Which limit a request uses.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Direction {
    /// `POST /api/v1/sync/events`.
    Push,
    /// `GET /api/v1/sync/events`.
    Pull,
}

impl Direction {
    /// The limit name in the log.
    pub fn name(self) -> &'static str {
        match self {
            Self::Push => "sync_push",
            Self::Pull => "sync_pull",
        }
    }

    fn per_minute(self) -> usize {
        match self {
            Self::Push => PUSH_PER_MINUTE,
            Self::Pull => PULL_PER_MINUTE,
        }
    }
}

#[derive(Debug, Default)]
struct Counters {
    requests: HashMap<(Uuid, Direction), VecDeque<Instant>>,
    calls: u64,
}

/// The counters. Clones share them.
#[derive(Debug, Clone, Default)]
pub struct RateLimiter(Arc<Mutex<Counters>>);

impl RateLimiter {
    /// Count one request of `user` at `now`. The error is the number of whole
    /// seconds until a request can pass, at least 1.
    pub fn admit(&self, now: Instant, user: Uuid, direction: Direction) -> Result<(), u64> {
        // A panic cannot leave the counters half changed, so poison is not a fault.
        let mut counters = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        let old = |at: &Instant| now.saturating_duration_since(*at) >= WINDOW;
        counters.calls += 1;
        if counters.calls.is_multiple_of(GC_EVERY) {
            counters
                .requests
                .retain(|_, times| times.back().is_some_and(|at| !old(at)));
        }
        let times = counters.requests.entry((user, direction)).or_default();
        while times.front().is_some_and(old) {
            times.pop_front();
        }
        if times.len() >= direction.per_minute()
            && let Some(oldest) = times.front()
        {
            let wait = WINDOW.saturating_sub(now.saturating_duration_since(*oldest));
            let seconds = wait.as_secs() + u64::from(wait.subsec_nanos() > 0);
            return Err(seconds.max(1));
        }
        times.push_back(now);
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fill(limiter: &RateLimiter, now: Instant, user: Uuid, direction: Direction, count: usize) {
        for n in 0..count {
            assert_eq!(limiter.admit(now, user, direction), Ok(()), "request {n}");
        }
    }

    #[test]
    fn the_limits_are_the_values_of_adr_0002() {
        assert_eq!(Direction::Push.per_minute(), 60);
        assert_eq!(Direction::Pull.per_minute(), 60);
    }

    #[test]
    fn request_61_in_a_minute_is_refused_with_the_wait() {
        let limiter = RateLimiter::default();
        let user = Uuid::from_u128(1);
        let start = Instant::now();
        fill(&limiter, start, user, Direction::Push, 60);
        let at = |ms| start + Duration::from_millis(ms);
        assert_eq!(limiter.admit(start, user, Direction::Push), Err(60));
        assert_eq!(limiter.admit(at(100), user, Direction::Push), Err(60));
        assert_eq!(limiter.admit(at(59_000), user, Direction::Push), Err(1));
        assert_eq!(limiter.admit(at(59_999), user, Direction::Push), Err(1));
        // The refused requests did not count, so the window is free again.
        fill(&limiter, at(60_000), user, Direction::Push, 60);
    }

    #[test]
    fn each_user_and_direction_has_its_own_count() {
        let limiter = RateLimiter::default();
        let (first, second) = (Uuid::from_u128(1), Uuid::from_u128(2));
        let now = Instant::now();
        fill(&limiter, now, first, Direction::Push, 60);
        fill(&limiter, now, first, Direction::Pull, 60);
        fill(&limiter, now, second, Direction::Push, 60);
        assert!(limiter.admit(now, first, Direction::Pull).is_err());
    }

    #[test]
    fn users_with_no_recent_request_are_removed() {
        let limiter = RateLimiter::default();
        let start = Instant::now();
        for n in 0..10 {
            fill(&limiter, start, Uuid::from_u128(n), Direction::Push, 1);
        }
        let later = start + WINDOW;
        for _ in 0..GC_EVERY {
            let _ = limiter.admit(later, Uuid::from_u128(99), Direction::Pull);
        }
        assert_eq!(limiter.0.lock().unwrap().requests.len(), 1);
    }
}
