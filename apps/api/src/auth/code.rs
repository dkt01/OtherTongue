//! The text form of a code that a person types: an invite code or a recovery
//! code (`docs/specs/auth.md` section 3.4).

/// Largest input, in bytes. A longer input is wrong.
const MAX_INPUT_BYTES: usize = 128;
/// Characters in each group of the shown form.
const GROUP: usize = 4;

/// The `chars` base32 characters of a typed code. Spaces, `-` and lowercase
/// are accepted. `None` means a wrong code.
pub(super) fn normalize(input: &str, chars: usize) -> Option<String> {
    if input.len() > MAX_INPUT_BYTES {
        return None;
    }
    let code: String = input
        .chars()
        .filter(|c| !matches!(c, ' ' | '-'))
        .map(|c| c.to_ascii_uppercase())
        .collect();
    let valid = code.len() == chars && code.bytes().all(|b| matches!(b, b'A'..=b'Z' | b'2'..=b'7'));
    valid.then_some(code)
}

/// The form for a person: groups of 4, joined by `-`.
pub(super) fn grouped(code: &str) -> String {
    let mut shown = String::new();
    for (index, c) in code.chars().enumerate() {
        if index > 0 && index % GROUP == 0 {
            shown.push('-');
        }
        shown.push(c);
    }
    shown
}
