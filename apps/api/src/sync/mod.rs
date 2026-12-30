//! The event log of each user and its sync rules (ADR-0002, "Sync protocol";
//! `docs/specs/sync.md`). The routes are in `routes/sync.rs`.

pub mod limits;
mod schemas;
pub mod store;

pub use schemas::{SchemaError, warm_up};

use serde::{Deserialize, Serialize, de::IgnoredAny};
use serde_json::{Map, Value};
use utoipa::ToSchema;
use uuid::Uuid;

use crate::sync::limits::{PushSlots, RateLimiter};

/// Most events in one push.
pub const MAX_PUSH_EVENTS: usize = 100;
/// Most events in one page of a pull.
pub const MAX_PAGE_EVENTS: u32 = 500;
/// Largest event, as compact JSON.
pub const MAX_EVENT_BYTES: usize = 4096;

/// One `(type, v)` that the server accepts, with the check of its payload.
#[derive(Debug, Clone, Copy)]
pub struct EventType {
    /// The `type` field, for example `lesson.started`.
    pub name: &'static str,
    /// The payload version.
    pub v: i16,
    /// True if the payload matches the schema. The check must refuse extra
    /// fields, free text and numbers out of range (ADR-0002 event rule 4).
    pub check: fn(&Map<String, Value>) -> bool,
}

/// The event types of this server (`docs/specs/progress.md` section 2). An event
/// of another type or version gets `unknown_type_or_version`, which is
/// retryable, so the app keeps it.
pub const EVENT_TYPES: &[EventType] = &[
    EventType {
        name: "lesson.started",
        v: 1,
        check: schemas::lesson_v1,
    },
    EventType {
        name: "lesson.completed",
        v: 1,
        check: schemas::lesson_v1,
    },
    EventType {
        name: "lesson.reset",
        v: 1,
        check: schemas::lesson_v1,
    },
    EventType {
        name: "srs.reviewed",
        v: 1,
        check: schemas::srs_reviewed_v1,
    },
    EventType {
        name: "srs.reviewed",
        v: 2,
        check: schemas::srs_reviewed_v2,
    },
    EventType {
        name: "onboarding.done",
        v: 1,
        check: schemas::onboarding_done_v1,
    },
    EventType {
        name: "feature.unlocked",
        v: 1,
        check: schemas::feature_unlocked_v1,
    },
    EventType {
        name: "release.seen",
        v: 1,
        check: schemas::release_seen_v1,
    },
    EventType {
        name: "setting.changed",
        v: 1,
        check: schemas::setting_changed_v1,
    },
];

/// What the sync routes need from [`crate::state::AppState`].
#[derive(Debug, Clone)]
pub struct SyncState {
    /// The accepted event types.
    pub event_types: &'static [EventType],
    /// The request rate counters.
    pub rate: RateLimiter,
    /// The users with a push in progress.
    pub slots: PushSlots,
}

impl Default for SyncState {
    fn default() -> Self {
        Self {
            event_types: EVENT_TYPES,
            rate: RateLimiter::default(),
            slots: PushSlots::default(),
        }
    }
}

/// Why the server did not store an event. ADR-0015 section 2, rule 2: this list
/// is complete for `/api/v1`. A new value needs `/api/v2`.
///
/// Retryable: `unknown_type_or_version` and `wrong_user`. The app keeps the event
/// in its outbox and sends it again. The other reasons are permanent: the app
/// removes the event from its outbox.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum RejectReason {
    /// Permanent. This user has an event with this `id` and other content.
    IdConflict,
    /// Permanent. A field of the event (not of `payload`) is missing, extra, of
    /// the wrong type or has a wrong format.
    InvalidEvent,
    /// Permanent. `payload` does not match the schema of its `(type, v)`: a
    /// missing or extra field, a wrong type or a value out of range.
    InvalidPayload,
    /// Permanent. The event is larger than 4 KiB.
    TooLarge,
    /// Retryable. The server does not know this `type` and `v`.
    UnknownTypeOrVersion,
    /// Retryable. `userId` is not the user of the session. The app sends the
    /// event again in a session of its user.
    WrongUser,
}

/// An event of a push that passed the checks of its envelope.
#[derive(Debug, PartialEq)]
pub struct Event {
    /// UUIDv7.
    pub id: Uuid,
    /// The install that made the event.
    pub device_id: Uuid,
    /// The `type` field.
    pub kind: String,
    /// The payload version.
    pub v: i16,
    /// The client time, as sent.
    pub occurred_at: String,
    /// The payload.
    pub payload: Map<String, Value>,
}

/// An event as the app sends it. Other fields are refused.
#[derive(Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct NewEvent {
    /// UUIDv7, lowercase with hyphens. The idempotency key.
    id: String,
    /// The user of the session.
    user_id: String,
    /// A UUID for each install, lowercase with hyphens.
    device_id: String,
    /// The event type.
    #[serde(rename = "type")]
    kind: String,
    /// The payload version, 1 or more.
    v: i16,
    /// The client time as `YYYY-MM-DDTHH:MM:SS.sssZ`.
    occurred_at: String,
    /// The payload of this `(type, v)`: IDs, numbers and enum values only.
    #[schema(value_type = Object)]
    payload: Value,
    /// The server ignores it and gives its own value.
    #[serde(default, rename = "serverSeq")]
    #[schema(value_type = Option<i64>)]
    _server_seq: IgnoredAny,
}

/// Check the size and the envelope of one event of `user_id`. It does not check
/// the type or the payload schema: [`check_payload`] does.
pub fn parse_event(value: Value, user_id: Uuid) -> Result<Event, RejectReason> {
    // Compact JSON, so the spacing of the request does not count.
    if value.to_string().len() > MAX_EVENT_BYTES {
        return Err(RejectReason::TooLarge);
    }
    let envelope: NewEvent =
        serde_json::from_value(value).map_err(|_| RejectReason::InvalidEvent)?;
    let id = canonical_uuid(&envelope.id)
        .filter(|id| id.get_version_num() == 7)
        .ok_or(RejectReason::InvalidEvent)?;
    let device_id = canonical_uuid(&envelope.device_id).ok_or(RejectReason::InvalidEvent)?;
    let owner = canonical_uuid(&envelope.user_id).ok_or(RejectReason::InvalidEvent)?;
    // PostgreSQL cannot store a NUL character in text.
    if envelope.v < 1 || envelope.kind.contains('\0') || !is_real_utc_time(&envelope.occurred_at) {
        return Err(RejectReason::InvalidEvent);
    }
    if owner != user_id {
        return Err(RejectReason::WrongUser);
    }
    // PostgreSQL cannot store a NUL character in `jsonb` either.
    let payload = match envelope.payload {
        Value::Object(payload) if !has_nul_field(&payload) => payload,
        _ => return Err(RejectReason::InvalidPayload),
    };
    Ok(Event {
        id,
        device_id,
        kind: envelope.kind,
        v: envelope.v,
        occurred_at: envelope.occurred_at,
        payload,
    })
}

/// Check the type, the version and the payload schema of an event.
pub fn check_payload(event: &Event, types: &[EventType]) -> Result<(), RejectReason> {
    let known = types
        .iter()
        .find(|t| t.name == event.kind && t.v == event.v)
        .ok_or(RejectReason::UnknownTypeOrVersion)?;
    if (known.check)(&event.payload) {
        Ok(())
    } else {
        Err(RejectReason::InvalidPayload)
    }
}

/// A UUID in the lowercase form with hyphens. Other forms are refused, because
/// a pull returns this form and the app compares IDs as text.
pub(crate) fn canonical_uuid(text: &str) -> Option<Uuid> {
    let id = Uuid::try_parse(text).ok()?;
    (id.hyphenated().to_string() == text).then_some(id)
}

fn has_nul(value: &Value) -> bool {
    match value {
        Value::String(text) => text.contains('\0'),
        Value::Array(items) => items.iter().any(has_nul),
        Value::Object(fields) => has_nul_field(fields),
        _ => false,
    }
}

fn has_nul_field(fields: &Map<String, Value>) -> bool {
    fields.iter().any(|(k, v)| k.contains('\0') || has_nul(v))
}

/// True for a real UTC time in the form `YYYY-MM-DDTHH:MM:SS.sssZ` with ASCII
/// digits (`docs/specs/progress.md` section 2, server rules 1 and 2). No leap
/// second, no hour 24 and no year 0, which PostgreSQL does not have.
fn is_real_utc_time(text: &str) -> bool {
    const FORM: &[u8] = b"0000-00-00T00:00:00.000Z";
    let bytes = text.as_bytes();
    let in_form = bytes.len() == FORM.len()
        && bytes.iter().zip(FORM).all(|(byte, form)| {
            if *form == b'0' {
                byte.is_ascii_digit()
            } else {
                byte == form
            }
        });
    if !in_form {
        return false;
    }
    let number = |from: usize, to: usize| {
        bytes[from..to]
            .iter()
            .fold(0_u32, |n, byte| n * 10 + u32::from(byte - b'0'))
    };
    let (year, month, day) = (number(0, 4), number(5, 7), number(8, 10));
    let leap = year.is_multiple_of(4) && (!year.is_multiple_of(100) || year.is_multiple_of(400));
    let days = match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 if leap => 29,
        2 => 28,
        _ => return false,
    };
    year >= 1
        && (1..=days).contains(&day)
        && number(11, 13) < 24
        && number(14, 16) < 60
        && number(17, 19) < 60
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    const USER: &str = "0190a000-0000-4000-8000-000000000001";

    fn event() -> Value {
        json!({
            "id": "01912345-6789-7abc-8def-0123456789ab",
            "userId": USER,
            "deviceId": "3f2b8c1e-9d4a-4f6b-a1c2-d3e4f5a6b7c8",
            "type": "test.counted",
            "v": 1,
            "occurredAt": "2026-12-08T04:25:00.000Z",
            "payload": { "n": 1 },
        })
    }

    fn parse(value: Value) -> Result<Event, RejectReason> {
        parse_event(value, Uuid::try_parse(USER).unwrap())
    }

    fn with(field: &str, value: Value) -> Value {
        let mut changed = event();
        changed[field] = value;
        changed
    }

    #[test]
    fn a_good_event_passes_with_or_without_a_server_sequence() {
        assert!(parse(event()).is_ok());
        assert!(parse(with("serverSeq", json!(7))).is_ok());
    }

    #[test]
    fn a_missing_field_is_an_invalid_event() {
        for field in [
            "id",
            "userId",
            "deviceId",
            "type",
            "v",
            "occurredAt",
            "payload",
        ] {
            let mut changed = event();
            changed.as_object_mut().unwrap().remove(field);
            assert_eq!(
                parse(changed).unwrap_err(),
                RejectReason::InvalidEvent,
                "{field}"
            );
        }
    }

    #[test]
    fn a_wrong_envelope_value_is_an_invalid_event() {
        let cases = [
            ("extra", json!("x")),
            ("rejected", json!("id_conflict")),
            // Version 4, not 7.
            ("id", json!("3f2b8c1e-9d4a-4f6b-a1c2-d3e4f5a6b7c8")),
            ("id", json!("01912345-6789-7ABC-8DEF-0123456789AB")),
            ("id", json!("01912345678 97abc8def0123456789ab")),
            ("id", json!("not-a-uuid")),
            ("userId", json!("local")),
            ("deviceId", json!("phone")),
            ("type", json!(1)),
            ("type", json!("a\u{0}b")),
            ("v", json!(0)),
            ("v", json!(-1)),
            ("v", json!(32768)),
            ("v", json!(1.5)),
            ("v", json!("1")),
            ("occurredAt", json!("2026-12-08T04:25:00Z")),
        ];
        for (field, value) in cases {
            assert_eq!(
                parse(with(field, value.clone())).unwrap_err(),
                RejectReason::InvalidEvent,
                "{field} {value}"
            );
        }
    }

    #[test]
    fn a_value_that_is_not_an_object_is_an_invalid_payload() {
        for payload in [
            json!(1),
            json!("text"),
            json!([]),
            json!(null),
            json!({ "a": "\u{0}" }),
            json!({ "a\u{0}": 1 }),
            json!({ "a": [{ "b": "\u{0}" }] }),
        ] {
            assert_eq!(
                parse(with("payload", payload.clone())).unwrap_err(),
                RejectReason::InvalidPayload,
                "{payload}"
            );
        }
    }

    #[test]
    fn the_user_of_another_session_is_the_wrong_user() {
        let other = with("userId", json!("0190a000-0000-4000-8000-000000000002"));
        assert_eq!(parse(other).unwrap_err(), RejectReason::WrongUser);
    }

    #[test]
    fn the_size_limit_is_4096_bytes_of_compact_json() {
        let frame = with("payload", json!({ "a": "" })).to_string().len();
        let sized = |len: usize| with("payload", json!({ "a": "x".repeat(len - frame) }));
        assert!(parse(sized(MAX_EVENT_BYTES)).is_ok());
        assert_eq!(
            parse(sized(MAX_EVENT_BYTES + 1)).unwrap_err(),
            RejectReason::TooLarge
        );
    }

    #[test]
    fn only_a_real_utc_time_in_the_full_form_passes() {
        for good in [
            "0001-01-01T00:00:00.000Z",
            "2024-02-29T23:59:59.999Z",
            "2000-02-29T00:00:00.000Z",
            "9999-12-31T23:59:59.999Z",
        ] {
            assert!(is_real_utc_time(good), "{good}");
        }
        for bad in [
            "",
            "0000-01-01T00:00:00.000Z",
            "2026-02-29T10:00:00.000Z",
            "1900-02-29T10:00:00.000Z",
            "2026-02-30T10:00:00.000Z",
            "2026-04-31T10:00:00.000Z",
            "2026-13-01T10:00:00.000Z",
            "2026-00-01T10:00:00.000Z",
            "2026-12-00T10:00:00.000Z",
            "2026-12-08T24:00:00.000Z",
            "2026-12-08T10:60:00.000Z",
            "2026-12-08T10:00:60.000Z",
            "2026-12-08 10:00:00.000Z",
            "2026-12-08T10:00:00.000+00:00",
            "2026-12-08T10:00:00.00Z",
            "+2026-12-08T10:00:00.000Z",
            // A digit that is not ASCII.
            "2026-12-0\u{0c6e}T10:00:00.000Z",
        ] {
            assert!(!is_real_utc_time(bad), "{bad}");
        }
    }

    #[test]
    fn the_payload_check_needs_a_known_type_and_version() {
        fn empty(payload: &Map<String, Value>) -> bool {
            payload.is_empty()
        }
        let types = [EventType {
            name: "test.counted",
            v: 1,
            check: empty,
        }];
        let checked = |value: Value| check_payload(&parse(value).unwrap(), &types);
        assert_eq!(checked(with("payload", json!({}))), Ok(()));
        assert_eq!(checked(event()), Err(RejectReason::InvalidPayload));
        for value in [with("v", json!(2)), with("type", json!("test.other"))] {
            assert_eq!(checked(value), Err(RejectReason::UnknownTypeOrVersion));
        }
    }
}
