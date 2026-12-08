//! Typed configuration from environment variables.
//!
//! Every setting is read here, once, at start-up. A bad value stops the
//! process with an error that names the variable.

use std::net::SocketAddr;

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

        let json_logs = match lookup("OT_LOG_FORMAT").as_deref() {
            None | Some("" | "text") => false,
            Some("json") => true,
            Some(other) => {
                return Err(ConfigError {
                    var: "OT_LOG_FORMAT",
                    reason: format!("got {other:?}, expected \"text\" or \"json\""),
                });
            }
        };

        let database_url = read_database_url(&lookup, read_file)?;

        Ok(Self {
            addr,
            json_logs,
            database_url,
        })
    }
}

/// Read the database URL from its secret file (ADR-0005 section 7). The error
/// names the variable only: not the path and not the file content.
fn read_database_url(
    lookup: impl Fn(&str) -> Option<String>,
    read_file: impl Fn(&str) -> std::io::Result<String>,
) -> Result<DatabaseUrl, ConfigError> {
    let error = |reason: String| ConfigError {
        var: "OT_DATABASE_URL_FILE",
        reason,
    };
    let path = lookup("OT_DATABASE_URL_FILE")
        .filter(|p| !p.is_empty())
        .ok_or_else(|| error("not set; it names the file with the database URL".into()))?;
    let content =
        read_file(&path).map_err(|e| error(format!("cannot read the file: {}", e.kind())))?;
    // Some Windows editors put a byte order mark at the start of a text file.
    let url = content.strip_prefix('\u{feff}').unwrap_or(&content).trim();
    if !(url.starts_with("postgres://") || url.starts_with("postgresql://")) {
        return Err(error(
            "the file must hold one postgres:// or postgresql:// URL".into(),
        ));
    }
    Ok(DatabaseUrl::new(url.to_string()))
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
        let mut all = vec![("OT_DATABASE_URL_FILE", "url-file")];
        all.extend_from_slice(vars);
        load(&all, URL)
    }

    #[test]
    fn defaults_when_unset() {
        let c = with(&[]).unwrap();
        assert_eq!(c.addr, DEFAULT_ADDR.parse().unwrap());
        assert!(!c.json_logs);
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
        let vars = [("OT_DATABASE_URL_FILE", "url-file")];
        let c = load(&vars, &format!("{URL}\r\n")).unwrap();
        assert_eq!(c.database_url.expose(), URL);
        let other = "postgresql://localhost/db";
        assert_eq!(load(&vars, other).unwrap().database_url.expose(), other);
    }

    #[test]
    fn database_url_file_can_start_with_a_byte_order_mark() {
        let vars = [("OT_DATABASE_URL_FILE", "url-file")];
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
}
