//! The check for private detail in report text (`docs/specs/problem-report.md`
//! section 3). It refuses the whole report. It errs to the side of refusal:
//! the learner can change the text and send it again.

use std::net::Ipv6Addr;
use std::sync::LazyLock;

use regex::RegexSet;
use unicode_normalization::UnicodeNormalization;

use crate::error::ApiError;

const PATTERNS: [&str; 12] = [
    // Email address, also with spaces around the `@`, and account mention.
    r"@[\p{L}\p{N}_-]",
    r"[\p{L}\p{N}._%+-]\s*@\s*[\p{L}\p{N}-]+\.\p{L}{2,}",
    // URL: a scheme, `www.`, or a host name with a common ending or a path.
    r"(?i)[a-z][a-z0-9+.-]*://|\bwww\.[\p{L}\p{N}]|\b(mailto|tel|data|javascript):\S",
    r"(?i)\b[\p{L}\p{N}-]+\.((com|org|net|io|edu|gov|app|dev|info)\b|\p{L}{2,}/)",
    // IPv4 address.
    r"\b\d{1,3}(\.\d{1,3}){3}\b",
    // Phone number: 7 or more digits with the usual separators.
    r"\d([\s().\p{Pd}_/]{0,3}\d){6,}",
    // Bearer token, private key, and the tokens of common services.
    r"(?i)\bbearer[\s:=_-]+[a-z0-9._~+/=-]{16,}",
    r"(?i)\bprivate[\s_-]*key[\s_]*-{3,}|BEGIN[\sA-Z0-9]{0,20}PRIVATE[\s_-]*KEY",
    r"\b(gh[pousr]_[A-Za-z0-9]{16,}|github_pat_\w{20,}|AKIA[0-9A-Z]{16}|sk-[A-Za-z0-9_-]{20,}|xox[abprs]-[A-Za-z0-9-]{10,})",
    r"\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+",
    // A named secret with its value.
    r"(?i)\b(password|passwd|pwd|secret|token|api[\s_-]?key)\s*[:=]\s*\S{4,}",
    // ASCII controls other than LF and tab, and bidirectional controls.
    r"[\x00-\x08\x0B-\x1F\x7F\u{202A}-\u{202E}\u{2066}-\u{2069}]",
];

static SET: LazyLock<Result<RegexSet, regex::Error>> = LazyLock::new(|| RegexSet::new(PATTERNS));

/// True when `text` must not be published. An error means that the check did
/// not run, so nothing may be published.
pub(super) fn is_private(text: &str) -> Result<bool, ApiError> {
    let set = SET
        .as_ref()
        .map_err(|error| ApiError::Internal(Box::new(error.clone())))?;
    // A copy for the check only: NFKC, without the characters that a reader
    // does not see.
    let normal: String = text
        .nfkc()
        .filter(|&c| {
            !matches!(
                c,
                '\u{ad}' | '\u{200b}'..='\u{200d}' | '\u{2060}' | '\u{feff}'
            )
        })
        .collect();
    Ok([text, normal.as_str()]
        .into_iter()
        .any(|form| set.is_match(form) || has_ipv6(form)))
}

/// The address parser knows each short form of IPv6, which a pattern does not.
fn has_ipv6(text: &str) -> bool {
    let hex = |part: &str| part.chars().all(|c| c.is_ascii_hexdigit());
    text.split(|c: char| !(c.is_alphanumeric() || c == ':' || c == '.'))
        .any(|token| {
            // Punctuation of the sentence can stick to the address.
            let mut token = token.trim_end_matches('.');
            // So can a word before it, as in `host:2001:db8::1`.
            while let Some((word, rest)) = token.split_once(':')
                && !hex(word)
            {
                token = rest;
            }
            if let Some(rest) = token.strip_suffix(':')
                && !rest.ends_with(':')
            {
                token = rest;
            }
            if let Some(rest) = token.strip_prefix(':')
                && !rest.starts_with(':')
            {
                token = rest;
            }
            // `::` alone is common in code and names no host.
            token.len() > 2 && token.parse::<Ipv6Addr>().is_ok()
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn private(text: &str) -> bool {
        is_private(text).unwrap()
    }

    #[test]
    fn each_class_of_private_text_is_found() {
        let cases = [
            ("email", "write to asha@example.com"),
            ("email", "write to asha @ example.com"),
            ("email, full width", "asha＠example．com"),
            ("email, hidden character", "asha@\u{200b}example"),
            ("mention", "ask @octocat"),
            ("phone", "call 9876543210"),
            ("phone", "call +91 98765-43210"),
            ("phone", "call (555) 123.4567"),
            ("phone, dash", "555–123–4567"),
            ("phone, Telugu digits", "౯౮౭౬౫౪౩౨౧౦"),
            ("IPv4", "host 192.168.1.10 failed"),
            ("IPv6", "host 2001:db8::1."),
            ("IPv6", "address:fe80::1ff:fe23:4567:890a, again"),
            ("URL", "see https://example.test/a"),
            ("URL", "see www.example"),
            ("URL", "see example.com today"),
            ("URL", "see example.co/page"),
            ("URL", "mailto:someone"),
            ("bearer", "Authorization: Bearer abcDEF123456ghiJKL"),
            ("private key", "-----BEGIN OPENSSH PRIVATE KEY-----"),
            ("private key", "begin private-key"),
            ("token", concat!("ghp_", "abcdefghij0123456789")),
            ("token", concat!("AKIA", "ABCDEFGHIJKLMNOP")),
            ("token", concat!("eyJhbGciOiJIUzI1.", "eyJzdWIiOiIx.c2ln")),
            ("secret", concat!("my password", ": hunter22")),
            ("control", "a\u{0}b"),
            ("control", "a\u{1b}[31m"),
            ("control", "a\u{7f}b"),
            ("override", "a\u{202e}b"),
            ("isolate", "a\u{2066}b"),
        ];
        for (class, text) in cases {
            assert!(private(text), "{class}: {text:?}");
        }
    }

    #[test]
    fn ordinary_text_passes() {
        for text in [
            "The audio of lesson 12 is too quiet.",
            "Line one\n\tline two: the answer is wrong.",
            "అక్క is shown twice. It should be once.",
            "I got 3 of 10 right at 10:30, and then 1,000 points.",
            "**bold** <script>alert(1)</script> # heading",
            "The score is 5:4. Note: this is std::fmt, e.g. on version 1.2.3.",
            "The password field is hidden @ the bottom",
            "a\u{200d}b \u{200f}",
        ] {
            assert!(!private(text), "{text:?}");
        }
    }
}
