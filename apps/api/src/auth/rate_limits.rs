//! The rate limits of the sign-in routes (`docs/specs/auth.md` section 6.2)
//! and of the review writes and clip reads (`docs/specs/review-portal.md`
//! section 2.9).
//!
//! The counters are in memory, so each API process has its own, and a restart
//! clears them. A key that comes from input (a username, an address) is kept
//! as its SHA-256 hash.
//!
//! A limit that counts what a request did (a failure, a new account) reserves
//! a place before the work and settles it after. So requests that run at the
//! same time cannot pass a limit together. A reservation that is dropped
//! counts nothing.

use std::collections::HashMap;
use std::collections::hash_map::Entry;
use std::hash::Hash;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::client_ip::ClientIp;
use crate::error::ApiError;
use crate::window::{Window, whole_seconds};

/// How often the limiter removes the entries that ended (section 6).
const SWEEP_EVERY: Duration = Duration::from_secs(10 * 60);
/// An alert goes to the log at most once in this time.
const ALERT_EVERY: Duration = Duration::from_secs(60 * 60);
/// The wait when only a request that is still running holds the last place.
const BUSY_WAIT: u64 = 1;

const MINUTE: Duration = Duration::from_secs(60);
const HOUR: Duration = Duration::from_secs(60 * 60);
const DAY: Duration = Duration::from_secs(24 * 60 * 60);

/// At most `max` of something in each `window`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Rate {
    /// The most that passes.
    pub max: usize,
    /// How long each one counts.
    pub window: Duration,
}

/// After `free` failures in `window`, a refusal of `first`. Each further
/// failure doubles the time, up to `max`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Delay {
    /// Failures that start the first refusal.
    pub free: usize,
    /// How long a failure counts.
    pub window: Duration,
    /// The first refusal.
    pub first: Duration,
    /// The longest refusal.
    pub max: Duration,
}

/// The values of the limits. The server uses [`RateLimits::alpha1`]. No
/// setting changes them (section 6.5): a test gives other values in code.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct RateLimits {
    /// Requests of one client to one route.
    pub per_ip: Rate,
    /// Failed sign-ins of one name from one client.
    pub sign_in_delay: Delay,
    /// Failed sign-ins of one name from all clients with no known device.
    pub account_cap: Rate,
    /// Accounts that one client makes.
    pub sign_up_per_ip: Rate,
    /// Accounts that all clients make.
    pub sign_up_global: Rate,
    /// Reset requests for one username or address.
    pub reset_request: Rate,
    /// Wrong current passwords of one user.
    pub step_up_delay: Delay,
    /// New sets of recovery codes of one user.
    pub recovery_sets: Rate,
    /// Failed sign-ins of all clients before an alert. It refuses nothing.
    pub sign_in_alert: Rate,
    /// Writes of one reviewer to the review routes, all routes together.
    pub review_writes: Rate,
    /// Requests of one account to the problem report route.
    pub report_requests: Rate,
    /// Clips that one reviewer reads. Each read hashes up to 2 MB.
    pub review_clips: Rate,
    /// Clip reads of one reviewer that run at the same time.
    pub review_clips_at_once: usize,
}

impl RateLimits {
    /// The values of section 6.2 and of the review portal spec, section 2.9.
    pub const fn alpha1() -> Self {
        const DELAY: Delay = Delay {
            free: 5,
            window: Duration::from_secs(15 * 60),
            first: Duration::from_secs(1),
            max: Duration::from_secs(15 * 60),
        };
        const fn rate(max: usize, window: Duration) -> Rate {
            Rate { max, window }
        }
        Self {
            per_ip: rate(10, MINUTE),
            sign_in_delay: DELAY,
            account_cap: rate(100, HOUR),
            sign_up_per_ip: rate(5, DAY),
            sign_up_global: rate(20, HOUR),
            reset_request: rate(3, HOUR),
            step_up_delay: DELAY,
            recovery_sets: rate(5, DAY),
            sign_in_alert: rate(1000, HOUR),
            review_writes: rate(120, MINUTE),
            review_clips: rate(60, MINUTE),
            report_requests: rate(12, MINUTE),
            review_clips_at_once: 4,
        }
    }
}

/// The clock of the limits. A test moves a manual clock by hand. Clones of a
/// manual clock move together.
#[derive(Debug, Clone, Default)]
pub struct Clock(Option<Arc<Mutex<Instant>>>);

impl Clock {
    /// The clock of the system.
    pub fn system() -> Self {
        Self(None)
    }

    /// A clock that stands still until [`Clock::advance`].
    pub fn manual() -> Self {
        Self(Some(Arc::new(Mutex::new(Instant::now()))))
    }

    /// Move a manual clock. The system clock does not move.
    pub fn advance(&self, by: Duration) {
        if let Some(now) = &self.0 {
            *now.lock().unwrap_or_else(PoisonError::into_inner) += by;
        }
    }

    fn now(&self) -> Instant {
        match &self.0 {
            Some(now) => *now.lock().unwrap_or_else(PoisonError::into_inner),
            None => Instant::now(),
        }
    }
}

/// A route with a limit for each client (section 6.2, row "Per IP").
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Route {
    /// `POST /api/v1/auth/signup`.
    SignUp,
    /// `POST /api/v1/auth/login`.
    Login,
    /// `POST /api/v1/auth/recover`.
    Recover,
    /// `POST /api/v1/auth/recovery-codes`.
    RecoveryCodes,
    /// `POST /api/v1/auth/email`.
    Email,
    /// `POST /api/v1/auth/email/verify`.
    VerifyEmail,
    /// `POST /api/v1/auth/reset/request`.
    ResetRequest,
    /// `POST /api/v1/auth/reset/confirm`.
    ResetConfirm,
}

/// A limit refused a request.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Refused {
    /// The name of the limit for the security log, never its key.
    pub limit: &'static str,
    /// Whole seconds until a request can pass, at least 1.
    pub retry_after: u64,
}

impl From<Refused> for ApiError {
    fn from(refused: Refused) -> Self {
        Self::RateLimited {
            limit: refused.limit,
            retry_after: refused.retry_after,
        }
    }
}

/// The key of a value from input: its hash.
type NameKey = [u8; 32];

fn name_key(name: &str) -> NameKey {
    Sha256::digest(name.as_bytes()).into()
}

/// Places that are used or reserved.
#[derive(Debug, Default)]
struct Quota {
    /// Places that count: one for each failure, account or set.
    used: Window,
    /// Places that running requests reserve.
    pending: usize,
}

impl Quota {
    /// `None` when a place is free.
    fn wait(&mut self, now: Instant, rate: Rate) -> Option<u64> {
        let free_of_pending = rate.max.saturating_sub(self.pending);
        if self.used.count(now, rate.window) < free_of_pending {
            return None;
        }
        Some(
            self.used
                .wait(now, rate.window, rate.max)
                .unwrap_or(BUSY_WAIT),
        )
    }

    fn settle(&mut self, now: Instant, used: bool) {
        self.pending = self.pending.saturating_sub(1);
        if used {
            self.used.push(now);
        }
    }

    fn ended(&mut self, now: Instant, rate: Rate) -> bool {
        self.pending == 0 && self.used.count(now, rate.window) == 0
    }
}

/// The failures of one key and the refusal that they caused. It grows until
/// the entry ends: no failure for a window, and no refusal.
#[derive(Debug, Default)]
struct Backoff {
    /// The newest failures of the window, at most `free` of them.
    failures: Window,
    /// How long the last refusal is. `None` until the failures reach `free`.
    delay: Option<Duration>,
    /// When the last refusal ends.
    until: Option<Instant>,
    /// Attempts that are running.
    pending: usize,
}

impl Backoff {
    /// `None` when an attempt can run now. When the next failure would refuse,
    /// one attempt runs at a time.
    fn wait(&mut self, now: Instant, delay: Delay) -> Option<u64> {
        if let Some(until) = self.until
            && until > now
        {
            return Some(whole_seconds(until - now));
        }
        let failures = self.failures.count(now, delay.window);
        let escalated = self.delay.is_some() && failures > 0;
        let next_refuses = escalated || failures + self.pending >= delay.free;
        (self.pending > 0 && next_refuses).then_some(BUSY_WAIT)
    }

    fn fail(&mut self, now: Instant, delay: Delay) {
        if self.failures.count(now, delay.window) == 0 && self.until.is_none_or(|at| at <= now) {
            self.delay = None;
        }
        let failures = self.failures.push(now);
        // The count needs no more than `free`, so the memory stays small.
        self.failures.keep_newest(delay.free);
        self.delay = match self.delay {
            Some(last) => Some(last.saturating_mul(2).min(delay.max)),
            None => (failures >= delay.free).then_some(delay.first),
        };
        self.until = self.delay.map(|wait| now + wait);
    }

    fn clear(&mut self) {
        self.failures = Window::default();
        self.delay = None;
        self.until = None;
    }

    /// End one running attempt. True when nothing is left in the entry.
    fn settle(&mut self, now: Instant, delay: Delay, outcome: Outcome) -> bool {
        self.pending = self.pending.saturating_sub(1);
        match outcome {
            Outcome::Failed => self.fail(now, delay),
            Outcome::Succeeded => self.clear(),
            Outcome::Dropped => {}
        }
        self.ended(now, delay)
    }

    fn ended(&mut self, now: Instant, delay: Delay) -> bool {
        self.pending == 0
            && self.failures.count(now, delay.window) == 0
            && self.until.is_none_or(|at| at <= now)
    }
}

#[derive(Debug, Default)]
struct State {
    /// The requests of each client to each route.
    per_ip: HashMap<(ClientIp, Route), Window>,
    /// The sign-in delay of each name and client.
    sign_in: HashMap<(NameKey, ClientIp), Backoff>,
    /// The cap of each name.
    account: HashMap<NameKey, Quota>,
    sign_up_per_ip: HashMap<ClientIp, Quota>,
    sign_up_global: Quota,
    reset_request: HashMap<NameKey, Window>,
    step_up: HashMap<Uuid, Backoff>,
    recovery_sets: HashMap<Uuid, Quota>,
    review_writes: HashMap<Uuid, Window>,
    report_requests: HashMap<Uuid, Window>,
    review_clips: HashMap<Uuid, Window>,
    /// The clip reads that run now. A user with none has no entry.
    clips_running: HashMap<Uuid, usize>,
    /// The failed sign-ins of all clients, for the alert.
    failed_sign_ins: Window,
    /// The time of the last alert of each kind.
    sign_in_alerted: Option<Instant>,
    sign_up_alerted: Option<Instant>,
    swept: Option<Instant>,
}

impl State {
    /// Remove the entries whose window and refusal time have ended.
    fn sweep(&mut self, now: Instant, limits: &RateLimits) {
        let last = *self.swept.get_or_insert(now);
        if now.saturating_duration_since(last) < SWEEP_EVERY {
            return;
        }
        self.swept = Some(now);
        drop_ended(&mut self.per_ip, |w| {
            w.count(now, limits.per_ip.window) == 0
        });
        drop_ended(&mut self.sign_in, |b| b.ended(now, limits.sign_in_delay));
        drop_ended(&mut self.account, |q| q.ended(now, limits.account_cap));
        drop_ended(&mut self.sign_up_per_ip, |q| {
            q.ended(now, limits.sign_up_per_ip)
        });
        drop_ended(&mut self.reset_request, |w| {
            w.count(now, limits.reset_request.window) == 0
        });
        drop_ended(&mut self.step_up, |b| b.ended(now, limits.step_up_delay));
        drop_ended(&mut self.recovery_sets, |q| {
            q.ended(now, limits.recovery_sets)
        });
        drop_ended(&mut self.review_writes, |w| {
            w.count(now, limits.review_writes.window) == 0
        });
        drop_ended(&mut self.report_requests, |w| {
            w.count(now, limits.report_requests.window) == 0
        });
        drop_ended(&mut self.review_clips, |w| {
            w.count(now, limits.review_clips.window) == 0
        });
    }
}

/// Change the entry of `key`, if it has one. Remove it when `update` says that
/// nothing is left in it.
fn update_entry<K: Eq + Hash, V>(
    map: &mut HashMap<K, V>,
    key: K,
    update: impl FnOnce(&mut V) -> bool,
) {
    if let Entry::Occupied(mut entry) = map.entry(key)
        && update(entry.get_mut())
    {
        entry.remove();
    }
}

fn drop_ended<K: Eq + Hash, V>(map: &mut HashMap<K, V>, mut ended: impl FnMut(&mut V) -> bool) {
    map.retain(|_, value| !ended(value));
}

/// True when an alert is due, and then not again for an hour.
fn alert_due(last: &mut Option<Instant>, now: Instant) -> bool {
    let due = last.is_none_or(|at| now.saturating_duration_since(at) >= ALERT_EVERY);
    if due {
        *last = Some(now);
    }
    due
}

/// The longer of two refusals, so `Retry-After` is the time until both pass.
fn longer(first: Option<Refused>, second: Option<Refused>) -> Option<Refused> {
    match (first, second) {
        (Some(a), Some(b)) if b.retry_after > a.retry_after => Some(b),
        (first, second) => first.or(second),
    }
}

fn refused(limit: &'static str) -> impl Fn(u64) -> Refused {
    move |retry_after| Refused { limit, retry_after }
}

#[derive(Debug)]
struct Inner {
    limits: RateLimits,
    clock: Clock,
    state: Mutex<State>,
}

/// The counters of the limits. Clones share them.
#[derive(Debug, Clone)]
pub struct Limiter(Arc<Inner>);

impl Default for Limiter {
    /// The limits of the server: a state that nobody configured has them.
    fn default() -> Self {
        Self::new(RateLimits::alpha1(), Clock::system())
    }
}

impl Limiter {
    /// Empty counters with these values and this clock.
    pub fn new(limits: RateLimits, clock: Clock) -> Self {
        Self(Arc::new(Inner {
            limits,
            clock,
            state: Mutex::default(),
        }))
    }

    /// The values of the limits.
    pub fn limits(&self) -> RateLimits {
        self.0.limits
    }

    /// The counters and the time. The time is read under the lock, so the
    /// times in a window are in order.
    fn lock(&self) -> (MutexGuard<'_, State>, Instant) {
        // Each change is complete before anything that can panic, so poison is
        // not a fault.
        let mut state = self.0.state.lock().unwrap_or_else(PoisonError::into_inner);
        let now = self.0.clock.now();
        state.sweep(now, &self.0.limits);
        (state, now)
    }

    /// Count a request of a client to a route. A refused one counts nothing.
    pub fn request(&self, route: Route, ip: ClientIp) -> Result<(), Refused> {
        let rate = self.0.limits.per_ip;
        let (mut state, now) = self.lock();
        let window = state.per_ip.entry((ip, route)).or_default();
        if let Some(wait) = window.wait(now, rate.window, rate.max) {
            return Err(refused("per_ip")(wait));
        }
        window.push(now);
        Ok(())
    }

    /// Count a reset request for `name`, the key of section 5.10, step 2.
    pub fn reset_request(&self, name: &str) -> Result<(), Refused> {
        let rate = self.0.limits.reset_request;
        let (mut state, now) = self.lock();
        let window = state.reset_request.entry(name_key(name)).or_default();
        if let Some(wait) = window.wait(now, rate.window, rate.max) {
            return Err(refused("reset_request")(wait));
        }
        window.push(now);
        Ok(())
    }

    /// Count a write of a reviewer to a review route. A refused one counts
    /// nothing.
    pub fn review_write(&self, user_id: Uuid) -> Result<(), Refused> {
        let rate = self.0.limits.review_writes;
        let (mut state, now) = self.lock();
        let window = state.review_writes.entry(user_id).or_default();
        if let Some(wait) = window.wait(now, rate.window, rate.max) {
            return Err(refused("review_writes")(wait));
        }
        window.push(now);
        Ok(())
    }

    /// Count a problem report request of an account. A refused one counts
    /// nothing.
    pub fn problem_report(&self, user_id: Uuid) -> Result<(), Refused> {
        let rate = self.0.limits.report_requests;
        let (mut state, now) = self.lock();
        let window = state.report_requests.entry(user_id).or_default();
        if let Some(wait) = window.wait(now, rate.window, rate.max) {
            return Err(refused("report_requests")(wait));
        }
        window.push(now);
        Ok(())
    }

    /// Count a read of a clip by a reviewer. A refused one counts nothing.
    pub fn review_clip(&self, user_id: Uuid) -> Result<(), Refused> {
        let rate = self.0.limits.review_clips;
        let (mut state, now) = self.lock();
        let window = state.review_clips.entry(user_id).or_default();
        if let Some(wait) = window.wait(now, rate.window, rate.max) {
            return Err(refused("review_clips")(wait));
        }
        window.push(now);
        Ok(())
    }

    /// Reserve a place for a clip read that `user_id` runs now. The place is
    /// free again when the slot is dropped.
    pub fn review_clip_slot(&self, user_id: Uuid) -> Result<ClipSlot, Refused> {
        let max = self.0.limits.review_clips_at_once;
        let (mut state, _) = self.lock();
        let running = state.clips_running.get(&user_id).copied().unwrap_or(0);
        if running >= max {
            return Err(refused("review_clips_at_once")(BUSY_WAIT));
        }
        state.clips_running.insert(user_id, running + 1);
        Ok(ClipSlot {
            limiter: self.clone(),
            user_id,
        })
    }

    /// Start a sign-in for `name` from `ip`, before the password is verified.
    /// `known_device` is true when the request has a known-device cookie of
    /// that account: the cap does not refuse it and does not count it.
    pub fn sign_in(
        &self,
        name: &str,
        ip: ClientIp,
        known_device: bool,
    ) -> Result<SignInAttempt, Refused> {
        let limits = self.0.limits;
        let name = name_key(name);
        let (mut state, now) = self.lock();
        let delay = state
            .sign_in
            .get_mut(&(name, ip))
            .and_then(|b| b.wait(now, limits.sign_in_delay))
            .map(refused("sign_in_delay"));
        let cap = if known_device {
            None
        } else {
            state
                .account
                .get_mut(&name)
                .and_then(|q| q.wait(now, limits.account_cap))
                .map(refused("account_cap"))
        };
        if let Some(refusal) = longer(delay, cap) {
            return Err(refusal);
        }
        state.sign_in.entry((name, ip)).or_default().pending += 1;
        if !known_device {
            state.account.entry(name).or_default().pending += 1;
        }
        Ok(SignInAttempt {
            limiter: self.clone(),
            name,
            ip,
            counts_toward_cap: !known_device,
            settled: false,
        })
    }

    /// Reserve a place for a new account of `ip`.
    pub fn sign_up(&self, ip: ClientIp) -> Result<SignUp, Refused> {
        let limits = self.0.limits;
        let (mut state, now) = self.lock();
        let per_ip = state
            .sign_up_per_ip
            .get_mut(&ip)
            .and_then(|q| q.wait(now, limits.sign_up_per_ip))
            .map(refused("sign_up_per_ip"));
        let global = state
            .sign_up_global
            .wait(now, limits.sign_up_global)
            .map(refused("sign_up_global"));
        // The alert is for accounts that exist. A running request holds a
        // place, but it can still make no account.
        let made = state
            .sign_up_global
            .used
            .count(now, limits.sign_up_global.window);
        if made >= limits.sign_up_global.max && alert_due(&mut state.sign_up_alerted, now) {
            tracing::error!("the global sign-up limit is reached; sign-ups are refused");
        }
        if let Some(refusal) = longer(per_ip, global) {
            return Err(refusal);
        }
        state.sign_up_per_ip.entry(ip).or_default().pending += 1;
        state.sign_up_global.pending += 1;
        Ok(SignUp {
            limiter: self.clone(),
            ip,
            settled: false,
        })
    }

    /// Start a check of the current password of `user_id`.
    pub fn step_up(&self, user_id: Uuid) -> Result<StepUpAttempt, Refused> {
        let delay = self.0.limits.step_up_delay;
        let (mut state, now) = self.lock();
        let backoff = state.step_up.entry(user_id).or_default();
        if let Some(wait) = backoff.wait(now, delay) {
            return Err(refused("step_up_delay")(wait));
        }
        backoff.pending += 1;
        Ok(StepUpAttempt {
            limiter: self.clone(),
            user_id,
            settled: false,
        })
    }

    /// Reserve one of the new sets of recovery codes of `user_id`.
    pub fn recovery_set(&self, user_id: Uuid) -> Result<RecoverySet, Refused> {
        let rate = self.0.limits.recovery_sets;
        let (mut state, now) = self.lock();
        let quota = state.recovery_sets.entry(user_id).or_default();
        if let Some(wait) = quota.wait(now, rate) {
            return Err(refused("recovery_sets")(wait));
        }
        quota.pending += 1;
        Ok(RecoverySet {
            limiter: self.clone(),
            user_id,
            settled: false,
        })
    }

    fn settle_sign_in(&self, attempt: &SignInAttempt, outcome: Outcome) {
        let limits = self.0.limits;
        let (mut guard, now) = self.lock();
        let state = &mut *guard;
        update_entry(&mut state.sign_in, (attempt.name, attempt.ip), |backoff| {
            backoff.settle(now, limits.sign_in_delay, outcome)
        });
        if attempt.counts_toward_cap {
            update_entry(&mut state.account, attempt.name, |quota| {
                quota.settle(now, outcome == Outcome::Failed);
                quota.ended(now, limits.account_cap)
            });
        }
        if outcome == Outcome::Failed {
            let alert = limits.sign_in_alert;
            let failures = &mut state.failed_sign_ins;
            failures.count(now, alert.window);
            failures.push(now);
            failures.keep_newest(alert.max.saturating_add(1));
            if failures.count(now, alert.window) > alert.max
                && alert_due(&mut state.sign_in_alerted, now)
            {
                tracing::error!(
                    threshold = alert.max,
                    "many failed sign-ins in the last hour"
                );
            }
        }
    }

    fn settle_step_up(&self, user_id: Uuid, outcome: Outcome) {
        let delay = self.0.limits.step_up_delay;
        let (mut state, now) = self.lock();
        update_entry(&mut state.step_up, user_id, |backoff| {
            backoff.settle(now, delay, outcome)
        });
    }
}

/// How a reserved attempt ended.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Outcome {
    Failed,
    Succeeded,
    /// No answer about the password: a busy queue, a server fault, or a
    /// client that left.
    Dropped,
}

/// A sign-in that the limits let through. Drop it when the password was not
/// judged.
#[must_use]
#[derive(Debug)]
pub struct SignInAttempt {
    limiter: Limiter,
    name: NameKey,
    ip: ClientIp,
    counts_toward_cap: bool,
    settled: bool,
}

impl SignInAttempt {
    /// The name or the password is wrong.
    pub fn failed(mut self) {
        self.settled = true;
        self.limiter.settle_sign_in(&self, Outcome::Failed);
    }

    /// The sign-in started a session. It clears the delay of its pair.
    pub fn succeeded(mut self) {
        self.settled = true;
        self.limiter.settle_sign_in(&self, Outcome::Succeeded);
    }
}

impl Drop for SignInAttempt {
    fn drop(&mut self) {
        if !self.settled {
            self.limiter.settle_sign_in(self, Outcome::Dropped);
        }
    }
}

/// The place of one clip read that runs.
#[must_use]
#[derive(Debug)]
pub struct ClipSlot {
    limiter: Limiter,
    user_id: Uuid,
}

impl Drop for ClipSlot {
    fn drop(&mut self) {
        let (mut state, _) = self.limiter.lock();
        update_entry(&mut state.clips_running, self.user_id, |running| {
            *running = running.saturating_sub(1);
            *running == 0
        });
    }
}

/// A reserved place for a new account. Drop it when no account was made.
#[must_use]
#[derive(Debug)]
pub struct SignUp {
    limiter: Limiter,
    ip: ClientIp,
    settled: bool,
}

impl SignUp {
    /// The account exists: it counts.
    pub fn made(mut self) {
        self.settled = true;
        self.settle(true);
    }

    fn settle(&self, made: bool) {
        let rate = self.limiter.0.limits.sign_up_per_ip;
        let (mut state, now) = self.limiter.lock();
        update_entry(&mut state.sign_up_per_ip, self.ip, |quota| {
            quota.settle(now, made);
            quota.ended(now, rate)
        });
        state.sign_up_global.settle(now, made);
    }
}

impl Drop for SignUp {
    fn drop(&mut self) {
        if !self.settled {
            self.settle(false);
        }
    }
}

/// A check of the current password that the delay let through.
#[must_use]
#[derive(Debug)]
pub struct StepUpAttempt {
    limiter: Limiter,
    user_id: Uuid,
    settled: bool,
}

impl StepUpAttempt {
    /// The current password is wrong.
    pub fn failed(mut self) {
        self.settled = true;
        self.limiter.settle_step_up(self.user_id, Outcome::Failed);
    }

    /// The current password is correct. It clears the delay of the user.
    pub fn succeeded(mut self) {
        self.settled = true;
        self.limiter
            .settle_step_up(self.user_id, Outcome::Succeeded);
    }
}

impl Drop for StepUpAttempt {
    fn drop(&mut self) {
        if !self.settled {
            self.limiter.settle_step_up(self.user_id, Outcome::Dropped);
        }
    }
}

/// A reserved new set of recovery codes. Drop it when no set was made.
#[must_use]
#[derive(Debug)]
pub struct RecoverySet {
    limiter: Limiter,
    user_id: Uuid,
    settled: bool,
}

impl RecoverySet {
    /// The new set is stored: it counts.
    pub fn made(mut self) {
        self.settled = true;
        self.settle(true);
    }

    fn settle(&self, made: bool) {
        let rate = self.limiter.0.limits.recovery_sets;
        let (mut state, now) = self.limiter.lock();
        update_entry(&mut state.recovery_sets, self.user_id, |quota| {
            quota.settle(now, made);
            quota.ended(now, rate)
        });
    }
}

impl Drop for RecoverySet {
    fn drop(&mut self) {
        if !self.settled {
            self.settle(false);
        }
    }
}

#[cfg(test)]
mod tests;
