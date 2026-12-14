//! Helpers of the tests of the review write routes.

use axum::Router;
use othertongue_api::review::reviewers::{self, RoleId};
use othertongue_api::review::terms::REVIEWER_TERMS_VERSION;
use othertongue_api::review::{file, sets};
use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::Uuid;

use super::{PASSWORD, Reply, add_user, login, request, send, session_cookie};

const EXAMPLE: &str =
    include_str!("../../../../content/fixtures/review-portal/review-set.example.json");

/// A reviewer with a session, and the assignment of the example set.
#[allow(dead_code)]
pub struct Reviewer {
    pub id: Uuid,
    pub cookie: String,
    pub assignment: Uuid,
    pool: PgPool,
}

/// A new reviewer with the role ID `ns-<name>`, who accepted the terms and has
/// the example set as batch `number`.
#[allow(dead_code)]
pub async fn reviewer(app: &Router, pool: &PgPool, name: &str, number: &str) -> Reviewer {
    let id = add_user(pool, name).await;
    let reply = login(app.clone(), name, PASSWORD, None).await;
    let cookie = session_cookie(&reply);
    let role_id = RoleId::parse(&format!("ns-{name}")).unwrap();
    reviewers::grant(pool, name, &role_id, false).await.unwrap();
    sqlx::query("INSERT INTO reviewer_terms_acceptances (user_id, terms_version) VALUES ($1, $2)")
        .bind(id)
        .bind(REVIEWER_TERMS_VERSION)
        .execute(pool)
        .await
        .unwrap();
    let assignment = load(pool, number, name).await;
    Reviewer {
        id,
        cookie,
        assignment,
        pool: pool.clone(),
    }
}

/// Load the example set as batch `number` for `ns-<name>`, and give the ID of
/// the assignment.
#[allow(dead_code)]
pub async fn load(pool: &PgPool, number: &str, name: &str) -> Uuid {
    let text = EXAMPLE.replace("B900-", &format!("B{number}-"));
    let mut set: Value = serde_json::from_str(&text).unwrap();
    set["batch_number"] = json!(number);
    set["batch"] = json!(format!("2026-12-12-batch-{number}"));
    set["reviewer"] = json!(format!("ns-{name}"));
    let set = file::parse(set.to_string().as_bytes()).unwrap();
    sets::load(pool, &set, &"a".repeat(64)).await.unwrap();
    sqlx::query_scalar(
        "SELECT s.id FROM review_assignments s JOIN review_sets r ON r.id = s.set_id
         WHERE r.batch_number = $1",
    )
    .bind(number)
    .fetch_one(pool)
    .await
    .unwrap()
}

/// A UUIDv7 key in the form that a path takes.
#[allow(dead_code)]
pub fn key(n: u32) -> String {
    format!("01937a4e-1c2d-7e3f-8a4b-{n:012x}")
}

#[allow(dead_code)]
pub fn answer_uri(key: &str) -> String {
    format!("/api/v1/review/answers/{key}")
}

#[allow(dead_code)]
pub fn comment_uri(key: &str) -> String {
    format!("/api/v1/review/comments/{key}")
}

/// In the example set, position 1 has the choices `yes` and `no`, and position
/// 4 has no choices.
#[allow(dead_code)]
impl Reviewer {
    /// The item at `position`.
    pub async fn item(&self, position: i32) -> Uuid {
        sqlx::query_scalar(
            "SELECT i.id FROM review_items i JOIN review_assignments s ON s.set_id = i.set_id
             WHERE s.id = $1 AND i.position = $2",
        )
        .bind(self.assignment)
        .bind(position)
        .fetch_one(&self.pool)
        .await
        .unwrap()
    }

    /// A body for the item at `position`, with `fields` beside its assignment
    /// and item.
    pub async fn body(&self, position: i32, fields: Value) -> Value {
        let mut body = fields;
        body["assignment_id"] = json!(self.assignment);
        body["item_id"] = json!(self.item(position).await);
        body
    }

    pub async fn put(&self, app: &Router, uri: &str, body: &Value) -> Reply {
        send(
            app.clone(),
            request("PUT", uri, Some(body), Some(&self.cookie)),
        )
        .await
    }

    /// Send an answer with the key `n` for the item at `position`.
    pub async fn answer(&self, app: &Router, n: u32, position: i32, fields: Value) -> Reply {
        let body = self.body(position, fields).await;
        self.put(app, &answer_uri(&key(n)), &body).await
    }

    /// Send a comment with the key `n` for the item at `position`.
    pub async fn comment(&self, app: &Router, n: u32, position: i32, text: &str) -> Reply {
        let body = self.body(position, json!({ "text": text })).await;
        self.put(app, &comment_uri(&key(n)), &body).await
    }

    /// Mark the item as exported, as `review export create` will.
    pub async fn mark(&self, position: i32) {
        sqlx::query(
            "INSERT INTO review_exported_marks (assignment_id, item_id, export_id)
             VALUES ($1, $2, gen_random_uuid())",
        )
        .bind(self.assignment)
        .bind(self.item(position).await)
        .execute(&self.pool)
        .await
        .unwrap();
    }

    /// Close the set of the assignment, as `review set close` will.
    pub async fn close(&self) {
        sqlx::query(
            "UPDATE review_sets SET closed_at = now()
             WHERE id = (SELECT set_id FROM review_assignments WHERE id = $1)",
        )
        .bind(self.assignment)
        .execute(&self.pool)
        .await
        .unwrap();
    }
}
