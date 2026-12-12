//! Email address rules (`docs/specs/auth.md` section 3.3).

use lettre::Address;

/// Largest address, in bytes.
const MAX_BYTES: usize = 254;

/// `422 invalid_email`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, thiserror::Error)]
#[error("the email address is not valid")]
pub struct EmailError;

/// An email address that passed every rule, in lowercase. It is personal
/// data, so `Debug` hides it.
#[derive(Clone, PartialEq, Eq)]
pub struct Email(String);

impl std::fmt::Debug for Email {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("Email(<redacted>)")
    }
}

impl Email {
    /// Check an address: trim ASCII white space, lowercase, ASCII only, at
    /// most 254 bytes, and a valid address for `lettre`.
    pub fn parse(input: &str) -> Result<Self, EmailError> {
        let trimmed = input.trim_matches(|c: char| c.is_ascii_whitespace());
        if !trimmed.is_ascii() || trimmed.len() > MAX_BYTES {
            return Err(EmailError);
        }
        let lowercase = trimmed.to_ascii_lowercase();
        lowercase.parse::<Address>().map_err(|_| EmailError)?;
        Ok(Self(lowercase))
    }

    /// The lowercase form that the database stores.
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_address_is_trimmed_and_lowercased() {
        let email = Email::parse(" \tRavi@Example.TEST\r\n").unwrap();
        assert_eq!(email.as_str(), "ravi@example.test");
    }

    #[test]
    fn a_bad_address_is_refused() {
        let long = format!("{}@example.test", "a".repeat(250));
        for input in [
            "",
            "ravi",
            "ravi@",
            "@example.test",
            "ra vi@example.test",
            "ravi@@example.test",
            "ravi@exämple.test",
            "rävi@example.test",
            &long,
        ] {
            assert_eq!(Email::parse(input), Err(EmailError), "{input:?}");
        }
    }

    #[test]
    fn debug_output_hides_the_address() {
        let debug = format!("{:?}", Email::parse("ravi@example.test").unwrap());
        assert!(!debug.contains("ravi"));
    }
}
