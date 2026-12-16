//! The payload checks of the event types. Each check is the Rust form of a schema
//! file in `schemas/events/` (`docs/specs/progress.md` section 2). The server
//! does not read the files. The tests hold each check to its file.

use serde_json::{Map, Value};

/// The empty `onboarding.done` v1 payload.
pub(super) fn onboarding_done_v1(payload: &Map<String, Value>) -> bool {
    payload.is_empty()
}

/// The `feature.unlocked` v1 payload names the dictionary only.
pub(super) fn feature_unlocked_v1(payload: &Map<String, Value>) -> bool {
    payload.len() == 1 && payload.get("feature").and_then(Value::as_str) == Some("dictionary")
}

/// The check of `lesson.started`, `lesson.completed` and `lesson.reset` v1:
/// `lessonId` and no other field (`lesson.v1.schema.json`).
pub(super) fn lesson_v1(payload: &Map<String, Value>) -> bool {
    payload.len() == 1 && payload.get("lessonId").is_some_and(is_id)
}

/// The check of `srs.reviewed` v1 (`srs.reviewed.v1.schema.json`): these six
/// fields and no other. The two facets differ, and for `recall` the answer facet
/// is `script`.
pub(super) fn srs_reviewed_v1(payload: &Map<String, Value>) -> bool {
    const QUIZ_TYPES: &[&str] = &["recognition", "recall", "listening", "matching"];
    const FACETS: &[&str] = &["script", "audio", "gloss", "romanization"];
    const GRADES: &[&str] = &["correct", "hint", "wrong"];
    let id = |field| payload.get(field).is_some_and(is_id);
    let one_of = |field, values: &[&str]| {
        payload
            .get(field)
            .and_then(Value::as_str)
            .filter(|value| values.contains(value))
    };
    let (Some(quiz), Some(prompt), Some(answer)) = (
        one_of("quizType", QUIZ_TYPES),
        one_of("promptFacet", FACETS),
        one_of("answerFacet", FACETS),
    ) else {
        return false;
    };
    payload.len() == 6
        && id("itemRef")
        && id("lessonId")
        && prompt != answer
        && (quiz != "recall" || answer == "script")
        && one_of("grade", GRADES).is_some()
}

/// A string that matches `^[a-z0-9-]{1,64}$`.
fn is_id(value: &Value) -> bool {
    value.as_str().is_some_and(|id| {
        (1..=64).contains(&id.len())
            && id
                .bytes()
                .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'-')
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    const SPEC: &str = include_str!("../../../../docs/specs/progress.md");
    const LESSON_V1: &str = include_str!("../../../../schemas/events/lesson.v1.schema.json");
    const SRS_REVIEWED_V1: &str =
        include_str!("../../../../schemas/events/srs.reviewed.v1.schema.json");
    const ONBOARDING_V1: &str =
        include_str!("../../../../schemas/events/onboarding.done.v1.schema.json");
    const FEATURE_V1: &str =
        include_str!("../../../../schemas/events/feature.unlocked.v1.schema.json");

    /// The first JSON block of the spec after the text `lead`.
    fn spec_block(lead: &str) -> &'static str {
        let after = &SPEC[SPEC.find(lead).unwrap()..];
        let block = &after[after.find("```json\n").unwrap() + "```json\n".len()..];
        &block[..block.find("```").unwrap()]
    }

    #[test]
    fn onboarding_and_feature_schema_files_match_the_spec() {
        assert_eq!(ONBOARDING_V1, spec_block("`onboarding.done` v1:"));
        assert_eq!(FEATURE_V1, spec_block("`feature.unlocked` v1:"));
    }

    #[test]
    fn onboarding_and_feature_checks_match_their_schemas() {
        let cases = [
            json!({}),
            json!({"extra": true}),
            json!({"feature": "dictionary"}),
            json!({"feature": "typing-preview"}),
            json!({"feature": null}),
            json!({"feature": ["dictionary"]}),
            json!({"feature": "dictionary", "extra": null}),
        ];
        for (source, check) in [
            (
                ONBOARDING_V1,
                onboarding_done_v1 as fn(&Map<String, Value>) -> bool,
            ),
            (FEATURE_V1, feature_unlocked_v1),
        ] {
            let schema: Value = serde_json::from_str(source).unwrap();
            let schema = jsonschema::validator_for(&schema).unwrap();
            for payload in &cases {
                assert_eq!(
                    check(payload.as_object().unwrap()),
                    schema.is_valid(payload),
                    "{payload}"
                );
            }
        }
    }

    /// `docs/specs/progress.md` section 2, rule 3 for the schema files.
    #[test]
    fn the_lesson_schema_file_is_the_block_of_the_spec() {
        let block = spec_block("`lesson.started` v1, `lesson.completed` v1 and `lesson.reset` v1");
        assert_eq!(LESSON_V1, block);
    }

    fn passes(payload: &Value) -> bool {
        lesson_v1(payload.as_object().unwrap())
    }

    fn good() -> Vec<Value> {
        ["a", "te-lesson-1", "0", "-", &"a".repeat(64)]
            .map(|id| json!({ "lessonId": id }))
            .to_vec()
    }

    fn bad() -> Vec<Value> {
        vec![
            json!({}),
            json!({ "lessonid": "te-1" }),
            json!({ "lessonId": "te-1", "score": 80 }),
            json!({ "lessonId": "te-1", "extra": null }),
            json!({ "lessonId": 1 }),
            json!({ "lessonId": null }),
            json!({ "lessonId": ["te-1"] }),
            json!({ "lessonId": "" }),
            json!({ "lessonId": "a".repeat(65) }),
            json!({ "lessonId": "Te-Lesson-1" }),
            json!({ "lessonId": "te_1" }),
            json!({ "lessonId": "te 1" }),
            json!({ "lessonId": "te-1\n" }),
            json!({ "lessonId": "\nte-1" }),
            // A digit and a letter that are not ASCII.
            json!({ "lessonId": "te-\u{0c67}" }),
            json!({ "lessonId": "t\u{e9}" }),
        ]
    }

    #[test]
    fn a_lesson_id_of_1_to_64_characters_passes() {
        for payload in good() {
            assert!(passes(&payload), "{payload}");
        }
    }

    #[test]
    fn a_lesson_payload_with_an_extra_or_bad_field_fails() {
        for payload in bad() {
            assert!(!passes(&payload), "{payload}");
        }
    }

    #[test]
    fn the_lesson_check_agrees_with_the_schema_file() {
        let schema: Value = serde_json::from_str(LESSON_V1).unwrap();
        let schema = jsonschema::validator_for(&schema).unwrap();
        // Each ASCII character, and each length around the limits.
        let characters = (0..128_u8).map(|byte| format!("a{}", char::from(byte)));
        let lengths = (0..=70).map(|length| "a".repeat(length));
        let ids = characters
            .chain(lengths)
            .map(|id| json!({ "lessonId": id }));
        for payload in ids.chain(good()).chain(bad()) {
            assert_eq!(passes(&payload), schema.is_valid(&payload), "{payload}");
        }
    }

    /// `docs/specs/progress.md` section 2, rule 3 for the schema files.
    #[test]
    fn the_srs_reviewed_schema_file_is_the_block_of_the_spec() {
        let block = spec_block("`srs.reviewed` v1. This copy follows");
        assert_eq!(SRS_REVIEWED_V1, block);
    }

    const QUIZ_TYPES: [&str; 4] = ["recognition", "recall", "listening", "matching"];
    const FACETS: [&str; 4] = ["script", "audio", "gloss", "romanization"];
    const GRADES: [&str; 3] = ["correct", "hint", "wrong"];

    fn srs_passes(payload: &Value) -> bool {
        srs_reviewed_v1(payload.as_object().unwrap())
    }

    /// A good `srs.reviewed` payload.
    fn review() -> Value {
        json!({
            "itemRef": "te-word-1",
            "quizType": "recognition",
            "promptFacet": "script",
            "answerFacet": "gloss",
            "grade": "correct",
            "lessonId": "te-lesson-1",
        })
    }

    /// [`review`] with `value` in `field`.
    fn review_with(field: &str, value: Value) -> Value {
        let mut payload = review();
        payload[field] = value;
        payload
    }

    /// Each combination of the enum values.
    fn combinations() -> Vec<Value> {
        let mut all = Vec::new();
        for quiz in QUIZ_TYPES {
            for prompt in FACETS {
                for answer in FACETS {
                    for grade in GRADES {
                        let mut payload = review();
                        payload["quizType"] = json!(quiz);
                        payload["promptFacet"] = json!(prompt);
                        payload["answerFacet"] = json!(answer);
                        payload["grade"] = json!(grade);
                        all.push(payload);
                    }
                }
            }
        }
        all
    }

    /// Payloads with a missing, extra or bad field.
    fn bad_reviews() -> Vec<Value> {
        let mut bad = vec![json!({})];
        let fields = [
            "itemRef",
            "quizType",
            "promptFacet",
            "answerFacet",
            "grade",
            "lessonId",
        ];
        for field in fields {
            let mut missing = review();
            missing.as_object_mut().unwrap().remove(field);
            // Six fields again, so a check of the count alone does not catch it.
            let mut renamed = missing.clone();
            renamed["extra"] = review()[field].clone();
            bad.extend([missing, renamed]);
            for value in [
                json!(null),
                json!(1),
                json!(true),
                json!([review()[field].clone()]),
                json!({}),
                json!(""),
                json!("Script"),
                json!("skipped"),
                json!("a_b"),
                json!("te-1\n"),
                json!("a".repeat(65)),
            ] {
                // `skipped` is a good ID, but not a value of an enum.
                if value == "skipped" && ["itemRef", "lessonId"].contains(&field) {
                    continue;
                }
                bad.push(review_with(field, value));
            }
        }
        bad.push(review_with("score", json!(80)));
        bad.push(review_with("extra", json!(null)));
        bad
    }

    #[test]
    fn an_srs_payload_needs_two_facets_and_a_script_answer_for_recall() {
        for payload in combinations() {
            let (quiz, prompt, answer) = (
                &payload["quizType"],
                &payload["promptFacet"],
                &payload["answerFacet"],
            );
            let good = prompt != answer && (quiz != "recall" || answer == "script");
            assert_eq!(srs_passes(&payload), good, "{payload}");
        }
    }

    #[test]
    fn an_srs_payload_with_a_missing_extra_or_bad_field_fails() {
        assert!(srs_passes(&review()));
        for payload in bad_reviews() {
            assert!(!srs_passes(&payload), "{payload}");
        }
    }

    #[test]
    fn the_srs_reviewed_check_agrees_with_the_schema_file() {
        let schema: Value = serde_json::from_str(SRS_REVIEWED_V1).unwrap();
        let schema = jsonschema::validator_for(&schema).unwrap();
        // Each ASCII character, and each length around the limits, in both IDs.
        let characters = (0..128_u8).map(|byte| format!("a{}", char::from(byte)));
        let lengths = (0..=70).map(|length| "a".repeat(length));
        let ids = characters
            .chain(lengths)
            .flat_map(|id| ["itemRef", "lessonId"].map(|field| review_with(field, json!(id))));
        for payload in ids.chain(combinations()).chain(bad_reviews()) {
            assert_eq!(srs_passes(&payload), schema.is_valid(&payload), "{payload}");
        }
    }
}
