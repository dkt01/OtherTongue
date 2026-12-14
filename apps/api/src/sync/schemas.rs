//! The payload checks of the event types. Each check is the Rust form of a schema
//! file in `schemas/events/` (`docs/specs/progress.md` section 2). The server
//! does not read the files. The tests hold each check to its file.

use serde_json::{Map, Value};

/// The check of `lesson.started`, `lesson.completed` and `lesson.reset` v1:
/// `lessonId` and no other field (`lesson.v1.schema.json`).
pub(super) fn lesson_v1(payload: &Map<String, Value>) -> bool {
    payload.len() == 1 && payload.get("lessonId").is_some_and(is_id)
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

    /// The first JSON block of the spec after the text `lead`.
    fn spec_block(lead: &str) -> &'static str {
        let after = &SPEC[SPEC.find(lead).unwrap()..];
        let block = &after[after.find("```json\n").unwrap() + "```json\n".len()..];
        &block[..block.find("```").unwrap()]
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
}
