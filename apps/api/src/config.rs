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
        Self::from_lookup(|name| std::env::var(name).ok())
    }

    /// Read the configuration through `lookup`, so tests do not touch the real environment.
    pub fn from_lookup(lookup: impl Fn(&str) -> Option<String>) -> Result<Self, ConfigError> {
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

        Ok(Self { addr, json_logs })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    fn with(vars: &[(&str, &str)]) -> Result<Config, ConfigError> {
        let map: HashMap<String, String> = vars
            .iter()
            .map(|(k, v)| ((*k).to_string(), (*v).to_string()))
            .collect();
        Config::from_lookup(|k| map.get(k).cloned())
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
}
