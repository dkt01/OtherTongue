//! `othertongue-api review purge` (`docs/specs/review-portal.md` sections 9.5
//! and 10). The tests insert rows with the ages that the rules need.

// Helpers outside a `#[test]` function need this.
#![allow(clippy::unwrap_used)]

mod common;

use common::add_user;
use common::review::load;
use othertongue_api::cli;
use othertongue_api::review::reviewers::{self, RoleId};
use sqlx::PgPool;
use uuid::Uuid;

/// A reviewer with one set for each batch number, and the assignments.
struct Data {
    pool: PgPool,
    user: Uuid,
}

impl Data {
    async fn new(pool: &PgPool) -> Self {
        let user = add_user(pool, "ravi").await;
        reviewers::grant(pool, "ravi", &RoleId::parse("ns-ravi").unwrap(), false)
            .await
            .unwrap();
        Self {
            pool: pool.clone(),
            user,
        }
    }

    async fn set(&self, number: &str) -> Uuid {
        load(&self.pool, number, "ravi").await
    }

    /// An export record. `age` is the age of its claim; `applied_days` is the
    /// number of days from the applied date to today.
    async fn export(&self, state: &str, age: &str, applied_days: Option<i32>) -> Uuid {
        sqlx::query_scalar(
            "INSERT INTO review_exports (id, sha256, answer_count, comment_count, created_at,
                 state, applied_on, voided_at)
             VALUES (gen_random_uuid(), repeat('a', 64), 1, 0, now() - $1::interval, $2,
                 (now() AT TIME ZONE 'UTC')::date - $3::integer,
                 CASE WHEN $2 = 'voided' THEN now() END)
             RETURNING id",
        )
        .bind(age)
        .bind(state)
        .bind(applied_days)
        .fetch_one(&self.pool)
        .await
        .unwrap()
    }

    /// An answer of the item at `position`, stored `age` ago. `name` goes in the
    /// text, so a test can name the rows that stay.
    async fn answer(
        &self,
        name: &str,
        assignment: Uuid,
        position: i32,
        age: &str,
        export: Option<Uuid>,
    ) {
        sqlx::query(
            "INSERT INTO review_answers (user_id, client_answer_id, assignment_id, item_id,
                 language_id, kind, text, forked, export_id, created_at)
             SELECT $1, gen_random_uuid(), s.id, i.id, i.language_id, 'other', $2, false, $3,
                 now() - $4::interval
             FROM review_assignments s JOIN review_items i ON i.set_id = s.set_id
             WHERE s.id = $5 AND i.position = $6",
        )
        .bind(self.user)
        .bind(name)
        .bind(export)
        .bind(age)
        .bind(assignment)
        .bind(position)
        .execute(&self.pool)
        .await
        .unwrap();
    }

    async fn comment(&self, name: &str, assignment: Uuid, age: &str, export: Option<Uuid>) {
        sqlx::query(
            "INSERT INTO review_comments (user_id, client_comment_id, assignment_id, item_id,
                 language_id, text, export_id, created_at)
             SELECT $1, gen_random_uuid(), s.id, i.id, i.language_id, $2, $3,
                 now() - $4::interval
             FROM review_assignments s JOIN review_items i ON i.set_id = s.set_id
             WHERE s.id = $5 AND i.position = 1",
        )
        .bind(self.user)
        .bind(name)
        .bind(export)
        .bind(age)
        .bind(assignment)
        .execute(&self.pool)
        .await
        .unwrap();
    }

    async fn mark(&self, assignment: Uuid, position: i32, export: Uuid) {
        sqlx::query(
            "INSERT INTO review_exported_marks (assignment_id, item_id, export_id)
             SELECT s.id, i.id, $1
             FROM review_assignments s JOIN review_items i ON i.set_id = s.set_id
             WHERE s.id = $2 AND i.position = $3",
        )
        .bind(export)
        .bind(assignment)
        .bind(position)
        .execute(&self.pool)
        .await
        .unwrap();
    }

    async fn close(&self, number: &str, age: &str) {
        sqlx::query(
            "UPDATE review_sets SET closed_at = now() - $1::interval WHERE batch_number = $2",
        )
        .bind(age)
        .bind(number)
        .execute(&self.pool)
        .await
        .unwrap();
    }

    async fn event(&self, age: &str) {
        sqlx::query(
            "INSERT INTO review_audit_events (event, batch_number, created_at)
             VALUES ('review_set_closed', $1, now() - $1::interval)",
        )
        .bind(age)
        .execute(&self.pool)
        .await
        .unwrap();
    }

    /// The texts of one table, sorted.
    async fn texts(&self, query: &'static str) -> Vec<String> {
        sqlx::query_scalar(query)
            .fetch_all(&self.pool)
            .await
            .unwrap()
    }

    async fn answers(&self) -> Vec<String> {
        self.texts("SELECT text FROM review_answers ORDER BY text COLLATE \"C\"")
            .await
    }

    async fn comments(&self) -> Vec<String> {
        self.texts("SELECT text FROM review_comments ORDER BY text COLLATE \"C\"")
            .await
    }

    async fn records(&self) -> Vec<Uuid> {
        sqlx::query_scalar("SELECT id FROM review_exports ORDER BY id")
            .fetch_all(&self.pool)
            .await
            .unwrap()
    }

    /// Sets, items, assignments and exported marks, which purge keeps.
    async fn kept_tables(&self) -> (i64, i64, i64, i64) {
        sqlx::query_as(
            "SELECT (SELECT count(*) FROM review_sets), (SELECT count(*) FROM review_items),
                 (SELECT count(*) FROM review_assignments),
                 (SELECT count(*) FROM review_exported_marks)",
        )
        .fetch_one(&self.pool)
        .await
        .unwrap()
    }

    /// The batch numbers of the events that the test made, and the number of
    /// the events of purge.
    async fn events(&self) -> (Vec<String>, i64) {
        let made = self
            .texts(
                "SELECT batch_number FROM review_audit_events
                 WHERE event = 'review_set_closed' ORDER BY batch_number",
            )
            .await;
        let purged = sqlx::query_scalar(
            "SELECT count(*) FROM review_audit_events WHERE event = 'review_purged'",
        )
        .fetch_one(&self.pool)
        .await
        .unwrap();
        (made, purged)
    }
}

fn report(counts: [u64; 7]) -> String {
    let [r1, r2, records, r3, r4, r5, r6] = counts;
    format!(
        "R1 rows of applied exports: {r1}\n\
         R2 rows of exports not applied: {r2}\n\
         R1, R2 export records: {records}\n\
         R3 voided export records: {r3}\n\
         R4 unexported rows of closed sets: {r4}\n\
         R5 replaced answers of open sets: {r5}\n\
         R6 audit events: {r6}"
    )
}

#[sqlx::test]
async fn purge_deletes_what_each_rule_names_and_a_dry_run_deletes_nothing(pool: PgPool) {
    let data = Data::new(&pool).await;
    let open = data.set("900").await;
    let old_close = data.set("901").await;
    let new_close = data.set("902").await;

    // R1: 90 days after the applied date. Also the older version of the pair.
    let applied_due = data.export("applied", "200 days", Some(90)).await;
    let applied_new = data.export("applied", "200 days", Some(89)).await;
    data.answer("r1-gone-old", open, 1, "1 day", Some(applied_due))
        .await;
    data.answer("r1-gone", open, 1, "1 day", Some(applied_due))
        .await;
    data.comment("r1-gone", open, "1 day", Some(applied_due))
        .await;
    data.answer("r1-kept", open, 2, "200 days", Some(applied_new))
        .await;
    data.comment("r1-kept", open, "200 days", Some(applied_new))
        .await;
    data.mark(open, 1, applied_due).await;
    // R2: 90 days after the claim.
    let created_due = data.export("created", "90 days", None).await;
    let created_new = data.export("created", "89 days 23 hours", None).await;
    data.answer("r2-gone", open, 3, "1 day", Some(created_due))
        .await;
    data.comment("r2-gone", open, "1 day", Some(created_due))
        .await;
    data.answer("r2-kept-old", open, 4, "200 days", Some(created_new))
        .await;
    data.answer("r2-kept", open, 4, "100 days", Some(created_new))
        .await;
    // R3: at any age.
    data.export("voided", "0 days", None).await;
    // R4: 90 days after the close. It takes unexported rows only, also a
    // replaced one.
    data.close("901", "90 days").await;
    data.close("902", "89 days 23 hours").await;
    data.answer("r4-gone-old", old_close, 1, "100 days", None)
        .await;
    data.answer("r4-gone", old_close, 1, "99 days", None).await;
    data.comment("r4-gone", old_close, "1 day", None).await;
    data.answer("r4-exported", old_close, 2, "200 days", Some(created_new))
        .await;
    data.comment("r4-exported", old_close, "200 days", Some(created_new))
        .await;
    // A closed set that R4 does not take yet: R5 does not take it either.
    data.answer("r4-kept-old", new_close, 1, "200 days", None)
        .await;
    data.answer("r4-kept", new_close, 1, "199 days", None).await;
    data.comment("r4-kept", new_close, "200 days", None).await;
    // R5: 90 days after the next row of the pair.
    data.answer("r5-gone", open, 5, "200 days", None).await;
    data.answer("r5-kept-89", open, 5, "90 days", None).await;
    data.answer("r5-kept-1", open, 5, "89 days 23 hours", None)
        .await;
    data.answer("r5-kept-latest", open, 5, "1 day", None).await;
    // A latest row stays at any age, and so does an old comment.
    data.answer("r5-kept-alone", open, 6, "400 days", None)
        .await;
    data.comment("r5-kept", open, "400 days", None).await;
    // R6.
    data.event("90 days").await;
    data.event("89 days 23 hours").await;

    let all_answers = data.answers().await;
    let all_comments = data.comments().await;
    let all_records = data.records().await;
    let all_events = data.events().await;
    let tables = data.kept_tables().await;
    // The load of the three sets made 3 events, which are new.
    let counts = [3, 2, 2, 1, 3, 1, 1];

    let dry = cli::purge_review(&pool, true).await.unwrap();
    assert_eq!(
        dry,
        format!("{}\nDry run: nothing was deleted.", report(counts))
    );
    assert_eq!(data.answers().await, all_answers);
    assert_eq!(data.comments().await, all_comments);
    assert_eq!(data.records().await, all_records);
    assert_eq!(data.events().await, all_events);

    assert_eq!(
        cli::purge_review(&pool, false).await.unwrap(),
        report(counts)
    );
    assert_eq!(
        data.answers().await,
        [
            "r1-kept",
            "r2-kept",
            "r2-kept-old",
            "r4-exported",
            "r4-kept",
            "r4-kept-old",
            "r5-kept-1",
            "r5-kept-89",
            "r5-kept-alone",
            "r5-kept-latest",
        ]
    );
    assert_eq!(
        data.comments().await,
        ["r1-kept", "r4-exported", "r4-kept", "r5-kept"]
    );
    let mut records = vec![applied_new, created_new];
    records.sort();
    assert_eq!(data.records().await, records);
    assert_eq!(data.kept_tables().await, tables);
    assert_eq!(
        data.events().await,
        (vec!["89 days 23 hours".to_owned()], 1)
    );
    let rows: i32 = sqlx::query_scalar(
        "SELECT row_count FROM review_audit_events WHERE event = 'review_purged'",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(u64::try_from(rows).unwrap(), counts.iter().sum::<u64>());

    // A second run deletes nothing and records nothing.
    assert_eq!(
        cli::purge_review(&pool, false).await.unwrap(),
        report([0; 7])
    );
    assert_eq!(data.events().await.1, 1);
}
