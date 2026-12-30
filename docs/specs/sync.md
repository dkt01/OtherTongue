# Spec: event sync API

- **Status:** Proposed (bead OtherTongue-uei.46).
- **Decisions:** [ADR-0002](../adr/0002-offline-storage-and-sync.md) (event shape, sync protocol, questions Q1 and Q8), [ADR-0015](../adr/0015-api-versioning.md) (path prefix, `update_required`, fixed enums). If this spec and an ADR disagree, the ADR wins.

This spec gives the parts of the sync routes that ADR-0002 does not fix:

- the form of an event,
- the rejection reasons,
- the status codes,
- the limits.

The OpenAPI document is the source of truth for the fields. The code is in `apps/api/src/sync/` and `apps/api/src/routes/sync.rs`.

## 1. Routes

| Route | Body or query | Success |
|---|---|---|
| `POST /api/v1/sync/events` | `{ "events": [ ... ] }` | `200` with `accepted`, `duplicates` and `rejected` |
| `GET /api/v1/sync/events` | `after` (default 0), `limit` (default and maximum 500; a larger value, up to 4294967295, gives 500) | `200` with `events`, `cursor` and `hasMore` |

Both routes need a session. The session gives the user. Each answer has `Cache-Control: no-store`.

## 2. The form of an event

| Field | Rule |
|---|---|
| `id` | UUIDv7, lowercase with hyphens |
| `userId` | The user of the session, lowercase with hyphens |
| `deviceId` | A UUID, lowercase with hyphens |
| `type` | A string with no NUL character |
| `v` | An integer from 1 to 32767 |
| `occurredAt` | A real UTC time, `YYYY-MM-DDTHH:MM:SS.sssZ`, ASCII digits, year 0001 or later, no hour 24 and no leap second |
| `payload` | An object with no NUL character. It matches the schema of its `(type, v)`. |
| `serverSeq` | Optional. The server ignores it. |

No other field is allowed. An event is at most 4 096 bytes as compact JSON.

The server limits the stored `occurredAt` (ADR-0002, question Q1):

- The earliest value is the account creation time minus 1 day. Bead OtherTongue-oacy.14 changes 1 day to 365 days, so that guest progress keeps its times after the move ([guest-mode.md section 7](guest-mode.md#7-api)).
- The latest value is the time of the push plus 5 minutes.

A time outside this range is moved to the nearer limit. A pull returns the limited value. The duplicate check compares the value that the client sent.

## 3. Rejection reasons

This list is complete for `/api/v1` (ADR-0015 section 2, rule 2). A new value needs `/api/v2`.

| `reason` | Kind | When |
|---|---|---|
| `too_large` | Permanent | The event is larger than 4 096 bytes. |
| `invalid_event` | Permanent | A field of the event, not of `payload`, breaks section 2. |
| `wrong_user` | Retryable | `userId` is not the user of the session. |
| `invalid_payload` | Permanent | `payload` breaks section 2 or its schema: a missing or extra field, a wrong type or a value out of range. |
| `id_conflict` | Permanent | The user has an event with this `id` and other content. |
| `unknown_type_or_version` | Retryable | The server does not know this `type` and `v`. The event becomes permanent 30 days after the first `unknown_type_or_version` answer for that event (ADR-0002, "Sync protocol"). |

The app removes an event with a permanent reason from the outbox. It keeps an event with a retryable reason (ADR-0002, "Rejected events").

`wrong_user` is retryable for a shared device. If the session changes to another user during a sync, the events of the first user stay in the outbox. They go again in a session of that user.

The server checks each event in this order and gives the first reason that applies:

1. `too_large`.
2. `invalid_event`.
3. `wrong_user`.
4. `invalid_payload`, for a `payload` that is not an object or that has a NUL character.
5. An event with the same `id`, stored before or earlier in this push: the same content is a duplicate, and other content is `id_conflict`.
6. `unknown_type_or_version`.
7. `invalid_payload`, for a `payload` that breaks its schema.

So a stored event is still a duplicate if the server no longer knows its schema.

## 4. Whole-request errors

These errors store nothing. The app keeps its outbox.

| Status and `error` | When |
|---|---|
| `400 update_required` | The app build is missing or too old ([ADR-0015](../adr/0015-api-versioning.md) section 4). |
| `400 invalid_json`, `400 bad_request` | The body is not JSON, or the server cannot read it. |
| `400 invalid_query` | `after` or `limit` is not a whole number of 0 or more, or `limit` is 0. Also: `after` is larger than 9223372036854775807, or `limit` is larger than 4294967295. |
| `401 unauthenticated` | There is no valid session. |
| `403 bad_origin` | A push does not have the `Origin` of the app ([auth.md](auth.md) section 5.11). |
| `413 payload_too_large` | The push has more than 100 events, or the body is larger than 512 KiB. |
| `415 unsupported_media_type` | The `Content-Type` is not `application/json`. |
| `422 invalid_body` | There is no `events` array, or the body has another field. Or an event is not an object with a text `id`. |
| `429 rate_limited` | Section 5. `Retry-After` gives the seconds to wait. |
| `503 database_unavailable` | The API cannot get a database connection within 10 seconds, or a query runs longer than 5 seconds ([auth.md](auth.md) section 8). |
| `500 internal` | The server has a fault. |

## 5. Limits

| Limit | Value | `limit` in the log |
|---|---|---|
| Push requests of one user | 60 in 60 seconds | `sync_push` |
| Pull requests of one user | 60 in 60 seconds | `sync_pull` |
| Stored events of one user | 10 000 in 24 hours | `sync_quota` |
| Pushes of one user that run at the same time | 1 | `sync_concurrent` |
| Wait of a push for the lock of section 6 | 2 seconds | `sync_lock` |

Request counts:

- Each API process counts in its own memory. A restart resets the counts. While two processes run, a user can send up to the limit to each of them.
- A request that the request rate refuses does not count. All other requests with a session count, also a push that gets `429` for another limit.

Event quota:

- A push that the quota does not allow in full stores nothing.
- Duplicates and rejected events do not count. So a push with no new event passes also at the quota.

One push at a time:

- A push that starts while another push of the same user runs gets `429` with `Retry-After: 1`. The app keeps its events and sends them again.
- The server refuses the second push and does not make it wait. A waiting push would keep its body in memory, and the client can send it again.
- The check comes before the database work. So the pushes of one user use at most one database connection for the storage step, and other users are not blocked.
- Each API process checks its own pushes. Between two processes, the lock of section 6 makes the pushes run one after the other. A push that waits more than 2 seconds for the lock gets `429` with `Retry-After: 1`.

Each refusal goes to the security log as `rate_limited` with the `limit` of the table and the user ID ([auth.md](auth.md) section 9).

The values are in `apps/api/src/sync/limits.rs`. The lock wait is in `apps/api/src/sync/store.rs`. To change one, change the code and deploy.

## 6. Storage and order

The table `user_events` holds the log. One push is one transaction with these steps:

1. Lock the row of the user in `users` and read `users.event_seq`.
2. Find the stored events with the IDs of the push.
3. Store the new events. Each one gets the next number after `event_seq`.
4. Check the event quota.
5. Set `users.event_seq` to the last number.
6. Commit.

The lock makes the pushes of one user run one after the other. So a higher number never commits before a lower one, and a pull cannot skip an event.

ADR-0002 takes the numbers with `UPDATE ... RETURNING`. This code locks with `SELECT ... FOR NO KEY UPDATE` first, because the duplicate check must run under the same lock. Deletion of a user deletes the events.

## 7. Add an event type

`EVENT_TYPES` in `apps/api/src/sync/mod.rs` lists the types that the server accepts. At v1, it holds `lesson.started`, `lesson.completed`, `lesson.reset`, `srs.reviewed`, `onboarding.done`, `feature.unlocked`, `release.seen` and `setting.changed`. It also holds `srs.reviewed` v2, for an answer that used letter names. [specs/progress.md](progress.md) section 2 gives the schemas of the Phase 3 types. Deploy the server that accepts `srs.reviewed` v2 before, or with, the first app that writes it. See [ADR-0011](../adr/0011-spaced-repetition-scheduler.md) section 4, rule 7.

`release.seen` v1 holds the version of the last "What's new" text that the user saw. [specs/progress.md](progress.md) section 2.1 gives its rules. Deploy the server that accepts it before, or with, the first app that writes it. An older server answers this event with `unknown_type_or_version`, and the app keeps it (section 3 of this file). A new app release needs no change to the schema or to `EVENT_TYPES`.

`setting.changed` v1 holds one setting of the learner. [specs/progress.md](progress.md) section 2.2 gives its rules. The server accepts it (bead OtherTongue-cdta.74.14), with no database migration. Deploy the server that accepts it before, or with, the first app that writes it (bead OtherTongue-cdta.74.16). An older server answers it as it answers `release.seen`.

To add a type:

1. Add its schema file to `schemas/events/`. The schema refuses extra fields, free text and values out of range.
2. Add a check to `apps/api/src/sync/schemas.rs`. It validates the payload with the file, which is part of the binary. Write a rule in Rust only if a JSON Schema cannot express it.
3. Add a test that compares the file with its block in the spec.
4. Add tests that a good payload passes, and that a missing field, an extra field and a bad value fail.
5. Add the name, the version and the check to `EVENT_TYPES`.
