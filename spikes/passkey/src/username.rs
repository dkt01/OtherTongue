//! Username normalization and validation.
//!
//! Pipeline: trim -> NFKC -> Unicode default case folding -> NFKC again.
//! The second NFKC pass is needed because case folding can produce text
//! that is not in NFKC (this approximates Unicode `toNFKC_Casefold`).
//!
//! After normalization we check:
//! - length in code points,
//! - each character is "Allowed" in the UTS #39 General Security Profile
//!   (plus `_`, `-`, `.` as separators),
//! - the name uses a single script (UTS #39 mixed-script check),
//! - a confusable "skeleton" (UTS #39) that the store keeps unique, so
//!   `paypal` and `paypa1` cannot both exist.

use icu_casemap::CaseMapper;
use unicode_normalization::UnicodeNormalization;
use unicode_security::{GeneralSecurityProfile, MixedScript};

pub const MIN_CHARS: usize = 3;
pub const MAX_CHARS: usize = 32;

const SEPARATORS: [char; 3] = ['_', '-', '.'];

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum UsernameError {
    TooShort,
    TooLong,
    DisallowedChar(char),
    SeparatorAtEdge,
    MixedScript,
}

impl UsernameError {
    /// Stable machine-readable code for the API.
    pub fn code(&self) -> &'static str {
        match self {
            UsernameError::TooShort => "username_too_short",
            UsernameError::TooLong => "username_too_long",
            UsernameError::DisallowedChar(_) => "username_disallowed_char",
            UsernameError::SeparatorAtEdge => "username_separator_at_edge",
            UsernameError::MixedScript => "username_mixed_script",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Username {
    /// Canonical form. Unique key for lookups.
    pub canonical: String,
    /// UTS #39 confusable skeleton of the canonical form. Also unique.
    pub skeleton: String,
}

/// Canonical form only, without validation. Used by tests and lookups.
pub fn canonicalize(input: &str) -> String {
    let nfkc: String = input.trim().nfkc().collect();
    let folded = CaseMapper::new().fold_string(&nfkc);
    folded.nfkc().collect()
}

pub fn normalize(input: &str) -> Result<Username, UsernameError> {
    let canonical = canonicalize(input);

    let len = canonical.chars().count();
    if len < MIN_CHARS {
        return Err(UsernameError::TooShort);
    }
    if len > MAX_CHARS {
        return Err(UsernameError::TooLong);
    }

    for c in canonical.chars() {
        if SEPARATORS.contains(&c) {
            continue;
        }
        // identifier_allowed() rejects spaces, emoji, symbols, control
        // characters, default-ignorables (ZWJ, ZWNJ) and obsolete scripts.
        if !c.identifier_allowed() {
            return Err(UsernameError::DisallowedChar(c));
        }
    }

    let starts_with_sep = canonical.starts_with(SEPARATORS);
    let ends_with_sep = canonical.ends_with(SEPARATORS);
    if starts_with_sep || ends_with_sep {
        return Err(UsernameError::SeparatorAtEdge);
    }

    // Digits and separators are "Common" script, so "ravi_99" and
    // "రవి_99" are single-script. "rаvi" with Cyrillic U+0430 is not.
    if !canonical.is_single_script() {
        return Err(UsernameError::MixedScript);
    }

    let skeleton: String = unicode_security::skeleton(&canonical).collect();
    Ok(Username {
        canonical,
        skeleton,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ok(s: &str) -> Username {
        match normalize(s) {
            Ok(u) => u,
            Err(e) => panic!("expected {s:?} to be valid, got {e:?}"),
        }
    }

    #[test]
    fn case_folding_makes_names_equal() {
        assert_eq!(ok("Ravi").canonical, "ravi");
        assert_eq!(ok("RAVI").canonical, ok("ravi").canonical);
    }

    #[test]
    fn full_case_folding_not_just_lowercase() {
        // to_lowercase() keeps "ß"; default case folding maps it to "ss".
        assert_eq!(ok("Straße").canonical, ok("STRASSE").canonical);
    }

    #[test]
    fn nfkc_maps_compatibility_forms() {
        // Full-width Latin letters.
        assert_eq!(ok("Ｒａｖｉ").canonical, "ravi");
        // Ligature "ﬁ" (U+FB01) becomes "fi".
        assert_eq!(ok("ﬁona").canonical, "fiona");
    }

    #[test]
    fn surrounding_whitespace_is_trimmed() {
        assert_eq!(ok("  ravi  ").canonical, "ravi");
    }

    #[test]
    fn telugu_names_are_allowed() {
        let u = ok("రవి_99");
        assert_eq!(u.canonical, "రవి_99");
    }

    #[test]
    fn length_limits_count_code_points() {
        assert_eq!(normalize("ab"), Err(UsernameError::TooShort));
        assert_eq!(normalize(&"a".repeat(33)), Err(UsernameError::TooLong));
        assert!(normalize(&"a".repeat(32)).is_ok());
    }

    #[test]
    fn spaces_emoji_and_invisible_chars_are_rejected() {
        assert!(matches!(
            normalize("ravi kumar"),
            Err(UsernameError::DisallowedChar(' '))
        ));
        assert!(matches!(
            normalize("ravi🙂"),
            Err(UsernameError::DisallowedChar(_))
        ));
        // Zero-width joiner and zero-width non-joiner.
        assert!(matches!(
            normalize("ra\u{200D}vi"),
            Err(UsernameError::DisallowedChar(_))
        ));
        assert!(matches!(
            normalize("ra\u{200C}vi"),
            Err(UsernameError::DisallowedChar(_))
        ));
    }

    #[test]
    fn separators_not_at_edges() {
        assert_eq!(normalize("_ravi"), Err(UsernameError::SeparatorAtEdge));
        assert_eq!(normalize("ravi."), Err(UsernameError::SeparatorAtEdge));
        assert!(normalize("ravi.k").is_ok());
    }

    #[test]
    fn mixed_script_confusable_is_rejected() {
        // "r" + Cyrillic small a (U+0430) + "vi".
        assert_eq!(normalize("r\u{0430}vi"), Err(UsernameError::MixedScript));
        // Latin mixed with Telugu.
        assert_eq!(normalize("raviరవి"), Err(UsernameError::MixedScript));
    }

    #[test]
    fn whole_script_confusables_share_a_skeleton() {
        // Same script, but "1" and "l" look alike.
        assert_eq!(ok("paypal").skeleton, ok("paypa1").skeleton);
        // All-Cyrillic "раура1" is single-script but confusable with "paypal".
        let cyr = ok("\u{0440}\u{0430}\u{0443}\u{0440}\u{0430}1");
        assert_eq!(cyr.skeleton, ok("paypal").skeleton);
    }

    #[test]
    fn different_names_have_different_skeletons() {
        assert_ne!(ok("ravi").skeleton, ok("ravu").skeleton);
    }
}
