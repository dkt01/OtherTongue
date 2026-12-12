//! The sliding window that each in-memory limit uses: the mail limits, the
//! sync limits and the limits of the sign-in routes.
//!
//! The caller gives the time, so a test needs no sleep.

use std::collections::VecDeque;
use std::time::{Duration, Instant};

/// The times of the events inside a window, oldest first. An event counts for
/// one `span` after it happened.
#[derive(Debug, Default)]
pub(crate) struct Window(VecDeque<Instant>);

impl Window {
    /// Forget the events that are older than `span`, then count the rest.
    pub(crate) fn count(&mut self, now: Instant, span: Duration) -> usize {
        while let Some(&oldest) = self.0.front() {
            if now.saturating_duration_since(oldest) >= span {
                self.0.pop_front();
            } else {
                break;
            }
        }
        self.0.len()
    }

    /// Count an event at `now` and return the number of events.
    pub(crate) fn push(&mut self, now: Instant) -> usize {
        self.0.push_back(now);
        self.0.len()
    }

    /// `None` when the window holds fewer than `max` events. Otherwise the
    /// whole seconds until the oldest one leaves, at least 1.
    pub(crate) fn wait(&mut self, now: Instant, span: Duration, max: usize) -> Option<u64> {
        if self.count(now, span) < max {
            return None;
        }
        // With `max` 0 there is no oldest event: the wait is one window.
        let age = self
            .0
            .front()
            .map_or(Duration::ZERO, |&at| now.saturating_duration_since(at));
        Some(whole_seconds(span.saturating_sub(age)))
    }

    /// Keep only the `max` newest events, for a count that needs no more.
    pub(crate) fn keep_newest(&mut self, max: usize) {
        while self.0.len() > max {
            self.0.pop_front();
        }
    }

    /// The events that the last [`Window::count`] or [`Window::push`] left.
    #[cfg(test)]
    pub(crate) fn len(&self) -> usize {
        self.0.len()
    }
}

/// A wait as the value of `Retry-After`: whole seconds, rounded up, at least 1.
pub(crate) fn whole_seconds(wait: Duration) -> u64 {
    (wait.as_secs() + u64::from(wait.subsec_nanos() > 0)).max(1)
}

#[cfg(test)]
mod tests {
    use super::*;

    const SPAN: Duration = Duration::from_secs(60);

    #[test]
    fn an_event_counts_for_one_span() {
        let mut window = Window::default();
        let start = Instant::now();
        assert_eq!(window.push(start), 1);
        assert_eq!(window.push(start + Duration::from_secs(30)), 2);
        assert_eq!(
            window.count(start + SPAN - Duration::from_millis(1), SPAN),
            2
        );
        assert_eq!(window.count(start + SPAN, SPAN), 1);
        assert_eq!(window.count(start + SPAN * 2, SPAN), 0);
    }

    #[test]
    fn a_full_window_gives_the_wait_until_the_oldest_event_leaves() {
        let mut window = Window::default();
        let start = Instant::now();
        window.push(start);
        assert_eq!(window.wait(start, SPAN, 2), None);
        window.push(start + Duration::from_secs(10));
        let at = |ms| start + Duration::from_millis(ms);
        assert_eq!(window.wait(at(10_000), SPAN, 2), Some(50));
        assert_eq!(window.wait(at(10_001), SPAN, 2), Some(50));
        assert_eq!(window.wait(at(59_999), SPAN, 2), Some(1));
        assert_eq!(window.wait(at(60_000), SPAN, 2), None);
    }

    #[test]
    fn a_wait_is_rounded_up_and_at_least_one_second() {
        assert_eq!(whole_seconds(Duration::ZERO), 1);
        assert_eq!(whole_seconds(Duration::from_millis(1001)), 2);
        assert_eq!(whole_seconds(Duration::from_secs(5)), 5);
    }
}
