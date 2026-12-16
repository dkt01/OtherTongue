//! `othertongue-api review export create|void|applied` and `review set close`
//! (`docs/specs/review-portal.md` sections 4, 9.3, 9.4 and 11.3).

// Helpers outside a `#[test]` function need this.
#![allow(clippy::unwrap_used)]

mod common;

use std::io::Write;
use std::process::{Command, Output};
use std::time::Duration;

use axum::Router;
use axum::http::StatusCode;
use common::review::{account, key, load, read_json, reviewer, schema};
use common::{Reply, assert_error, state, wait_for_a_lock_wait};
use othertongue_api::cli::{self, CreateExportError, MergeDate};
use othertongue_api::review::exports::ExportError;
use othertongue_api::review::reviewers::{self, RoleId};
use othertongue_api::review::sets::SetsError;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use sqlx::PgPool;
use uuid::Uuid;

fn app(pool: &PgPool) -> Router {
    othertongue_api::app(state(pool))
}

fn not_sure() -> Value {
    json!({ "kind": "not_sure" })
}

fn assert_stored(reply: &Reply) {
    assert_eq!(reply.status, StatusCode::CREATED, "{}", reply.body);
}

/// Check an export as the apply tool gets it: the format of section 3.1 and the
/// export schema.
fn parse_export(bytes: &[u8]) -> Value {
    let text = std::str::from_utf8(bytes).unwrap();
    assert!(text.starts_with("{\n  \"format\""), "{text}");
    assert!(text.ends_with("\n}\n"), "{text}");
    assert!(!text.contains('\r') && !text.contains("\\u"), "{text}");
    let export: Value = serde_json::from_str(text).unwrap();
    let errors: Vec<String> = schema("review-export")
        .iter_errors(&export)
        .map(|error| format!("{error} at {}", error.instance_path()))
        .collect();
    assert_eq!(errors, Vec::<String>::new(), "{text}");
    export
}

/// Run `review export create`. `None` when there is nothing to export.
async fn export(pool: &PgPool) -> Option<Value> {
    let mut out = Vec::new();
    let message = cli::create_export(pool, &mut out).await.unwrap();
    if out.is_empty() {
        assert_eq!(message, "Nothing to export.");
        return None;
    }
    let export = parse_export(&out);
    let id = export_id(&export);
    let (sha256, answers, comments): (String, i32, i32) = sqlx::query_as(
        "SELECT sha256, answer_count, comment_count FROM review_exports WHERE id = $1",
    )
    .bind(id)
    .fetch_one(pool)
    .await
    .unwrap();
    assert_eq!(
        sha256,
        data_encoding::HEXLOWER.encode(&Sha256::digest(&out))
    );
    assert_eq!(
        message,
        format!("Export {id}: SHA-256 {sha256}, {answers} answers, {comments} comments.")
    );
    assert_eq!(
        (entries(&export, "answers"), entries(&export, "comments")),
        (
            usize::try_from(answers).unwrap(),
            usize::try_from(comments).unwrap()
        )
    );
    Some(export)
}

fn export_id(export: &Value) -> Uuid {
    export["export_id"].as_str().unwrap().parse().unwrap()
}

/// The entries of one list in all sets.
fn entries(export: &Value, list: &str) -> usize {
    export["sets"]
        .as_array()
        .unwrap()
        .iter()
        .map(|set| set[list].as_array().unwrap().len())
        .sum()
}

/// The row ID, the reviewer and the cell of each answer entry.
fn cells(export: &Value) -> Vec<(String, String, String)> {
    export["sets"]
        .as_array()
        .unwrap()
        .iter()
        .flat_map(|set| set["answers"].as_array().unwrap())
        .map(|answer| {
            let text = |field: &str| answer[field].as_str().unwrap().to_owned();
            (text("row_id"), text("reviewer"), text("cell"))
        })
        .collect()
}

fn entry(row_id: &str, reviewer: &str, cell: &str) -> (String, String, String) {
    (row_id.to_owned(), reviewer.to_owned(), cell.to_owned())
}

/// The event, the export ID and the row count of each audit event of a kind of
/// command.
async fn events(pool: &PgPool, prefix: &str) -> Vec<(String, Option<Uuid>, Option<i32>)> {
    sqlx::query_as(
        "SELECT event, export_id, row_count FROM review_audit_events
         WHERE starts_with(event, $1) ORDER BY id",
    )
    .bind(prefix)
    .fetch_all(pool)
    .await
    .unwrap()
}

/// Answer and comment rows that no export holds, and the marks.
async fn open_rows(pool: &PgPool) -> (i64, i64, i64) {
    sqlx::query_as(
        "SELECT (SELECT count(*) FROM review_answers WHERE export_id IS NULL),
             (SELECT count(*) FROM review_comments WHERE export_id IS NULL),
             (SELECT count(*) FROM review_exported_marks)",
    )
    .fetch_one(pool)
    .await
    .unwrap()
}

async fn record(pool: &PgPool, id: Uuid) -> (String, Option<String>, bool) {
    sqlx::query_as(
        "SELECT state, applied_on::text, voided_at IS NOT NULL FROM review_exports WHERE id = $1",
    )
    .bind(id)
    .fetch_one(pool)
    .await
    .unwrap()
}

/// The UTC date of the database, `days` from today.
async fn date(pool: &PgPool, days: i32) -> MergeDate {
    let date: String = sqlx::query_scalar("SELECT ((now() AT TIME ZONE 'UTC')::date + $1)::text")
        .bind(days)
        .fetch_one(pool)
        .await
        .unwrap();
    MergeDate::parse(&date).unwrap()
}

/// Wait until `count` statements of this database wait for a lock.
async fn wait_for_lock_waits(pool: &PgPool, count: i64) {
    for _ in 0..3000 {
        let waiting: i64 = sqlx::query_scalar(
            "SELECT count(*) FROM pg_stat_activity
             WHERE datname = current_database() AND wait_event_type = 'Lock'",
        )
        .fetch_one(pool)
        .await
        .unwrap();
        if waiting >= count {
            return;
        }
        tokio::time::sleep(Duration::from_millis(10)).await;
    }
    panic!("fewer than {count} statements wait for a lock");
}

#[sqlx::test]
async fn the_export_of_the_example_set_is_the_example_export(pool: PgPool) {
    let app = app(&pool);
    let mut reviewer = account(&app, &pool, "ravi", "ns-1").await;
    let set = read_json("content/fixtures/review-portal/review-set.example.json");
    cli::load_review_set(&pool, set.to_string().as_bytes(), None)
        .await
        .unwrap();
    reviewer.assignment = sqlx::query_scalar("SELECT id FROM review_assignments")
        .fetch_one(&pool)
        .await
        .unwrap();
    reviewer.mark(4).await;
    // Out of position order, so the order of the file does not follow it.
    for (n, position, fields) in [
        (
            1,
            6,
            json!({ "kind": "choice", "choice": "no", "text": "we say it in another way" }),
        ),
        (2, 5, json!({ "kind": "choice", "choice": "తాతయ్య" })),
        (3, 3, json!({ "kind": "not_sure", "replaces": key(99) })),
        (
            4,
            2,
            json!({ "kind": "other", "text": "both, thathayya and tatayya" }),
        ),
        (5, 1, json!({ "kind": "choice", "choice": "yes" })),
    ] {
        assert_stored(&reviewer.answer(&app, n, position, fields).await);
    }
    let comment = "I wrote the wrong word in my answer. Please ask me again.";
    assert_stored(&reviewer.comment(&app, 6, 4, comment).await);

    let export = export(&pool).await.unwrap();
    let mut expected = read_json("content/fixtures/review-portal/review-export.example.json");
    expected["export_id"] = export["export_id"].clone();
    expected["created_at"] = export["created_at"].clone();
    assert_eq!(export, expected);
}

#[sqlx::test]
async fn an_export_claims_each_row_once_and_holds_the_latest_answers(pool: PgPool) {
    let app = app(&pool);
    // The batch numbers order as numbers, not as texts.
    let ravi = reviewer(&app, &pool, "ravi", "1000").await;
    let asha = reviewer(&app, &pool, "asha", "900").await;
    cli::assign_reviewer(&pool, "900", "ns-ravi").await.unwrap();
    let second = sqlx::query_scalar(
        "SELECT id FROM review_assignments WHERE role_id = 'ns-ravi' AND id <> $1",
    )
    .bind(ravi.assignment)
    .fetch_one(&pool)
    .await
    .unwrap();
    let ravi_on_900 = ravi.on(second);
    assert_eq!(export(&pool).await, None);

    ravi.answer(&app, 1, 1, not_sure()).await;
    ravi_on_900.answer(&app, 2, 2, not_sure()).await;
    asha.answer(&app, 1, 2, json!({ "kind": "skipped" })).await;
    asha.answer(&app, 2, 4, json!({ "kind": "text", "text": "first" }))
        .await;
    assert_stored(
        &asha
            .answer(
                &app,
                3,
                4,
                json!({ "kind": "text", "text": "second", "replaces": key(2) }),
            )
            .await,
    );

    let first = export(&pool).await.unwrap();
    assert_eq!(
        cells(&first),
        [
            entry("B900-01b", "ns-asha", "skipped"),
            entry("B900-01b", "ns-ravi", "not sure"),
            entry("B900-03", "ns-asha", "second"),
            entry("B1000-01a", "ns-ravi", "not sure"),
        ]
    );
    assert_eq!(first["sets"][0]["batch_number"], "900");
    assert_eq!(first["sets"][1]["batch_number"], "1000");
    assert_eq!(first["sets"][0]["answers"][2]["fork"], false);
    // Each row has the export ID, also the replaced one, and each pair a mark.
    assert_eq!(open_rows(&pool).await, (0, 0, 4));
    let id = export_id(&first);
    assert_eq!(record(&pool, id).await, ("created".to_owned(), None, false));
    assert_eq!(
        events(&pool, "review_export").await,
        [("review_export_created".to_owned(), Some(id), Some(4))]
    );
    assert_error(
        &asha.answer(&app, 4, 4, not_sure()).await,
        StatusCode::CONFLICT,
        "item_exported",
    );
    // Nothing new: no record and no event.
    assert_eq!(export(&pool).await, None);
    assert_eq!(events(&pool, "review_export").await.len(), 1);

    // Comments alone make an export, in the order of their insert.
    assert_stored(&asha.comment(&app, 1, 4, "one").await);
    assert_stored(&asha.comment(&app, 2, 2, "two").await);
    assert_stored(&asha.comment(&app, 3, 4, "three").await);
    let second = export(&pool).await.unwrap();
    assert_eq!(second["sets"].as_array().unwrap().len(), 1);
    assert_eq!(second["sets"][0]["answers"], json!([]));
    assert_eq!(
        second["sets"][0]["comments"],
        json!([
            { "row_id": "B900-01b", "reviewer": "ns-asha", "text": "two" },
            { "row_id": "B900-03", "reviewer": "ns-asha", "text": "one" },
            { "row_id": "B900-03", "reviewer": "ns-asha", "text": "three" },
        ])
    );
    assert_eq!(open_rows(&pool).await, (0, 0, 4));
}

#[sqlx::test]
async fn an_answer_that_commits_during_an_export_is_in_the_next_export(pool: PgPool) {
    let app = app(&pool);
    let ravi = reviewer(&app, &pool, "ravi", "900").await;
    let asha = reviewer(&app, &pool, "asha", "901").await;
    assert_stored(&ravi.answer(&app, 1, 1, not_sure()).await);
    // The export stops after its claim: it cannot insert its marks.
    let mut blocker = pool.begin().await.unwrap();
    sqlx::query("LOCK TABLE review_exported_marks IN EXCLUSIVE MODE")
        .execute(&mut *blocker)
        .await
        .unwrap();
    let other = pool.clone();
    let first = tokio::spawn(async move { export(&other).await });
    wait_for_a_lock_wait(&pool).await;

    // Asha had no row, so the export holds no lock of hers.
    assert_stored(&asha.answer(&app, 1, 2, not_sure()).await);
    // Ravi waits for the export: a new item, and the item that it takes.
    let release = async {
        wait_for_lock_waits(&pool, 3).await;
        blocker.commit().await.unwrap();
    };
    let (new_item, taken, ()) = tokio::join!(
        ravi.answer(&app, 2, 2, not_sure()),
        ravi.answer(&app, 3, 1, not_sure()),
        release,
    );
    assert_stored(&new_item);
    assert_error(&taken, StatusCode::CONFLICT, "item_exported");

    let first = first.await.unwrap().unwrap();
    assert_eq!(cells(&first), [entry("B900-01a", "ns-ravi", "not sure")]);
    let next = export(&pool).await.unwrap();
    assert_eq!(
        cells(&next),
        [
            entry("B900-01b", "ns-ravi", "not sure"),
            entry("B901-01b", "ns-asha", "not sure"),
        ]
    );
    assert_eq!(open_rows(&pool).await, (0, 0, 3));
}

#[sqlx::test]
async fn an_export_waits_for_a_write_that_holds_the_assignment(pool: PgPool) {
    let app = app(&pool);
    let ravi = reviewer(&app, &pool, "ravi", "900").await;
    assert_stored(&ravi.answer(&app, 1, 1, not_sure()).await);
    let mut write = pool.begin().await.unwrap();
    sqlx::query("SELECT id FROM review_assignments FOR UPDATE")
        .execute(&mut *write)
        .await
        .unwrap();
    sqlx::query(
        "INSERT INTO review_answers (user_id, client_answer_id, assignment_id, item_id,
             language_id, kind, forked, created_at)
         VALUES ($1, gen_random_uuid(), $2, $3, 'te', 'skipped', false, clock_timestamp())",
    )
    .bind(ravi.id)
    .bind(ravi.assignment)
    .bind(ravi.item(1).await)
    .execute(&mut *write)
    .await
    .unwrap();

    let other = pool.clone();
    let claim = tokio::spawn(async move { export(&other).await });
    wait_for_a_lock_wait(&pool).await;
    write.commit().await.unwrap();

    let claim = claim.await.unwrap().unwrap();
    assert_eq!(cells(&claim), [entry("B900-01a", "ns-ravi", "skipped")]);
    assert_eq!(open_rows(&pool).await, (0, 0, 1));
}

#[sqlx::test]
async fn two_exports_at_once_give_each_row_to_one_of_them(pool: PgPool) {
    let app = app(&pool);
    let ravi = reviewer(&app, &pool, "ravi", "900").await;
    assert_stored(&ravi.answer(&app, 1, 1, not_sure()).await);
    let mut blocker = pool.begin().await.unwrap();
    sqlx::query("LOCK TABLE review_exported_marks IN EXCLUSIVE MODE")
        .execute(&mut *blocker)
        .await
        .unwrap();
    let release = async {
        wait_for_lock_waits(&pool, 2).await;
        blocker.commit().await.unwrap();
    };
    let (first, second, ()) = tokio::join!(export(&pool), export(&pool), release);
    assert_eq!(
        usize::from(first.is_some()) + usize::from(second.is_some()),
        1
    );
    assert_eq!(events(&pool, "review_export").await.len(), 1);
}

/// A writer that always fails, like a closed pipe.
struct Closed;

impl Write for Closed {
    fn write(&mut self, _: &[u8]) -> std::io::Result<usize> {
        Err(std::io::ErrorKind::BrokenPipe.into())
    }
    fn flush(&mut self) -> std::io::Result<()> {
        Ok(())
    }
}

#[sqlx::test]
async fn an_export_that_cannot_be_printed_says_how_to_void_it(pool: PgPool) {
    let app = app(&pool);
    let ravi = reviewer(&app, &pool, "ravi", "900").await;
    assert_stored(&ravi.answer(&app, 1, 1, not_sure()).await);
    let error = cli::create_export(&pool, &mut Closed).await.unwrap_err();
    let id: Uuid = sqlx::query_scalar("SELECT id FROM review_exports")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert!(matches!(error, CreateExportError::NotPrinted { .. }));
    assert!(
        error.to_string().starts_with(&format!(
            "The export exists but was not printed. Run review export void {id}, then export again."
        )),
        "{error}"
    );
    cli::void_export(&pool, id).await.unwrap();
    assert!(export(&pool).await.is_some());
}

#[sqlx::test]
async fn an_export_that_cannot_store_the_event_claims_nothing(pool: PgPool) {
    let app = app(&pool);
    let ravi = reviewer(&app, &pool, "ravi", "900").await;
    assert_stored(&ravi.answer(&app, 1, 1, not_sure()).await);
    sqlx::query(
        "ALTER TABLE review_audit_events ADD CONSTRAINT no_new_rows CHECK (false) NOT VALID",
    )
    .execute(&pool)
    .await
    .unwrap();
    let mut out = Vec::new();
    cli::create_export(&pool, &mut out).await.unwrap_err();
    assert!(out.is_empty());
    assert_eq!(open_rows(&pool).await, (1, 0, 0));
}

#[sqlx::test]
async fn a_void_releases_the_rows_of_its_export_only(pool: PgPool) {
    let app = app(&pool);
    let ravi = reviewer(&app, &pool, "ravi", "900").await;
    assert_stored(&ravi.answer(&app, 1, 1, not_sure()).await);
    let kept = export(&pool).await.unwrap();
    assert_stored(&ravi.answer(&app, 2, 2, not_sure()).await);
    assert_stored(&ravi.comment(&app, 3, 1, "a comment").await);
    let voided = export(&pool).await.unwrap();
    let id = export_id(&voided);
    assert_eq!(open_rows(&pool).await, (0, 0, 2));

    let message = cli::void_export(&pool, id).await.unwrap();
    assert_eq!(
        message,
        format!("Voided export {id}: 2 rows are free. Delete the export file now.")
    );
    assert_eq!(record(&pool, id).await, ("voided".to_owned(), None, true));
    assert_eq!(record(&pool, export_id(&kept)).await.0, "created");
    assert_eq!(open_rows(&pool).await, (1, 1, 1));
    let repeat = cli::void_export(&pool, id).await.unwrap();
    assert!(repeat.starts_with("Nothing changed"), "{repeat}");
    assert_eq!(
        events(&pool, "review_export_voided").await,
        [("review_export_voided".to_owned(), Some(id), Some(2))]
    );

    // The next export has the same entries.
    let again = export(&pool).await.unwrap();
    assert_eq!(again["sets"], voided["sets"]);
    // After a void the pair is open: a new answer replaces the freed one.
    cli::void_export(&pool, export_id(&again)).await.unwrap();
    let newer = json!({ "kind": "skipped", "replaces": key(2) });
    assert_stored(&ravi.answer(&app, 4, 2, newer).await);
    let last = export(&pool).await.unwrap();
    assert_eq!(cells(&last), [entry("B900-01b", "ns-ravi", "skipped")]);
}

#[sqlx::test]
async fn void_and_applied_refuse_a_wrong_export(pool: PgPool) {
    let app = app(&pool);
    let ravi = reviewer(&app, &pool, "ravi", "900").await;
    assert_stored(&ravi.answer(&app, 1, 1, not_sure()).await);
    let id = export_id(&export(&pool).await.unwrap());
    let today = date(&pool, 0).await;

    let unknown = Uuid::new_v4();
    let error = cli::void_export(&pool, unknown).await.unwrap_err();
    assert!(matches!(error, ExportError::Unknown), "{error}");
    let error = cli::apply_export(&pool, unknown, &today).await.unwrap_err();
    assert!(matches!(error, ExportError::Unknown), "{error}");

    for days in [-2, 2] {
        let day = date(&pool, days).await;
        let error = cli::apply_export(&pool, id, &day).await.unwrap_err();
        assert!(matches!(error, ExportError::DateOutOfRange), "{error}");
    }
    assert_eq!(record(&pool, id).await.0, "created");

    cli::apply_export(&pool, id, &today).await.unwrap();
    let error = cli::void_export(&pool, id).await.unwrap_err();
    assert!(matches!(error, ExportError::Applied), "{error}");
    assert_eq!(open_rows(&pool).await, (0, 0, 1));

    assert_stored(&ravi.comment(&app, 2, 1, "a comment").await);
    let voided = export_id(&export(&pool).await.unwrap());
    cli::void_export(&pool, voided).await.unwrap();
    let error = cli::apply_export(&pool, voided, &today).await.unwrap_err();
    assert!(matches!(error, ExportError::Voided), "{error}");
}

#[sqlx::test]
async fn applied_stores_the_date_and_records_each_change(pool: PgPool) {
    let app = app(&pool);
    let ravi = reviewer(&app, &pool, "ravi", "900").await;
    assert_stored(&ravi.answer(&app, 1, 1, not_sure()).await);
    let id = export_id(&export(&pool).await.unwrap());
    let (before, after) = (date(&pool, -1).await, date(&pool, 1).await);
    let stored = |day: &MergeDate| ("applied".to_owned(), Some(day.as_str().to_owned()), false);

    let message = cli::apply_export(&pool, id, &before).await.unwrap();
    assert_eq!(
        message,
        format!("Marked export {id} applied on {}.", before.as_str())
    );
    assert_eq!(record(&pool, id).await, stored(&before));
    let repeat = cli::apply_export(&pool, id, &before).await.unwrap();
    assert!(repeat.starts_with("Nothing changed"), "{repeat}");
    let message = cli::apply_export(&pool, id, &after).await.unwrap();
    assert_eq!(
        message,
        format!(
            "Changed the applied date of export {id} from {} to {}.",
            before.as_str(),
            after.as_str()
        )
    );
    assert_eq!(record(&pool, id).await, stored(&after));
    let applied = ("review_export_applied".to_owned(), Some(id), None);
    assert_eq!(
        events(&pool, "review_export_applied").await,
        [applied.clone(), applied]
    );
}

#[sqlx::test]
async fn a_closed_set_takes_nothing_new_and_still_exports(pool: PgPool) {
    let app = app(&pool);
    let ravi = reviewer(&app, &pool, "ravi", "900").await;
    let asha = reviewer(&app, &pool, "asha", "901").await;
    assert_stored(&ravi.answer(&app, 1, 1, not_sure()).await);
    export(&pool).await.unwrap();
    assert_stored(&ravi.comment(&app, 2, 1, "before the close").await);
    assert_stored(&ravi.answer(&app, 3, 2, not_sure()).await);

    let message = cli::close_set(&pool, "900").await.unwrap();
    assert_eq!(message, "Closed batch 900: it takes no more answers.");
    let closed_at = |number: &'static str| {
        let pool = pool.clone();
        async move {
            sqlx::query_scalar::<_, Option<String>>(
                "SELECT closed_at::text FROM review_sets WHERE batch_number = $1",
            )
            .bind(number)
            .fetch_one(&pool)
            .await
            .unwrap()
        }
    };
    let first = closed_at("900").await;
    assert!(first.is_some());
    assert_eq!(closed_at("901").await, None);
    let repeat = cli::close_set(&pool, "900").await.unwrap();
    assert!(repeat.starts_with("Nothing changed"), "{repeat}");
    assert_eq!(closed_at("900").await, first);
    assert_eq!(events(&pool, "review_set_closed").await.len(), 1);
    let error = cli::close_set(&pool, "999").await.unwrap_err();
    assert!(matches!(error, SetsError::UnknownBatch), "{error}");

    assert_error(
        &ravi.answer(&app, 4, 3, not_sure()).await,
        StatusCode::CONFLICT,
        "set_closed",
    );
    assert_error(
        &ravi.comment(&app, 5, 1, "after the close").await,
        StatusCode::CONFLICT,
        "set_closed",
    );
    // The other set is open.
    assert_stored(&asha.answer(&app, 1, 1, not_sure()).await);
    let last = export(&pool).await.unwrap();
    assert_eq!(entries(&last, "answers"), 2);
    assert_eq!(entries(&last, "comments"), 1);
}

#[sqlx::test]
async fn close_waits_for_a_write_in_progress(pool: PgPool) {
    let app = app(&pool);
    reviewer(&app, &pool, "ravi", "900").await;
    let mut write = pool.begin().await.unwrap();
    sqlx::query("SELECT id FROM review_assignments FOR UPDATE")
        .execute(&mut *write)
        .await
        .unwrap();
    let other = pool.clone();
    let close = tokio::spawn(async move { cli::close_set(&other, "900").await });
    wait_for_a_lock_wait(&pool).await;
    // The close holds no lock on the set while it waits for the assignment.
    sqlx::query("SELECT id FROM review_sets FOR UPDATE NOWAIT")
        .execute(&mut *write)
        .await
        .unwrap();
    write.commit().await.unwrap();
    close.await.unwrap().unwrap();
}

#[sqlx::test]
async fn close_locks_an_assignment_that_assign_adds_meanwhile(pool: PgPool) {
    let app = app(&pool);
    reviewer(&app, &pool, "ravi", "900").await;
    let asha = common::add_user(&pool, "asha").await;
    reviewers::grant(&pool, "asha", &RoleId::parse("ns-asha").unwrap(), false)
        .await
        .unwrap();
    // The close fails if it changes a set with an assignment that it did not
    // lock: the row lock of a transaction is in `xmax`.
    sqlx::query(
        "CREATE FUNCTION all_assignments_locked() RETURNS trigger LANGUAGE plpgsql AS $$
         BEGIN
             IF EXISTS (SELECT 1 FROM review_assignments
                        WHERE set_id = NEW.id AND xmax <> pg_current_xact_id()::xid) THEN
                 RAISE EXCEPTION 'an assignment is not locked';
             END IF;
             RETURN NEW;
         END $$",
    )
    .execute(&pool)
    .await
    .unwrap();
    sqlx::query(
        "CREATE TRIGGER locked BEFORE UPDATE ON review_sets
         FOR EACH ROW EXECUTE FUNCTION all_assignments_locked()",
    )
    .execute(&pool)
    .await
    .unwrap();
    // As `review assign` does: it locks the set row, then inserts.
    let mut assign = pool.begin().await.unwrap();
    sqlx::query("SELECT id FROM review_sets FOR UPDATE")
        .execute(&mut *assign)
        .await
        .unwrap();
    sqlx::query(
        "INSERT INTO review_assignments (set_id, user_id, role_id)
         SELECT id, $1, 'ns-asha' FROM review_sets",
    )
    .bind(asha)
    .execute(&mut *assign)
    .await
    .unwrap();

    let other = pool.clone();
    let close = tokio::spawn(async move { cli::close_set(&other, "900").await });
    wait_for_a_lock_wait(&pool).await;
    assign.commit().await.unwrap();

    let message = close.await.unwrap().unwrap();
    assert!(message.starts_with("Closed batch 900"), "{message}");
}

/// Run the binary as the operator does.
fn run(pool: &PgPool, args: &[&str]) -> Output {
    let path = common::url_file(pool);
    let output = Command::new(env!("CARGO_BIN_EXE_othertongue-api"))
        .args(args)
        .env_remove("RUST_LOG")
        .env("OT_LOG_FORMAT", "json")
        .env("OT_DATABASE_URL_FILE", &path)
        .output()
        .unwrap();
    std::fs::remove_file(path).unwrap();
    output
}

fn stderr(output: &Output) -> &str {
    std::str::from_utf8(&output.stderr).unwrap()
}

/// The `fields` of the one audit log line.
fn audit_line(output: &Output) -> Value {
    let lines: Vec<Value> = stderr(output)
        .lines()
        .filter_map(|line| serde_json::from_str::<Value>(line).ok())
        .filter(|line| line["target"] == "review_audit")
        .map(|line| line["fields"].clone())
        .collect();
    assert_eq!(lines.len(), 1, "{}", stderr(output));
    lines[0].clone()
}

#[sqlx::test]
async fn the_binary_prints_the_json_only_on_standard_output(pool: PgPool) {
    let app = app(&pool);
    let ravi = reviewer(&app, &pool, "ravi", "900").await;
    let secret = json!({ "kind": "text", "text": "zzsecretanswer" });
    assert_stored(&ravi.answer(&app, 1, 4, secret).await);

    let output = run(&pool, &["review", "export", "create"]);
    assert_eq!(output.status.code(), Some(0), "{}", stderr(&output));
    let export = parse_export(&output.stdout);
    let id = export_id(&export).to_string();
    assert_eq!(cells(&export)[0].2, "zzsecretanswer");
    assert!(!stderr(&output).contains("zzsecret"), "{}", stderr(&output));
    let line = audit_line(&output);
    assert_eq!(line["event"], "review_export_created");
    assert_eq!(line["export_id"], id.as_str());
    assert_eq!(line["row_count"], 1);

    let empty = run(&pool, &["review", "export", "create"]);
    assert_eq!(empty.status.code(), Some(0), "{}", stderr(&empty));
    assert!(empty.stdout.is_empty());
    assert!(stderr(&empty).contains("Nothing to export."));

    let today = date(&pool, 0).await;
    let old = date(&pool, -30).await;
    let applied = |day: &MergeDate| {
        run(
            &pool,
            &["review", "export", "applied", &id, "--date", day.as_str()],
        )
    };
    let refused = applied(&old);
    assert_eq!(refused.status.code(), Some(2), "{}", stderr(&refused));
    assert!(stderr(&refused).contains("usage:"), "{}", stderr(&refused));
    let unknown = Uuid::new_v4().to_string();
    for (args, code) in [
        (&["review", "export", "void", &unknown][..], 1),
        (&["review", "export", "void", "900"], 2),
        (&["review", "set", "close", "999"], 1),
    ] {
        let output = run(&pool, args);
        assert_eq!(output.status.code(), Some(code), "{}", stderr(&output));
        assert!(output.stdout.is_empty());
    }

    for (output, event) in [
        (applied(&today), "review_export_applied"),
        (
            run(&pool, &["review", "set", "close", "900"]),
            "review_set_closed",
        ),
    ] {
        assert_eq!(output.status.code(), Some(0), "{}", stderr(&output));
        assert!(output.stdout.is_empty());
        assert_eq!(audit_line(&output)["event"], event);
    }
}

#[sqlx::test(migrations = false)]
async fn an_export_command_runs_no_migration(pool: PgPool) {
    let id = Uuid::new_v4().to_string();
    for args in [
        &["review", "set", "close", "900"][..],
        &["review", "export", "create"],
        &["review", "export", "void", &id],
        &["review", "export", "applied", &id, "--date", "2026-12-14"],
        &["review", "purge"],
    ] {
        let output = run(&pool, args);
        assert_eq!(output.status.code(), Some(1), "{args:?}");
        assert!(output.stdout.is_empty());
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

/// `load` is for a second set of one reviewer; a set stays loadable after a
/// close of another one.
#[sqlx::test]
async fn a_close_of_one_set_leaves_a_new_load_open(pool: PgPool) {
    let app = app(&pool);
    let mut ravi = reviewer(&app, &pool, "ravi", "900").await;
    cli::close_set(&pool, "900").await.unwrap();
    ravi.assignment = load(&pool, "901", "ravi").await;
    assert_stored(&ravi.answer(&app, 1, 1, not_sure()).await);
}
