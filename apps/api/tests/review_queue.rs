//! `GET /api/v1/review/queue` and
//! `GET /api/v1/review/assignments/{assignment_id}/items`
//! (`docs/specs/review-portal.md` sections 2.1 to 2.4).

// Helpers outside a `#[test]` function need this.
#![allow(clippy::unwrap_used)]

mod common;

use axum::Router;
use axum::http::{StatusCode, header};
use common::{PASSWORD, Reply, add_user, login, request, send, session_cookie, state};
use othertongue_api::auth::email::Email;
use othertongue_api::review::reviewers::{self, RoleId};
use othertongue_api::review::terms::REVIEWER_TERMS_VERSION;
use othertongue_api::review::{file, sets};
use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::Uuid;

const QUEUE: &str = "/api/v1/review/queue";

const EXAMPLE: &str =
    include_str!("../../../content/fixtures/review-portal/review-set.example.json");

fn items_uri(assignment_id: impl std::fmt::Display) -> String {
    format!("/api/v1/review/assignments/{assignment_id}/items")
}

/// The ID and the session cookie of a new account.
async fn signed_in(app: &Router, pool: &PgPool, name: &str) -> (Uuid, String) {
    let id = add_user(pool, name).await;
    let reply = login(app.clone(), name, PASSWORD, None).await;
    (id, session_cookie(&reply))
}

/// The ID and the session cookie of a new reviewer with the role ID
/// `ns-<name>`.
async fn reviewer(app: &Router, pool: &PgPool, name: &str) -> (Uuid, String) {
    let account = signed_in(app, pool, name).await;
    let role_id = RoleId::parse(&format!("ns-{name}")).unwrap();
    reviewers::grant(pool, name, &role_id, false).await.unwrap();
    account
}

/// The example set as batch `number`, for the reviewer `ns-<name>`. The items
/// are in the reverse of their position order in the file, so a response in
/// insert order fails.
fn example_set(number: &str, name: &str) -> Value {
    let text = EXAMPLE.replace("B900-", &format!("B{number}-"));
    let mut set: Value = serde_json::from_str(&text).unwrap();
    set["batch_number"] = json!(number);
    set["batch"] = json!(format!("2026-12-12-batch-{number}"));
    set["reviewer"] = json!(format!("ns-{name}"));
    set["items"].as_array_mut().unwrap().reverse();
    set
}

/// Load the example set as batch `number`, and give the ID of the assignment of
/// `ns-<name>`.
async fn load(pool: &PgPool, number: &str, name: &str) -> Uuid {
    let bytes = example_set(number, name).to_string();
    let set = file::parse(bytes.as_bytes()).unwrap();
    sets::load(pool, &set, &"a".repeat(64)).await.unwrap();
    assignment(pool, number, name).await
}

/// Give the loaded batch `number` to `ns-<name>` too.
async fn assign(pool: &PgPool, number: &str, name: &str) -> Uuid {
    let role_id = RoleId::parse(&format!("ns-{name}")).unwrap();
    sets::assign(pool, number, &role_id).await.unwrap();
    assignment(pool, number, name).await
}

async fn assignment(pool: &PgPool, number: &str, name: &str) -> Uuid {
    sqlx::query_scalar(
        "SELECT s.id FROM review_assignments s JOIN review_sets r ON r.id = s.set_id
         WHERE r.batch_number = $1 AND s.role_id = $2",
    )
    .bind(number)
    .bind(format!("ns-{name}"))
    .fetch_one(pool)
    .await
    .unwrap()
}

/// The item of the assignment at `position`.
async fn item(pool: &PgPool, assignment_id: Uuid, position: i32) -> Uuid {
    sqlx::query_scalar(
        "SELECT i.id FROM review_items i JOIN review_assignments s ON s.set_id = i.set_id
         WHERE s.id = $1 AND i.position = $2",
    )
    .bind(assignment_id)
    .bind(position)
    .fetch_one(pool)
    .await
    .unwrap()
}

/// Insert an answer, as the answer route will. Gives its key.
async fn answer(
    pool: &PgPool,
    assignment_id: Uuid,
    position: i32,
    kind: &str,
    choice: Option<&str>,
    text: Option<&str>,
) -> Uuid {
    let item_id = item(pool, assignment_id, position).await;
    sqlx::query_scalar(
        "INSERT INTO review_answers (user_id, client_answer_id, assignment_id, item_id,
             language_id, kind, choice, text, forked, created_at)
         SELECT s.user_id, gen_random_uuid(), s.id, $2, 'te', $3, $4, $5, false, clock_timestamp()
         FROM review_assignments s WHERE s.id = $1
         RETURNING client_answer_id",
    )
    .bind(assignment_id)
    .bind(item_id)
    .bind(kind)
    .bind(choice)
    .bind(text)
    .fetch_one(pool)
    .await
    .unwrap()
}

/// Mark the pair as exported, as `review export create` will. Gives the export
/// ID.
async fn mark(pool: &PgPool, assignment_id: Uuid, position: i32) -> Uuid {
    let item_id = item(pool, assignment_id, position).await;
    let export_id: Uuid = sqlx::query_scalar(
        "INSERT INTO review_exports (id, sha256, answer_count, comment_count, created_at, state)
         VALUES (gen_random_uuid(), repeat('a', 64), 1, 0, now(), 'created')
         RETURNING id",
    )
    .fetch_one(pool)
    .await
    .unwrap();
    sqlx::query(
        "INSERT INTO review_exported_marks (assignment_id, item_id, export_id)
         VALUES ($1, $2, $3)",
    )
    .bind(assignment_id)
    .bind(item_id)
    .bind(export_id)
    .execute(pool)
    .await
    .unwrap();
    export_id
}

async fn comment(
    pool: &PgPool,
    assignment_id: Uuid,
    position: i32,
    text: &str,
    export_id: Option<Uuid>,
) -> Uuid {
    let item_id = item(pool, assignment_id, position).await;
    sqlx::query_scalar(
        "INSERT INTO review_comments (user_id, client_comment_id, assignment_id, item_id,
             language_id, text, export_id, created_at)
         SELECT s.user_id, gen_random_uuid(), s.id, $2, 'te', $3, $4, clock_timestamp()
         FROM review_assignments s WHERE s.id = $1
         RETURNING client_comment_id",
    )
    .bind(assignment_id)
    .bind(item_id)
    .bind(text)
    .bind(export_id)
    .fetch_one(pool)
    .await
    .unwrap()
}

async fn get(app: &Router, uri: &str, cookie: Option<&str>) -> Reply {
    send(app.clone(), request("GET", uri, None, cookie)).await
}

/// The body of a `200` answer, which no cache keeps.
async fn read(app: &Router, uri: &str, cookie: &str) -> Value {
    let reply = get(app, uri, Some(cookie)).await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.body);
    assert_eq!(reply.headers[header::CACHE_CONTROL], "no-store");
    reply.body
}

fn assert_error(reply: &Reply, status: StatusCode, code: &str) {
    common::assert_error(reply, status, code);
    assert_eq!(reply.headers[header::CACHE_CONTROL], "no-store");
}

fn counts(assignment: &Value) -> [u64; 5] {
    ["items", "answered", "skipped", "left", "exported"]
        .map(|name| assignment[name].as_u64().unwrap())
}

#[sqlx::test]
async fn an_empty_queue_has_the_terms_and_the_contact_address(pool: PgPool) {
    let app = othertongue_api::app(state(&pool));
    let (id, cookie) = reviewer(&app, &pool, "ravi").await;
    assert_eq!(
        read(&app, QUEUE, &cookie).await,
        json!({
            "terms": { "current_version": REVIEWER_TERMS_VERSION, "accepted": false },
            "contact_email": null,
            "assignments": []
        })
    );

    // An acceptance of another version is not one of the current version.
    let accept = "INSERT INTO reviewer_terms_acceptances (user_id, terms_version) VALUES ($1, $2)";
    sqlx::query(accept)
        .bind(id)
        .bind("reviewer-terms-2026-01-01-1")
        .execute(&pool)
        .await
        .unwrap();
    assert_eq!(read(&app, QUEUE, &cookie).await["terms"]["accepted"], false);

    sqlx::query(accept)
        .bind(id)
        .bind(REVIEWER_TERMS_VERSION)
        .execute(&pool)
        .await
        .unwrap();
    let email = Email::parse("Reviews@Example.net").unwrap();
    let app = othertongue_api::app(state(&pool).with_reviewer_contact_email(Some(email)));
    let body = read(&app, QUEUE, &cookie).await;
    assert_eq!(body["terms"]["accepted"], true);
    assert_eq!(body["contact_email"], "reviews@example.net");
}

#[sqlx::test]
async fn the_queue_counts_each_item_once_in_batch_number_order(pool: PgPool) {
    let app = othertongue_api::app(state(&pool));
    let (_, cookie) = reviewer(&app, &pool, "ravi").await;
    let (_, other) = reviewer(&app, &pool, "asha").await;
    // Loaded in the reverse of their order as numbers, and as texts "1000"
    // comes before "900".
    let second = load(&pool, "1000", "ravi").await;
    let first = load(&pool, "900", "ravi").await;
    let others = assign(&pool, "900", "asha").await;

    // 1: answered. 2: skipped. 3: skipped, then answered. 4: answered, then
    // skipped. 5: exported, with a latest answer of "skipped". 6: nothing.
    answer(&pool, first, 1, "choice", Some("yes"), None).await;
    answer(&pool, first, 2, "skipped", None, None).await;
    answer(&pool, first, 3, "skipped", None, None).await;
    answer(&pool, first, 3, "not_sure", None, None).await;
    answer(&pool, first, 4, "not_sure", None, None).await;
    answer(&pool, first, 4, "skipped", None, None).await;
    answer(&pool, first, 5, "skipped", None, None).await;
    mark(&pool, first, 5).await;
    // Another reviewer of the same set has her own counts.
    answer(&pool, others, 6, "not_sure", None, None).await;

    let body = read(&app, QUEUE, &cookie).await;
    let assignments = body["assignments"].as_array().unwrap();
    assert_eq!(
        assignments[0],
        json!({
            "assignment_id": first,
            "batch_number": "900",
            "title": "Native speaker review — batch 900 (synthetic example)",
            "language": "te",
            "closed": false,
            "items": 6,
            "answered": 3,
            "skipped": 2,
            "left": 1,
            "exported": 1
        })
    );
    assert_eq!(assignments[1]["assignment_id"], json!(second));
    assert_eq!(counts(&assignments[1]), [6, 0, 0, 6, 0]);
    assert_eq!(assignments.len(), 2);

    let body = read(&app, QUEUE, &other).await;
    let assignments = body["assignments"].as_array().unwrap();
    assert_eq!(assignments.len(), 1);
    assert_eq!(assignments[0]["assignment_id"], json!(others));
    assert_eq!(counts(&assignments[0]), [6, 1, 0, 5, 0]);
}

#[sqlx::test]
async fn a_closed_set_stays_in_the_queue_and_says_so(pool: PgPool) {
    let app = othertongue_api::app(state(&pool));
    let (_, cookie) = reviewer(&app, &pool, "ravi").await;
    let id = load(&pool, "900", "ravi").await;
    sqlx::query("UPDATE review_sets SET closed_at = now()")
        .execute(&pool)
        .await
        .unwrap();

    let body = read(&app, QUEUE, &cookie).await;
    assert_eq!(body["assignments"][0]["closed"], true);
    assert_eq!(read(&app, &items_uri(id), &cookie).await["closed"], true);
}

#[sqlx::test]
async fn the_items_are_in_position_order_with_the_own_answers(pool: PgPool) {
    let app = othertongue_api::app(state(&pool));
    let (_, cookie) = reviewer(&app, &pool, "ravi").await;
    let (_, other) = reviewer(&app, &pool, "asha").await;
    let mine = load(&pool, "900", "ravi").await;
    let others = assign(&pool, "900", "asha").await;

    answer(&pool, mine, 1, "choice", Some("yes"), None).await;
    let latest = answer(&pool, mine, 1, "choice", Some("no"), Some("only tatayya")).await;
    let exported = answer(&pool, mine, 2, "not_sure", None, None).await;
    let export_id = mark(&pool, mine, 2).await;
    let first_comment = comment(&pool, mine, 2, "first", Some(export_id)).await;
    let second_comment = comment(&pool, mine, 2, "second", None).await;
    // Exported, and purge deleted the answers.
    mark(&pool, mine, 3).await;
    // The answers of another reviewer of the same set.
    answer(&pool, others, 1, "choice", Some("yes"), None).await;
    answer(&pool, others, 4, "text", None, Some("not yours")).await;
    mark(&pool, others, 5).await;
    comment(&pool, others, 5, "not yours", None).await;

    let body = read(&app, &items_uri(mine), &cookie).await;
    let example = example_set("900", "ravi");
    assert_eq!(body["assignment_id"], json!(mine));
    assert_eq!(body["batch_number"], "900");
    assert_eq!(body["title"], example["title"]);
    assert_eq!(body["language"], "te");
    assert_eq!(body["intro"], example["intro"]);
    assert_eq!(body["closed"], false);

    let items = body["items"].as_array().unwrap();
    let order: Vec<(u64, &str)> = items
        .iter()
        .map(|item| {
            (
                item["position"].as_u64().unwrap(),
                item["row_id"].as_str().unwrap(),
            )
        })
        .collect();
    assert_eq!(
        order,
        [
            (1, "B900-01a"),
            (2, "B900-01b"),
            (3, "B900-02"),
            (4, "B900-03"),
            (5, "B900-04"),
            (6, "B900-05")
        ]
    );
    // Each set field comes back as `review load` read it.
    let mut sources = example["items"].as_array().unwrap().clone();
    sources.reverse();
    for (item_view, source) in items.iter().zip(&sources) {
        for (name, value) in source.as_object().unwrap() {
            assert_eq!(&item_view[name], value, "{name}");
        }
    }

    let states: Vec<&str> = items.iter().map(|i| i["state"].as_str().unwrap()).collect();
    assert_eq!(
        states,
        [
            "sent",
            "exported",
            "exported",
            "not_answered",
            "not_answered",
            "not_answered"
        ]
    );
    assert_eq!(
        items[0]["answer"],
        json!({
            "client_answer_id": latest,
            "kind": "choice",
            "choice": "no",
            "text": "only tatayya"
        })
    );
    assert_eq!(
        items[1]["answer"],
        json!({
            "client_answer_id": exported,
            "kind": "not_sure",
            "choice": null,
            "text": null
        })
    );
    assert_eq!(
        items[1]["comments"],
        json!([
            { "client_comment_id": first_comment, "text": "first", "exported": true },
            { "client_comment_id": second_comment, "text": "second", "exported": false }
        ])
    );
    for index in [2, 3, 4, 5] {
        assert_eq!(items[index]["answer"], Value::Null, "{index}");
        assert_eq!(items[index]["comments"], json!([]), "{index}");
    }
    assert!(!body.to_string().contains("not yours"));

    let body = read(&app, &items_uri(others), &other).await;
    assert_eq!(body["items"][3]["answer"]["text"], "not yours");
    assert_eq!(body["items"][0]["answer"]["choice"], "yes");
}

/// Each category and each answer kind that the tables take can be read. The
/// OpenAPI document lists the values of the response enums.
#[sqlx::test]
async fn every_stored_category_and_kind_can_be_read(pool: PgPool) {
    let app = othertongue_api::app(state(&pool));
    let (_, cookie) = reviewer(&app, &pool, "ravi").await;
    let id = load(&pool, "900", "ravi").await;
    let categories = [
        "romanization",
        "main-spelling",
        "script",
        "meaning",
        "register",
        "alt-word",
        "phrase",
        "confirm-list",
        "kin",
        "forms",
        "open-question",
        "audio",
        "vulgar",
    ];
    for category in categories {
        sqlx::query("UPDATE review_items SET category = $1 WHERE position = 1")
            .bind(category)
            .execute(&pool)
            .await
            .unwrap();
        let body = read(&app, &items_uri(id), &cookie).await;
        assert_eq!(body["items"][0]["category"], category);
    }
    for (kind, choice, text) in [
        ("choice", Some("yes"), None),
        ("other", None, Some("x")),
        ("text", None, Some("x")),
        ("not_sure", None, None),
        ("skipped", None, None),
    ] {
        answer(&pool, id, 1, kind, choice, text).await;
        let body = read(&app, &items_uri(id), &cookie).await;
        assert_eq!(body["items"][0]["answer"]["kind"], kind);
    }

    let document = get(&app, "/api/openapi.json", None).await.body;
    let schemas = &document["components"]["schemas"];
    assert_eq!(schemas["ReviewCategory"]["enum"], json!(categories));
    assert_eq!(
        schemas["AnswerKind"]["enum"],
        json!(["choice", "other", "text", "not_sure", "skipped"])
    );
    assert_eq!(
        schemas["ItemState"]["enum"],
        json!(["not_answered", "sent", "exported"])
    );
    assert_eq!(
        schemas["ContextRegister"]["enum"],
        json!([
            "colloquial",
            "neutral",
            "formal",
            "literary",
            "old-fashioned",
            "slang",
            "vulgar"
        ])
    );
    assert_eq!(schemas["ContextType"]["enum"], json!(["lexeme", "example"]));
    assert_eq!(schemas["BlockKind"]["enum"], json!(["h", "p", "li"]));
}

#[sqlx::test]
async fn another_reviewers_assignment_is_not_found(pool: PgPool) {
    let app = othertongue_api::app(state(&pool));
    let (_, cookie) = reviewer(&app, &pool, "ravi").await;
    reviewer(&app, &pool, "asha").await;
    let others = load(&pool, "900", "asha").await;

    let foreign = get(&app, &items_uri(others), Some(&cookie)).await;
    assert_error(&foreign, StatusCode::NOT_FOUND, "not_found");
    // The same answer as for an assignment that does not exist.
    let missing = get(&app, &items_uri(Uuid::new_v4()), Some(&cookie)).await;
    assert_error(&missing, StatusCode::NOT_FOUND, "not_found");
    assert_eq!(foreign.body, missing.body);
    assert_eq!(read(&app, QUEUE, &cookie).await["assignments"], json!([]));
}

#[sqlx::test]
async fn an_assignment_id_in_another_form_is_an_invalid_path(pool: PgPool) {
    let app = othertongue_api::app(state(&pool));
    let (_, cookie) = reviewer(&app, &pool, "ravi").await;
    let (_, student) = signed_in(&app, &pool, "asha").await;
    let id = load(&pool, "900", "ravi").await;
    for bad in [
        "900".to_owned(),
        id.to_string().to_uppercase(),
        id.simple().to_string(),
        id.urn().to_string(),
    ] {
        let reply = get(&app, &items_uri(&bad), Some(&cookie)).await;
        assert_error(&reply, StatusCode::BAD_REQUEST, "invalid_path");
    }
    // The role check comes before the path.
    let reply = get(&app, &items_uri("900"), Some(&student)).await;
    assert_error(&reply, StatusCode::FORBIDDEN, "forbidden");
}

#[sqlx::test]
async fn the_read_routes_need_a_session_and_the_role(pool: PgPool) {
    let app = othertongue_api::app(state(&pool));
    let (_, cookie) = reviewer(&app, &pool, "ravi").await;
    let (_, student) = signed_in(&app, &pool, "asha").await;
    let id = load(&pool, "900", "ravi").await;
    let uris = [QUEUE.to_owned(), items_uri(id)];
    for uri in &uris {
        let reply = get(&app, uri, None).await;
        assert_error(&reply, StatusCode::UNAUTHORIZED, "unauthenticated");
        let reply = get(&app, uri, Some(&student)).await;
        assert_error(&reply, StatusCode::FORBIDDEN, "forbidden");
    }

    // A revoke has effect on the next request. The assignment stays.
    reviewers::revoke(&pool, "ravi").await.unwrap();
    for uri in &uris {
        let reply = get(&app, uri, Some(&cookie)).await;
        assert_error(&reply, StatusCode::FORBIDDEN, "forbidden");
    }
}
