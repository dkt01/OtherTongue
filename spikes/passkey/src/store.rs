//! In-memory store with expiry. Holds WebAuthn ceremony state and sessions.
//!
//! The caller passes `now` so tests can control time without sleeping.
//! Production replaces this with PostgreSQL rows (ceremony state can also
//! live in a signed+encrypted cookie, but server-side rows are simpler to
//! make single-use).

use std::collections::HashMap;
use std::time::{Duration, Instant};

use rand::RngCore;
use rand::rngs::OsRng;

/// 32 random bytes from the OS CSPRNG, as lowercase hex (64 chars).
pub fn random_token() -> String {
    let mut bytes = [0u8; 32];
    OsRng.fill_bytes(&mut bytes);
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

pub struct ExpiringStore<T> {
    ttl: Duration,
    items: HashMap<String, (Instant, T)>,
}

impl<T> ExpiringStore<T> {
    pub fn new(ttl: Duration) -> Self {
        Self {
            ttl,
            items: HashMap::new(),
        }
    }

    /// Store a value under a new random key. Returns the key.
    pub fn insert(&mut self, value: T, now: Instant) -> String {
        self.purge(now);
        let key = random_token();
        self.items.insert(key.clone(), (now + self.ttl, value));
        key
    }

    /// Remove and return the value (single use). `None` if missing or
    /// expired. Use this for ceremony state, so a challenge cannot be
    /// replayed.
    pub fn take(&mut self, key: &str, now: Instant) -> Option<T> {
        let (expires, value) = self.items.remove(key)?;
        if now >= expires { None } else { Some(value) }
    }

    /// Read without removing. `None` if missing or expired. Use this for
    /// sessions.
    pub fn get(&self, key: &str, now: Instant) -> Option<&T> {
        match self.items.get(key) {
            Some((expires, value)) if now < *expires => Some(value),
            _ => None,
        }
    }

    pub fn remove(&mut self, key: &str) {
        self.items.remove(key);
    }

    /// Delete all expired entries. Bounds memory use.
    pub fn purge(&mut self, now: Instant) {
        self.items.retain(|_, (expires, _)| now < *expires);
    }

    #[cfg(test)]
    pub fn len(&self) -> usize {
        self.items.len()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const TTL: Duration = Duration::from_secs(300);

    #[test]
    fn take_before_expiry_returns_value_once() {
        let t0 = Instant::now();
        let mut s = ExpiringStore::new(TTL);
        let k = s.insert("state", t0);
        assert_eq!(s.take(&k, t0 + Duration::from_secs(10)), Some("state"));
        // Single use: a replay of the same ceremony fails.
        assert_eq!(s.take(&k, t0 + Duration::from_secs(11)), None);
    }

    #[test]
    fn take_after_expiry_returns_none() {
        let t0 = Instant::now();
        let mut s = ExpiringStore::new(TTL);
        let k = s.insert("state", t0);
        assert_eq!(s.take(&k, t0 + TTL), None);
        // The expired entry is also gone.
        assert_eq!(s.len(), 0);
    }

    #[test]
    fn get_respects_expiry_and_does_not_consume() {
        let t0 = Instant::now();
        let mut s = ExpiringStore::new(TTL);
        let k = s.insert(7u32, t0);
        assert_eq!(s.get(&k, t0), Some(&7));
        assert_eq!(s.get(&k, t0 + Duration::from_secs(1)), Some(&7));
        assert_eq!(s.get(&k, t0 + TTL + Duration::from_secs(1)), None);
    }

    #[test]
    fn unknown_key_returns_none() {
        let mut s: ExpiringStore<u8> = ExpiringStore::new(TTL);
        assert_eq!(s.take("nope", Instant::now()), None);
    }

    #[test]
    fn insert_purges_expired_entries() {
        let t0 = Instant::now();
        let mut s = ExpiringStore::new(TTL);
        s.insert(1u8, t0);
        s.insert(2u8, t0);
        s.insert(3u8, t0 + TTL + Duration::from_secs(1));
        assert_eq!(s.len(), 1);
    }

    #[test]
    fn remove_deletes_entry() {
        let t0 = Instant::now();
        let mut s = ExpiringStore::new(TTL);
        let k = s.insert(1u8, t0);
        s.remove(&k);
        assert_eq!(s.get(&k, t0), None);
    }

    #[test]
    fn tokens_are_random_hex() {
        let a = random_token();
        let b = random_token();
        assert_eq!(a.len(), 64);
        assert!(a.chars().all(|c| c.is_ascii_hexdigit()));
        assert_ne!(a, b);
    }
}
