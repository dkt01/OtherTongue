//! Typed configuration from environment variables.
//!
//! Every setting is read here, once, at start-up. A bad value stops the
//! process with an error that names the variable.

use std::net::{IpAddr, SocketAddr};
use std::path::PathBuf;

use lettre::message::Mailbox;

use crate::app_build;
use crate::auth::email::Email;

/// Default listen address for local development.
pub const DEFAULT_ADDR: &str = "127.0.0.1:8080";

/// API server configuration.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Config {
    /// Listen address (`OT_API_ADDR`).
    pub addr: SocketAddr,
    /// Emit JSON logs (`OT_LOG_FORMAT=json`).
    pub json_logs: bool,
    /// PostgreSQL connection URL, read from the file that `OT_DATABASE_URL_FILE` names.
    pub database_url: DatabaseUrl,
    /// Outgoing mail. `None` when `OT_SMTP_HOST` is not set (ADR-0004 section 3).
    pub mail: Option<MailConfig>,
    /// Oldest app build that the API accepts (`OT_MIN_APP_BUILD`). `None`
    /// accepts every build (ADR-0015 section 4).
    pub min_app_build: Option<u64>,
    /// Public origin of the app (`OT_PUBLIC_ORIGIN`), without a trailing slash.
    /// Required. It sets the cookie names and attributes, and the links in mail.
    pub public_origin: String,
    /// Address of the reverse proxy whose `X-Forwarded-For` gives the client
    /// address (`OT_TRUSTED_PROXY`).
    pub trusted_proxy: Option<IpAddr>,
    /// The public contact address (`OT_CONTACT_EMAIL`). `GET /api/v1/contact`
    /// and the review queue give it.
    pub contact_email: Option<Email>,
    /// The folder of the audio clips of the review portal (`OT_AUDIO_DIR`).
    /// `None` when it is not set: then no clip plays.
    pub audio_dir: Option<PathBuf>,
    /// The GitHub App that publishes problem reports. `None` when no
    /// `OT_GITHUB_APP_*` variable is set: then reports are off.
    pub github_app: Option<GitHubAppConfig>,
}

/// The private key of a GitHub App. It is a secret, so `Debug` hides it.
#[derive(Clone, PartialEq, Eq)]
pub struct GitHubAppKey(String);

impl GitHubAppKey {
    /// Wrap a key in PEM form.
    pub fn new(pem: String) -> Self {
        Self(pem)
    }

    /// The key. Never log it.
    pub fn expose(&self) -> &str {
        &self.0
    }
}

impl std::fmt::Debug for GitHubAppKey {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("GitHubAppKey(<redacted>)")
    }
}

/// The credential of problem reports (`docs/specs/problem-report.md` section 4).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct GitHubAppConfig {
    /// Client ID or app ID (`OT_GITHUB_APP_ID`).
    pub app_id: String,
    /// `OT_GITHUB_APP_INSTALLATION_ID`.
    pub installation_id: u64,
    /// Read from the file that `OT_GITHUB_APP_KEY_FILE` names.
    pub key: GitHubAppKey,
}

/// How the SMTP connection is secured (`OT_SMTP_TLS`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SmtpTls {
    /// Plain connection, then `STARTTLS` (default, port 587).
    Starttls,
    /// TLS from the first byte (port 465).
    Implicit,
    /// No TLS. For a local mail catcher only. Refused together with a password.
    None,
}

/// The SMTP password. It is a secret, so `Debug` hides it.
#[derive(Clone, PartialEq, Eq)]
pub struct SmtpPassword(String);

impl SmtpPassword {
    /// The password. Never log it.
    pub fn expose(&self) -> &str {
        &self.0
    }
}

impl std::fmt::Debug for SmtpPassword {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("SmtpPassword(<redacted>)")
    }
}

/// SMTP user name and password.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SmtpCredentials {
    /// `OT_SMTP_USER`.
    pub user: String,
    /// Read from the file that `OT_SMTP_PASSWORD_FILE` names.
    pub password: SmtpPassword,
}

/// Settings for outgoing mail (ADR-0004 section 3).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MailConfig {
    /// SMTP host (`OT_SMTP_HOST`).
    pub host: String,
    /// SMTP port (`OT_SMTP_PORT`).
    pub port: u16,
    /// TLS mode (`OT_SMTP_TLS`).
    pub tls: SmtpTls,
    /// Credentials, when the server needs them.
    pub credentials: Option<SmtpCredentials>,
    /// Sender (`OT_MAIL_FROM`).
    pub from: Mailbox,
    /// `Reply-To` header (`OT_MAIL_REPLY_TO`), when set.
    pub reply_to: Option<Mailbox>,
    /// Public origin for links in mail (`OT_PUBLIC_ORIGIN`), without a trailing slash.
    pub public_origin: String,
}

/// A PostgreSQL connection URL. It holds a password, so `Debug` hides it.
#[derive(Clone, PartialEq, Eq)]
pub struct DatabaseUrl(String);

impl DatabaseUrl {
    /// Wrap a connection URL.
    pub fn new(url: String) -> Self {
        Self(url)
    }

    /// The URL with its password. Never log it.
    pub fn expose(&self) -> &str {
        &self.0
    }
}

impl std::fmt::Debug for DatabaseUrl {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("DatabaseUrl(<redacted>)")
    }
}

/// A configuration value is missing or invalid.
#[derive(Debug, PartialEq, Eq)]
pub struct ConfigError {
    /// Name of the environment variable.
    pub var: &'static str,
    /// What is wrong with it.
    pub reason: String,
}

impl std::fmt::Display for ConfigError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "invalid {}: {}", self.var, self.reason)
    }
}

impl std::error::Error for ConfigError {}

impl Config {
    /// Read the configuration from the process environment.
    pub fn from_env() -> Result<Self, ConfigError> {
        Self::from_lookup(
            |name| std::env::var(name).ok(),
            |path| std::fs::read_to_string(path),
        )
    }

    /// Read the configuration through `lookup` and `read_file`, so tests do not
    /// touch the real environment or disk.
    pub fn from_lookup(
        lookup: impl Fn(&str) -> Option<String>,
        read_file: impl Fn(&str) -> std::io::Result<String>,
    ) -> Result<Self, ConfigError> {
        let raw_addr = lookup("OT_API_ADDR").unwrap_or_else(|| DEFAULT_ADDR.to_string());
        let addr = raw_addr.parse().map_err(|e| ConfigError {
            var: "OT_API_ADDR",
            reason: format!("{e} (got {raw_addr:?}, expected host:port such as {DEFAULT_ADDR})"),
        })?;

        let json_logs = read_json_logs(&lookup)?;
        let database_url = read_database_url(&lookup, &read_file)?;
        let public_origin = read_public_origin(&lookup)?;
        let mail = read_mail(&lookup, &read_file, &public_origin)?;
        let min_app_build = read_min_app_build(&lookup)?;
        let trusted_proxy = read_trusted_proxy(&lookup)?;
        let contact_email = read_contact_email(&lookup)?;
        let audio_dir = read_audio_dir(&lookup);
        let github_app = read_github_app(&lookup, &read_file)?;

        Ok(Self {
            addr,
            json_logs,
            database_url,
            mail,
            min_app_build,
            public_origin,
            trusted_proxy,
            contact_email,
            audio_dir,
            github_app,
        })
    }

    /// True when the app is behind a proxy, as `https` shows, but the API
    /// does not know it. Then every user has the address of the proxy, and
    /// all of them share the rate limits (`docs/specs/auth.md` section 6.1,
    /// rule 1).
    pub fn lacks_trusted_proxy(&self) -> bool {
        self.trusted_proxy.is_none() && self.public_origin.starts_with("https://")
    }
}

/// The settings of an admin command. It reads no setting of the server only, so
/// a mistake in one does not stop the command.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CommandConfig {
    /// Emit JSON logs (`OT_LOG_FORMAT=json`).
    pub json_logs: bool,
    /// PostgreSQL connection URL, read from the file that `OT_DATABASE_URL_FILE` names.
    pub database_url: DatabaseUrl,
}

impl CommandConfig {
    /// Read the configuration from the process environment.
    pub fn from_env() -> Result<Self, ConfigError> {
        Self::from_lookup(
            |name| std::env::var(name).ok(),
            |path| std::fs::read_to_string(path),
        )
    }

    /// As [`Config::from_lookup`].
    pub fn from_lookup(
        lookup: impl Fn(&str) -> Option<String>,
        read_file: impl Fn(&str) -> std::io::Result<String>,
    ) -> Result<Self, ConfigError> {
        Ok(Self {
            json_logs: read_json_logs(&lookup)?,
            database_url: read_database_url(&lookup, &read_file)?,
        })
    }
}

/// Read `OT_CONTACT_EMAIL` from the process environment. `reviewer
/// grant` reads it and the other commands do not.
pub fn contact_email_from_env() -> Result<Option<Email>, ConfigError> {
    read_contact_email(&|name| std::env::var(name).ok())
}

/// Read `OT_AUDIO_DIR` from the process environment. `review load` reads it
/// for an audio set, and the other commands do not.
pub fn audio_dir_from_env() -> Option<PathBuf> {
    read_audio_dir(&|name| std::env::var(name).ok())
}

/// Read `OT_AUDIO_DIR`. A blank value counts as not set.
fn read_audio_dir(lookup: &impl Fn(&str) -> Option<String>) -> Option<PathBuf> {
    lookup("OT_AUDIO_DIR")
        .filter(|v| !v.trim().is_empty())
        .map(PathBuf::from)
}

/// Read `OT_CONTACT_EMAIL`: the address rules of the sign-in spec,
/// section 3.3. A blank value counts as not set. The error does not quote the
/// value.
fn read_contact_email(
    lookup: &impl Fn(&str) -> Option<String>,
) -> Result<Option<Email>, ConfigError> {
    lookup("OT_CONTACT_EMAIL")
        .filter(|v| !v.trim().is_empty())
        .map(|raw| Email::parse(&raw))
        .transpose()
        .map_err(|_| ConfigError {
            var: "OT_CONTACT_EMAIL",
            reason: "expected an ASCII address such as reviews@example.net".into(),
        })
}

/// Read `OT_LOG_FORMAT`.
fn read_json_logs(lookup: &impl Fn(&str) -> Option<String>) -> Result<bool, ConfigError> {
    match lookup("OT_LOG_FORMAT").as_deref() {
        None | Some("" | "text") => Ok(false),
        Some("json") => Ok(true),
        Some(other) => Err(ConfigError {
            var: "OT_LOG_FORMAT",
            reason: format!("got {other:?}, expected \"text\" or \"json\""),
        }),
    }
}

/// Read `OT_MIN_APP_BUILD`. An empty value is not valid: a wrong value must
/// never turn the minimum off without an error.
fn read_min_app_build(
    lookup: &impl Fn(&str) -> Option<String>,
) -> Result<Option<u64>, ConfigError> {
    let Some(raw) = lookup("OT_MIN_APP_BUILD") else {
        return Ok(None);
    };
    app_build::parse(raw.as_bytes())
        .map(Some)
        .ok_or_else(|| ConfigError {
            var: "OT_MIN_APP_BUILD",
            reason: format!(
                "got {raw:?}, expected a build number: 1 to 15 digits, no leading zero, no sign"
            ),
        })
}

/// Read `OT_TRUSTED_PROXY`: one IP address. A blank value counts as not set.
fn read_trusted_proxy(
    lookup: &impl Fn(&str) -> Option<String>,
) -> Result<Option<IpAddr>, ConfigError> {
    let Some(raw) = lookup("OT_TRUSTED_PROXY").filter(|v| !v.trim().is_empty()) else {
        return Ok(None);
    };
    raw.trim().parse().map(Some).map_err(|_| ConfigError {
        var: "OT_TRUSTED_PROXY",
        reason: format!("got {raw:?}, expected one IP address, without a port or a prefix length"),
    })
}

/// Read the database URL from its secret file (ADR-0005 section 7). The error
/// names the variable only: not the path and not the file content.
fn read_database_url(
    lookup: &impl Fn(&str) -> Option<String>,
    read_file: &impl Fn(&str) -> std::io::Result<String>,
) -> Result<DatabaseUrl, ConfigError> {
    let error = |reason: String| ConfigError {
        var: "OT_DATABASE_URL_FILE",
        reason,
    };
    let path = lookup("OT_DATABASE_URL_FILE")
        .filter(|p| !p.is_empty())
        .ok_or_else(|| error("not set; it names the file with the database URL".into()))?;
    let content = read_secret_file("OT_DATABASE_URL_FILE", &path, read_file)?;
    let url = content.trim();
    if !(url.starts_with("postgres://") || url.starts_with("postgresql://")) {
        return Err(error(
            "the file must hold one postgres:// or postgresql:// URL".into(),
        ));
    }
    Ok(DatabaseUrl::new(url.to_string()))
}

/// Read the GitHub App settings. A blank value counts as not set. With none
/// of the three, problem reports are off. A part of them stops the start.
fn read_github_app(
    lookup: &impl Fn(&str) -> Option<String>,
    read_file: &impl Fn(&str) -> std::io::Result<String>,
) -> Result<Option<GitHubAppConfig>, ConfigError> {
    let get = |name: &str| {
        lookup(name)
            .map(|v| v.trim().to_owned())
            .filter(|v| !v.is_empty())
    };
    let app_id = get("OT_GITHUB_APP_ID");
    let installation_id = get("OT_GITHUB_APP_INSTALLATION_ID");
    let path = get("OT_GITHUB_APP_KEY_FILE");
    if app_id.is_none() && installation_id.is_none() && path.is_none() {
        return Ok(None);
    }
    let missing = |var| ConfigError {
        var,
        reason: "not set; the GitHub App needs its ID, installation ID and key file".into(),
    };
    let app_id = app_id.ok_or_else(|| missing("OT_GITHUB_APP_ID"))?;
    let installation_id =
        installation_id.ok_or_else(|| missing("OT_GITHUB_APP_INSTALLATION_ID"))?;
    let path = path.ok_or_else(|| missing("OT_GITHUB_APP_KEY_FILE"))?;
    let installation_id = installation_id.parse().map_err(|_| ConfigError {
        var: "OT_GITHUB_APP_INSTALLATION_ID",
        reason: "expected a number".into(),
    })?;
    let key = read_secret_file("OT_GITHUB_APP_KEY_FILE", &path, read_file)?;
    if key.is_empty() {
        return Err(ConfigError {
            var: "OT_GITHUB_APP_KEY_FILE",
            reason: "the file is empty".into(),
        });
    }
    Ok(Some(GitHubAppConfig {
        app_id,
        installation_id,
        key: GitHubAppKey(key),
    }))
}

/// Read the secret in the file that `var` names. The error names the variable
/// only: not the path and not the file content.
fn read_secret_file(
    var: &'static str,
    path: &str,
    read_file: &impl Fn(&str) -> std::io::Result<String>,
) -> Result<String, ConfigError> {
    let content = read_file(path).map_err(|e| ConfigError {
        var,
        reason: format!("cannot read the file: {}", e.kind()),
    })?;
    let value = content.strip_prefix('\u{feff}').unwrap_or(&content);
    Ok(value.trim_end_matches(['\r', '\n']).to_string())
}

/// Read `OT_PUBLIC_ORIGIN`. It is required for every start
/// (`docs/specs/auth.md` section 7.1).
fn read_public_origin(lookup: &impl Fn(&str) -> Option<String>) -> Result<String, ConfigError> {
    match lookup("OT_PUBLIC_ORIGIN").filter(|v| !v.trim().is_empty()) {
        Some(raw) => parse_public_origin(&raw),
        None => Err(ConfigError {
            var: "OT_PUBLIC_ORIGIN",
            reason: "not set; the cookies and the links in mail need the public origin of the app"
                .into(),
        }),
    }
}

/// Check `OT_PUBLIC_ORIGIN` and return it without a trailing slash. It must be
/// an origin: scheme and host (and port) only. Plain `http` is for loopback.
fn parse_public_origin(raw: &str) -> Result<String, ConfigError> {
    let error = |reason: &str| ConfigError {
        var: "OT_PUBLIC_ORIGIN",
        reason: reason.into(),
    };
    let url = url::Url::parse(raw.trim())
        .map_err(|_| error("expected an origin such as https://app.othertongue.net"))?;
    if !matches!(url.scheme(), "http" | "https") {
        return Err(error("the scheme must be https"));
    }
    if url.host_str().is_none_or(str::is_empty) {
        return Err(error("the origin needs a host name"));
    }
    if !url.username().is_empty() || url.password().is_some() {
        return Err(error("the origin must not hold a user name or password"));
    }
    if !matches!(url.path(), "" | "/") || url.query().is_some() || url.fragment().is_some() {
        return Err(error(
            "the origin must have no path, query or fragment: https://app.othertongue.net",
        ));
    }
    let loopback = match url.host() {
        Some(url::Host::Domain(d)) => d.eq_ignore_ascii_case("localhost"),
        Some(url::Host::Ipv4(ip)) => ip.is_loopback(),
        Some(url::Host::Ipv6(ip)) => ip.is_loopback(),
        None => false,
    };
    if url.scheme() == "http" && !loopback {
        return Err(error(
            "the scheme must be https (http is for localhost only)",
        ));
    }
    Ok(url.origin().ascii_serialization())
}

/// True when `host` is `localhost` or a loopback IP address.
fn is_loopback_host(host: &str) -> bool {
    let bare = host.trim_start_matches('[').trim_end_matches(']');
    bare.eq_ignore_ascii_case("localhost")
        || bare
            .parse::<std::net::IpAddr>()
            .is_ok_and(|ip| ip.is_loopback())
}

/// Read the mail settings. No `OT_SMTP_HOST` means mail is off.
fn read_mail(
    lookup: &impl Fn(&str) -> Option<String>,
    read_file: &impl Fn(&str) -> std::io::Result<String>,
    public_origin: &str,
) -> Result<Option<MailConfig>, ConfigError> {
    let get = |name: &str| lookup(name).filter(|v| !v.trim().is_empty());
    let Some(host) = get("OT_SMTP_HOST") else {
        return Ok(None);
    };
    let host = host.trim().to_string();

    let tls = match get("OT_SMTP_TLS").as_deref() {
        None | Some("starttls") => SmtpTls::Starttls,
        Some("tls") => SmtpTls::Implicit,
        Some("none") => SmtpTls::None,
        Some(other) => {
            return Err(ConfigError {
                var: "OT_SMTP_TLS",
                reason: format!("got {other:?}, expected \"starttls\", \"tls\" or \"none\""),
            });
        }
    };
    let default_port = match tls {
        SmtpTls::Starttls => 587,
        SmtpTls::Implicit => 465,
        SmtpTls::None => 25,
    };
    let port = match get("OT_SMTP_PORT") {
        None => default_port,
        Some(raw) => raw.trim().parse().map_err(|_| ConfigError {
            var: "OT_SMTP_PORT",
            reason: format!("got {raw:?}, expected a port number"),
        })?,
    };

    let credentials = match (get("OT_SMTP_USER"), get("OT_SMTP_PASSWORD_FILE")) {
        (None, None) => None,
        (Some(user), Some(path)) => {
            let password = read_secret_file("OT_SMTP_PASSWORD_FILE", &path, read_file)?;
            if password.is_empty() {
                return Err(ConfigError {
                    var: "OT_SMTP_PASSWORD_FILE",
                    reason: "the file is empty".into(),
                });
            }
            Some(SmtpCredentials {
                user: user.trim().to_string(),
                password: SmtpPassword(password),
            })
        }
        (Some(_), None) => {
            return Err(ConfigError {
                var: "OT_SMTP_PASSWORD_FILE",
                reason: "not set; OT_SMTP_USER needs a password file".into(),
            });
        }
        (None, Some(_)) => {
            return Err(ConfigError {
                var: "OT_SMTP_USER",
                reason: "not set; OT_SMTP_PASSWORD_FILE needs a user name".into(),
            });
        }
    };
    if credentials.is_some() && tls == SmtpTls::None {
        return Err(ConfigError {
            var: "OT_SMTP_TLS",
            reason: "\"none\" would send the password without encryption".into(),
        });
    }

    if tls == SmtpTls::None && !is_loopback_host(&host) {
        if get("OT_SMTP_ALLOW_PLAINTEXT").as_deref() == Some("true") {
            tracing::warn!(
                "OT_SMTP_TLS=none to a host that is not loopback: mail travels unencrypted"
            );
        } else {
            return Err(ConfigError {
                var: "OT_SMTP_TLS",
                reason: "\"none\" is for localhost only; set OT_SMTP_ALLOW_PLAINTEXT=true to use it on a private network".into(),
            });
        }
    }

    let mailbox = |var: &'static str, raw: &str| {
        raw.trim().parse::<Mailbox>().map_err(|_| ConfigError {
            var,
            reason: "not a valid address, expected user@host or Name <user@host>".into(),
        })
    };
    let from = match get("OT_MAIL_FROM") {
        Some(raw) => mailbox("OT_MAIL_FROM", &raw)?,
        None => {
            return Err(ConfigError {
                var: "OT_MAIL_FROM",
                reason: "not set; it is the sender address of every mail".into(),
            });
        }
    };
    let reply_to = get("OT_MAIL_REPLY_TO")
        .map(|raw| mailbox("OT_MAIL_REPLY_TO", &raw))
        .transpose()?;

    Ok(Some(MailConfig {
        host,
        port,
        tls,
        credentials,
        from,
        reply_to,
        public_origin: public_origin.to_owned(),
    }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    const URL: &str = "postgres://app:s3cretpw@localhost/othertongue";

    /// Configuration from `vars` only. The one file that exists is `url-file`.
    fn load(vars: &[(&str, &str)], file: &str) -> Result<Config, ConfigError> {
        let map: HashMap<String, String> = vars
            .iter()
            .map(|(k, v)| ((*k).to_string(), (*v).to_string()))
            .collect();
        Config::from_lookup(
            |k| map.get(k).cloned(),
            |path| match path {
                "url-file" => Ok(file.to_string()),
                _ => Err(std::io::Error::from(std::io::ErrorKind::NotFound)),
            },
        )
    }

    /// `vars` plus a valid database URL file.
    fn with(vars: &[(&str, &str)]) -> Result<Config, ConfigError> {
        let mut all = vec![
            ("OT_DATABASE_URL_FILE", "url-file"),
            ("OT_PUBLIC_ORIGIN", "https://app.example.test"),
        ];
        all.extend_from_slice(vars);
        load(&all, URL)
    }

    #[test]
    fn defaults_when_unset() {
        let c = with(&[]).unwrap();
        assert_eq!(c.addr, DEFAULT_ADDR.parse().unwrap());
        assert!(!c.json_logs);
        assert_eq!(c.min_app_build, None);
    }

    #[test]
    fn reads_the_github_app_or_nothing() {
        assert_eq!(with(&[]).unwrap().github_app, None);
        let blank = with(&[("OT_GITHUB_APP_ID", " "), ("OT_GITHUB_APP_KEY_FILE", "")]);
        assert_eq!(blank.unwrap().github_app, None);
        let all = [
            ("OT_GITHUB_APP_ID", "Iv23liEXAMPLE"),
            ("OT_GITHUB_APP_INSTALLATION_ID", "12345"),
            // `load` knows one file only.
            ("OT_GITHUB_APP_KEY_FILE", "url-file"),
        ];
        let app = with(&all).unwrap().github_app.unwrap();
        assert_eq!(app.app_id, "Iv23liEXAMPLE");
        assert_eq!(app.installation_id, 12345);
        assert_eq!(app.key.expose(), URL);
        assert!(!format!("{app:?}").contains("s3cretpw"));
        // Each part alone, and each pair, names a missing variable.
        for skip in 0..all.len() {
            let mut pair = all.to_vec();
            let (var, _) = pair.remove(skip);
            assert_eq!(with(&pair).unwrap_err().var, var);
            assert!(with(&all[skip..=skip]).is_err());
        }
    }

    #[test]
    fn a_bad_github_app_setting_names_the_variable_only() {
        let base = |id: &'static str, path: &'static str| {
            with(&[
                ("OT_GITHUB_APP_ID", "1"),
                ("OT_GITHUB_APP_INSTALLATION_ID", id),
                ("OT_GITHUB_APP_KEY_FILE", path),
            ])
        };
        let err = base("abc", "url-file").unwrap_err();
        assert_eq!(err.var, "OT_GITHUB_APP_INSTALLATION_ID");
        let err = base("1", "/secret/place").unwrap_err();
        assert_eq!(err.var, "OT_GITHUB_APP_KEY_FILE");
        assert!(!err.to_string().contains("/secret/place"));
    }

    #[test]
    fn reads_the_contact_address() {
        assert_eq!(with(&[]).unwrap().contact_email, None);
        for blank in ["", "  "] {
            let c = with(&[("OT_CONTACT_EMAIL", blank)]).unwrap();
            assert_eq!(c.contact_email, None, "{blank:?}");
        }
        let c = with(&[("OT_CONTACT_EMAIL", " Reviews@Example.net ")]).unwrap();
        assert_eq!(c.contact_email.unwrap().as_str(), "reviews@example.net");
    }

    /// The setting had a name for reviewers only. It has no alias.
    #[test]
    fn does_not_read_the_earlier_contact_name() {
        let asked = std::cell::RefCell::new(Vec::new());
        Config::from_lookup(
            |name| {
                asked.borrow_mut().push(name.to_owned());
                match name {
                    "OT_DATABASE_URL_FILE" => Some("url-file".to_owned()),
                    "OT_PUBLIC_ORIGIN" => Some("https://app.example.test".to_owned()),
                    _ => None,
                }
            },
            |_| Ok(URL.to_owned()),
        )
        .unwrap();
        let contact: Vec<String> = asked
            .into_inner()
            .into_iter()
            .filter(|name| name.contains("CONTACT"))
            .collect();
        assert_eq!(contact, ["OT_CONTACT_EMAIL"]);
    }

    #[test]
    fn a_bad_contact_address_names_the_variable_only() {
        let long = format!("{}@example.net", "a".repeat(250));
        for bad in ["nobody", "a@b@example.net", "r\u{e9}@example.net", &long] {
            let err = with(&[("OT_CONTACT_EMAIL", bad)]).unwrap_err();
            assert_eq!(err.var, "OT_CONTACT_EMAIL", "{bad:?}");
            assert!(!err.to_string().contains(bad), "{err}");
        }
    }

    #[test]
    fn reads_the_trusted_proxy() {
        assert_eq!(with(&[]).unwrap().trusted_proxy, None);
        for blank in ["", "  "] {
            let c = with(&[("OT_TRUSTED_PROXY", blank)]).unwrap();
            assert_eq!(c.trusted_proxy, None, "{blank:?}");
        }
        for (value, address) in [
            ("172.30.80.2", "172.30.80.2"),
            (" 172.30.80.2 ", "172.30.80.2"),
            ("fd00::2", "fd00::2"),
        ] {
            let c = with(&[("OT_TRUSTED_PROXY", value)]).unwrap();
            assert_eq!(c.trusted_proxy, Some(address.parse().unwrap()));
        }
    }

    #[test]
    fn a_bad_trusted_proxy_names_the_variable() {
        for bad in [
            "caddy",
            "172.30.80.0/24",
            "172.30.80.2:80",
            "172.30.80.2,172.30.80.3",
        ] {
            let err = with(&[("OT_TRUSTED_PROXY", bad)]).unwrap_err();
            assert_eq!(err.var, "OT_TRUSTED_PROXY", "{bad:?}");
        }
    }

    /// `docs/specs/auth.md` section 6.1, rule 1: the server warns about this.
    #[test]
    fn https_without_a_trusted_proxy_is_reported() {
        assert!(with(&[]).unwrap().lacks_trusted_proxy());
        let proxy = with(&[("OT_TRUSTED_PROXY", "172.30.80.2")]).unwrap();
        assert!(!proxy.lacks_trusted_proxy());
        let local = with(&[("OT_PUBLIC_ORIGIN", "http://localhost:5173")]);
        assert!(!local.unwrap().lacks_trusted_proxy());
    }

    #[test]
    fn reads_the_minimum_app_build() {
        let c = with(&[("OT_MIN_APP_BUILD", "420")]).unwrap();
        assert_eq!(c.min_app_build, Some(420));
    }

    #[test]
    fn a_bad_minimum_app_build_names_the_variable() {
        for bad in [
            "",
            " ",
            "0",
            "007",
            "+1",
            "-1",
            "1.5",
            "420\n",
            "v420",
            "1000000000000000",
        ] {
            let err = with(&[("OT_MIN_APP_BUILD", bad)]).unwrap_err();
            assert_eq!(err.var, "OT_MIN_APP_BUILD", "{bad:?}");
        }
    }

    #[test]
    fn reads_values() {
        let c = with(&[("OT_API_ADDR", "0.0.0.0:9000"), ("OT_LOG_FORMAT", "json")]).unwrap();
        assert_eq!(c.addr, "0.0.0.0:9000".parse().unwrap());
        assert!(c.json_logs);
    }

    #[test]
    fn bad_address_names_the_variable() {
        let err = with(&[("OT_API_ADDR", "localhost")]).unwrap_err();
        assert_eq!(err.var, "OT_API_ADDR");
        assert!(err.to_string().contains("localhost"));
    }

    #[test]
    fn bad_log_format_is_rejected() {
        let err = with(&[("OT_LOG_FORMAT", "yaml")]).unwrap_err();
        assert_eq!(err.var, "OT_LOG_FORMAT");
    }

    #[test]
    fn database_url_comes_from_the_file_without_the_newline() {
        let vars = [
            ("OT_DATABASE_URL_FILE", "url-file"),
            ("OT_PUBLIC_ORIGIN", "https://app.example.test"),
        ];
        let c = load(&vars, &format!("{URL}\r\n")).unwrap();
        assert_eq!(c.database_url.expose(), URL);
        let other = "postgresql://localhost/db";
        assert_eq!(load(&vars, other).unwrap().database_url.expose(), other);
    }

    #[test]
    fn database_url_file_can_start_with_a_byte_order_mark() {
        let vars = [
            ("OT_DATABASE_URL_FILE", "url-file"),
            ("OT_PUBLIC_ORIGIN", "https://app.example.test"),
        ];
        let c = load(&vars, &format!("\u{feff}{URL}\n")).unwrap();
        assert_eq!(c.database_url.expose(), URL);
    }

    #[test]
    fn database_url_file_is_required() {
        for vars in [&[][..], &[("OT_DATABASE_URL_FILE", "")][..]] {
            let err = load(vars, URL).unwrap_err();
            assert_eq!(err.var, "OT_DATABASE_URL_FILE");
        }
    }

    #[test]
    fn unreadable_database_url_file_does_not_show_the_path() {
        let err = load(&[("OT_DATABASE_URL_FILE", "/secret/place")], URL).unwrap_err();
        assert_eq!(err.var, "OT_DATABASE_URL_FILE");
        assert!(!err.to_string().contains("/secret/place"));
    }

    #[test]
    fn a_file_without_a_postgres_url_is_refused_and_not_shown() {
        for content in ["", "  \n", "mysql://app:s3cretpw@localhost/db", "s3cretpw"] {
            let err = load(&[("OT_DATABASE_URL_FILE", "url-file")], content).unwrap_err();
            assert_eq!(err.var, "OT_DATABASE_URL_FILE");
            assert!(!err.to_string().contains("s3cretpw"));
        }
    }

    #[test]
    fn debug_output_hides_the_database_url() {
        let debug = format!("{:?}", with(&[]).unwrap());
        assert!(debug.contains("redacted"));
        assert!(!debug.contains("s3cretpw"));
    }

    /// Mail settings from `vars`. The one extra file is `pw-file`.
    fn mail(vars: &[(&str, &str)], password: &str) -> Result<Option<MailConfig>, ConfigError> {
        let map: HashMap<String, String> = vars
            .iter()
            .map(|(k, v)| ((*k).to_string(), (*v).to_string()))
            .collect();
        let lookup = |k: &str| map.get(k).cloned();
        // The server reads the origin first and passes it on. A test without
        // an origin gets a valid one.
        let origin = if map.contains_key("OT_PUBLIC_ORIGIN") {
            read_public_origin(&lookup)?
        } else {
            "https://app.example.test".to_string()
        };
        read_mail(
            &lookup,
            &|path| match path {
                "pw-file" => Ok(password.to_string()),
                _ => Err(std::io::Error::from(std::io::ErrorKind::NotFound)),
            },
            &origin,
        )
    }

    const MAIL_BASE: [(&str, &str); 3] = [
        ("OT_SMTP_HOST", "smtp.example.test"),
        ("OT_MAIL_FROM", "Other Tongue <noreply@mail.example.test>"),
        ("OT_PUBLIC_ORIGIN", "https://app.example.test/"),
    ];

    fn mail_with(
        extra: &[(&str, &str)],
        password: &str,
    ) -> Result<Option<MailConfig>, ConfigError> {
        let mut vars = MAIL_BASE.to_vec();
        vars.extend_from_slice(extra);
        mail(&vars, password)
    }

    #[test]
    fn mail_is_off_without_a_host() {
        assert_eq!(with(&[]).unwrap().mail, None);
        assert_eq!(mail(&[("OT_SMTP_HOST", " ")], "").unwrap(), None);
    }

    #[test]
    fn mail_defaults() {
        let m = mail_with(&[], "").unwrap().unwrap();
        assert_eq!(m.host, "smtp.example.test");
        assert_eq!(m.port, 587);
        assert_eq!(m.tls, SmtpTls::Starttls);
        assert_eq!(m.credentials, None);
        assert_eq!(m.reply_to, None);
        assert_eq!(m.public_origin, "https://app.example.test");
    }

    #[test]
    fn mail_reads_all_values() {
        let extra = [
            ("OT_SMTP_TLS", "tls"),
            ("OT_SMTP_USER", "apikey"),
            ("OT_SMTP_PASSWORD_FILE", "pw-file"),
            ("OT_MAIL_REPLY_TO", "help@example.test"),
        ];
        let m = mail_with(&extra, "p4ssw0rd-secret\r\n").unwrap().unwrap();
        assert_eq!(m.port, 465);
        assert_eq!(m.tls, SmtpTls::Implicit);
        let credentials = m.credentials.as_ref().unwrap();
        assert_eq!(credentials.user, "apikey");
        assert_eq!(credentials.password.expose(), "p4ssw0rd-secret");
        assert_eq!(m.reply_to.unwrap().email.to_string(), "help@example.test");
        assert_eq!(m.from.name.as_deref(), Some("Other Tongue"));
    }

    #[test]
    fn mail_errors_name_the_variable() {
        let cases: [(&[(&str, &str)], &str); 8] = [
            (&[("OT_SMTP_TLS", "ssl")], "OT_SMTP_TLS"),
            (&[("OT_SMTP_PORT", "mail")], "OT_SMTP_PORT"),
            (&[("OT_SMTP_PORT", "70000")], "OT_SMTP_PORT"),
            (&[("OT_MAIL_FROM", "nobody")], "OT_MAIL_FROM"),
            (&[("OT_MAIL_REPLY_TO", "nobody")], "OT_MAIL_REPLY_TO"),
            (
                &[("OT_PUBLIC_ORIGIN", "app.example.test")],
                "OT_PUBLIC_ORIGIN",
            ),
            (&[("OT_SMTP_USER", "apikey")], "OT_SMTP_PASSWORD_FILE"),
            (&[("OT_SMTP_PASSWORD_FILE", "pw-file")], "OT_SMTP_USER"),
        ];
        for (extra, var) in cases {
            let err = mail_with(extra, "pw").unwrap_err();
            assert_eq!(err.var, var, "{extra:?}");
        }
        let mut vars = MAIL_BASE.to_vec();
        vars.retain(|(k, _)| *k != "OT_MAIL_FROM");
        assert_eq!(mail(&vars, "").unwrap_err().var, "OT_MAIL_FROM");
    }

    #[test]
    fn the_public_origin_is_required_also_without_mail() {
        let vars = [("OT_DATABASE_URL_FILE", "url-file")];
        let err = load(&vars, URL).unwrap_err();
        assert_eq!(err.var, "OT_PUBLIC_ORIGIN");
        assert!(err.to_string().contains("not set"), "{err}");
        // A blank value counts as not set.
        let vars = [
            ("OT_DATABASE_URL_FILE", "url-file"),
            ("OT_PUBLIC_ORIGIN", " "),
        ];
        assert_eq!(load(&vars, URL).unwrap_err().var, "OT_PUBLIC_ORIGIN");
        let c = with(&[("OT_PUBLIC_ORIGIN", "http://localhost:5173/")]).unwrap();
        assert_eq!(c.public_origin, "http://localhost:5173");
    }

    #[test]
    fn password_file_problems_do_not_show_the_path_or_content() {
        let extra = [
            ("OT_SMTP_USER", "u"),
            ("OT_SMTP_PASSWORD_FILE", "/secret/place"),
        ];
        let err = mail_with(&extra, "pw").unwrap_err();
        assert_eq!(err.var, "OT_SMTP_PASSWORD_FILE");
        assert!(!err.to_string().contains("/secret/place"));
        let extra = [("OT_SMTP_USER", "u"), ("OT_SMTP_PASSWORD_FILE", "pw-file")];
        assert_eq!(
            mail_with(&extra, "\n").unwrap_err().var,
            "OT_SMTP_PASSWORD_FILE"
        );
    }

    #[test]
    fn a_password_is_refused_without_tls() {
        let extra = [
            ("OT_SMTP_HOST", "localhost"),
            ("OT_SMTP_TLS", "none"),
            ("OT_SMTP_USER", "u"),
            ("OT_SMTP_PASSWORD_FILE", "pw-file"),
        ];
        assert_eq!(mail_with(&extra, "pw").unwrap_err().var, "OT_SMTP_TLS");
        let extra = [("OT_SMTP_HOST", "localhost"), ("OT_SMTP_TLS", "none")];
        let m = mail_with(&extra, "").unwrap().unwrap();
        assert_eq!(m.port, 25);
    }

    #[test]
    fn plain_smtp_needs_a_loopback_host_or_an_explicit_setting() {
        let base = |host| {
            let mut vars = MAIL_BASE.to_vec();
            vars.retain(|(k, _)| *k != "OT_SMTP_HOST");
            vars.push(("OT_SMTP_HOST", host));
            vars.push(("OT_SMTP_TLS", "none"));
            vars
        };
        for host in ["localhost", "127.0.0.1", "[::1]", "::1"] {
            assert!(mail(&base(host), "").is_ok(), "{host}");
        }
        let err = mail(&base("mailpit"), "").unwrap_err();
        assert_eq!(err.var, "OT_SMTP_TLS");
        let mut vars = base("mailpit");
        vars.push(("OT_SMTP_ALLOW_PLAINTEXT", "true"));
        assert!(mail(&vars, "").is_ok());
        let mut vars = base("mailpit");
        vars.push(("OT_SMTP_ALLOW_PLAINTEXT", "yes"));
        assert!(mail(&vars, "").is_err());
    }

    #[test]
    fn public_origin_must_be_an_origin() {
        for good in [
            "https://app.example.test",
            "https://app.example.test/",
            "https://app.example.test:8443",
            "http://localhost:5173",
            "http://127.0.0.1:8080",
            "http://[::1]:8080",
        ] {
            assert!(parse_public_origin(good).is_ok(), "{good}");
        }
        assert_eq!(
            parse_public_origin("https://app.example.test/").unwrap(),
            "https://app.example.test"
        );
        for bad in [
            "app.example.test",
            "http://app.example.test",
            "https://",
            "https://app.example.test/app",
            "https://app.example.test/?a=1",
            "https://app.example.test#frag",
            "https://user@app.example.test",
            "https://user:pw@app.example.test",
            "ftp://app.example.test",
            "https://app.example.test https://evil.test",
            "",
        ] {
            let err = parse_public_origin(bad).unwrap_err();
            assert_eq!(err.var, "OT_PUBLIC_ORIGIN", "{bad}");
        }
    }

    #[test]
    fn an_admin_command_reads_only_the_database_and_log_settings() {
        let asked = std::cell::RefCell::new(Vec::new());
        let config = CommandConfig::from_lookup(
            |name| {
                asked.borrow_mut().push(name.to_string());
                (name == "OT_DATABASE_URL_FILE").then(|| "url-file".to_string())
            },
            |_| Ok(URL.to_string()),
        )
        .unwrap();
        assert_eq!(config.database_url.expose(), URL);
        assert!(!config.json_logs);
        assert_eq!(
            asked.into_inner(),
            ["OT_LOG_FORMAT", "OT_DATABASE_URL_FILE"]
        );
    }

    #[test]
    fn an_admin_command_needs_the_database_url_file() {
        let error = CommandConfig::from_lookup(|_| None, |_| Ok(String::new())).unwrap_err();
        assert_eq!(error.var, "OT_DATABASE_URL_FILE");
    }

    #[test]
    fn debug_output_hides_the_smtp_password() {
        let extra = [("OT_SMTP_USER", "u"), ("OT_SMTP_PASSWORD_FILE", "pw-file")];
        let m = mail_with(&extra, "hunter2-secret").unwrap();
        let debug = format!("{m:?}");
        assert!(debug.contains("redacted"));
        assert!(!debug.contains("hunter2-secret"));
    }
}
