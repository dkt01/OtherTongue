//! The constraints of the review tables that later routes and commands rest on
//! (`docs/specs/review-portal.md` sections 1.3 to 1.6 and 10.4).

// Helpers outside a `#[test]` function need this.
#![allow(clippy::unwrap_used)]

mod common;

use sqlx::PgPool;
use uuid::Uuid;

/// One set with one item and one assignment.
struct Rows {
    user_id: Uuid,
    assignment_id: Uuid,
    item_id: Uuid,
}

async fn rows(pool: &PgPool) -> Rows {
    let user_id = common::add_user(pool, "ravi").await;
    sqlx::query("INSERT INTO reviewer_profiles (role_id, user_id) VALUES ('ns-1', $1)")
        .bind(user_id)
        .execute(pool)
        .await
        .unwrap();
    let set_id: Uuid = sqlx::query_scalar(
        "INSERT INTO review_sets (language_id, batch, batch_number, reviewer_role_id, title,
             intro, source_path, source_sha256, source_commit, set_sha256)
         VALUES ('te', 'b', '900', 'ns-1', 't', '[]', 'p', repeat('a', 64), repeat('a', 40),
             repeat('a', 64))
         RETURNING id",
    )
    .fetch_one(pool)
    .await
    .unwrap();
    let item_id = sqlx::query_scalar(
        "INSERT INTO review_items (set_id, language_id, row_id, group_id, position, category,
             heading, instructions, question, choices)
         VALUES ($1, 'te', 'B900-01', 'B900-01', 1, 'vulgar', '', '[]', '[]', '{}')
         RETURNING id",
    )
    .bind(set_id)
    .fetch_one(pool)
    .await
    .unwrap();
    let assignment_id = sqlx::query_scalar(
        "INSERT INTO review_assignments (set_id, user_id, role_id) VALUES ($1, $2, 'ns-1')
         RETURNING id",
    )
    .bind(set_id)
    .bind(user_id)
    .fetch_one(pool)
    .await
    .unwrap();
    Rows {
        user_id,
        assignment_id,
        item_id,
    }
}

/// Insert one answer of the pair.
async fn answer(
    pool: &PgPool,
    rows: &Rows,
    user_id: Uuid,
    language: &str,
    (kind, choice, text): (&str, Option<&str>, Option<&str>),
    export_id: Option<Uuid>,
) -> Result<(), sqlx::Error> {
    sqlx::query(
        "INSERT INTO review_answers (user_id, client_answer_id, assignment_id, item_id,
             language_id, kind, choice, text, forked, export_id, created_at)
         VALUES ($1, gen_random_uuid(), $2, $3, $4, $5, $6, $7, false, $8, clock_timestamp())",
    )
    .bind(user_id)
    .bind(rows.assignment_id)
    .bind(rows.item_id)
    .bind(language)
    .bind(kind)
    .bind(choice)
    .bind(text)
    .bind(export_id)
    .execute(pool)
    .await
    .map(|_| ())
}

fn constraint(result: Result<(), sqlx::Error>) -> String {
    let error = result.unwrap_err();
    let db = error.as_database_error().unwrap();
    db.constraint().unwrap().to_owned()
}

#[sqlx::test]
async fn an_answer_has_the_fields_of_its_kind(pool: PgPool) {
    let rows = rows(&pool).await;
    for good in [
        ("choice", Some("yes"), None),
        ("choice", Some("no"), Some("why")),
        ("other", None, Some("x")),
        ("text", None, Some("x")),
        ("not_sure", None, None),
        ("skipped", None, None),
    ] {
        answer(&pool, &rows, rows.user_id, "te", good, None)
            .await
            .unwrap();
    }
    for bad in [
        ("choice", None, None),
        ("other", Some("yes"), Some("x")),
        ("other", None, None),
        ("text", None, None),
        ("not_sure", None, Some("x")),
        ("skipped", Some("yes"), None),
        ("maybe", None, None),
    ] {
        let result = answer(&pool, &rows, rows.user_id, "te", bad, None).await;
        assert!(result.is_err(), "{bad:?}");
    }
}

#[sqlx::test]
async fn an_answer_belongs_to_its_user_and_its_language(pool: PgPool) {
    let rows = rows(&pool).await;
    let other = common::add_user(&pool, "asha").await;
    let skipped = ("skipped", None, None);
    assert_eq!(
        constraint(answer(&pool, &rows, other, "te", skipped, None).await),
        "review_answers_assignment_id_user_id_fkey"
    );
    assert_eq!(
        constraint(answer(&pool, &rows, rows.user_id, "hi", skipped, None).await),
        "review_answers_item_id_language_id_fkey"
    );
}

#[sqlx::test]
async fn a_claim_can_come_before_its_export_record_in_one_transaction(pool: PgPool) {
    let rows = rows(&pool).await;
    let skipped = ("skipped", None, None);
    // With no record at the commit, the row does not stay.
    let result = answer(
        &pool,
        &rows,
        rows.user_id,
        "te",
        skipped,
        Some(Uuid::new_v4()),
    )
    .await;
    assert_eq!(constraint(result), "review_answers_export_id_fkey");

    answer(&pool, &rows, rows.user_id, "te", skipped, None)
        .await
        .unwrap();
    let export_id = Uuid::new_v4();
    let mut tx = pool.begin().await.unwrap();
    sqlx::query("UPDATE review_answers SET export_id = $1")
        .bind(export_id)
        .execute(&mut *tx)
        .await
        .unwrap();
    sqlx::query(
        "INSERT INTO review_exports (id, sha256, answer_count, comment_count, created_at, state)
         VALUES ($1, repeat('a', 64), 1, 0, now(), 'created')",
    )
    .bind(export_id)
    .execute(&mut *tx)
    .await
    .unwrap();
    tx.commit().await.unwrap();
}

#[sqlx::test]
async fn account_deletion_takes_the_review_rows_of_the_user(pool: PgPool) {
    let rows = rows(&pool).await;
    let export_id = Uuid::new_v4();
    sqlx::query(
        "INSERT INTO review_exports (id, sha256, answer_count, comment_count, created_at, state)
         VALUES ($1, repeat('a', 64), 1, 1, now(), 'created')",
    )
    .bind(export_id)
    .execute(&pool)
    .await
    .unwrap();
    answer(
        &pool,
        &rows,
        rows.user_id,
        "te",
        ("skipped", None, None),
        Some(export_id),
    )
    .await
    .unwrap();
    sqlx::query(
        "INSERT INTO review_comments (user_id, client_comment_id, assignment_id, item_id,
             language_id, text, created_at)
         VALUES ($1, gen_random_uuid(), $2, $3, 'te', 'x', clock_timestamp())",
    )
    .bind(rows.user_id)
    .bind(rows.assignment_id)
    .bind(rows.item_id)
    .execute(&pool)
    .await
    .unwrap();
    sqlx::query(
        "INSERT INTO review_exported_marks (assignment_id, item_id, export_id)
         VALUES ($1, $2, $3)",
    )
    .bind(rows.assignment_id)
    .bind(rows.item_id)
    .bind(export_id)
    .execute(&pool)
    .await
    .unwrap();

    sqlx::query("DELETE FROM users WHERE id = $1")
        .bind(rows.user_id)
        .execute(&pool)
        .await
        .unwrap();

    let left: (i64, i64, i64, i64, i64, i64, i64) = sqlx::query_as(
        "SELECT (SELECT count(*) FROM review_answers), (SELECT count(*) FROM review_comments),
             (SELECT count(*) FROM review_assignments),
             (SELECT count(*) FROM review_exported_marks), (SELECT count(*) FROM review_sets),
             (SELECT count(*) FROM review_items), (SELECT count(*) FROM review_exports)",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(left, (0, 0, 0, 0, 1, 1, 1));
}
