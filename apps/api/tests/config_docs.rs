//! `docs/configuration.md` and `.env.example` agree with `Config::from_lookup`.
//!
//! `scripts/check-config-docs.mjs` reads the source text. These tests check
//! that the example values load, and record the names that the API really asks
//! for.

use std::cell::RefCell;
use std::collections::{BTreeSet, HashMap};

use othertongue_api::config::Config;

const DOC: &str = include_str!("../../../docs/configuration.md");
const EXAMPLE: &str = include_str!("../../../.env.example");

/// The `# NAME=value` lines of `.env.example`, without quotes.
fn example_values() -> HashMap<&'static str, &'static str> {
    EXAMPLE
        .lines()
        .filter_map(|line| line.strip_prefix("# ")?.split_once('='))
        // A comment in prose can hold a "=" too.
        .filter(|(name, _)| {
            name.bytes()
                .all(|b| b.is_ascii_uppercase() || b.is_ascii_digit() || b == b'_')
        })
        .map(|(name, value)| (name, value.trim_matches('"')))
        .collect()
}

/// Load a configuration from `vars` and add each name that it asks for to `asked`.
fn load(vars: &HashMap<&str, &str>, asked: &RefCell<BTreeSet<String>>) {
    let result = Config::from_lookup(
        |name| {
            asked.borrow_mut().insert(name.to_string());
            vars.get(name).map(ToString::to_string)
        },
        |path| {
            Ok(if path.ends_with("database_url") {
                "postgres://app:pw@localhost/app".to_string()
            } else {
                "password".to_string()
            })
        },
    );
    assert!(result.is_ok(), "{result:?}");
}

#[test]
fn the_example_values_load() {
    // All the values of `.env.example` together must be valid.
    load(&example_values(), &RefCell::default());
}

#[test]
fn every_variable_that_the_api_asks_for_is_documented() {
    let asked = RefCell::new(BTreeSet::new());
    let examples = example_values();
    let mut vars = examples.clone();

    load(&vars, &asked);
    // Plain SMTP to another host reads one more variable.
    vars.insert("OT_SMTP_TLS", "none");
    vars.remove("OT_SMTP_USER");
    vars.remove("OT_SMTP_PASSWORD_FILE");
    load(&vars, &asked);

    let asked = asked.into_inner();
    assert!(asked.contains("OT_SMTP_ALLOW_PLAINTEXT"), "{asked:?}");
    for name in &asked {
        assert!(
            DOC.lines()
                .any(|line| line.starts_with(&format!("| `{name}` |"))),
            "{name} has no row in docs/configuration.md"
        );
        assert!(
            examples.contains_key(name.as_str()),
            "{name} is not in .env.example"
        );
    }
}
