//! The session and known-device cookies (`docs/specs/auth.md` section 7.1,
//! ADR-0004 section 4).

use axum::http::{HeaderMap, HeaderValue, header};

use crate::auth::session::{ABSOLUTE_DAYS, IDLE_DAYS};
use crate::auth::token::Token;
use crate::error::ApiError;

/// Session cookie lifetime: the absolute limit of a session.
const SESSION_MAX_AGE: u64 = ABSOLUTE_DAYS as u64 * 24 * 60 * 60;
/// Known-device cookie lifetime.
const DEVICE_MAX_AGE: u64 = IDLE_DAYS as u64 * 24 * 60 * 60;

/// How the cookies are named and marked. It follows the scheme of
/// `OT_PUBLIC_ORIGIN`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct CookieConfig {
    /// `Secure` and the `__Host-` prefix. Off only for plain `http` on
    /// `localhost` or a loopback address.
    secure: bool,
}

impl Default for CookieConfig {
    /// The production form: a state that nobody configured fails closed.
    fn default() -> Self {
        Self { secure: true }
    }
}

/// The tokens that a request carries.
#[derive(Debug, Default)]
pub struct RequestCookies {
    /// The session token, if the cookie is there and well formed.
    pub session: Option<Token>,
    /// The known-device token, if the cookie is there and well formed.
    pub device: Option<Token>,
}

impl CookieConfig {
    /// The form for `origin`, the checked value of `OT_PUBLIC_ORIGIN`. Config
    /// accepts `http` only for loopback hosts, so any other origin is `https`.
    pub fn from_origin(origin: &str) -> Self {
        Self {
            secure: !origin.starts_with("http://"),
        }
    }

    /// Name of the session cookie.
    pub fn session_name(self) -> &'static str {
        if self.secure {
            "__Host-ot_session"
        } else {
            "ot_session"
        }
    }

    /// Name of the known-device cookie.
    pub fn device_name(self) -> &'static str {
        if self.secure {
            "__Host-ot_device"
        } else {
            "ot_device"
        }
    }

    fn build(
        self,
        name: &str,
        value: &str,
        max_age: u64,
        same_site: &str,
    ) -> Result<HeaderValue, ApiError> {
        let secure = if self.secure { "; Secure" } else { "" };
        let cookie = format!(
            "{name}={value}; Max-Age={max_age}; Path=/{secure}; HttpOnly; SameSite={same_site}"
        );
        HeaderValue::from_str(&cookie).map_err(|err| ApiError::Internal(Box::new(err)))
    }

    /// `Set-Cookie` for a new session.
    pub fn session(self, token: &Token) -> Result<HeaderValue, ApiError> {
        self.build(self.session_name(), token.expose(), SESSION_MAX_AGE, "Lax")
    }

    /// `Set-Cookie` for a new known device.
    pub fn device(self, token: &Token) -> Result<HeaderValue, ApiError> {
        self.build(self.device_name(), token.expose(), DEVICE_MAX_AGE, "Strict")
    }

    /// `Set-Cookie` that removes the session cookie: the same name, path and
    /// attributes, an empty value and `Max-Age=0`.
    pub fn clear_session(self) -> Result<HeaderValue, ApiError> {
        self.build(self.session_name(), "", 0, "Lax")
    }

    /// The tokens in the `Cookie` headers of a request. A cookie that is
    /// missing or has a wrong form is `None`.
    pub fn read(self, headers: &HeaderMap) -> RequestCookies {
        RequestCookies {
            session: self.find(headers, self.session_name()),
            device: self.find(headers, self.device_name()),
        }
    }

    /// The first cookie called `name` that holds a well-formed token.
    fn find(self, headers: &HeaderMap, name: &str) -> Option<Token> {
        headers
            .get_all(header::COOKIE)
            .iter()
            .filter_map(|value| value.to_str().ok())
            .flat_map(|value| value.split(';'))
            .filter_map(|pair| pair.trim().split_once('='))
            .filter(|(key, _)| *key == name)
            .find_map(|(_, value)| Token::parse(value))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn token() -> Token {
        Token::parse(&"A".repeat(43)).unwrap()
    }

    #[test]
    fn the_session_cookie_has_the_attributes_of_adr_0004() {
        let value = CookieConfig::default().session(&token()).unwrap();
        let text = value.to_str().unwrap();
        assert!(text.starts_with(&format!("__Host-ot_session={}; ", "A".repeat(43))));
        let attributes: Vec<&str> = text.split("; ").skip(1).collect();
        assert_eq!(
            attributes,
            [
                "Max-Age=7776000",
                "Path=/",
                "Secure",
                "HttpOnly",
                "SameSite=Lax"
            ]
        );
        assert!(!text.contains("Domain"));
    }

    #[test]
    fn the_device_cookie_is_strict_and_lasts_30_days() {
        let value = CookieConfig::default().device(&token()).unwrap();
        let text = value.to_str().unwrap();
        assert!(text.starts_with("__Host-ot_device="));
        assert!(text.contains("; Max-Age=2592000;"));
        assert!(text.ends_with("; Secure; HttpOnly; SameSite=Strict"));
    }

    #[test]
    fn local_development_drops_the_prefix_and_secure() {
        let config = CookieConfig::from_origin("http://localhost:5173");
        let session = config.session(&token()).unwrap();
        let text = session.to_str().unwrap();
        assert!(text.starts_with("ot_session="));
        assert!(!text.contains("Secure"));
        assert!(text.contains("HttpOnly") && text.contains("SameSite=Lax"));
        assert_eq!(config.device_name(), "ot_device");
        assert_eq!(
            CookieConfig::from_origin("https://app.example.test"),
            CookieConfig::default()
        );
    }

    #[test]
    fn the_cleared_cookie_has_the_same_name_path_and_attributes() {
        let value = CookieConfig::default().clear_session().unwrap();
        assert_eq!(
            value.to_str().unwrap(),
            "__Host-ot_session=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Lax"
        );
    }

    #[test]
    fn the_tokens_are_read_from_one_or_more_cookie_headers() {
        let session = "A".repeat(43);
        let device = "g".repeat(43);
        let mut headers = HeaderMap::new();
        headers.append(
            header::COOKIE,
            HeaderValue::from_str(&format!("a=b; __Host-ot_session={session}")).unwrap(),
        );
        headers.append(
            header::COOKIE,
            HeaderValue::from_str(&format!("__Host-ot_device={device}")).unwrap(),
        );
        let cookies = CookieConfig::default().read(&headers);
        assert_eq!(cookies.session.unwrap().expose(), session);
        assert_eq!(cookies.device.unwrap().expose(), device);
    }

    #[test]
    fn a_missing_wrongly_named_or_malformed_cookie_is_none() {
        let config = CookieConfig::default();
        for cookie in [
            "",
            "ot_session=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
            "__Host-ot_session=short",
            "__Host-ot_session",
            "x__Host-ot_session=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
        ] {
            let mut headers = HeaderMap::new();
            headers.insert(header::COOKIE, HeaderValue::from_str(cookie).unwrap());
            assert!(config.read(&headers).session.is_none(), "{cookie:?}");
        }
        assert!(config.read(&HeaderMap::new()).session.is_none());
    }
}
