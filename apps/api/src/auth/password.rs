//! Password rules and the hash queue (`docs/specs/auth.md` sections 3.2, 3.5
//! and 6.3, ADR-0004 section 2).
//!
//! A new password passes [`NewPassword::parse`], then [`HashQueue::hash`]
//! makes its argon2id hash. Nothing here logs or prints a password.

use std::collections::HashSet;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, LazyLock};
use std::time::Duration;

use argon2::password_hash::{PasswordHasher, PasswordVerifier, phc::PasswordHash};
use argon2::{Algorithm, Argon2, Params, Version};
use tokio::sync::Semaphore;
use unicode_normalization::UnicodeNormalization;

/// Largest input, in bytes. A longer input gets no NFKC work.
const MAX_INPUT_BYTES: usize = 1024;
/// Fewest code points after NFKC.
const MIN_CHARS: usize = 12;
/// Most code points after NFKC.
const MAX_CHARS: usize = 128;
/// Salt length in bytes.
const SALT_BYTES: usize = 16;
/// Hash length in bytes.
const OUTPUT_BYTES: usize = 32;
/// Memory cost in KiB.
const MEMORY_KIB: u32 = 19_456;
const ITERATIONS: u32 = 2;
const PARALLELISM: u32 = 1;

/// Hashes at the same time (ADR-0004 section 2).
const PERMITS: usize = 2;
/// How long a request waits for a permit.
const WAIT: Duration = Duration::from_secs(2);
/// `Retry-After` of `503 busy`, in seconds.
pub const RETRY_AFTER_SECONDS: u64 = 5;

/// Start of each hash that has the current parameters (`docs/specs/auth.md`
/// section 3.2, rule 7).
const CURRENT_PREFIX: &str = "$argon2id$v=19$m=19456,t=2,p=1$";

/// A hash of a random password that nobody knows, made once. A sign-in for an
/// unknown user verifies against it, so it costs the same as a known user
/// (`docs/specs/auth.md` section 5.3, step 3). `None` when it could not be made.
static DUMMY_HASH: LazyLock<Option<String>> = LazyLock::new(|| {
    let mut random = [0; 16];
    getrandom::fill(&mut random).ok()?;
    let secret = NewPassword(data_encoding::BASE32_NOPAD.encode(&random));
    hash_now(&secret).ok()
});

/// Make the dummy hash now, at start, so that no request pays for it.
///
/// Without the dummy hash an unknown user would get an error instead of
/// `invalid_credentials`, which tells a name that exists. So the caller must
/// not start the server when this fails.
pub fn warm_up() -> Result<(), DummyHashError> {
    if DUMMY_HASH.is_some() {
        Ok(())
    } else {
        Err(DummyHashError)
    }
}

/// The dummy password hash could not be made.
#[derive(Debug, Clone, Copy, PartialEq, Eq, thiserror::Error)]
#[error("cannot make the dummy password hash")]
pub struct DummyHashError;

/// The breached-password list, included at build time. See
/// `apps/api/data/README.md` for its source and licence.
static BREACHED: LazyLock<HashSet<&'static str>> = LazyLock::new(|| {
    include_str!("../../data/breached-passwords.txt")
        .lines()
        .collect()
});

/// `422 weak_password`. No variant holds the input, so it is safe to log.
#[derive(Debug, Clone, Copy, PartialEq, Eq, thiserror::Error)]
pub enum PasswordError {
    /// The input has more than 1,024 bytes.
    #[error("the password is too long")]
    InputTooLong,
    /// The NFKC form does not have 12 to 128 code points.
    #[error("a password has 12 to 128 characters")]
    Length,
    /// The password is in the breached-password list.
    #[error("the password is in a list of breached passwords")]
    Breached,
}

/// A new password that passed every rule, in NFKC form. It is a secret, so
/// `Debug` hides it.
#[derive(Clone, PartialEq, Eq)]
pub struct NewPassword(String);

impl std::fmt::Debug for NewPassword {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("NewPassword(<redacted>)")
    }
}

impl NewPassword {
    /// Check a new password. It makes no database call and no hash.
    pub fn parse(input: &str) -> Result<Self, PasswordError> {
        if input.len() > MAX_INPUT_BYTES {
            return Err(PasswordError::InputTooLong);
        }
        let normalized: String = input.nfkc().collect();
        if !(MIN_CHARS..=MAX_CHARS).contains(&normalized.chars().count()) {
            return Err(PasswordError::Length);
        }
        let lowercase: String = normalized.to_lowercase().nfkc().collect();
        if BREACHED.contains(lowercase.as_str()) {
            return Err(PasswordError::Breached);
        }
        Ok(Self(normalized))
    }
}

/// Why no hash was made.
#[derive(Debug, thiserror::Error)]
pub enum HashError {
    /// No permit came free in time. The client gets `503 busy`.
    #[error("the hash queue is full")]
    Busy,
    /// The hash failed or its task did not finish.
    #[error("cannot hash the password: {0}")]
    Failed(String),
}

/// The result of [`HashQueue::verify`].
#[derive(Debug, PartialEq, Eq)]
pub enum Verdict {
    /// The password is wrong, or the account does not exist.
    Wrong,
    /// The password is right.
    Right {
        /// A new hash, when the stored one has other parameters than the
        /// current ones. The caller stores it.
        rehash: Option<String>,
    },
}

/// The queue for argon2 work: each hash runs in `spawn_blocking`, and a
/// semaphore limits how many run at once (`docs/specs/auth.md` section 6.3).
///
/// Clones share the same permits.
#[derive(Debug, Clone)]
pub struct HashQueue {
    permits: Arc<Semaphore>,
    wait: Duration,
    /// Verifications that ran, for the test of `docs/specs/auth.md` section 5.3.
    verifications: Arc<AtomicU64>,
}

impl Default for HashQueue {
    fn default() -> Self {
        Self::new(PERMITS, WAIT)
    }
}

impl HashQueue {
    /// A queue with `permits` places. A request waits `wait` for one.
    pub fn new(permits: usize, wait: Duration) -> Self {
        Self {
            permits: Arc::new(Semaphore::new(permits)),
            wait,
            verifications: Arc::new(AtomicU64::new(0)),
        }
    }

    /// How many argon2 verifications ran in this queue (and its clones).
    pub fn verifications(&self) -> u64 {
        self.verifications.load(Ordering::Relaxed)
    }

    async fn permit(&self) -> Result<tokio::sync::OwnedSemaphorePermit, HashError> {
        tokio::time::timeout(self.wait, self.permits.clone().acquire_owned())
            .await
            .map_err(|_| HashError::Busy)?
            .map_err(|_| HashError::Failed("the queue is closed".into()))
    }

    /// Check a current password against the stored hash of an account.
    ///
    /// With `stored` as `None` (an unknown account, or one with no password)
    /// or a stored hash that cannot be read, it verifies against the dummy
    /// hash and gives [`Verdict::Wrong`]. So each call that reaches the hash
    /// runs exactly one argon2 verification (`docs/specs/auth.md` section 5.3).
    ///
    /// An input of more than 1,024 bytes is wrong and reaches no hash
    /// (section 3.2, rule 6). The input gets no length or list check.
    pub async fn verify(&self, input: &str, stored: Option<&str>) -> Result<Verdict, HashError> {
        if input.len() > MAX_INPUT_BYTES {
            return Ok(Verdict::Wrong);
        }
        let password = NewPassword(input.nfkc().collect());
        let stored = stored.map(str::to_owned);
        let permit = self.permit().await?;
        let counter = Arc::clone(&self.verifications);
        let work = tokio::task::spawn_blocking(move || {
            let _permit = permit;
            counter.fetch_add(1, Ordering::Relaxed);
            verify_now(&password, stored.as_deref())
        });
        work.await
            .map_err(|_| HashError::Failed("the task did not finish".into()))?
    }

    /// Hash a password with argon2id and the parameters of ADR-0004 section 2.
    /// The result is a PHC string.
    pub async fn hash(&self, password: NewPassword) -> Result<String, HashError> {
        let permit = self.permit().await?;
        let work = tokio::task::spawn_blocking(move || {
            // The permit lives as long as the work, also if the request is dropped.
            let _permit = permit;
            hash_now(&password)
        });
        work.await
            .map_err(|_| HashError::Failed("the task did not finish".into()))?
    }
}

fn verify_now(password: &NewPassword, stored: Option<&str>) -> Result<Verdict, HashError> {
    let real = stored.and_then(|hash| PasswordHash::new(hash).ok());
    let is_real = real.is_some();
    let target = match real {
        Some(hash) => hash,
        None => DUMMY_HASH
            .as_deref()
            .and_then(|hash| PasswordHash::new(hash).ok())
            .ok_or_else(|| HashError::Failed("no dummy hash".into()))?,
    };
    let right = Argon2::default()
        .verify_password(password.0.as_bytes(), &target)
        .is_ok();
    if !(right && is_real) {
        return Ok(Verdict::Wrong);
    }
    let rehash = match stored {
        Some(hash) if !hash.starts_with(CURRENT_PREFIX) => Some(hash_now(password)?),
        _ => None,
    };
    Ok(Verdict::Right { rehash })
}

fn hash_now(password: &NewPassword) -> Result<String, HashError> {
    let params = Params::new(MEMORY_KIB, ITERATIONS, PARALLELISM, Some(OUTPUT_BYTES))
        .map_err(|err| HashError::Failed(err.to_string()))?;
    let mut salt = [0; SALT_BYTES];
    getrandom::fill(&mut salt).map_err(|err| HashError::Failed(err.to_string()))?;
    let hash: PasswordHash = Argon2::new(Algorithm::Argon2id, Version::V0x13, params)
        .hash_password_with_salt(password.0.as_bytes(), &salt)
        .map_err(|err| HashError::Failed(err.to_string()))?;
    Ok(hash.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use argon2::password_hash::PasswordVerifier;

    #[test]
    fn a_password_of_12_to_128_characters_is_accepted() {
        assert!(NewPassword::parse(&"a1".repeat(6)).is_ok());
        assert!(NewPassword::parse(&"a1".repeat(64)).is_ok());
        // Code points, not bytes: 12 Telugu letters are 36 bytes.
        assert!(NewPassword::parse(&"ర".repeat(12)).is_ok());
    }

    #[test]
    fn a_short_or_long_password_is_refused() {
        assert_eq!(
            NewPassword::parse(&"x".repeat(11)).unwrap_err(),
            PasswordError::Length
        );
        assert_eq!(NewPassword::parse("").unwrap_err(), PasswordError::Length);
        assert_eq!(
            NewPassword::parse(&format!("{}z", "x1".repeat(64))).unwrap_err(),
            PasswordError::Length
        );
    }

    #[test]
    fn the_length_counts_code_points_after_nfkc() {
        // 12 full-width letters are 12 code points before and after NFKC.
        assert!(NewPassword::parse(&"\u{FF21}\u{FF22}".repeat(6)).is_ok());
        // "fi" ligatures: 6 code points before, 12 after NFKC.
        assert!(NewPassword::parse(&"\u{FB01}".repeat(6)).is_ok());
        // 129 code points under the byte limit: too long.
        assert_eq!(
            NewPassword::parse(&"\u{FF21}".repeat(129)).unwrap_err(),
            PasswordError::Length
        );
    }

    #[test]
    fn the_stored_form_is_nfkc() {
        let password = NewPassword::parse(&"\u{FF21}\u{FF22}".repeat(6)).unwrap();
        assert_eq!(password.0, "AB".repeat(6));
    }

    #[test]
    fn an_input_of_more_than_1024_bytes_is_refused_before_nfkc() {
        assert_eq!(
            NewPassword::parse(&"a".repeat(1024)).unwrap_err(),
            PasswordError::Length
        );
        assert_eq!(
            NewPassword::parse(&"a".repeat(1025)).unwrap_err(),
            PasswordError::InputTooLong
        );
    }

    #[test]
    fn a_breached_password_is_refused_in_any_case() {
        // The first use parses the list and builds the `BREACHED` set.
        let listed = BREACHED.iter().next().copied().unwrap();
        assert_eq!(
            NewPassword::parse(listed).unwrap_err(),
            PasswordError::Breached
        );
        assert_eq!(
            NewPassword::parse(&listed.to_uppercase()).unwrap_err(),
            PasswordError::Breached
        );
    }

    #[test]
    fn the_list_has_only_entries_that_can_match() {
        assert!(BREACHED.len() > 1000);
        for entry in BREACHED.iter() {
            let form: String = entry
                .nfkc()
                .collect::<String>()
                .to_lowercase()
                .nfkc()
                .collect();
            assert_eq!(*entry, form, "not in lowercase NFKC form");
            assert!(entry.chars().count() >= MIN_CHARS, "too short for a rule");
        }
    }

    #[test]
    fn debug_output_hides_the_password() {
        let password = NewPassword::parse("correct horse battery").unwrap();
        let debug = format!("{password:?}");
        assert!(debug.contains("redacted"));
        assert!(!debug.contains("horse"));
    }

    #[tokio::test]
    async fn the_hash_is_argon2id_with_the_adr_parameters_and_verifies() {
        let password = NewPassword::parse("correct horse battery").unwrap();
        let hash = HashQueue::default().hash(password).await.unwrap();
        assert!(
            hash.starts_with("$argon2id$v=19$m=19456,t=2,p=1$"),
            "{hash}"
        );
        let parsed = PasswordHash::new(&hash).unwrap();
        assert_eq!(parsed.salt.as_ref().map(|s| s.len()), Some(SALT_BYTES));
        assert_eq!(parsed.hash.as_ref().map(|h| h.len()), Some(OUTPUT_BYTES));
        let argon2 = Argon2::default();
        assert!(
            argon2
                .verify_password(b"correct horse battery", &parsed)
                .is_ok()
        );
        assert!(
            argon2
                .verify_password(b"correct horse batterz", &parsed)
                .is_err()
        );
    }

    #[tokio::test]
    async fn two_hashes_of_one_password_differ() {
        let queue = HashQueue::default();
        let a = queue
            .hash(NewPassword::parse("correct horse battery").unwrap())
            .await
            .unwrap();
        let b = queue
            .hash(NewPassword::parse("correct horse battery").unwrap())
            .await
            .unwrap();
        assert_ne!(a, b);
    }

    #[tokio::test]
    async fn a_full_queue_gives_busy_after_the_wait() {
        let queue = HashQueue::new(0, Duration::from_millis(20));
        let error = queue
            .hash(NewPassword::parse("correct horse battery").unwrap())
            .await
            .unwrap_err();
        assert!(matches!(error, HashError::Busy), "{error}");
    }

    #[tokio::test]
    async fn a_permit_comes_back_after_the_work() {
        let queue = HashQueue::new(1, Duration::from_secs(30));
        for _ in 0..2 {
            queue
                .hash(NewPassword::parse("correct horse battery").unwrap())
                .await
                .unwrap();
        }
        assert_eq!(queue.permits.available_permits(), 1);
    }

    #[test]
    fn the_default_queue_has_2_permits_and_waits_2_seconds() {
        let queue = HashQueue::default();
        assert_eq!(queue.permits.available_permits(), 2);
        assert_eq!(queue.wait, Duration::from_secs(2));
    }
}
