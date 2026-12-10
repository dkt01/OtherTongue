//! `docs/configuration.md` and `.env.example` agree with `Config::from_lookup`.
//!
//! `scripts/check-config-docs.mjs` reads the source text of the whole
//! repository. This test records the names that the API really asks for, and
//! loads the example values.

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
fn every_variable_that_the_api_asks_for_is_documented() {
    let asked = RefCell::new(BTreeSet::new());
    let examples = example_values();
    let mut vars = examples.clone();

    // All the example values together: they must be valid.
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
