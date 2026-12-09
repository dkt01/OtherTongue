//! Mail budgets and limits (ADR-0004 section 3), kept in memory.
//!
//! Every window slides: a mail counts for one hour (hourly limits) or 24 hours
//! (daily budgets) after it is accepted. The state resets when the API restarts.
//! Logs carry user IDs only, never addresses.

use std::collections::{HashMap, VecDeque};
use std::time::{Duration, Instant};

use uuid::Uuid;

const HOUR: Duration = Duration::from_secs(3600);
const DAY: Duration = Duration::from_secs(24 * 3600);

/// Remove the oldest entries of the maps when they grow past this many users.
const GC_EVERY: u64 = 256;

/// The kinds of security notice (ADR-0004 section 3).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum NoticeKind {
    /// The password changed.
    PasswordChanged,
    /// A password reset finished.
    PasswordReset,
    /// A recovery code was used.
    RecoveryCodeUsed,
    /// A new set of recovery codes was made.
    RecoveryCodesRenewed,
    /// The address changed. This notice goes to the old address.
    AddressChanged,
}

/// Which budget a mail uses.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Class {
    /// Password reset link. Shares the daily budget with [`Class::AddressInUse`].
    Reset,
    /// "Address already in use" notice. Shares the daily budget with [`Class::Reset`].
    AddressInUse,
    /// Verification link. Has its own daily budget.
    Verification,
    /// Security notice. Has its own reserved daily budget.
    Notice(NoticeKind),
}

/// Why a mail was not accepted. No variant holds an address or a token.
#[derive(Debug, Clone, Copy, PartialEq, Eq, thiserror::Error)]
pub enum Refusal {
    /// 3 mails each hour to one address.
    #[error("hourly limit for this destination reached")]
    DestinationHourly,
    /// 5 mails each hour to one user.
    #[error("hourly limit for this user reached")]
    UserHourly,
    /// The daily budget of this mail type is used up.
    #[error("daily budget reached")]
    DailyBudget,
    /// The user has had 10 notices today and this is not the first of its kind.
    #[error("daily notice cap for this user reached")]
    NoticeUserCap,
    /// The destination address is not valid.
    #[error("invalid destination address")]
    InvalidAddress,
    /// The send queue is full.
    #[error("send queue full")]
    QueueFull,
}

/// Limit numbers. [`Budgets::default`] holds the values of ADR-0004.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Budgets {
    /// Mails to one address each hour.
    pub per_destination_hour: usize,
    /// Mails to one user each hour.
    pub per_user_hour: usize,
    /// Reset and "address in use" mails each day.
    pub reset_day: usize,
    /// Verification mails each day.
    pub verification_day: usize,
    /// Security notices each day, all users.
    pub notice_day: usize,
    /// Security notices each day to one user.
    pub notice_user_day: usize,
}

impl Default for Budgets {
    fn default() -> Self {
        Self {
            per_destination_hour: 3,
            per_user_hour: 5,
            reset_day: 100,
            verification_day: 100,
            notice_day: 200,
            notice_user_day: 10,
        }
    }
}

/// Times of the mails accepted inside a window.
#[derive(Debug, Default)]
struct Window(VecDeque<Instant>);

impl Window {
    fn count(&mut self, now: Instant, span: Duration) -> usize {
        while let Some(&oldest) = self.0.front() {
            if now.saturating_duration_since(oldest) >= span {
                self.0.pop_front();
            } else {
                break;
            }
        }
        self.0.len()
    }

    fn push(&mut self, now: Instant) -> usize {
        self.0.push_back(now);
        self.0.len()
    }
}

/// All counters.
#[derive(Debug)]
pub struct Limits {
    budgets: Budgets,
    per_destination: HashMap<String, Window>,
    per_user: HashMap<Uuid, Window>,
    reset_day: Window,
    verification_day: Window,
    notice_day: Window,
    notice_user_day: HashMap<Uuid, Window>,
    first_notice: HashMap<(Uuid, NoticeKind), Instant>,
    calls: u64,
}

impl Limits {
    /// Empty counters with these limits.
    pub fn new(budgets: Budgets) -> Self {
        Self {
            budgets,
            per_destination: HashMap::new(),
            per_user: HashMap::new(),
            reset_day: Window::default(),
            verification_day: Window::default(),
            notice_day: Window::default(),
            notice_user_day: HashMap::new(),
            first_notice: HashMap::new(),
            calls: 0,
        }
    }

    /// Check all limits for one mail and, if it passes, count it.
    /// `destination` is the lowercase address. A refused mail counts nothing.
    pub fn admit(
        &mut self,
        now: Instant,
        user: Uuid,
        destination: &str,
        class: Class,
    ) -> Result<(), Refusal> {
        self.calls += 1;
        if self.calls.is_multiple_of(GC_EVERY) {
            self.collect_garbage(now);
        }
        match class {
            Class::Notice(kind) => self.admit_notice(now, user, kind),
            Class::Reset | Class::AddressInUse | Class::Verification => {
                self.admit_link_mail(now, user, destination, class)
            }
        }
    }

    fn admit_link_mail(
        &mut self,
        now: Instant,
        user: Uuid,
        destination: &str,
        class: Class,
    ) -> Result<(), Refusal> {
        let b = self.budgets;
        let (daily, daily_limit, name) = if class == Class::Verification {
            (
                &mut self.verification_day,
                b.verification_day,
                "verification",
            )
        } else {
            (&mut self.reset_day, b.reset_day, "reset")
        };
        // Check everything first, so a refusal counts nothing.
        let per_destination = self
            .per_destination
            .entry(destination.to_string())
            .or_default();
        if per_destination.count(now, HOUR) >= b.per_destination_hour {
            return Err(Refusal::DestinationHourly);
        }
        let per_user = self.per_user.entry(user).or_default();
        if per_user.count(now, HOUR) >= b.per_user_hour {
            return Err(Refusal::UserHourly);
        }
        if daily.count(now, DAY) >= daily_limit {
            tracing::error!(
                budget = name,
                limit = daily_limit,
                "mail budget used up (100%)"
            );
            return Err(Refusal::DailyBudget);
        }
        per_destination.push(now);
        per_user.push(now);
        let used = daily.push(now);
        alert_on_budget(name, used, daily_limit);
        Ok(())
    }

    fn admit_notice(&mut self, now: Instant, user: Uuid, kind: NoticeKind) -> Result<(), Refusal> {
        let b = self.budgets;
        let first = self
            .first_notice
            .get(&(user, kind))
            .is_none_or(|at| now.saturating_duration_since(*at) >= DAY);
        let user_day = self.notice_user_day.entry(user).or_default();
        if !first {
            if user_day.count(now, DAY) >= b.notice_user_day {
                tracing::error!(%user, "user reached the daily security notice cap");
                return Err(Refusal::NoticeUserCap);
            }
            if self.notice_day.count(now, DAY) >= b.notice_day {
                tracing::error!(
                    limit = b.notice_day,
                    "security notice budget used up (100%)"
                );
                return Err(Refusal::DailyBudget);
            }
        }
        // The first notice of each kind each day is always accepted and counted.
        if user_day.push(now) == b.notice_user_day {
            tracing::error!(%user, "user reached the daily security notice cap");
        }
        alert_on_budget("notice", self.notice_day.push(now), b.notice_day);
        if first {
            self.first_notice.insert((user, kind), now);
        }
        Ok(())
    }

    /// Drop windows with nothing left, so memory stays small.
    fn collect_garbage(&mut self, now: Instant) {
        self.per_destination.retain(|_, w| w.count(now, HOUR) > 0);
        self.per_user.retain(|_, w| w.count(now, HOUR) > 0);
        self.notice_user_day.retain(|_, w| w.count(now, DAY) > 0);
        self.first_notice
            .retain(|_, at| now.saturating_duration_since(*at) < DAY);
    }
}

/// Log an alert when a budget reaches 80% and when it reaches 100%.
fn alert_on_budget(name: &str, used: usize, limit: usize) {
    if used == limit {
        tracing::error!(budget = name, used, limit, "mail budget reached 100%");
    } else if used == (limit * 4).div_ceil(5) {
        tracing::warn!(budget = name, used, limit, "mail budget reached 80%");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn user(n: u128) -> Uuid {
        Uuid::from_u128(n)
    }

    fn small() -> Budgets {
        Budgets {
            per_destination_hour: 3,
            per_user_hour: 5,
            reset_day: 10,
            verification_day: 10,
            notice_day: 4,
            notice_user_day: 2,
        }
    }

    #[test]
    fn a_destination_gets_three_mails_an_hour() {
        let mut l = Limits::new(Budgets::default());
        let t = Instant::now();
        for _ in 0..3 {
            assert_eq!(l.admit(t, user(1), "a@x.test", Class::Reset), Ok(()));
        }
        assert_eq!(
            l.admit(t, user(1), "a@x.test", Class::Verification),
            Err(Refusal::DestinationHourly)
        );
        // Another address of the same user is still fine.
        assert_eq!(l.admit(t, user(1), "b@x.test", Class::Reset), Ok(()));
        // After an hour the window is free.
        let later = t + HOUR;
        assert_eq!(l.admit(later, user(1), "a@x.test", Class::Reset), Ok(()));
    }

    #[test]
    fn a_user_gets_five_mails_an_hour() {
        let mut l = Limits::new(Budgets::default());
        let t = Instant::now();
        for n in 0..5 {
            assert_eq!(
                l.admit(t, user(1), &format!("{n}@x.test"), Class::Reset),
                Ok(())
            );
        }
        assert_eq!(
            l.admit(t, user(1), "new@x.test", Class::Reset),
            Err(Refusal::UserHourly)
        );
        assert_eq!(l.admit(t, user(2), "new@x.test", Class::Reset), Ok(()));
    }

    #[test]
    fn reset_and_address_in_use_share_a_budget_and_verification_has_its_own() {
        let mut l = Limits::new(small());
        let t = Instant::now();
        for n in 0..10 {
            let class = if n % 2 == 0 {
                Class::Reset
            } else {
                Class::AddressInUse
            };
            assert_eq!(l.admit(t, user(n), "d@x.test", class), Ok(()), "{n}");
            // Spread the destination limit out in time.
            l.per_destination.clear();
        }
        assert_eq!(
            l.admit(t, user(50), "e@x.test", Class::Reset),
            Err(Refusal::DailyBudget)
        );
        assert_eq!(
            l.admit(t, user(50), "e@x.test", Class::AddressInUse),
            Err(Refusal::DailyBudget)
        );
        assert_eq!(
            l.admit(t, user(50), "e@x.test", Class::Verification),
            Ok(())
        );
        // A day later the budget is free again.
        assert_eq!(l.admit(t + DAY, user(50), "e@x.test", Class::Reset), Ok(()));
    }

    #[test]
    fn a_refused_mail_counts_nothing() {
        let mut l = Limits::new(Budgets::default());
        let t = Instant::now();
        for _ in 0..3 {
            l.admit(t, user(1), "a@x.test", Class::Reset).unwrap();
        }
        for _ in 0..10 {
            assert!(l.admit(t, user(1), "a@x.test", Class::Reset).is_err());
        }
        assert_eq!(l.reset_day.0.len(), 3);
        assert_eq!(l.per_user[&user(1)].0.len(), 3);
    }

    #[test]
    fn reset_traffic_cannot_block_notices() {
        let mut l = Limits::new(small());
        let t = Instant::now();
        for n in 0..10 {
            l.admit(t, user(n), &format!("{n}@x.test"), Class::Reset)
                .unwrap();
        }
        assert_eq!(
            l.admit(t, user(1), "a@x.test", Class::Reset),
            Err(Refusal::DailyBudget)
        );
        let notice = Class::Notice(NoticeKind::PasswordReset);
        assert_eq!(l.admit(t, user(1), "a@x.test", notice), Ok(()));
    }

    #[test]
    fn notices_have_a_user_cap_but_the_first_of_each_kind_always_goes() {
        let mut l = Limits::new(small());
        let t = Instant::now();
        let kind = |k| Class::Notice(k);
        let u = user(1);
        assert_eq!(
            l.admit(t, u, "a@x.test", kind(NoticeKind::PasswordChanged)),
            Ok(())
        );
        assert_eq!(
            l.admit(t, u, "a@x.test", kind(NoticeKind::PasswordChanged)),
            Ok(())
        );
        // Cap of 2 is reached: a repeat is refused.
        assert_eq!(
            l.admit(t, u, "a@x.test", kind(NoticeKind::PasswordChanged)),
            Err(Refusal::NoticeUserCap)
        );
        // The first notice of another kind still goes.
        assert_eq!(
            l.admit(t, u, "a@x.test", kind(NoticeKind::RecoveryCodeUsed)),
            Ok(())
        );
        assert_eq!(
            l.admit(t, u, "a@x.test", kind(NoticeKind::AddressChanged)),
            Ok(())
        );
        // Another user is not affected.
        assert_eq!(
            l.admit(t, user(2), "b@x.test", kind(NoticeKind::PasswordChanged)),
            Ok(())
        );
        // The next day the first one of a kind goes again.
        assert_eq!(
            l.admit(t + DAY, u, "a@x.test", kind(NoticeKind::PasswordChanged)),
            Ok(())
        );
    }

    #[test]
    fn the_notice_budget_stops_repeats_but_not_first_notices() {
        let mut l = Limits::new(Budgets {
            notice_user_day: 100,
            ..small()
        });
        let t = Instant::now();
        let kind = Class::Notice(NoticeKind::PasswordChanged);
        // Four users use the budget of 4.
        for n in 0..4 {
            assert_eq!(l.admit(t, user(n), "a@x.test", kind), Ok(()));
        }
        // A repeat now hits the budget.
        assert_eq!(
            l.admit(t, user(0), "a@x.test", kind),
            Err(Refusal::DailyBudget)
        );
        // A first notice of a kind still goes.
        assert_eq!(l.admit(t, user(9), "a@x.test", kind), Ok(()));
    }

    #[test]
    fn old_entries_are_collected() {
        let mut l = Limits::new(Budgets::default());
        let t = Instant::now();
        l.admit(t, user(1), "a@x.test", Class::Reset).unwrap();
        l.admit(
            t,
            user(1),
            "a@x.test",
            Class::Notice(NoticeKind::PasswordReset),
        )
        .unwrap();
        l.collect_garbage(t + DAY);
        assert!(l.per_destination.is_empty());
        assert!(l.per_user.is_empty());
        assert!(l.notice_user_day.is_empty());
        assert!(l.first_notice.is_empty());
    }
}
