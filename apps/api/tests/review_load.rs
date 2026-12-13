//! `othertongue-api review load` and `review assign`
//! (`docs/specs/review-portal.md` sections 3.6, 9.3 and 11.3).

// Helpers outside a `#[test]` function need this.
#![allow(clippy::unwrap_used)]

mod common;

use std::io::Write;
use std::path::PathBuf;
use std::process::{Command, Output, Stdio};

use othertongue_api::cli::{self, ReviewCommandError};
use othertongue_api::review::reviewers::{self, RoleId};
use othertongue_api::review::sets::SetsError;
use serde_json::Value;
use sqlx::PgPool;
use uuid::Uuid;

/// A file of the repository.
fn repository(path: &str) -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../..")
        .join(path)
}

fn read_json(path: &str) -> Value {
    serde_json::from_slice(&std::fs::read(repository(path)).unwrap()).unwrap()
}

/// The bytes of the set example.
fn example() -> Vec<u8> {
    std::fs::read(repository(
        "content/fixtures/review-portal/review-set.example.json",
    ))
    .unwrap()
}

/// The set example after `change`.
fn changed(change: impl FnOnce(&mut Value)) -> Vec<u8> {
    let mut set: Value = serde_json::from_slice(&example()).unwrap();
    change(&mut set);
    serde_json::to_vec(&set).unwrap()
}

async fn reviewer(pool: &PgPool, name: &str, role_id: &str) -> Uuid {
    let id = common::add_user(pool, name).await;
    reviewers::grant(pool, name, &RoleId::parse(role_id).unwrap(), false)
        .await
        .unwrap();
    id
}

async fn load(pool: &PgPool, bytes: &[u8]) -> Result<String, ReviewCommandError> {
    cli::load_review_set(pool, bytes).await
}

/// The rows of sets, items and assignments, and the audit events.
async fn counts(pool: &PgPool) -> (i64, i64, i64, i64) {
    sqlx::query_as(
        "SELECT (SELECT count(*) FROM review_sets), (SELECT count(*) FROM review_items),
             (SELECT count(*) FROM review_assignments),
             (SELECT count(*) FROM review_audit_events)",
    )
    .fetch_one(pool)
    .await
    .unwrap()
}

const NOTHING: (i64, i64, i64, i64) = (0, 0, 0, 0);

type AuditRow = (String, Option<String>, Option<String>, Option<i32>);

async fn audit_events(pool: &PgPool) -> Vec<AuditRow> {
    sqlx::query_as(
        "SELECT event, batch_number, role_id, row_count FROM review_audit_events ORDER BY id",
    )
    .fetch_all(pool)
    .await
    .unwrap()
}

fn audit_row(event: &str, role_id: &str, rows: Option<i32>) -> AuditRow {
    (
        event.to_owned(),
        Some("900".to_owned()),
        Some(role_id.to_owned()),
        rows,
    )
}

/// A validator of one of the two review schemas. The export schema refers to
/// the set schema.
fn schema(name: &str) -> jsonschema::Validator {
    let registry = jsonschema::Registry::new()
        .add(
            "review-set.json",
            read_json("content/schema/review/v1/review-set.json"),
        )
        .unwrap()
        .prepare()
        .unwrap();
    jsonschema::options()
        .with_registry(&registry)
        .build(&read_json(&format!("content/schema/review/v1/{name}.json")))
        .unwrap()
}

#[test]
fn each_example_passes_its_schema() {
    for name in ["review-set", "review-export"] {
        let example = read_json(&format!(
            "content/fixtures/review-portal/{name}.example.json"
        ));
        let errors: Vec<String> = schema(name)
            .iter_errors(&example)
            .map(|error| format!("{error} at {}", error.instance_path()))
            .collect();
        assert_eq!(errors, Vec::<String>::new(), "{name}");
    }
}

/// Set the value at a JSON Pointer, or remove it, as the Ajv test of the tools
/// does. The parent must exist.
fn apply(document: &mut Value, change: &Value) {
    let pointer = change["pointer"].as_str().unwrap();
    let (parent, last) = pointer.rsplit_once('/').unwrap();
    let parent = document.pointer_mut(parent).unwrap();
    let remove = change["remove"] == true;
    match parent {
        Value::Array(entries) => {
            let index: usize = last.parse().unwrap();
            if remove {
                entries.remove(index);
            } else if index == entries.len() {
                entries.push(change["value"].clone());
            } else {
                entries[index] = change["value"].clone();
            }
        }
        Value::Object(map) => {
            if remove {
                map.remove(last).unwrap();
            } else {
                map.insert(last.to_owned(), change["value"].clone());
            }
        }
        other => panic!("{pointer}: the parent is {other}"),
    }
}

#[sqlx::test]
async fn the_schema_and_review_load_refuse_each_invalid_case(pool: PgPool) {
    reviewer(&pool, "ravi", "ns-1").await;
    let validator = schema("review-set");
    let cases = read_json("content/fixtures/review-portal/invalid/review-set.cases.json");
    let cases = cases["cases"].as_array().unwrap();
    assert!(!cases.is_empty());
    for case in cases {
        let name = &case["name"];
        let bytes = changed(|set| {
            for change in case["changes"].as_array().unwrap() {
                apply(set, change);
            }
        });
        let set: Value = serde_json::from_slice(&bytes).unwrap();
        assert!(!validator.is_valid(&set), "the schema takes {name}");
        let error = load(&pool, &bytes).await.unwrap_err();
        assert!(
            matches!(error, ReviewCommandError::File(_)),
            "{name}: {error}"
        );
    }
    assert_eq!(counts(&pool).await, NOTHING);
}

#[sqlx::test]
async fn load_stores_the_set_and_assigns_it_to_the_reviewer(pool: PgPool) {
    let ravi = reviewer(&pool, "ravi", "ns-1").await;
    let example: Value = serde_json::from_slice(&example()).unwrap();
    let items = example["items"].as_array().unwrap();
    let count = i32::try_from(items.len()).unwrap();

    let message = load(&pool, &self::example()).await.unwrap();
    assert_eq!(
        message,
        format!("Loaded batch 900: {count} items for the reviewer ns-1.")
    );

    let (user_id, role_id): (Uuid, String) =
        sqlx::query_as("SELECT user_id, role_id FROM review_assignments")
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!((user_id, role_id.as_str()), (ravi, "ns-1"));
    // Each field comes back as the file has it.
    let stored: Value = sqlx::query_scalar(
        "SELECT jsonb_build_object(
             'format', 'othertongue-review-set', 'version', 1, 'language', s.language_id,
             'batch', s.batch, 'batch_number', s.batch_number, 'reviewer', s.reviewer_role_id,
             'source', jsonb_build_object('path', s.source_path, 'sha256', s.source_sha256,
                 'commit', s.source_commit),
             'title', s.title, 'intro', s.intro,
             'items', (SELECT jsonb_agg(jsonb_build_object(
                     'row_id', i.row_id, 'group', i.group_id, 'position', i.position,
                     'category', i.category, 'heading', i.heading,
                     'instructions', i.instructions, 'question', i.question,
                     'choices', i.choices, 'reason', i.reason, 'context', i.context)
                 ORDER BY i.position)
                 FROM review_items i WHERE i.set_id = s.id AND i.language_id = 'te'))
         FROM review_sets s",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(stored, example);
    // A null context is SQL NULL, not the JSON null.
    let nulls: i64 =
        sqlx::query_scalar("SELECT count(*) FROM review_items WHERE context = 'null'::jsonb")
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!(nulls, 0);
    assert_eq!(
        audit_events(&pool).await,
        [audit_row("review_set_loaded", "ns-1", Some(count))]
    );
}

#[sqlx::test]
async fn the_same_bytes_again_change_nothing_and_other_bytes_fail(pool: PgPool) {
    reviewer(&pool, "ravi", "ns-1").await;
    load(&pool, &example()).await.unwrap();
    let after_first = counts(&pool).await;

    let message = load(&pool, &example()).await.unwrap();
    assert!(message.starts_with("Nothing changed"), "{message}");
    // Also after a revoke: the repeat needs no reviewer.
    reviewers::revoke(&pool, "ravi").await.unwrap();
    load(&pool, &example()).await.unwrap();

    // One more line feed gives another SHA-256.
    let mut other = example();
    other.push(b'\n');
    let error = load(&pool, &other).await.unwrap_err();
    assert!(
        matches!(error, ReviewCommandError::Sets(SetsError::OtherSet)),
        "{error}"
    );
    let same_number = changed(|set| set["batch"] = "2026-12-13-another-batch".into());
    let error = load(&pool, &same_number).await.unwrap_err();
    assert!(
        matches!(
            &error,
            ReviewCommandError::Sets(SetsError::BatchNumberTaken(number)) if number == "900"
        ),
        "{error}"
    );
    assert_eq!(counts(&pool).await, after_first);
}

#[sqlx::test]
async fn two_loads_at_once_store_one_set(pool: PgPool) {
    reviewer(&pool, "ravi", "ns-1").await;
    let bytes = example();
    let (first, second) = tokio::join!(load(&pool, &bytes), load(&pool, &bytes));
    let messages = [first.unwrap(), second.unwrap()];
    assert_eq!(
        messages
            .iter()
            .filter(|message| message.starts_with("Nothing changed"))
            .count(),
        1
    );
    let (sets, _, assignments, events) = counts(&pool).await;
    assert_eq!((sets, assignments, events), (1, 1, 1));
}

#[sqlx::test]
async fn load_needs_a_reviewer_with_the_role_id_of_the_set(pool: PgPool) {
    async fn refused(pool: &PgPool) {
        let error = load(pool, &example()).await.unwrap_err();
        assert!(
            matches!(
                &error,
                ReviewCommandError::Sets(SetsError::NoReviewer(role_id)) if role_id == "ns-1"
            ),
            "{error}"
        );
        assert_eq!(counts(pool).await, NOTHING);
    }
    // No profile has the role ID, and another reviewer has another one.
    refused(&pool).await;
    reviewer(&pool, "asha", "ns-2").await;
    refused(&pool).await;
    // The account of the role ID has no role.
    let ravi = reviewer(&pool, "ravi", "ns-1").await;
    reviewers::revoke(&pool, "ravi").await.unwrap();
    refused(&pool).await;
    // The account was deleted.
    sqlx::query("DELETE FROM users WHERE id = $1")
        .bind(ravi)
        .execute(&pool)
        .await
        .unwrap();
    refused(&pool).await;
}

#[sqlx::test]
async fn a_load_that_cannot_store_the_event_stores_nothing(pool: PgPool) {
    reviewer(&pool, "ravi", "ns-1").await;
    sqlx::query("ALTER TABLE review_audit_events ADD CONSTRAINT no_new_rows CHECK (false)")
        .execute(&pool)
        .await
        .unwrap();
    let error = load(&pool, &example()).await.unwrap_err();
    assert!(
        matches!(error, ReviewCommandError::Sets(SetsError::Database(_))),
        "{error}"
    );
    assert_eq!(counts(&pool).await, NOTHING);
}

#[sqlx::test]
async fn assign_adds_one_assignment_for_each_reviewer(pool: PgPool) {
    reviewer(&pool, "ravi", "ns-1").await;
    let asha = reviewer(&pool, "asha", "ns-2").await;
    load(&pool, &example()).await.unwrap();

    let message = cli::assign_reviewer(&pool, "900", "ns-2").await.unwrap();
    assert_eq!(message, "Assigned batch 900 to the reviewer ns-2.");
    // A repeat, and the reviewer of the batch, change nothing.
    for role_id in ["ns-2", "ns-1"] {
        let message = cli::assign_reviewer(&pool, "900", role_id).await.unwrap();
        assert!(message.starts_with("Nothing changed"), "{message}");
    }

    let owner: Uuid =
        sqlx::query_scalar("SELECT user_id FROM review_assignments WHERE role_id = 'ns-2'")
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!(owner, asha);
    assert_eq!(counts(&pool).await.2, 2);
    let events = audit_events(&pool).await;
    assert_eq!(events.len(), 2);
    assert_eq!(events[1], audit_row("review_assigned", "ns-2", None));
}

#[sqlx::test]
async fn assign_refuses_a_wrong_batch_or_role_id(pool: PgPool) {
    reviewer(&pool, "ravi", "ns-1").await;
    load(&pool, &example()).await.unwrap();
    reviewer(&pool, "asha", "ns-2").await;
    reviewers::revoke(&pool, "asha").await.unwrap();
    let before = counts(&pool).await;

    for batch in ["901", "", "2026-12-12-example-portal-batch"] {
        let error = cli::assign_reviewer(&pool, batch, "ns-1")
            .await
            .unwrap_err();
        assert!(
            matches!(error, ReviewCommandError::Sets(SetsError::UnknownBatch)),
            "{error}"
        );
    }
    // Revoked, and never granted.
    for role_id in ["ns-2", "ns-3"] {
        let error = cli::assign_reviewer(&pool, "900", role_id)
            .await
            .unwrap_err();
        assert!(
            matches!(error, ReviewCommandError::Sets(SetsError::NoReviewer(_))),
            "{error}"
        );
    }
    let error = cli::assign_reviewer(&pool, "900", "NS_1")
        .await
        .unwrap_err();
    assert!(
        error.to_string().contains("role ID is not valid"),
        "{error}"
    );
    assert_eq!(counts(&pool).await, before);
}

const CLOSE: &str = "UPDATE review_sets SET closed_at = now() WHERE batch_number = '900'";

#[sqlx::test]
async fn a_closed_set_takes_no_new_reviewer(pool: PgPool) {
    reviewer(&pool, "ravi", "ns-1").await;
    reviewer(&pool, "asha", "ns-2").await;
    load(&pool, &example()).await.unwrap();
    sqlx::query(CLOSE).execute(&pool).await.unwrap();
    let before = counts(&pool).await;

    let error = cli::assign_reviewer(&pool, "900", "ns-2")
        .await
        .unwrap_err();
    assert!(
        matches!(error, ReviewCommandError::Sets(SetsError::Closed)),
        "{error}"
    );
    // A repeat for the reviewer that the set has changes nothing.
    let message = cli::assign_reviewer(&pool, "900", "ns-1").await.unwrap();
    assert!(message.starts_with("Nothing changed"), "{message}");
    let output = run(&pool, &["review", "assign", "900", "ns-1"], b"");
    assert_eq!(output.status.code(), Some(0), "{}", stderr(&output));
    let output = run(&pool, &["review", "assign", "900", "ns-2"], b"");
    assert_eq!(output.status.code(), Some(1));
    assert!(stderr(&output).contains("closed"), "{}", stderr(&output));
    assert_eq!(counts(&pool).await, before);
}

#[sqlx::test]
async fn assign_waits_for_a_close_that_runs(pool: PgPool) {
    reviewer(&pool, "ravi", "ns-1").await;
    reviewer(&pool, "asha", "ns-2").await;
    load(&pool, &example()).await.unwrap();
    let mut close = pool.begin().await.unwrap();
    sqlx::query(CLOSE).execute(&mut *close).await.unwrap();

    let other = pool.clone();
    let assign = tokio::spawn(async move { cli::assign_reviewer(&other, "900", "ns-2").await });
    common::wait_for_a_lock_wait(&pool).await;
    close.commit().await.unwrap();

    let error = assign.await.unwrap().unwrap_err();
    assert!(
        matches!(error, ReviewCommandError::Sets(SetsError::Closed)),
        "{error}"
    );
    assert_eq!(counts(&pool).await.2, 1);
}

/// Run the binary as the operator does, with `input` on standard input.
fn run(pool: &PgPool, args: &[&str], input: &[u8]) -> Output {
    let path = common::url_file(pool);
    let mut child = Command::new(env!("CARGO_BIN_EXE_othertongue-api"))
        .args(args)
        .env_remove("RUST_LOG")
        .env("OT_LOG_FORMAT", "json")
        .env("OT_DATABASE_URL_FILE", &path)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
    // A command that stops before it reads closes the pipe.
    let _ = child.stdin.take().unwrap().write_all(input);
    let output = child.wait_with_output().unwrap();
    std::fs::remove_file(path).unwrap();
    output
}

fn stderr(output: &Output) -> &str {
    std::str::from_utf8(&output.stderr).unwrap()
}

/// The `fields` of the audit log lines.
fn audit_lines(output: &Output) -> Vec<Value> {
    stderr(output)
        .lines()
        .filter_map(|line| serde_json::from_str::<Value>(line).ok())
        .filter(|line| line["target"] == "review_audit")
        .map(|line| line["fields"].clone())
        .collect()
}

#[sqlx::test]
async fn the_commands_report_on_standard_error_with_their_exit_code(pool: PgPool) {
    reviewer(&pool, "ravi", "ns-1").await;
    reviewer(&pool, "asha", "ns-2").await;

    let bad = changed(|set| set["items"][0]["category"] = "vulgar".into());
    let output = run(&pool, &["review", "load"], &bad);
    assert_eq!(output.status.code(), Some(1));
    // The message names the field and the problem.
    assert!(
        stderr(&output).contains("items[0].category: it must be one of"),
        "{}",
        stderr(&output)
    );

    for (args, input, event, message) in [
        (
            &["review", "load"][..],
            example(),
            "review_set_loaded",
            "Loaded batch 900",
        ),
        (
            &["review", "assign", "900", "ns-2"],
            Vec::new(),
            "review_assigned",
            "Assigned batch 900",
        ),
    ] {
        let output = run(&pool, args, &input);
        assert_eq!(output.status.code(), Some(0), "{}", stderr(&output));
        // Standard output is for `review export create` only.
        assert!(output.stdout.is_empty());
        assert!(stderr(&output).contains(message), "{}", stderr(&output));
        let lines = audit_lines(&output);
        assert_eq!(lines.len(), 1, "{}", stderr(&output));
        assert_eq!(lines[0]["event"], event);
        assert_eq!(lines[0]["batch_number"], "900");

        let repeat = run(&pool, args, &input);
        assert_eq!(repeat.status.code(), Some(0), "{}", stderr(&repeat));
        assert!(stderr(&repeat).contains("Nothing changed"));
        assert_eq!(audit_lines(&repeat), Vec::<Value>::new());
    }

    let output = run(&pool, &["review", "assign", "900"], b"");
    assert_eq!(output.status.code(), Some(2));
    assert!(stderr(&output).contains("review assign <batch> <role ID>"));
}

#[sqlx::test(migrations = false)]
async fn a_review_command_runs_no_migration(pool: PgPool) {
    for (args, input) in [
        (&["review", "load"][..], example()),
        (&["review", "assign", "900", "ns-1"], Vec::new()),
    ] {
        let output = run(&pool, args, &input);
        assert_eq!(output.status.code(), Some(1), "{args:?}");
        assert!(
            stderr(&output).contains("Start the API once"),
            "{}",
            stderr(&output)
        );
    }
    let tables: i64 = sqlx::query_scalar(
        "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(tables, 0);
}
