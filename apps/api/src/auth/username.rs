//! Username rules (`docs/specs/auth.md` section 3.1, ADR-0004 section 1).
//!
//! A username has 3 forms. The display form is what the user typed, trimmed.
//! The canonical form (NFKC and case folding) is the key for lookups. The
//! skeleton (UTS #39) is the same for names that look alike. The database
//! keeps the canonical form and the skeleton unique.

use icu_casemap::CaseMapper;
use unicode_normalization::UnicodeNormalization;
use unicode_security::{GeneralSecurityProfile, MixedScript};

/// Largest input, in bytes. A longer input gets no Unicode work.
const MAX_INPUT_BYTES: usize = 256;
/// Fewest code points in the canonical form.
const MIN_CHARS: usize = 3;
/// Most code points in the canonical form.
const MAX_CHARS: usize = 32;
const SEPARATORS: [char; 3] = ['_', '-', '.'];
/// Zero-width non-joiner and joiner (ADR-0004 question Q4).
const JOINERS: [char; 2] = ['\u{200C}', '\u{200D}'];
/// Names that no user can take, nor a name that looks like one of them.
const RESERVED: [&str; 10] = [
    "admin",
    "administrator",
    "root",
    "support",
    "system",
    "api",
    "othertongue",
    "moderator",
    "help",
    "security",
];

/// Why a new username is refused. The API answers all of them with
/// `422 invalid_username`. No variant holds the input, so it is safe to log.
#[derive(Debug, Clone, Copy, PartialEq, Eq, thiserror::Error)]
pub enum UsernameError {
    /// The input has more than 256 bytes.
    #[error("the input is too long")]
    InputTooLong,
    /// The canonical form does not have 3 to 32 code points.
    #[error("a username has 3 to 32 characters")]
    Length,
    /// A character is not allowed in an identifier.
    #[error("a character is not allowed")]
    Character,
    /// A separator is the first or the last character.
    #[error("a username does not start or end with a separator")]
    SeparatorAtEdge,
    /// The name uses more than one script.
    #[error("a username uses one script only")]
    MixedScript,
    /// The name is reserved, or looks like a reserved name.
    #[error("the username is reserved")]
    Reserved,
}

/// A new username that passed every rule. [`Username::parse`] is the only way
/// to make one. It is personal data, so `Debug` hides it.
#[derive(Clone, PartialEq, Eq)]
pub struct Username {
    display: String,
    canonical: String,
    skeleton: String,
}

impl std::fmt::Debug for Username {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("Username(<redacted>)")
    }
}

impl Username {
    /// Check a new username.
    pub fn parse(input: &str) -> Result<Self, UsernameError> {
        let canonical = canonical(input).ok_or(UsernameError::InputTooLong)?;
        if !(MIN_CHARS..=MAX_CHARS).contains(&canonical.chars().count()) {
            return Err(UsernameError::Length);
        }
        let allowed =
            |c: char| SEPARATORS.contains(&c) || (!JOINERS.contains(&c) && c.identifier_allowed());
        if !canonical.chars().all(allowed) {
            return Err(UsernameError::Character);
        }
        if canonical.starts_with(SEPARATORS) || canonical.ends_with(SEPARATORS) {
            return Err(UsernameError::SeparatorAtEdge);
        }
        if !canonical.as_str().is_single_script() {
            return Err(UsernameError::MixedScript);
        }
        let skeleton = skeleton(&canonical);
        if is_reserved(&canonical, &skeleton) {
            return Err(UsernameError::Reserved);
        }
        Ok(Self {
            display: input.trim().to_string(),
            canonical,
            skeleton,
        })
    }

    /// The name as the user typed it, trimmed.
    pub fn display(&self) -> &str {
        &self.display
    }

    /// The key for lookups.
    pub fn canonical(&self) -> &str {
        &self.canonical
    }

    /// The UTS #39 confusable skeleton of the canonical form.
    pub fn skeleton(&self) -> &str {
        &self.skeleton
    }
}

/// The canonical form: trim, NFKC, Unicode default case folding, NFKC again.
///
/// Use it to look up an account. It applies no other rule, so a rule change
/// never locks a user out. `None` means that the input matches no account.
pub fn canonical(input: &str) -> Option<String> {
    if input.len() > MAX_INPUT_BYTES {
        return None;
    }
    let normalized: String = input.trim().nfkc().collect();
    Some(CaseMapper::new().fold_string(&normalized).nfkc().collect())
}

/// The key of a rate limit for a username from input: the canonical form. A
/// name with no canonical form matches no account. It is keyed as typed,
/// trimmed and lowercase. It holds personal data: do not log it.
pub fn limit_key(input: &str) -> String {
    canonical(input).unwrap_or_else(|| input.trim().to_lowercase())
}

fn skeleton(text: &str) -> String {
    unicode_security::skeleton(text).collect()
}

/// True when the name looks like a reserved name. The uppercase check catches
/// digits: UTS #39 maps `1` to `l` and `0` to `O`, so `adm1n` and `r00t` match
/// only in uppercase.
fn is_reserved(canonical: &str, canonical_skeleton: &str) -> bool {
    let upper_skeleton = skeleton(&canonical.to_uppercase());
    RESERVED.iter().any(|reserved| {
        canonical_skeleton == skeleton(reserved)
            || upper_skeleton == skeleton(&reserved.to_uppercase())
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ok(input: &str) -> Username {
        Username::parse(input).unwrap_or_else(|e| panic!("{input:?} is refused: {e}"))
    }

    fn refused(input: &str) -> UsernameError {
        Username::parse(input).unwrap_err()
    }

    #[test]
    fn names_that_differ_in_case_have_one_canonical_form() {
        assert_eq!(ok("Ravi").canonical(), "ravi");
        assert_eq!(ok("RAVI").canonical(), "ravi");
        // Full case folding, not only lowercase.
        assert_eq!(ok("Straße").canonical(), "strasse");
        assert_eq!(ok("STRASSE").canonical(), "strasse");
        assert_eq!(ok("ＳＴＲＡＳＳＥ").canonical(), "strasse");
        // NFKC splits the ligature.
        assert_eq!(ok("ﬁona").canonical(), "fiona");
    }

    #[test]
    fn the_display_form_keeps_what_the_user_typed_without_outer_space() {
        let name = ok(" \tStraße\n ");
        assert_eq!(name.display(), "Straße");
        assert_eq!(name.canonical(), "strasse");
    }

    #[test]
    fn length_counts_code_points_of_the_canonical_form() {
        assert_eq!(refused(""), UsernameError::Length);
        assert_eq!(refused("ab"), UsernameError::Length);
        assert_eq!(refused("   ab   "), UsernameError::Length);
        ok("abc");
        ok(&"a".repeat(32));
        assert_eq!(refused(&"a".repeat(33)), UsernameError::Length);
        // 2 code points as typed, 4 after case folding.
        assert_eq!(ok("ßß").canonical(), "ssss");
        // 17 code points as typed, 34 after case folding.
        assert_eq!(refused(&"ß".repeat(17)), UsernameError::Length);
    }

    #[test]
    fn an_input_over_256_bytes_is_refused_before_any_other_step() {
        // The trimmed name is short, but the input is not.
        let padded = format!("ravi{}", " ".repeat(253));
        assert_eq!(padded.len(), 257);
        assert_eq!(refused(&padded), UsernameError::InputTooLong);
        assert_eq!(canonical(&padded), None);
        ok(&padded[..256]);
    }

    #[test]
    fn spaces_symbols_and_invisible_characters_are_refused() {
        for input in [
            "ravi kumar",
            "ravi🙂",
            "ravi@k",
            "ravi\0k",
            "ra\u{200C}vi",
            "ra\u{200D}vi",
        ] {
            assert_eq!(refused(input), UsernameError::Character, "{input:?}");
        }
    }

    #[test]
    fn a_separator_is_not_first_or_last() {
        for input in ["_ravi", "ravi_", "-ravi", "ravi-", ".ravi", "ravi."] {
            assert_eq!(refused(input), UsernameError::SeparatorAtEdge, "{input:?}");
        }
        ok("ra.vi_k-1");
    }

    #[test]
    fn one_script_only() {
        assert_eq!(ok("రవి").canonical(), "రవి");
        ok("రవి_99");
        assert_eq!(refused("రవిkumar"), UsernameError::MixedScript);
        // "r", Cyrillic small a, "vi".
        assert_eq!(refused("r\u{0430}vi"), UsernameError::MixedScript);
    }

    #[test]
    fn look_alike_names_share_a_skeleton() {
        assert_eq!(ok("paypal").skeleton(), ok("paypa1").skeleton());
        // All Cyrillic, then a digit: one script, but it looks like "paypal".
        let cyrillic = ok("\u{0440}\u{0430}\u{0443}\u{0440}\u{0430}1");
        assert_eq!(cyrillic.skeleton(), ok("paypal").skeleton());
        assert_ne!(ok("ravi").skeleton(), ok("ravu").skeleton());
    }

    #[test]
    fn reserved_names_are_refused_in_any_case() {
        for name in RESERVED {
            assert_eq!(refused(name), UsernameError::Reserved, "{name}");
            let upper = name.to_uppercase();
            assert_eq!(refused(&upper), UsernameError::Reserved, "{upper}");
        }
    }

    #[test]
    fn look_alikes_of_reserved_names_are_refused() {
        // The last one is "api" in Cyrillic letters.
        for input in [
            "adm1n",
            "r00t",
            "adrnin",
            "he1p",
            "\u{0430}\u{0440}\u{0456}",
        ] {
            assert_eq!(refused(input), UsernameError::Reserved, "{input:?}");
        }
    }

    #[test]
    fn a_name_that_only_contains_a_reserved_name_is_allowed() {
        for input in ["admin2", "rooted", "helper", "my_api"] {
            ok(input);
        }
    }

    #[test]
    fn a_lookup_applies_no_rule_but_the_size_limit() {
        // A reserved, a short and a mixed-script name still have a canonical form.
        assert_eq!(canonical(" Admin ").as_deref(), Some("admin"));
        assert_eq!(canonical("A").as_deref(), Some("a"));
        assert_eq!(canonical("రవిKumar").as_deref(), Some("రవిkumar"));
    }

    #[test]
    fn debug_output_hides_the_name() {
        assert_eq!(format!("{:?}", ok("Ravi")), "Username(<redacted>)");
    }
}
