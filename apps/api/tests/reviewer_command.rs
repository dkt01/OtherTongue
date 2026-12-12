//! `othertongue-api reviewer grant` and `reviewer revoke`, run as the operator
//! runs them (`docs/specs/review-portal.md` section 9.2).

// Helpers outside a `#[test]` function need this.
#![allow(clippy::unwrap_used)]

mod common;

use std::path::PathBuf;
use std::process::{Command, Output};

use serde_json::{Value, json};
use sqlx::PgPool;

/// A file with the URL of the database of `pool`, like the secret file of the
/// container.
fn url_file(pool: &PgPool) -> PathBuf {
    let database = pool.connect_options().get_database().unwrap().to_string();
    let mut url = url::Url::parse(&std::env::var("DATABASE_URL").unwrap()).unwrap();
    url.set_path(&database);
    // The name of the test database is unique, so tests do not share a file.
    let path = std::env::temp_dir().join(format!("othertongue-{database}.url"));
    std::fs::write(&path, url.as_str()).unwrap();
    path
}

const CONTACT: &str = "reviews@example.test";

fn run_with(pool: &PgPool, args: &[&str], contact: Option<&str>) -> Output {
    let path = url_file(pool);
    let mut command = Command::new(env!("CARGO_BIN_EXE_othertongue-api"));
    command
        .args(args)
        .env_remove("RUST_LOG")
        .env_remove("OT_REVIEWER_CONTACT_EMAIL")
        .env("OT_LOG_FORMAT", "json")
        .env("OT_DATABASE_URL_FILE", &path);
    if let Some(contact) = contact {
        command.env("OT_REVIEWER_CONTACT_EMAIL", contact);
    }
    let output = command.output().unwrap();
    std::fs::remove_file(path).unwrap();
    output
}

fn run(pool: &PgPool, args: &[&str]) -> Output {
    run_with(pool, args, Some(CONTACT))
}

fn stderr(output: &Output) -> &str {
    std::str::from_utf8(&output.stderr).unwrap()
}

/// The `fields` of the security log lines.
fn security_lines(output: &Output) -> Vec<Value> {
    stderr(output)
        .lines()
        .filter_map(|line| serde_json::from_str::<Value>(line).ok())
        .filter(|line| line["target"] == "security")
        .map(|line| line["fields"].clone())
        .collect()
}

async fn count(pool: &PgPool, table: &str) -> i64 {
    let query = match table {
        "profiles" => "SELECT count(*) FROM reviewer_profiles",
        "grants" => "SELECT count(*) FROM user_roles WHERE role = 'reviewer'",
        "events" => "SELECT count(*) FROM security_events",
        other => unreachable!("{other}"),
    };
    sqlx::query_scalar(query).fetch_one(pool).await.unwrap()
}

#[sqlx::test]
async fn a_grant_and_a_revoke_log_their_events(pool: PgPool) {
    let id = common::add_user(&pool, "marker-user-4d1e").await;
    for (args, event) in [
        (
            &["reviewer", "grant", "marker-user-4d1e", "ns-1"][..],
            "reviewer_granted",
        ),
        (
            &["reviewer", "revoke", "marker-user-4d1e"],
            "reviewer_revoked",
        ),
    ] {
        let output = run(&pool, args);
        assert_eq!(output.status.code(), Some(0), "{}", stderr(&output));
        // Standard output is for `review export create` only.
        assert!(output.stdout.is_empty());
        assert_eq!(
            security_lines(&output),
            [json!({ "event": event, "user_id": id.to_string() })]
        );
        assert!(!stderr(&output).contains("marker-user"));

        // A repeat changes nothing and records nothing.
        let repeat = run(&pool, args);
        assert_eq!(repeat.status.code(), Some(0), "{}", stderr(&repeat));
        assert_eq!(security_lines(&repeat), Vec::<Value>::new());
        assert!(stderr(&repeat).contains("Nothing changed"));
    }
    assert_eq!(count(&pool, "profiles").await, 1);
    assert_eq!(count(&pool, "grants").await, 0);
    assert_eq!(count(&pool, "events").await, 2);
}

#[sqlx::test]
async fn a_grant_needs_the_contact_address_and_a_revoke_does_not(pool: PgPool) {
    common::add_user(&pool, "ravi").await;
    let grant = ["reviewer", "grant", "ravi", "ns-1"];
    for contact in [None, Some(" "), Some("not-an-address")] {
        let output = run_with(&pool, &grant, contact);
        assert_eq!(output.status.code(), Some(1), "{contact:?}");
        assert!(stderr(&output).contains("OT_REVIEWER_CONTACT_EMAIL"));
    }
    assert_eq!(count(&pool, "profiles").await, 0);
    assert_eq!(count(&pool, "events").await, 0);

    assert_eq!(run(&pool, &grant).status.code(), Some(0));
    let output = run_with(&pool, &["reviewer", "revoke", "ravi"], None);
    assert_eq!(output.status.code(), Some(0), "{}", stderr(&output));
    assert_eq!(count(&pool, "grants").await, 0);
}

#[sqlx::test]
async fn an_error_exits_1_and_a_wrong_argument_exits_2(pool: PgPool) {
    common::add_user(&pool, "ravi").await;
    for (args, text) in [
        (
            &["reviewer", "grant", "ravi", "NS_1"][..],
            "role ID is not valid",
        ),
        (&["reviewer", "grant", "asha", "ns-1"], "no account"),
        (&["reviewer", "revoke", "asha"], "no account"),
        (
            &["reviewer", "grant", "ravi", "ns-1", "--rebind"],
            "--rebind",
        ),
    ] {
        let output = run(&pool, args);
        assert_eq!(output.status.code(), Some(1), "{args:?}");
        assert!(stderr(&output).contains(text), "{}", stderr(&output));
    }
    let output = run(&pool, &["reviewer", "grant", "ravi"]);
    assert_eq!(output.status.code(), Some(2));
    assert!(stderr(&output).contains("usage: "));
    assert_eq!(count(&pool, "profiles").await, 0);
    assert_eq!(count(&pool, "events").await, 0);
}

#[sqlx::test(migrations = false)]
async fn a_command_runs_no_migration(pool: PgPool) {
    let output = run(&pool, &["reviewer", "grant", "ravi", "ns-1"]);
    assert_eq!(output.status.code(), Some(1));
    assert!(stderr(&output).contains("Start the API once"));
    let tables: i64 = sqlx::query_scalar(
        "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(tables, 0);
}
