//! Audio sets of the review portal: `review load`, the items and the clip
//! route, the `audio` answer, the export and the down step
//! (`docs/specs/review-portal.md` section 13).

// Helpers outside a `#[test]` function need this.
#![allow(clippy::unwrap_used)]

mod common;

use std::path::PathBuf;

use axum::Router;
use axum::http::{StatusCode, header};
use common::review::{Reviewer, account, key, load, read_json, reviewer, schema};
use common::{add_user, assert_error, login, request, session_cookie, state};
use http_body_util::BodyExt;
use othertongue_api::auth::rate_limits::{Clock, RateLimits};
use othertongue_api::cli::{self, ReviewCommandError};
use othertongue_api::review::sets::SetsError;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use sqlx::PgPool;
use tower::ServiceExt;
use uuid::Uuid;

const EXAMPLE: &str = "content/fixtures/review-portal/audio-review-set.example.json";

fn hex(bytes: &[u8]) -> String {
    data_encoding::HEXLOWER.encode(&Sha256::digest(bytes))
}

/// The set example with a real clip for each row in a new folder. The example
/// gives a repeat pair the same made-up SHA-256, so the pair keeps one clip.
struct Fixture {
    dir: PathBuf,
    set: Value,
}

impl Fixture {
    fn new() -> Self {
        let dir = std::env::temp_dir().join(format!("ot-audio-{}", Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let mut set = read_json(EXAMPLE);
        for clip in set["clips"].as_array_mut().unwrap() {
            let bytes = format!("clip {}", clip["rendition_sha256"].as_str().unwrap());
            let sha256 = hex(bytes.as_bytes());
            std::fs::write(dir.join(format!("{sha256}.webm")), &bytes).unwrap();
            clip["rendition_sha256"] = json!(sha256);
        }
        Self { dir, set }
    }

    /// The bytes and the file of the clip at `position`.
    fn clip(&self, position: u64) -> (Vec<u8>, PathBuf) {
        let clip = self.set["clips"]
            .as_array()
            .unwrap()
            .iter()
            .find(|clip| clip["position"] == position)
            .unwrap();
        let sha256 = clip["rendition_sha256"].as_str().unwrap();
        let path = self.dir.join(format!("{sha256}.webm"));
        (std::fs::read(&path).unwrap(), path)
    }

    /// Every value that no response may hold (ADR-0019 section 2, rule 5).
    fn secrets(&self) -> Vec<String> {
        let mut secrets = vec!["A900-".to_owned()];
        for clip in self.set["clips"].as_array().unwrap() {
            secrets.push(clip["rendition_sha256"].as_str().unwrap().to_owned());
        }
        secrets.push(self.set["source"]["sha256"].as_str().unwrap().to_owned());
        secrets.push(self.set["source"]["commit"].as_str().unwrap().to_owned());
        secrets.push("content/review".to_owned());
        secrets
    }

    async fn load(&self, pool: &PgPool) -> Result<String, ReviewCommandError> {
        cli::load_review_set(pool, self.set.to_string().as_bytes(), Some(&self.dir)).await
    }

    fn app(&self, pool: &PgPool) -> Router {
        othertongue_api::app(state(pool).with_audio_dir(Some(self.dir.clone())))
    }
}

impl Drop for Fixture {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.dir);
    }
}

/// An error body holds no secret either.
fn assert_blind(fixture: &Fixture, body: &[u8]) {
    let body = String::from_utf8_lossy(body);
    for secret in fixture.secrets() {
        assert!(!body.contains(&secret), "{secret} in {body}");
    }
}

async fn assignment(pool: &PgPool, batch_number: &str) -> Uuid {
    sqlx::query_scalar(
        "SELECT s.id FROM review_assignments s JOIN review_sets r ON r.id = s.set_id
         WHERE r.batch_number = $1",
    )
    .bind(batch_number)
    .fetch_one(pool)
    .await
    .unwrap()
}

/// The app, and `ns-1` with the loaded set.
async fn loaded(pool: &PgPool, fixture: &Fixture) -> (Router, Reviewer) {
    let app = fixture.app(pool);
    let mut speaker = account(&app, pool, "lata", "ns-1").await;
    fixture.load(pool).await.unwrap();
    speaker.assignment = assignment(pool, "A900").await;
    (app, speaker)
}

fn items_uri(assignment: Uuid) -> String {
    format!("/api/v1/review/assignments/{assignment}/items")
}

fn clip_uri(assignment: Uuid, item: Uuid) -> String {
    format!("/api/v1/review/assignments/{assignment}/items/{item}/audio")
}

/// A response with its raw body.
async fn get(
    app: &Router,
    uri: &str,
    cookie: Option<&str>,
) -> (StatusCode, header::HeaderMap, Vec<u8>) {
    let response = app
        .clone()
        .oneshot(request("GET", uri, None, cookie))
        .await
        .unwrap();
    let (parts, body) = response.into_parts();
    let bytes = body.collect().await.unwrap().to_bytes().to_vec();
    (parts.status, parts.headers, bytes)
}

async fn get_json(app: &Router, uri: &str, cookie: &str) -> Value {
    let (status, _, body) = get(app, uri, Some(cookie)).await;
    assert_eq!(status, StatusCode::OK);
    serde_json::from_slice(&body).unwrap()
}

fn error_of(body: &[u8]) -> String {
    let body: Value = serde_json::from_slice(body).unwrap();
    body["error"].as_str().unwrap().to_owned()
}

fn audio(verdict: &str, correct: Option<u8>, natural: Option<u8>, wrong: Option<bool>) -> Value {
    json!({
        "kind": "audio",
        "verdict": verdict,
        "correct_sounds": correct,
        "natural": natural,
        "wrong_sound": wrong,
    })
}

fn approve() -> Value {
    audio("approve", Some(5), Some(4), Some(false))
}

async fn count(pool: &PgPool, table: &str) -> i64 {
    sqlx::query_scalar(sqlx::AssertSqlSafe(format!("SELECT count(*) FROM {table}")))
        .fetch_one(pool)
        .await
        .unwrap()
}

#[test]
fn the_example_passes_its_schema() {
    let errors: Vec<String> = set_schema()
        .iter_errors(&read_json(EXAMPLE))
        .map(|error| format!("{error} at {}", error.instance_path()))
        .collect();
    assert_eq!(errors, Vec::<String>::new());
}

/// The audio set schema takes its shared definitions from the set schema.
fn set_schema() -> jsonschema::Validator {
    schema("review-audio-set")
}

/// Section 11.3, rule 3: the schema and `review load` refuse each case.
#[sqlx::test]
async fn the_schema_and_review_load_refuse_each_invalid_case(pool: PgPool) {
    let cases = read_json("content/fixtures/review-portal/invalid/audio-review-set.cases.json");
    let cases = cases["cases"].as_array().unwrap();
    assert!(!cases.is_empty());
    let validator = set_schema();
    for case in cases {
        let name = &case["name"];
        let mut set = read_json(EXAMPLE);
        for change in case["changes"].as_array().unwrap() {
            let (parent, last) = change["pointer"]
                .as_str()
                .unwrap()
                .rsplit_once('/')
                .unwrap();
            match set.pointer_mut(parent).unwrap() {
                Value::Object(map) if change["remove"] == true => {
                    map.remove(last).unwrap();
                }
                Value::Object(map) => {
                    map.insert(last.to_owned(), change["value"].clone());
                }
                Value::Array(entries) => {
                    entries[last.parse::<usize>().unwrap()] = change["value"].clone();
                }
                other => panic!("{name}: the parent is {other}"),
            }
        }
        assert!(!validator.is_valid(&set), "{name}: the schema takes it");
        let result = cli::load_review_set(&pool, set.to_string().as_bytes(), None).await;
        assert!(
            matches!(result, Err(ReviewCommandError::File(_))),
            "{name}: {result:?}"
        );
    }
}

/// The checks that the schema does not have (section 13.4).
#[sqlx::test]
async fn review_load_checks_the_order_of_the_clips(pool: PgPool) {
    for (change, field) in [
        (("/clips/1/position", json!(1)), "clips[1].position"),
        (("/clips/1/row_id", json!("A900-003")), "clips[1].row_id"),
        (("/clips/0/row_id", json!("A901-003")), "clips[0].row_id"),
        (("/clips/3/group", json!(null)), "clips[4].group"),
        (("/clips/0/group", json!(1)), "clips[0].group"),
        (("/clips/3/text", json!("a")), "clips[4].text"),
        (("/clips/5/text", json!("a")), "clips[5].text"),
        (
            (
                "/clips/6/rendition_sha256",
                read_json(EXAMPLE)["clips"][0]["rendition_sha256"].clone(),
            ),
            "clips[6].rendition_sha256",
        ),
    ] {
        let mut set = read_json(EXAMPLE);
        *set.pointer_mut(change.0).unwrap() = change.1;
        let result = cli::load_review_set(&pool, set.to_string().as_bytes(), None).await;
        match result {
            Err(ReviewCommandError::File(error)) => assert_eq!(error.field, field),
            other => panic!("{field}: {other:?}"),
        }
    }
}

#[sqlx::test]
async fn review_load_stores_an_audio_set_once(pool: PgPool) {
    let fixture = Fixture::new();
    let (app, speaker) = loaded(&pool, &fixture).await;
    assert_eq!(count(&pool, "review_items").await, 7);
    assert_eq!(count(&pool, "review_clips").await, 7);
    assert_eq!(count(&pool, "review_assignments").await, 1);
    // Each row of the repeat pair has its own item ID.
    assert_ne!(speaker.item(1).await, speaker.item(6).await);
    // The items of a clip hold no row ID as their group.
    let groups: Vec<String> = sqlx::query_scalar("SELECT DISTINCT group_id FROM review_items")
        .fetch_all(&pool)
        .await
        .unwrap();
    assert_eq!(groups, [""]);

    // The same bytes change nothing, also when a clip is gone by then.
    std::fs::remove_file(fixture.clip(1).1).unwrap();
    let message = fixture.load(&pool).await.unwrap();
    assert!(message.starts_with("Nothing changed"), "{message}");
    // Another listening order of the same batch is refused.
    let mut other = fixture.set.clone();
    other["clips"][0]["position"] = json!(2);
    other["clips"][1]["position"] = json!(1);
    let result =
        cli::load_review_set(&pool, other.to_string().as_bytes(), Some(&fixture.dir)).await;
    assert!(
        matches!(result, Err(ReviewCommandError::Sets(SetsError::OtherSet))),
        "{result:?}"
    );

    // One assignment: the same reviewer changes nothing, another is refused.
    let message = cli::assign_reviewer(&pool, "A900", "ns-1").await.unwrap();
    assert!(message.starts_with("Nothing changed"), "{message}");
    account(&app, &pool, "ravi", "ns-2").await;
    let result = cli::assign_reviewer(&pool, "A900", "ns-2").await;
    assert!(
        matches!(
            result,
            Err(ReviewCommandError::Sets(SetsError::AudioAssign))
        ),
        "{result:?}"
    );
    assert_eq!(count(&pool, "review_assignments").await, 1);
    assert_eq!(count(&pool, "review_audit_events").await, 1);
}

#[sqlx::test]
async fn review_load_refuses_a_set_with_a_clip_that_cannot_play(pool: PgPool) {
    let fixture = Fixture::new();
    account(&fixture.app(&pool), &pool, "lata", "ns-1").await;
    let text = fixture.set.to_string();

    let result = cli::load_review_set(&pool, text.as_bytes(), None).await;
    assert!(
        matches!(result, Err(ReviewCommandError::Sets(SetsError::NoAudioDir))),
        "{result:?}"
    );
    let (bytes, path) = fixture.clip(7);
    for broken in [
        Some(b"other bytes".to_vec()),
        Some(vec![0; 2_000_001]),
        None,
    ] {
        match broken {
            Some(broken) => std::fs::write(&path, broken).unwrap(),
            None => std::fs::remove_file(&path).unwrap(),
        }
        let error = fixture.load(&pool).await.unwrap_err();
        assert!(
            matches!(&error, ReviewCommandError::Sets(SetsError::Clip { row_id, .. }) if row_id == "A900-007"),
            "{error:?}"
        );
        assert!(!error.to_string().contains(&hex(&bytes)), "{error}");
    }
    for table in [
        "review_sets",
        "review_items",
        "review_clips",
        "review_audit_events",
    ] {
        assert_eq!(count(&pool, table).await, 0, "{table}");
    }
}

#[sqlx::test]
async fn the_items_of_an_audio_set_are_blind(pool: PgPool) {
    let fixture = Fixture::new();
    let (app, speaker) = loaded(&pool, &fixture).await;
    let body = get_json(&app, &items_uri(speaker.assignment), &speaker.cookie).await;

    assert_eq!(body["batch_number"], "A900");
    assert_eq!(body["title"], "Audio clips, batch A900");
    assert_eq!(body["intro"], json!([]));
    assert_eq!(body["items"], json!([]));
    assert_eq!(
        body["audio"]["bars"],
        json!({ "correct_sounds": 4, "natural": 3 })
    );
    let items = body["audio"]["items"].as_array().unwrap();
    assert_eq!(items.len(), 7);
    for (index, item) in items.iter().enumerate() {
        let mut fields: Vec<&str> = item
            .as_object()
            .unwrap()
            .keys()
            .map(String::as_str)
            .collect();
        fields.sort_unstable();
        assert_eq!(
            fields,
            [
                "client_answer_id",
                "group_id",
                "item_id",
                "position",
                "state",
                "text"
            ]
        );
        assert_eq!(item["position"], index + 1);
        assert_eq!(item["state"], "not_answered");
        assert_eq!(item["client_answer_id"], Value::Null);
    }
    assert_eq!(items[0]["text"], "తాతయ్య");
    // A group has a random ID. A clip outside a group has none.
    let group = items[3]["group_id"].as_str().unwrap();
    assert!(Uuid::parse_str(group).is_ok());
    assert_eq!(items[4]["group_id"], group);
    assert_eq!(items[0]["group_id"], Value::Null);

    let queue = get_json(&app, "/api/v1/review/queue", &speaker.cookie).await;
    for response in [body.to_string(), queue.to_string()] {
        for secret in fixture.secrets() {
            assert!(!response.contains(&secret), "{secret} in {response}");
        }
    }
}

#[sqlx::test]
async fn the_clip_route_sends_the_stored_bytes_only(pool: PgPool) {
    let fixture = Fixture::new();
    let (app, speaker) = loaded(&pool, &fixture).await;
    let uri = clip_uri(speaker.assignment, speaker.item(2).await);

    let (status, headers, body) = get(&app, &uri, Some(&speaker.cookie)).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body, fixture.clip(2).0);
    assert_eq!(headers[header::CONTENT_TYPE], "audio/webm");
    assert_eq!(headers[header::CACHE_CONTROL], "no-store");
    assert_eq!(headers.get_all(header::CACHE_CONTROL).iter().count(), 1);
    for name in [
        header::ETAG,
        header::LAST_MODIFIED,
        header::CONTENT_DISPOSITION,
        header::ACCEPT_RANGES,
    ] {
        assert!(!headers.contains_key(&name), "{name}");
    }
    let text = format!("{headers:?}");
    for secret in fixture.secrets() {
        assert!(!text.contains(&secret), "{secret} in {text}");
    }

    // A range request gets the whole clip.
    let mut ranged = request("GET", &uri, None, Some(&speaker.cookie));
    ranged
        .headers_mut()
        .insert(header::RANGE, header::HeaderValue::from_static("bytes=0-1"));
    let response = app.clone().oneshot(ranged).await.unwrap();
    assert_eq!(response.status(), StatusCode::OK);
}

#[sqlx::test]
async fn the_clip_route_refuses_everyone_but_the_owner(pool: PgPool) {
    let fixture = Fixture::new();
    let (app, speaker) = loaded(&pool, &fixture).await;
    let item = speaker.item(1).await;
    let other = reviewer(&app, &pool, "ravi", "900").await;

    // Another reviewer, with the owner's assignment or her own.
    for assignment in [speaker.assignment, other.assignment] {
        let (status, headers, body) =
            get(&app, &clip_uri(assignment, item), Some(&other.cookie)).await;
        assert_eq!(status, StatusCode::NOT_FOUND);
        assert_eq!(error_of(&body), "not_found");
        assert_eq!(headers[header::CACHE_CONTROL], "no-store");
        assert_blind(&fixture, &body);
    }
    // An item of a text set, and an unknown item.
    for (assignment, item) in [
        (other.assignment, other.item(1).await),
        (speaker.assignment, Uuid::new_v4()),
    ] {
        let cookie = if assignment == other.assignment {
            &other.cookie
        } else {
            &speaker.cookie
        };
        let (status, _, body) = get(&app, &clip_uri(assignment, item), Some(cookie)).await;
        assert_eq!(status, StatusCode::NOT_FOUND);
        assert_eq!(error_of(&body), "not_found");
        assert_blind(&fixture, &body);
    }

    let uri = clip_uri(speaker.assignment, item);
    let (status, _, body) = get(&app, &uri, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(error_of(&body), "unauthenticated");

    add_user(&pool, "student").await;
    let reply = login(app.clone(), "student", common::PASSWORD, None).await;
    let (status, _, body) = get(&app, &uri, Some(&session_cookie(&reply))).await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(error_of(&body), "forbidden");

    let bad = uri.replace(&item.to_string(), &item.to_string().to_uppercase());
    let (status, _, body) = get(&app, &bad, Some(&speaker.cookie)).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(error_of(&body), "invalid_path");
}

#[sqlx::test]
async fn the_clip_route_checks_the_file_at_each_play(pool: PgPool) {
    let fixture = Fixture::new();
    let (app, speaker) = loaded(&pool, &fixture).await;
    let uri = clip_uri(speaker.assignment, speaker.item(2).await);
    let (bytes, path) = fixture.clip(2);
    let cookie = Some(speaker.cookie.as_str());

    for broken in [Some(b"changed".to_vec()), Some(vec![0; 2_000_001]), None] {
        match broken {
            Some(broken) => std::fs::write(&path, broken).unwrap(),
            None => std::fs::remove_file(&path).unwrap(),
        }
        let (status, _, body) = get(&app, &uri, cookie).await;
        assert_eq!(status, StatusCode::NOT_FOUND);
        assert_eq!(error_of(&body), "clip_unavailable");
        assert_blind(&fixture, &body);
    }
    std::fs::write(&path, &bytes).unwrap();
    assert_eq!(get(&app, &uri, cookie).await.0, StatusCode::OK);

    // With no folder, no clip plays.
    let no_dir = othertongue_api::app(state(&pool));
    let (status, _, body) = get(&no_dir, &uri, cookie).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(error_of(&body), "clip_unavailable");

    speaker.close().await;
    let (status, _, body) = get(&app, &uri, cookie).await;
    assert_eq!(status, StatusCode::CONFLICT);
    assert_eq!(error_of(&body), "set_closed");
    assert_blind(&fixture, &body);
}

#[sqlx::test]
async fn the_clip_route_has_a_limit_for_each_reviewer(pool: PgPool) {
    let fixture = Fixture::new();
    let clock = Clock::manual();
    let app = othertongue_api::app(
        state(&pool)
            .with_audio_dir(Some(fixture.dir.clone()))
            .with_rate_limits(RateLimits::alpha1(), clock.clone()),
    );
    let mut speaker = account(&app, &pool, "lata", "ns-1").await;
    fixture.load(&pool).await.unwrap();
    speaker.assignment = assignment(&pool, "A900").await;
    let uri = clip_uri(speaker.assignment, speaker.item(1).await);
    let cookie = Some(speaker.cookie.as_str());

    for n in 0..60 {
        assert_eq!(get(&app, &uri, cookie).await.0, StatusCode::OK, "{n}");
    }
    let (status, headers, body) = get(&app, &uri, cookie).await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(error_of(&body), "rate_limited");
    assert_eq!(headers[header::RETRY_AFTER], "60");
    assert_blind(&fixture, &body);
    let logged: i64 = sqlx::query_scalar(
        "SELECT count(*) FROM security_events WHERE limit_name = 'review_clips' AND user_id = $1",
    )
    .bind(speaker.id)
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(logged, 1);

    // Another reviewer has a count of her own, and the writes have theirs.
    let other = account(&app, &pool, "ravi", "ns-2").await;
    let (status, _, _) = get(&app, &uri, Some(&other.cookie)).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    let reply = speaker.answer(&app, 1, 1, approve()).await;
    assert_eq!(reply.status, StatusCode::CREATED, "{}", reply.body);

    clock.advance(std::time::Duration::from_secs(60));
    assert_eq!(get(&app, &uri, cookie).await.0, StatusCode::OK);
}

#[sqlx::test]
async fn the_clip_route_has_a_cap_on_reads_at_once(pool: PgPool) {
    let fixture = Fixture::new();
    let state = state(&pool).with_audio_dir(Some(fixture.dir.clone()));
    let limits = state.limits.clone();
    let app = othertongue_api::app(state);
    let mut speaker = account(&app, &pool, "lata", "ns-1").await;
    fixture.load(&pool).await.unwrap();
    speaker.assignment = assignment(&pool, "A900").await;
    let uri = clip_uri(speaker.assignment, speaker.item(1).await);
    let cookie = Some(speaker.cookie.as_str());

    // A read that ends frees its place, also a refused one.
    for _ in 0..8 {
        assert_eq!(get(&app, &uri, cookie).await.0, StatusCode::OK);
        let unknown = clip_uri(speaker.assignment, Uuid::new_v4());
        assert_eq!(get(&app, &unknown, cookie).await.0, StatusCode::NOT_FOUND);
    }
    let mut running: Vec<_> = (0..4)
        .map(|_| limits.review_clip_slot(speaker.id).unwrap())
        .collect();
    let (status, headers, body) = get(&app, &uri, cookie).await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(error_of(&body), "rate_limited");
    assert_eq!(headers[header::RETRY_AFTER], "1");
    assert_blind(&fixture, &body);
    running.pop();
    assert_eq!(get(&app, &uri, cookie).await.0, StatusCode::OK);
}

#[sqlx::test]
async fn an_audio_answer_is_checked_and_its_content_stays_on_the_server(pool: PgPool) {
    let fixture = Fixture::new();
    let (app, speaker) = loaded(&pool, &fixture).await;

    // An approve needs both scores and the wrong-sound answer.
    for body in [
        audio("approve", None, Some(4), Some(false)),
        audio("approve", Some(4), None, Some(false)),
        audio("approve", Some(4), Some(4), None),
        audio("approve", Some(0), Some(4), Some(false)),
        audio("not_approve", Some(6), None, None),
        json!({ "kind": "audio" }),
        json!({ "kind": "audio", "verdict": "reject" }),
        json!({ "kind": "audio", "verdict": "not_approve", "text": "bad" }),
        json!({ "kind": "audio", "verdict": "not_approve", "choice": "yes" }),
        json!({ "kind": "not_sure", "verdict": "not_approve" }),
        json!({ "kind": "skipped", "correct_sounds": 3 }),
    ] {
        let reply = speaker.answer(&app, 1, 1, body.clone()).await;
        assert_eq!(reply.status, StatusCode::UNPROCESSABLE_ENTITY, "{body}");
        assert_eq!(reply.body["error"], "invalid_body", "{body}");
    }
    for body in [
        json!({ "kind": "choice", "choice": "yes" }),
        json!({ "kind": "other", "text": "amma" }),
        json!({ "kind": "text", "text": "amma" }),
    ] {
        let reply = speaker.answer(&app, 1, 1, body).await;
        assert_error(&reply, StatusCode::UNPROCESSABLE_ENTITY, "invalid_choice");
    }
    assert_eq!(count(&pool, "review_answers").await, 0);

    let reply = speaker.answer(&app, 1, 1, approve()).await;
    assert_eq!(reply.status, StatusCode::CREATED, "{}", reply.body);
    let item = speaker.item(1).await;
    let saved = json!({ "client_answer_id": key(1), "item_id": item, "latest": true });
    assert_eq!(reply.body, saved);
    // A repeat stores nothing and gives no content back.
    let reply = speaker.answer(&app, 1, 1, approve()).await;
    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(reply.body, saved);
    for other in [
        audio("not_approve", Some(5), Some(4), Some(false)),
        audio("approve", Some(4), Some(4), Some(false)),
        audio("approve", Some(5), Some(5), Some(false)),
        audio("approve", Some(5), Some(4), Some(true)),
    ] {
        let reply = speaker.answer(&app, 1, 1, other).await;
        assert_error(&reply, StatusCode::CONFLICT, "idempotency_conflict");
    }
    assert_eq!(count(&pool, "review_answers").await, 1);

    // A "not approve" needs no score, and a skip counts as answered.
    let reply = speaker
        .answer(&app, 2, 2, audio("not_approve", None, None, None))
        .await;
    assert_eq!(reply.status, StatusCode::CREATED, "{}", reply.body);
    let reply = speaker
        .answer(&app, 3, 3, json!({ "kind": "skipped" }))
        .await;
    assert_eq!(reply.status, StatusCode::CREATED, "{}", reply.body);

    let body = get_json(&app, &items_uri(speaker.assignment), &speaker.cookie).await;
    let items = body["audio"]["items"].as_array().unwrap();
    for (index, n) in [(0, 1), (1, 2), (2, 3)] {
        assert_eq!(items[index]["client_answer_id"], key(n));
        assert_eq!(items[index]["state"], "sent");
    }
    let text = body.to_string();
    for content in [
        "approve",
        "verdict",
        "wrong_sound",
        "skipped",
        "kind\":\"audio",
    ] {
        assert!(!text.contains(content), "{content} in {text}");
    }
    let queue = get_json(&app, "/api/v1/review/queue", &speaker.cookie).await;
    let row = &queue["assignments"][0];
    assert_eq!(
        (&row["answered"], &row["skipped"], &row["left"]),
        (&json!(3), &json!(0), &json!(4))
    );

    // No comment on a clip, also not on an exported one.
    let reply = speaker.comment(&app, 4, 1, "a comment").await;
    assert_error(&reply, StatusCode::CONFLICT, "comment_limit");
    assert_blind(&fixture, reply.body.to_string().as_bytes());
    speaker.mark(1).await;
    let reply = speaker.comment(&app, 4, 1, "a comment").await;
    assert_error(&reply, StatusCode::CONFLICT, "comment_limit");
    assert_eq!(count(&pool, "review_comments").await, 0);

    // A text item takes no audio answer.
    let text_reviewer = reviewer(&app, &pool, "ravi", "900").await;
    let reply = text_reviewer.answer(&app, 5, 1, approve()).await;
    assert_error(&reply, StatusCode::UNPROCESSABLE_ENTITY, "invalid_choice");
    // Another reviewer cannot answer a clip of this one.
    let body = speaker.body(1, approve()).await;
    let reply = text_reviewer
        .put(&app, &common::review::answer_uri(&key(6)), &body)
        .await;
    assert_error(&reply, StatusCode::NOT_FOUND, "not_found");
}

async fn export(pool: &PgPool) -> Option<Value> {
    let mut out = Vec::new();
    cli::create_export(pool, &mut out).await.unwrap();
    if out.is_empty() {
        return None;
    }
    let export: Value = serde_json::from_slice(&out).unwrap();
    let errors: Vec<String> = schema("review-export")
        .iter_errors(&export)
        .map(|error| format!("{error} at {}", error.instance_path()))
        .collect();
    assert_eq!(errors, Vec::<String>::new(), "{export}");
    Some(export)
}

/// The answers of the export example, sent as a reviewer sends them.
async fn answer_the_example(app: &Router, speaker: &Reviewer) {
    let mut forked = audio("not_approve", None, None, None);
    forked["replaces"] = json!(key(99));
    for (n, position, body) in [
        (1, 1, approve()),
        (2, 2, audio("not_approve", Some(1), Some(1), Some(true))),
        (3, 4, json!({ "kind": "skipped" })),
        (4, 5, forked),
        (5, 7, json!({ "kind": "not_sure" })),
    ] {
        let reply = speaker.answer(app, n, position, body).await;
        assert_eq!(reply.status, StatusCode::CREATED, "{}", reply.body);
    }
    // A newer answer of position 2 replaces the first one. The export has the
    // newer one only.
    let mut newer = audio("not_approve", Some(2), Some(3), Some(true));
    newer["replaces"] = json!(key(2));
    let reply = speaker.answer(app, 6, 2, newer).await;
    assert_eq!(reply.status, StatusCode::CREATED, "{}", reply.body);
}

#[sqlx::test]
async fn an_audio_set_is_exported_after_its_close(pool: PgPool) {
    let fixture = Fixture::new();
    let (app, speaker) = loaded(&pool, &fixture).await;
    answer_the_example(&app, &speaker).await;
    assert_eq!(export(&pool).await, None, "the set is open");

    cli::close_set(&pool, "A900").await.unwrap();
    let first = export(&pool).await.unwrap();
    let mut expected = read_json("content/fixtures/review-portal/audio-review-export.example.json");
    let closed_at: String = sqlx::query_scalar(
        "SELECT to_char(closed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"')
         FROM review_sets",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    expected["sets"][0]["closed_at"] = json!(closed_at);
    assert_eq!(first["sets"], expected["sets"]);
    assert_eq!(export(&pool).await, None, "one export");

    let id: Uuid = first["export_id"].as_str().unwrap().parse().unwrap();
    cli::void_export(&pool, id).await.unwrap();
    let again = export(&pool).await.unwrap();
    assert_eq!(again["sets"], first["sets"]);
}

/// Text sets come first, then audio sets, each by its number.
#[sqlx::test]
async fn sets_are_in_the_order_of_their_batch_numbers(pool: PgPool) {
    let fixture = Fixture::new();
    let app = fixture.app(&pool);
    let speaker = account(&app, &pool, "lata", "ns-1").await;
    for number in ["A10", "A2"] {
        let text = fixture
            .set
            .to_string()
            .replace("A900-", &format!("{number}-"));
        let mut set: Value = serde_json::from_str(&text).unwrap();
        set["batch_number"] = json!(number);
        set["batch"] = json!(format!("2026-12-15-audio-batch-{number}"));
        cli::load_review_set(&pool, set.to_string().as_bytes(), Some(&fixture.dir))
            .await
            .unwrap();
    }
    load(&pool, "900", "1").await;
    load(&pool, "3", "1").await;

    let queue = get_json(&app, "/api/v1/review/queue", &speaker.cookie).await;
    let numbers: Vec<&str> = queue["assignments"]
        .as_array()
        .unwrap()
        .iter()
        .map(|row| row["batch_number"].as_str().unwrap())
        .collect();
    assert_eq!(numbers, ["3", "900", "A2", "A10"]);

    for (n, number) in ["A10", "A2", "900", "3"].into_iter().enumerate() {
        let on = speaker.on(assignment(&pool, number).await);
        let reply = on
            .answer(
                &app,
                u32::try_from(n).unwrap(),
                1,
                json!({ "kind": "not_sure" }),
            )
            .await;
        assert_eq!(reply.status, StatusCode::CREATED, "{}", reply.body);
        cli::close_set(&pool, number).await.unwrap();
    }
    let export = export(&pool).await.unwrap();
    let numbers: Vec<&str> = export["sets"]
        .as_array()
        .unwrap()
        .iter()
        .map(|set| set["batch_number"].as_str().unwrap())
        .collect();
    assert_eq!(numbers, ["3", "900", "A2", "A10"]);
}

#[sqlx::test]
async fn the_down_step_removes_the_audio_sets_only(pool: PgPool) {
    let fixture = Fixture::new();
    let (app, speaker) = loaded(&pool, &fixture).await;
    answer_the_example(&app, &speaker).await;
    cli::close_set(&pool, "A900").await.unwrap();
    export(&pool).await.unwrap();
    let text = speaker.on(load(&pool, "900", "1").await);
    let reply = text.answer(&app, 7, 1, json!({ "kind": "not_sure" })).await;
    assert_eq!(reply.status, StatusCode::CREATED, "{}", reply.body);

    let migrator = sqlx::migrate!("./migrations");
    migrator.undo(&pool, 20_261_213_010_030).await.unwrap();
    for (table, rows) in [
        ("review_sets", 1),
        ("review_assignments", 1),
        ("review_answers", 1),
        ("review_exported_marks", 0),
    ] {
        assert_eq!(count(&pool, table).await, rows, "{table}");
    }
    migrator.run(&pool).await.unwrap();
    assert_eq!(count(&pool, "review_clips").await, 0);
}
