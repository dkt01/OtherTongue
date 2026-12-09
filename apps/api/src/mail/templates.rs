//! English mail templates: a plain text body and a simple HTML body.
//!
//! Links carry the token in the URL fragment (`#token=...`), so it does not go
//! into server or proxy logs (ADR-0004 section 3). The pages that read it are
//! `/verify-email` and `/reset-password` on the public origin.

use super::limits::NoticeKind;

/// Path of the page that confirms an email address.
pub const VERIFY_PATH: &str = "/verify-email";
/// Path of the page that sets a new password.
pub const RESET_PATH: &str = "/reset-password";

/// Minutes that a link works (ADR-0004 section 3, token rules).
const LINK_MINUTES: u32 = 30;

/// A mail to send.
#[derive(Debug, Clone, Copy)]
pub enum Mail<'a> {
    /// Password reset link. `token` is the plain token for the link.
    Reset {
        /// Token for the link fragment.
        token: &'a str,
    },
    /// Email verification link.
    Verification {
        /// Token for the link fragment.
        token: &'a str,
    },
    /// Security notice.
    SecurityNotice(NoticeKind),
    /// "Someone used your address" notice for the owner of a verified address.
    AddressInUse,
}

/// The parts of one mail.
#[derive(Debug, PartialEq, Eq)]
pub struct Rendered {
    /// Subject line.
    pub subject: String,
    /// Plain text body.
    pub text: String,
    /// HTML body.
    pub html: String,
}

/// Escape text for an HTML body or attribute.
fn escape(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for c in text.chars() {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&#39;"),
            c => out.push(c),
        }
    }
    out
}

/// Percent-encode a token. Real tokens are URL-safe, so this changes nothing for them.
fn encode_token(token: &str) -> String {
    let mut out = String::with_capacity(token.len());
    for b in token.bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~') {
            out.push(char::from(b));
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

fn notice_text(kind: NoticeKind) -> (&'static str, &'static str) {
    match kind {
        NoticeKind::PasswordChanged => (
            "Your password changed",
            "The password of your Other Tongue account changed.",
        ),
        NoticeKind::PasswordReset => (
            "Your password was reset",
            "The password of your Other Tongue account was reset with an email link.",
        ),
        NoticeKind::RecoveryCodeUsed => (
            "A recovery code was used",
            "A recovery code was used on your Other Tongue account.",
        ),
        NoticeKind::RecoveryCodesRenewed => (
            "You have new recovery codes",
            "A new set of recovery codes was made for your Other Tongue account. The old codes no longer work.",
        ),
        NoticeKind::AddressChanged => (
            "Your email address changed",
            "The email address of your Other Tongue account changed. This message goes to the old address.",
        ),
    }
}

/// What to do if the reader did not cause the event. A reset link goes to the
/// address of the account, so for an address change it would go to the new one.
fn notice_advice(kind: NoticeKind) -> &'static str {
    match kind {
        NoticeKind::AddressChanged => {
            "If you did this, you do not need to do anything. If you did not, sign in with one of your recovery codes and change the address back."
        }
        _ => {
            "If you did this, you do not need to do anything. If you did not, reset your password now and use your recovery codes if you cannot sign in."
        }
    }
}

/// Build the subject and bodies of `mail`. `origin` has no trailing slash.
pub fn render(mail: &Mail<'_>, origin: &str) -> Rendered {
    match *mail {
        Mail::Reset { token } => link_mail(
            "Reset your Other Tongue password",
            "Someone asked to reset the password of your Other Tongue account. To choose a new password, open this link:",
            &format!("{origin}{RESET_PATH}#token={}", encode_token(token)),
            &format!(
                "The link works for {LINK_MINUTES} minutes and only one time. If you did not ask for this, ignore this message. Your password does not change."
            ),
        ),
        Mail::Verification { token } => link_mail(
            "Confirm your email address for Other Tongue",
            "To confirm this email address for your Other Tongue account, open this link:",
            &format!("{origin}{VERIFY_PATH}#token={}", encode_token(token)),
            &format!(
                "The link works for {LINK_MINUTES} minutes and only one time. If you did not ask for this, ignore this message."
            ),
        ),
        Mail::SecurityNotice(kind) => {
            let (headline, what) = notice_text(kind);
            notice_mail(
                &format!("Security notice: {headline}"),
                what,
                notice_advice(kind),
            )
        }
        Mail::AddressInUse => notice_mail(
            "Someone used your email address on Other Tongue",
            "Someone tried to use your email address for an Other Tongue account. Your address is already confirmed for your own account, so nothing changed.",
            "If this was you, you do not need to do anything. If it was not you, ignore this message.",
        ),
    }
}

fn link_mail(subject: &str, intro: &str, link: &str, outro: &str) -> Rendered {
    let text = format!("{intro}\n\n{link}\n\n{outro}\n\nOther Tongue\n");
    let html = format!(
        "<p>{}</p>\n<p><a href=\"{}\">{}</a></p>\n<p>{}</p>\n<p>Other Tongue</p>\n",
        escape(intro),
        escape(link),
        escape(link),
        escape(outro),
    );
    Rendered {
        subject: subject.to_string(),
        text,
        html,
    }
}

fn notice_mail(subject: &str, what: &str, advice: &str) -> Rendered {
    Rendered {
        subject: subject.to_string(),
        text: format!("{what}\n\n{advice}\n\nOther Tongue\n"),
        html: format!(
            "<p>{}</p>\n<p>{}</p>\n<p>Other Tongue</p>\n",
            escape(what),
            escape(advice)
        ),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const ORIGIN: &str = "https://app.example.test";

    #[test]
    fn reset_link_has_the_token_in_the_fragment() {
        let r = render(
            &Mail::Reset {
                token: "abc-DEF_123",
            },
            ORIGIN,
        );
        let link = "https://app.example.test/reset-password#token=abc-DEF_123";
        assert!(r.text.contains(link));
        assert!(r.html.contains(&format!("href=\"{link}\"")));
        assert!(!r.text.contains('?'));
        assert!(r.subject.contains("Reset"));
    }

    #[test]
    fn verification_link_has_the_token_in_the_fragment() {
        let r = render(&Mail::Verification { token: "tok" }, ORIGIN);
        assert!(
            r.text
                .contains("https://app.example.test/verify-email#token=tok")
        );
        assert!(r.subject.contains("Confirm"));
    }

    #[test]
    fn a_hostile_token_cannot_break_out_of_the_link() {
        let r = render(
            &Mail::Reset {
                token: "\"><script>&",
            },
            ORIGIN,
        );
        assert!(!r.html.contains("<script>"));
        assert!(!r.text.contains("<script>"));
        assert!(r.text.contains("#token=%22%3E%3Cscript%3E%26"));
    }

    #[test]
    fn an_address_change_notice_does_not_advise_a_password_reset() {
        let r = render(&Mail::SecurityNotice(NoticeKind::AddressChanged), ORIGIN);
        assert!(!r.text.contains("reset your password"));
        assert!(r.text.contains("recovery codes"));
        assert!(r.text.contains("change the address back"));
        let r = render(&Mail::SecurityNotice(NoticeKind::PasswordChanged), ORIGIN);
        assert!(r.text.contains("reset your password"));
    }

    #[test]
    fn each_notice_has_its_own_subject_and_no_link() {
        let kinds = [
            NoticeKind::PasswordChanged,
            NoticeKind::PasswordReset,
            NoticeKind::RecoveryCodeUsed,
            NoticeKind::RecoveryCodesRenewed,
            NoticeKind::AddressChanged,
        ];
        let mut subjects: Vec<String> = kinds
            .iter()
            .map(|k| {
                let r = render(&Mail::SecurityNotice(*k), ORIGIN);
                assert!(r.subject.starts_with("Security notice: "));
                assert!(!r.text.contains("token"));
                assert!(!r.text.contains("http"));
                r.subject
            })
            .collect();
        subjects.sort();
        subjects.dedup();
        assert_eq!(subjects.len(), kinds.len());
    }

    #[test]
    fn address_in_use_notice_has_no_link() {
        let r = render(&Mail::AddressInUse, ORIGIN);
        assert!(r.subject.contains("email address"));
        assert!(!r.text.contains("http"));
        assert!(!r.html.contains("href"));
    }
}
