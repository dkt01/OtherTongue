//! The check for private detail in report text (`docs/specs/problem-report.md`
//! section 3). It refuses the whole report. It errs to the side of refusal:
//! the learner can change the text and send it again.

use std::net::Ipv6Addr;
use std::sync::LazyLock;

use data_encoding::BASE64_NOPAD;
use regex::{Regex, RegexSet};
use unicode_normalization::UnicodeNormalization;

use crate::error::ApiError;

const PATTERNS: [&str; 14] = [
    // Email address, also with spaces around the `@`, and account mention.
    r"@[\p{L}\p{N}_-]",
    r"[\p{L}\p{N}._%+-]\s*@\s*[\p{L}\p{N}-]+\.\p{L}{2,}",
    // URL: a scheme, `www.`, or a host name with a common ending or a path.
    // `in` is in one case only, so that "stopped.In lesson 3" passes.
    r"(?i)[a-z][a-z0-9+.-]*://|\bwww\.[\p{L}\p{N}]|\b(mailto|tel|data|javascript):\S",
    r"(?i)\b[\p{L}\p{N}-]+\.((com|org|net|io|edu|gov|app|dev|info|(?-i:in|IN)|uk|au|ca|nz|sg|de|fr|lk|pk|bd|np|ae)\b|(co|ac)\.\p{L}{2}\b|\p{L}{2,}/)",
    // IPv4 address, also next to a letter or `_`. No digit comes before it, so
    // that a version such as `2026.12.22.1` passes.
    r"(^|[^0-9])\d{1,3}(\.\d{1,3}){3}",
    // Bearer token, private key, and the tokens of common services.
    r#"(?i)\bbearer[\s:=_"'-]+[a-z0-9._~+/=-]{16,}"#,
    r"(?i)\bprivate[\s_-]*key[\s_]*-{3,}|BEGIN[\sA-Z0-9]{0,20}PRIVATE[\s_-]*KEY",
    r"\b(gh[pousr]_[A-Za-z0-9]{16,}|github_pat_\w{20,}|AKIA[0-9A-Z]{16}|sk-[A-Za-z0-9_-]{20,}|[sr]k_(live|test)_[A-Za-z0-9]{8,}|xox[abprs]-[A-Za-z0-9-]{10,})",
    r"\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+",
    // A named secret with its value.
    r#"(?i)\b(password|passwd|pwd|secret|token|api[\s_-]?key)["']?\s*[:=]\s*\S{4,}"#,
    r#"(?i)\b(password|passwd|pwd|secret|token|api[\s_-]?key)["']?\s+is\s*:?\s+["']?[^\s"']*\d"#,
    // A session or known-device cookie with its value.
    r#"(?i)ot_(session|device)["']?\s*[:=]\s*["']?[a-z0-9_-]{16,}"#,
    // Our invite and recovery codes in groups joined by dashes (`docs/specs/auth.md`
    // section 3.4). The first 4 groups of an invite code match too. Words such
    // as "well-made-hard-work" are refused too: they look the same as a code
    // that a person typed in lower case.
    r"(?i)\b[a-z2-7]{4}([\p{Pd}\u{2212}][a-z2-7]{4}){3}\b",
    // ASCII controls other than LF and tab, and bidirectional controls.
    r"[\x00-\x08\x0B-\x1F\x7F\u{202A}-\u{202E}\u{2066}-\u{2069}]",
];

static SET: LazyLock<Result<RegexSet, regex::Error>> = LazyLock::new(|| RegexSet::new(PATTERNS));

/// Phone number: 7 or more digits with the usual separators. A comma joins
/// only two runs of 5 or more digits, or groups of 3, 3 and 4 with no space,
/// so that lists of numbers such as "100, 200, 1000" pass.
static PHONE: LazyLock<Result<Regex, regex::Error>> = LazyLock::new(|| {
    Regex::new(
        r"\d{5,}\s*,\s*\d{5,}|\b\d{3},\d{3},\d{4}\b|\d([\s().\p{Pd}\u{2212}\u{b7}_/]{0,8}\d){6,}",
    )
});
/// A date as `YYYY-MM-DD` or `YYYY.MM.DD`, also with a version number after the
/// dots. It is not part of a phone number.
static DATE: LazyLock<Result<Regex, regex::Error>> = LazyLock::new(|| {
    Regex::new(
        r"\b(19|20)[0-9]{2}(-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])|\.(0[1-9]|1[0-2])\.(0[1-9]|[12][0-9]|3[01])(\.[0-9]{1,3})?)\b",
    )
});
/// The value after `Basic`, as in an `Authorization` header.
static BASIC: LazyLock<Result<Regex, regex::Error>> =
    LazyLock::new(|| Regex::new(r#"(?i)\bbasic[\s:="']+([a-z0-9+/]{8,})"#));

fn built(regex: &'static Result<Regex, regex::Error>) -> Result<&'static Regex, ApiError> {
    regex
        .as_ref()
        .map_err(|error| ApiError::Internal(Box::new(error.clone())))
}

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
    let (phone, date, basic) = (built(&PHONE)?, built(&DATE)?, built(&BASIC)?);
    Ok([text, normal.as_str()].into_iter().any(|form| {
        set.is_match(form)
            || phone.is_match(&date.replace_all(form, "date"))
            || has_basic(basic, form)
            || has_code(form)
            || has_ipv6(form)
    }))
}

/// Base64 of a name and a password. A decode keeps words such as
/// "basic understanding" out.
fn has_basic(basic: &Regex, text: &str) -> bool {
    basic.captures_iter(text).any(|found| {
        BASE64_NOPAD
            .decode(found[1].as_bytes())
            .is_ok_and(|bytes| bytes.contains(&b':'))
    })
}

/// Our invite and recovery codes without groups, or in groups with spaces
/// (`docs/specs/auth.md` section 3.4). To let words pass, the code needs a
/// digit or only capitals here.
fn has_code(text: &str) -> bool {
    let dash = |c: char| matches!(c, '-' | '\u{2010}'..='\u{2015}' | '\u{2212}');
    let base32 = |word: &str, chars: usize| {
        word.len() == chars
            && word
                .bytes()
                .all(|b| b.is_ascii_alphabetic() || matches!(b, b'2'..=b'7'))
    };
    let marked = |words: &[&str]| {
        let mut bytes = words.iter().flat_map(|word| word.bytes());
        bytes.clone().any(|b| b.is_ascii_digit()) || bytes.all(|b| b.is_ascii_uppercase())
    };
    text.split(|c: char| !(c.is_alphanumeric() || c.is_whitespace() || dash(c)))
        .any(|part| {
            let words: Vec<&str> = part
                .split(|c: char| c.is_whitespace() || dash(c))
                .filter(|word| !word.is_empty())
                .collect();
            words
                .iter()
                .any(|word| (base32(word, 16) || base32(word, 26)) && marked(&[word]))
                || words
                    .windows(4)
                    .any(|group| group.iter().all(|word| base32(word, 4)) && marked(group))
        })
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
    use crate::auth::invite::InviteCode;
    use crate::auth::recovery::RecoveryCode;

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
    fn our_codes_are_found_in_each_form() {
        let recovery = ["MFRGGZDFMZTWQ2LK", "MFRGGZDFMZTWQALK"]
            .map(|code| RecoveryCode::parse(code).unwrap().shown());
        let invite = ["MFRGGZDFMZTWQ2LKNNWG23TPOB", "MFRGGZDFMZTWQALKNNWGAATPOB"]
            .map(|code| InviteCode::parse(code).unwrap().shown());
        for shown in recovery.iter().chain(&invite) {
            for form in [
                shown.clone(),
                shown.replace('-', "\u{2013}"),
                shown.replace('-', "\u{2212}"),
                shown.replace('-', " "),
                shown.replace('-', ""),
                shown.to_lowercase(),
            ] {
                assert!(private(&format!("my code is {form}.")), "{form:?}");
            }
        }
        let lower = recovery[0].to_lowercase();
        for form in [lower.replace('-', " "), lower.replace('-', "")] {
            assert!(private(&form), "{form:?}");
        }
    }

    #[test]
    fn more_forms_of_private_text_are_found() {
        let cases = [
            "call 98765,43210",
            "call 98765, 43210",
            "call 555,123,4567",
            "see EXAMPLE.IN today",
            "on 2026.12.22 call 9876543210",
            "see EXAMPLE.in today",
            "version.10.0.0.1",
            "call 98765\u{2212}43210",
            "call 98765\u{b7}43210",
            "call 98765      43210",
            "on 2026-12-22 call 9876543210",
            "see example.in today",
            "see example.co.in today",
            "see example.ac.uk today",
            "ip_10.0.0.1",
            "host10.0.0.1x",
            concat!("sk_", "live_", "abcdefgh12345678"),
            concat!("sk_", "test_", "abcdefgh12345678"),
            "Bearer \"abcDEF123456ghiJKL\"",
            concat!("\"password\"", ": \"hunter\""),
            concat!("the password", " is hunter22"),
            concat!("__Host-ot_session", "=abcDEF123456ghiJKL"),
            "Authorization: Basic YXNoYTpodW50ZXIyMg==",
            "basic YXNoYTpodW50ZXI",
        ];
        for text in cases {
            assert!(private(text), "{text:?}");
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
            "this will then help them with that word",
            "My responsibilities grew. Use a long-term, step-by-step plan.",
            "Seen on 2026-12-22 and 2027-01-05.",
            "I have a basic understanding. The password is wrong.",
            "Lessons 1, 2, 3, 4, 5, 6, 7 have no audio",
            "My scores were 10, 12, 15, 20",
            "I got 3/10, 4/10, 5/10",
            "I lost 1,000,000 points",
            "The options are 100, 200, 1000",
            "Version 2026.12.22.1",
            "The audio stopped.In lesson 3 it works",
        ] {
            assert!(!private(text), "{text:?}");
        }
    }
}
