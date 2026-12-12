//! Random secret tokens for sessions, known devices and mailed links
//! (`docs/specs/auth.md` section 3.4).
//!
//! A token has 256 random bits and is sent as base64url text without padding
//! (43 characters). The database keeps only the SHA-256 hash of the text.

use data_encoding::BASE64URL_NOPAD;
use sha2::{Digest, Sha256};

/// Random bytes in a token (256 bits).
const TOKEN_BYTES: usize = 32;
/// Characters of a token: [`TOKEN_BYTES`] in base64url without padding.
const TOKEN_CHARS: usize = 43;
/// Largest input, in bytes. A longer input is wrong and never reaches the
/// database.
const MAX_INPUT_BYTES: usize = 128;

/// A session token, a known-device token or an email token. It is a secret, so
/// `Debug` hides it.
#[derive(Clone, PartialEq, Eq)]
pub struct Token(String);

impl std::fmt::Debug for Token {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("Token(<redacted>)")
    }
}

impl Token {
    /// A new token from the random generator of the operating system.
    pub fn generate() -> Result<Self, getrandom::Error> {
        let mut bytes = [0; TOKEN_BYTES];
        getrandom::fill(&mut bytes)?;
        Ok(Self(BASE64URL_NOPAD.encode(&bytes)))
    }

    /// Read a token from a cookie or a request body. The form must be exact. `None` means a
    /// wrong token: it needs no database call.
    pub fn parse(input: &str) -> Option<Self> {
        if input.len() > MAX_INPUT_BYTES || input.len() != TOKEN_CHARS {
            return None;
        }
        let bytes = BASE64URL_NOPAD.decode(input.as_bytes()).ok()?;
        // Reject text that is not the canonical form of its bytes.
        (bytes.len() == TOKEN_BYTES && BASE64URL_NOPAD.encode(&bytes) == input)
            .then(|| Self(input.to_owned()))
    }

    /// The text for the cookie or the link. Never log it.
    pub fn expose(&self) -> &str {
        &self.0
    }

    /// What the database stores: SHA-256 of the text.
    pub fn hash(&self) -> Vec<u8> {
        Sha256::digest(self.0.as_bytes()).to_vec()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_new_token_has_43_url_safe_characters_and_parses() {
        let token = Token::generate().unwrap();
        assert_eq!(token.expose().len(), 43);
        assert!(
            token
                .expose()
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
        );
        assert_eq!(Token::parse(token.expose()), Some(token));
    }

    #[test]
    fn two_tokens_differ() {
        assert_ne!(Token::generate().unwrap(), Token::generate().unwrap());
    }

    #[test]
    fn the_hash_is_the_sha256_of_the_text() {
        let token = Token::parse(&"A".repeat(43)).unwrap();
        assert_eq!(token.hash(), Sha256::digest(b"A".repeat(43)).to_vec());
        assert_eq!(token.hash().len(), 32);
    }

    #[test]
    fn a_wrong_form_is_refused() {
        for input in [
            "",
            "short",
            &"A".repeat(42),
            &"A".repeat(44),
            &"A".repeat(129),
            // Right length, wrong alphabet.
            &"+".repeat(43),
            &format!("{}=", "A".repeat(42)),
            &format!(" {}", "A".repeat(42)),
            // Trailing bits that are not zero: not the canonical text.
            &format!("{}B", "A".repeat(42)),
        ] {
            assert_eq!(Token::parse(input), None, "{input:?}");
        }
    }

    #[test]
    fn debug_output_hides_the_token() {
        let token = Token::generate().unwrap();
        assert!(!format!("{token:?}").contains(token.expose()));
    }
}
