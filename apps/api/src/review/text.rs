//! Rules for the texts of the review portal (`docs/specs/review-portal.md`
//! section 7, and ADR-0008 section 10, batch file rule 4).

use unicode_normalization::UnicodeNormalization;

/// The most characters (Unicode scalar values) of a text (section 7, rule 2).
pub const MAX_TEXT_CHARS: usize = 1000;

/// The text as the server stores it: NFC, with no white space at an end
/// (section 7, rule 1). `None` when rules 2 to 4 refuse it.
pub fn clean(text: &str) -> Option<String> {
    let text: String = text.nfc().collect();
    let text = text.trim();
    let allowed = text.chars().count() <= MAX_TEXT_CHARS
        && !text.chars().any(is_refused)
        && is_valid_answer(text);
    allowed.then(|| text.to_owned())
}

/// Section 7, rule 3: a character that no text of the portal has. ZWNJ (U+200C)
/// and ZWJ (U+200D) are allowed.
pub fn is_refused(c: char) -> bool {
    matches!(
        c,
        // The C0 and C1 controls.
        '\u{0}'..='\u{1f}' | '\u{7f}'..='\u{9f}'
        // The bidi controls and marks.
        | '\u{202a}'..='\u{202e}' | '\u{2066}'..='\u{2069}' | '\u{61c}' | '\u{200e}' | '\u{200f}'
        // Invisible characters.
        | '\u{ad}' | '\u{200b}' | '\u{2060}'..='\u{2064}' | '\u{feff}' | '\u{e0000}'..='\u{e007f}'
        // The line and paragraph separators.
        | '\u{2028}' | '\u{2029}'
    )
}

/// Batch file rule 4: the text is an answer, and not a way to give none.
///
/// ZWNJ and ZWJ do not count (section 7, rule 4). Runs of spaces are one space,
/// and the text is trimmed again after the `.`, as the content validator does.
pub fn is_valid_answer(text: &str) -> bool {
    let text = compare_form(&text.replace(['\u{200c}', '\u{200d}'], ""));
    let text = text.strip_suffix('.').unwrap_or(&text).trim();
    !matches!(text, "" | "not sure" | "unknown" | "skipped" | "?" | "-")
}

/// The form in which two choices are equal (ADR-0008 Amendment 2, rule P3):
/// trimmed, runs of spaces collapsed, lower case.
pub fn compare_form(choice: &str) -> String {
    choice
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_characters_of_rule_3_are_refused() {
        for bad in [
            '\n',
            '\t',
            '\u{0}',
            '\u{1f}',
            '\u{7f}',
            '\u{85}',
            '\u{9f}',
            '\u{ad}',
            '\u{61c}',
            '\u{200b}',
            '\u{200e}',
            '\u{200f}',
            '\u{2028}',
            '\u{2029}',
            '\u{202a}',
            '\u{202e}',
            '\u{2060}',
            '\u{2064}',
            '\u{2066}',
            '\u{2069}',
            '\u{feff}',
            '\u{e0000}',
            '\u{e0041}',
            '\u{e007f}',
        ] {
            assert!(is_refused(bad), "U+{:04X}", u32::from(bad));
        }
        for good in [' ', 'a', 'త', '\u{200c}', '\u{200d}', '—', '\u{2065}'] {
            assert!(!is_refused(good), "U+{:04X}", u32::from(good));
        }
    }

    #[test]
    fn a_non_answer_is_not_a_valid_answer() {
        for bad in [
            "",
            "  ",
            ".",
            "?",
            "-",
            "Not sure",
            " not sure. ",
            "UNKNOWN",
            "skipped.",
            "not  sure",
            "not sure .",
            "\u{200c}",
            "\u{200d}",
            "\u{200c}\u{200d}",
            "not sure\u{200c}",
            "skip\u{200d}ped.",
        ] {
            assert!(!is_valid_answer(bad), "{bad:?}");
        }
        for good in ["yes", "no.", "not sure..", "బావ", "బావ\u{200c}", "sure"] {
            assert!(is_valid_answer(good), "{good:?}");
        }
    }

    #[test]
    fn a_clean_text_is_nfc_and_trimmed() {
        // NFD input: U+0C46 and U+0C56 make U+0C48.
        assert_eq!(
            clean("  \u{c15}\u{c46}\u{c56}\t "),
            Some("\u{c15}\u{c48}".to_owned())
        );
        // ZWNJ and ZWJ are not white space, so they stay, also at the end.
        assert_eq!(
            clean(" \u{c15}\u{200c} "),
            Some("\u{c15}\u{200c}".to_owned())
        );
        assert_eq!(clean("a\nb"), None);
        assert_eq!(clean("\u{200c}\u{200d}"), None);
    }

    #[test]
    fn the_limit_counts_characters_after_the_trim() {
        let limit = "\u{c15}".repeat(MAX_TEXT_CHARS);
        assert_eq!(clean(&format!(" {limit} ")), Some(limit.clone()));
        assert_eq!(clean(&format!("{limit}a")), None);
    }

    #[test]
    fn choices_compare_without_case_and_extra_spaces() {
        assert_eq!(compare_form("  My   Uncle "), compare_form("my uncle"));
        assert_ne!(compare_form("myuncle"), compare_form("my uncle"));
    }
}
