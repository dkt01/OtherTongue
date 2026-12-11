//! `othertongue-api invite create`, run as the operator runs it
//! (`docs/specs/auth.md` section 10).

// Helpers outside a `#[test]` function need this.
#![allow(clippy::unwrap_used)]

use std::path::PathBuf;
use std::process::{Command, Output};

use sha2::{Digest, Sha256};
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

fn binary(args: &[&str]) -> Command {
    let mut command = Command::new(env!("CARGO_BIN_EXE_othertongue-api"));
    command
        .args(args)
        .env_remove("OT_DATABASE_URL_FILE")
        .env_remove("RUST_LOG")
        .env("OT_LOG_FORMAT", "json");
    command
}

fn run(pool: &PgPool, args: &[&str]) -> Output {
    let path = url_file(pool);
    let output = binary(args)
        .env("OT_DATABASE_URL_FILE", &path)
        .output()
        .unwrap();
    std::fs::remove_file(path).unwrap();
    output
}

fn text(bytes: &[u8]) -> &str {
    std::str::from_utf8(bytes).unwrap()
}

async fn count(pool: &PgPool) -> i64 {
    sqlx::query_scalar("SELECT count(*) FROM invites")
        .fetch_one(pool)
        .await
        .unwrap()
}

#[sqlx::test]
async fn it_prints_the_code_once_and_logs_the_event_without_it(pool: PgPool) {
    let output = run(&pool, &["invite", "create"]);
    let (stdout, stderr) = (text(&output.stdout), text(&output.stderr));
    assert_eq!(output.status.code(), Some(0), "{stderr}");

    let lines: Vec<&str> = stdout.lines().collect();
    assert_eq!(lines.len(), 2, "{stdout}");
    let shown = lines[0].strip_prefix("Invite code: ").unwrap();
    let code = shown.replace('-', "");
    assert_eq!(code.len(), 26);
    assert_eq!(shown.split('-').count(), 7);
    assert!(lines[1].starts_with("Expires: "), "{stdout}");
    assert!(lines[1].ends_with(" UTC"), "{stdout}");

    // The database holds the hash of the code, and expires it after 14 days.
    let (hash, days): (Vec<u8>, i64) = sqlx::query_as(
        "SELECT code_hash, (extract(epoch FROM expires_at - created_at) / 86400)::int8
         FROM invites",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(hash, Sha256::digest(code.as_bytes()).to_vec());
    assert_eq!(days, 14);

    let events: Vec<serde_json::Value> = stderr
        .lines()
        .map(|line| serde_json::from_str(line).unwrap())
        .filter(|line: &serde_json::Value| line["target"] == "security")
        .collect();
    assert_eq!(events.len(), 1, "{stderr}");
    assert_eq!(
        events[0]["fields"],
        serde_json::json!({ "event": "invite_created" })
    );
    assert!(!stderr.contains(&code), "{stderr}");
    assert!(!stderr.contains(shown), "{stderr}");
}

#[sqlx::test]
async fn days_sets_the_expiry(pool: PgPool) {
    let output = run(&pool, &["invite", "create", "--days", "90"]);
    assert_eq!(output.status.code(), Some(0), "{}", text(&output.stderr));
    let days: i64 = sqlx::query_scalar(
        "SELECT (extract(epoch FROM expires_at - created_at) / 86400)::int8 FROM invites",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(days, 90);
}

#[sqlx::test]
async fn a_wrong_argument_exits_2_with_the_usage_and_makes_no_code(pool: PgPool) {
    for args in [
        &["invite", "create", "--days", "91"][..],
        &["invite"],
        &["--help"],
    ] {
        let output = run(&pool, args);
        assert_eq!(output.status.code(), Some(2), "{args:?}");
        assert!(output.stdout.is_empty(), "{args:?}");
        assert!(
            text(&output.stderr).contains("usage: othertongue-api"),
            "{args:?}"
        );
    }
    assert_eq!(count(&pool).await, 0);
}

#[sqlx::test(migrations = false)]
async fn without_the_table_it_exits_1_and_runs_no_migration(pool: PgPool) {
    let output = run(&pool, &["invite", "create"]);
    assert_eq!(output.status.code(), Some(1));
    assert!(output.stdout.is_empty());
    assert!(
        text(&output.stderr).contains("Start the API once"),
        "{}",
        text(&output.stderr)
    );
    let tables: i64 =
        sqlx::query_scalar("SELECT count(*) FROM pg_tables WHERE schemaname = 'public'")
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!(tables, 0);
}

#[test]
fn without_a_database_setting_it_exits_1_and_names_the_variable() {
    let output = binary(&["invite", "create"]).output().unwrap();
    assert_eq!(output.status.code(), Some(1));
    assert!(output.stdout.is_empty());
    assert!(text(&output.stderr).contains("OT_DATABASE_URL_FILE"));
}
