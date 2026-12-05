//! Password fallback: argon2id hashing in PHC string format.
//!
//! Parameters follow the OWASP Password Storage Cheat Sheet minimum for
//! argon2id: m = 19 MiB, t = 2, p = 1. Production must benchmark on the
//! NAS CPU and tune `m`/`t` so one hash takes roughly 100-500 ms.

use argon2::password_hash::rand_core::OsRng;
use argon2::password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString};
use argon2::{Algorithm, Argon2, Params, Version};

pub const MEMORY_KIB: u32 = 19_456;
pub const ITERATIONS: u32 = 2;
pub const PARALLELISM: u32 = 1;

/// Minimum length in code points (NIST SP 800-63B rev. 4 asks for 15 when
/// the password is the only factor; 12 here keeps manual testing quick).
pub const MIN_CHARS: usize = 12;
/// Upper bound stops large inputs from costing CPU before hashing.
pub const MAX_BYTES: usize = 256;

#[derive(Debug, PartialEq, Eq)]
pub enum PasswordError {
    TooShort,
    TooLong,
    /// The stored hash is not a valid PHC string. Internal error.
    MalformedHash,
    /// Hashing failed. Internal error.
    Hashing,
}

impl PasswordError {
    pub fn code(&self) -> &'static str {
        match self {
            PasswordError::TooShort => "password_too_short",
            PasswordError::TooLong => "password_too_long",
            PasswordError::MalformedHash | PasswordError::Hashing => "internal",
        }
    }
}

fn hasher() -> Result<Argon2<'static>, PasswordError> {
    let params = Params::new(MEMORY_KIB, ITERATIONS, PARALLELISM, None)
        .map_err(|_| PasswordError::Hashing)?;
    Ok(Argon2::new(Algorithm::Argon2id, Version::V0x13, params))
}

pub fn check_policy(password: &str) -> Result<(), PasswordError> {
    if password.len() > MAX_BYTES {
        return Err(PasswordError::TooLong);
    }
    if password.chars().count() < MIN_CHARS {
        return Err(PasswordError::TooShort);
    }
    Ok(())
}

/// Hash a password. CPU-heavy: call from `spawn_blocking`.
pub fn hash(password: &str) -> Result<String, PasswordError> {
    check_policy(password)?;
    let salt = SaltString::generate(&mut OsRng);
    let phc = hasher()?
        .hash_password(password.as_bytes(), &salt)
        .map_err(|_| PasswordError::Hashing)?;
    Ok(phc.to_string())
}

/// Verify a password against a PHC string. The PHC string carries its own
/// algorithm and parameters, so old hashes still verify after a parameter
/// change. CPU-heavy: call from `spawn_blocking`.
pub fn verify(password: &str, phc: &str) -> Result<bool, PasswordError> {
    if password.len() > MAX_BYTES {
        return Ok(false);
    }
    let parsed = PasswordHash::new(phc).map_err(|_| PasswordError::MalformedHash)?;
    match Argon2::default().verify_password(password.as_bytes(), &parsed) {
        Ok(()) => Ok(true),
        Err(argon2::password_hash::Error::Password) => Ok(false),
        Err(_) => Err(PasswordError::MalformedHash),
    }
}

/// A hash of a random value. The login handler verifies against this when
/// the username does not exist, so response time does not reveal which
/// usernames exist.
pub fn dummy_hash() -> Result<String, PasswordError> {
    use rand::RngCore;
    let mut bytes = [0u8; 24];
    OsRng.fill_bytes(&mut bytes);
    let random: String = bytes.iter().map(|b| format!("{b:02x}")).collect();
    hash(&random)
}

#[cfg(test)]
mod tests {
    use super::*;

    const PW: &str = "correct horse battery";

    #[test]
    fn hash_then_verify_succeeds() {
        let phc = hash(PW).unwrap();
        assert_eq!(verify(PW, &phc), Ok(true));
    }

    #[test]
    fn wrong_password_fails() {
        let phc = hash(PW).unwrap();
        assert_eq!(verify("correct horse battery!", &phc), Ok(false));
        assert_eq!(verify("", &phc), Ok(false));
    }

    #[test]
    fn hash_is_argon2id_with_expected_params() {
        let phc = hash(PW).unwrap();
        assert!(phc.starts_with("$argon2id$v=19$"), "{phc}");
        assert!(phc.contains("m=19456,t=2,p=1"), "{phc}");
    }

    #[test]
    fn same_password_gets_different_salt() {
        assert_ne!(hash(PW).unwrap(), hash(PW).unwrap());
    }

    #[test]
    fn malformed_hash_is_an_error_not_a_match() {
        assert_eq!(verify(PW, "not-a-phc"), Err(PasswordError::MalformedHash));
    }

    #[test]
    fn policy_limits() {
        assert_eq!(hash("short"), Err(PasswordError::TooShort));
        assert_eq!(
            hash(&"x".repeat(MAX_BYTES + 1)),
            Err(PasswordError::TooLong)
        );
        // Over-long input never matches and does not hash.
        let phc = hash(PW).unwrap();
        assert_eq!(verify(&"x".repeat(MAX_BYTES + 1), &phc), Ok(false));
    }

    #[test]
    fn unicode_passwords_round_trip() {
        let pw = "నాకు తెలుగు ఇష్టం";
        let phc = hash(pw).unwrap();
        assert_eq!(verify(pw, &phc), Ok(true));
    }

    #[test]
    fn dummy_hash_is_valid_phc() {
        let phc = dummy_hash().unwrap();
        assert_eq!(verify(PW, &phc), Ok(false));
    }
}
