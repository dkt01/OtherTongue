//! The payload checks of the event types. Each check validates the payload with
//! a schema file in `schemas/events/` (`docs/specs/progress.md` section 2). The
//! files are part of the binary. A rule that a JSON Schema cannot express, for
//! example a real calendar date, belongs in Rust (see `occurredAt` in
//! [`super`]).

use std::sync::LazyLock;

use jsonschema::Validator;
use serde_json::{Map, Value};

/// A schema file that does not compile.
#[derive(Debug, Clone, thiserror::Error)]
#[error("event schema {file} does not compile: {reason}")]
pub struct SchemaError {
    file: &'static str,
    reason: String,
}

const LESSON_V1: &str = include_str!("../../../../schemas/events/lesson.v1.schema.json");
const SRS_REVIEWED_V1: &str =
    include_str!("../../../../schemas/events/srs.reviewed.v1.schema.json");
const SRS_REVIEWED_V2: &str =
    include_str!("../../../../schemas/events/srs.reviewed.v2.schema.json");
const ONBOARDING_V1: &str =
    include_str!("../../../../schemas/events/onboarding.done.v1.schema.json");
const FEATURE_V1: &str = include_str!("../../../../schemas/events/feature.unlocked.v1.schema.json");
const RELEASE_SEEN_V1: &str =
    include_str!("../../../../schemas/events/release.seen.v1.schema.json");
const SETTING_CHANGED_V1: &str =
    include_str!("../../../../schemas/events/setting.changed.v1.schema.json");

/// The compiled schema files.
struct Schemas {
    lesson: Validator,
    srs_reviewed: Validator,
    srs_reviewed_v2: Validator,
    onboarding_done: Validator,
    feature_unlocked: Validator,
    release_seen: Validator,
    setting_changed: Validator,
}

static SCHEMAS: LazyLock<Result<Schemas, SchemaError>> = LazyLock::new(|| {
    Ok(Schemas {
        lesson: compile("lesson.v1", LESSON_V1)?,
        srs_reviewed: compile("srs.reviewed.v1", SRS_REVIEWED_V1)?,
        srs_reviewed_v2: compile("srs.reviewed.v2", SRS_REVIEWED_V2)?,
        onboarding_done: compile("onboarding.done.v1", ONBOARDING_V1)?,
        feature_unlocked: compile("feature.unlocked.v1", FEATURE_V1)?,
        release_seen: compile("release.seen.v1", RELEASE_SEEN_V1)?,
        setting_changed: compile("setting.changed.v1", SETTING_CHANGED_V1)?,
    })
});

fn compile(file: &'static str, source: &str) -> Result<Validator, SchemaError> {
    let error = |reason: String| SchemaError { file, reason };
    let schema: Value = serde_json::from_str(source).map_err(|err| error(err.to_string()))?;
    jsonschema::validator_for(&schema).map_err(|err| error(err.to_string()))
}

/// Compile the schema files. The server calls it before it serves, so that a bad
/// file stops the start and no request meets it.
pub fn warm_up() -> Result<(), SchemaError> {
    SCHEMAS.as_ref().map(|_| ()).map_err(Clone::clone)
}

/// True if `payload` matches the schema. It is false if the files do not
/// compile, which [`warm_up`] and the tests rule out.
fn matches(schema: fn(&Schemas) -> &Validator, payload: &Map<String, Value>) -> bool {
    // The validator takes a `Value`. An event is 4 KiB at most.
    let payload = Value::Object(payload.clone());
    SCHEMAS
        .as_ref()
        .is_ok_and(|schemas| schema(schemas).is_valid(&payload))
}

/// The check of `onboarding.done` v1.
pub(super) fn onboarding_done_v1(payload: &Map<String, Value>) -> bool {
    matches(|schemas| &schemas.onboarding_done, payload)
}

/// The check of `feature.unlocked` v1.
pub(super) fn feature_unlocked_v1(payload: &Map<String, Value>) -> bool {
    matches(|schemas| &schemas.feature_unlocked, payload)
}

/// The check of `release.seen` v1.
pub(super) fn release_seen_v1(payload: &Map<String, Value>) -> bool {
    matches(|schemas| &schemas.release_seen, payload)
}

/// The check of `setting.changed` v1.
pub(super) fn setting_changed_v1(payload: &Map<String, Value>) -> bool {
    matches(|schemas| &schemas.setting_changed, payload)
}

/// The check of `lesson.started`, `lesson.completed` and `lesson.reset` v1.
pub(super) fn lesson_v1(payload: &Map<String, Value>) -> bool {
    matches(|schemas| &schemas.lesson, payload)
}

/// The check of `srs.reviewed` v1.
pub(super) fn srs_reviewed_v1(payload: &Map<String, Value>) -> bool {
    matches(|schemas| &schemas.srs_reviewed, payload)
}

/// The check of `srs.reviewed` v2: an answer that used letter names.
pub(super) fn srs_reviewed_v2(payload: &Map<String, Value>) -> bool {
    matches(|schemas| &schemas.srs_reviewed_v2, payload)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    const SPEC: &str = include_str!("../../../../docs/specs/progress.md");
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
    fn the_schema_files_compile() {
        assert!(warm_up().is_ok());
    }

    #[test]
    fn a_bad_schema_is_an_error_that_names_the_file() {
        for source in ["{", r#"{ "type": 1 }"#, r##"{ "$ref": "#/$defs/none" }"##] {
            let error = compile("test.v1", source).unwrap_err().to_string();
            assert!(error.starts_with("event schema test.v1 "), "{error}");
        }
    }

    #[test]
    fn an_onboarding_payload_is_empty_and_a_feature_payload_names_the_dictionary() {
        let cases = [
            (json!({}), true, false),
            (json!({"extra": true}), false, false),
            (json!({"feature": "dictionary"}), false, true),
            (json!({"feature": "typing-preview"}), false, false),
            (json!({"feature": null}), false, false),
            (json!({"feature": ["dictionary"]}), false, false),
            (
                json!({"feature": "dictionary", "extra": null}),
                false,
                false,
            ),
        ];
        for (payload, onboarding, feature) in cases {
            let fields = payload.as_object().unwrap();
            assert_eq!(onboarding_done_v1(fields), onboarding, "{payload}");
            assert_eq!(feature_unlocked_v1(fields), feature, "{payload}");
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

    /// Each ASCII character after `a`, and each length around the limits, with
    /// whether `^[a-z0-9-]{1,64}$` matches it.
    fn swept_ids() -> impl Iterator<Item = (String, bool)> {
        let characters = (0..128_u8).map(char::from).map(|c| {
            let good = c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-';
            (format!("a{c}"), good)
        });
        let lengths = (0..=70).map(|length| ("a".repeat(length), (1..=64).contains(&length)));
        characters.chain(lengths)
    }

    #[test]
    fn a_lesson_id_has_only_the_characters_and_lengths_of_the_pattern() {
        for (id, good) in swept_ids() {
            let payload = json!({ "lessonId": id });
            assert_eq!(passes(&payload), good, "{payload}");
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
    fn the_ids_of_an_srs_payload_follow_the_pattern() {
        for (id, good) in swept_ids() {
            for field in ["itemRef", "lessonId"] {
                let payload = review_with(field, json!(id));
                assert_eq!(srs_passes(&payload), good, "{payload}");
            }
        }
    }

    /// `docs/specs/progress.md` section 2, rule 3 for the schema files.
    #[test]
    fn the_srs_reviewed_v2_schema_file_is_the_block_of_the_spec() {
        let block = spec_block("`srs.reviewed` v2 (ADR-0011 section 4, rules 5 to 7)");
        assert_eq!(SRS_REVIEWED_V2, block);
    }

    fn srs_v2_passes(payload: &Value) -> bool {
        srs_reviewed_v2(payload.as_object().unwrap())
    }

    /// Adds `variant` `non-visual` to a v1 payload, which makes it a v2 payload.
    fn non_visual(mut payload: Value) -> Value {
        payload["variant"] = json!("non-visual");
        payload
    }

    /// ADR-0011 section 4, rule 5: never `recall`, and one facet is `script`.
    #[test]
    fn a_v2_payload_is_not_recall_and_has_one_script_facet() {
        for payload in combinations().into_iter().map(non_visual) {
            let (quiz, prompt, answer) = (
                &payload["quizType"],
                &payload["promptFacet"],
                &payload["answerFacet"],
            );
            let good = quiz != "recall" && (prompt == "script") != (answer == "script");
            assert_eq!(srs_v2_passes(&payload), good, "{payload}");
        }
    }

    #[test]
    fn a_v2_payload_with_a_missing_extra_or_bad_field_fails() {
        assert!(srs_v2_passes(&non_visual(review())));
        for payload in bad_reviews() {
            let payload = non_visual(payload);
            assert!(!srs_v2_passes(&payload), "{payload}");
        }
        // No `variant`, `Variant` in its place, or a value other than the one
        // constant.
        assert!(!srs_v2_passes(&review()));
        let renamed = review_with("Variant", json!("non-visual"));
        assert!(!srs_v2_passes(&renamed), "{renamed}");
        for value in [
            json!(null),
            json!(true),
            json!(""),
            json!("visual"),
            json!("Non-Visual"),
            json!("non-visual\n"),
            json!(["non-visual"]),
        ] {
            let payload = review_with("variant", value);
            assert!(!srs_v2_passes(&payload), "{payload}");
        }
    }

    #[test]
    fn the_ids_of_a_v2_payload_follow_the_pattern() {
        for (id, good) in swept_ids() {
            for field in ["itemRef", "lessonId"] {
                let payload = non_visual(review_with(field, json!(id)));
                assert_eq!(srs_v2_passes(&payload), good, "{payload}");
            }
        }
    }

    #[test]
    fn a_v1_payload_takes_no_variant() {
        assert!(srs_passes(&review()));
        assert!(!srs_passes(&non_visual(review())));
    }

    /// `docs/specs/progress.md` section 2, rule 3 for the schema files.
    #[test]
    fn the_release_seen_schema_file_is_the_block_of_the_spec() {
        assert_eq!(RELEASE_SEEN_V1, spec_block("`release.seen` v1:"));
    }

    fn release_passes(payload: &Value) -> bool {
        release_seen_v1(payload.as_object().unwrap())
    }

    #[test]
    fn a_release_version_in_the_tag_form_passes() {
        for version in [
            "0.0.0",
            "0.1.0",
            "1.20.300",
            "0.1.0-alpha.3",
            "0.1.0-alpha.10",
            "9999.9999.9999-alpha.9999",
        ] {
            assert!(release_passes(&json!({ "version": version })), "{version}");
        }
    }

    #[test]
    fn a_release_payload_with_a_missing_extra_or_bad_field_fails() {
        let bad_versions = [
            "",
            "v0.1.0",
            "0.1",
            "0.1.0.0",
            "01.0.0",
            "0.01.0",
            "0.0.01",
            "10000.0.0",
            "0.10000.0",
            "0.0.10000",
            "0.1.0-alpha",
            "0.1.0-alpha.0",
            "0.1.0-alpha.01",
            "0.1.0-alpha.10000",
            "0.1.0-beta.1",
            "0.1.0-Alpha.1",
            "0.1.0+build",
            "0-1-0",
            " 0.1.0",
            "0.1.0 ",
            "0.1.0\n",
            "\n0.1.0",
            // A digit that is not ASCII.
            "0.1.\u{0c67}",
        ];
        for version in bad_versions {
            assert!(
                !release_passes(&json!({ "version": version })),
                "{version:?}"
            );
        }
        for payload in [
            json!({}),
            json!({ "Version": "0.1.0" }),
            json!({ "version": "0.1.0", "extra": null }),
            json!({ "version": null }),
            json!({ "version": 1 }),
            json!({ "version": ["0.1.0"] }),
        ] {
            assert!(!release_passes(&payload), "{payload}");
        }
    }

    /// `docs/specs/progress.md` section 2, rule 3 for the schema files.
    #[test]
    fn the_setting_changed_schema_file_is_the_block_of_the_spec() {
        assert_eq!(SETTING_CHANGED_V1, spec_block("`setting.changed` v1:"));
    }

    fn setting_passes(payload: &Value) -> bool {
        setting_changed_v1(payload.as_object().unwrap())
    }

    #[test]
    fn a_setting_payload_with_one_setting_passes() {
        for payload in [
            json!({ "dailyGoal": 0 }),
            json!({ "dailyGoal": 10 }),
            json!({ "dailyGoal": 20 }),
            json!({ "dailyGoal": 30 }),
            json!({ "showDayCount": true }),
            json!({ "showDayCount": false }),
            json!({ "dayNoteSeen": true }),
        ] {
            assert!(setting_passes(&payload), "{payload}");
        }
    }

    #[test]
    fn a_setting_payload_with_no_two_extra_or_bad_fields_fails() {
        for payload in [
            json!({}),
            json!({ "dailyGoal": 10, "showDayCount": true }),
            json!({ "showDayCount": true, "dayNoteSeen": true }),
            json!({ "dailyGoal": 10, "dayNoteSeen": true }),
            json!({ "dailyGoal": 10, "extra": null }),
            json!({ "extra": true }),
            json!({ "DailyGoal": 10 }),
            json!({ "dailyGoal": 15 }),
            json!({ "dailyGoal": -10 }),
            json!({ "dailyGoal": 40 }),
            json!({ "dailyGoal": 10.5 }),
            json!({ "dailyGoal": "20" }),
            json!({ "dailyGoal": false }),
            json!({ "dailyGoal": null }),
            json!({ "dailyGoal": [10] }),
            json!({ "showDayCount": 0 }),
            json!({ "showDayCount": "false" }),
            json!({ "showDayCount": null }),
            json!({ "dayNoteSeen": false }),
            json!({ "dayNoteSeen": 1 }),
            json!({ "dayNoteSeen": "true" }),
            json!({ "dayNoteSeen": null }),
        ] {
            assert!(!setting_passes(&payload), "{payload}");
        }
    }
}
