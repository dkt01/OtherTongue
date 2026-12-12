# Spec: event sync API

- **Status:** Proposed (bead OtherTongue-uei.46).
- **Decisions:** [ADR-0002](../adr/0002-offline-storage-and-sync.md) (event shape, sync protocol, questions Q1 and Q8), [ADR-0015](../adr/0015-api-versioning.md) (path prefix, `update_required`, fixed enums). If this spec and an ADR disagree, the ADR wins.

This spec gives the parts of the sync routes that ADR-0002 does not fix: the rejection reasons, the status codes and the exact form of an event. The OpenAPI document is the source of truth for the fields. The code is in `apps/api/src/sync/` and `apps/api/src/routes/sync.rs`.

## 1. Routes

| Route | Body or query | Success |
|---|---|---|
| `POST /api/v1/sync/events` | `{ "events": [ ... ] }` | `200` with `accepted`, `duplicates` and `rejected` |
| `GET /api/v1/sync/events` | `after` (default 0), `limit` (default and maximum 500; a larger value gives 500) | `200` with `events`, `cursor` and `hasMore` |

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

The server keeps `occurredAt` from the account creation time minus 1 day to the time of the push plus 5 minutes (ADR-0002, question Q1). A pull returns this limited value. The duplicate check compares the value that the client sent.

## 3. Rejection reasons

This list is complete for `/api/v1` (ADR-0015 section 2, rule 2). A new value needs `/api/v2`.

| `reason` | Kind | When |
|---|---|---|
| `too_large` | Permanent | The event is larger than 4 096 bytes. |
| `invalid_event` | Permanent | A field of the event, not of `payload`, breaks section 2. |
| `wrong_user` | Retryable | `userId` is not the user of the session. |
| `invalid_payload` | Permanent | `payload` breaks section 2 or its schema: a missing or extra field, a wrong type or a value out of range. |
| `id_conflict` | Permanent | The user has an event with this `id` and other content. |
| `unknown_type_or_version` | Retryable | The server does not know this `type` and `v`. |

The app removes an event with a permanent reason from the outbox. It keeps an event with a retryable reason (ADR-0002, "Rejected events").

`wrong_user` is retryable for a shared device. If the session changes to another user during a sync, the events of the first user stay in the outbox. They go again in a session of that user.

The server checks each event in this order and gives the first reason that applies:

1. `too_large`.
2. `invalid_event`.
3. `wrong_user`.
4. `invalid_payload`, for a `payload` that is not an object or that has a NUL character.
5. A stored event with the same `id`: the same content is a duplicate, and other content is `id_conflict`.
6. `unknown_type_or_version`.
7. `invalid_payload`, for a `payload` that breaks its schema.

So a stored event is still a duplicate if the server no longer knows its schema.

## 4. Whole-request errors

These errors store nothing. The app keeps its outbox.

| Status and `error` | When |
|---|---|
| `400 update_required` | [ADR-0015](../adr/0015-api-versioning.md) section 4 |
| `400 invalid_json`, `400 bad_request` | The body is not JSON, or the server cannot read it. |
| `400 invalid_query` | `after` or `limit` is not a number, `after` is negative, or `limit` is 0. |
| `401 unauthenticated` | No valid session |
| `413 payload_too_large` | More than 100 events, or a body larger than 512 KiB |
| `415 unsupported_media_type` | The `Content-Type` is not `application/json`. |
| `422 invalid_body` | No `events` array, or an event that is not an object with a text `id`. |
| `429 rate_limited` | Section 5. `Retry-After` gives the seconds to wait. |
| `500 internal` | A server fault |

## 5. Limits

| Limit | Value |
|---|---|
| Push requests of one user | 60 in 60 seconds |
| Pull requests of one user | 60 in 60 seconds |
| Stored events of one user | 10 000 in 24 hours |

- The request counts are in memory. They reset when the API restarts. A request that gets `429` counts nothing. All other requests with a session count.
- A push that the event quota does not allow in full stores nothing. Duplicates and rejected events do not count. So a push with no new event passes also at the quota.
- Each refusal logs `rate_limited` with `limit` = `sync_push`, `sync_pull` or `sync_quota` and the user ID.

The values are in `apps/api/src/sync/limits.rs` and `apps/api/src/sync/store.rs`. To change one, change the code and deploy.

## 6. Storage and order

The table `user_events` holds the log. A push locks the row of the user in `users`, takes the next values of `users.event_seq` and commits. So the pushes of one user run one after the other, and a pull cannot skip an event. Deletion of a user deletes the events.

## 7. Add an event type

`EVENT_TYPES` in `apps/api/src/sync/mod.rs` lists the types that the server accepts. It is empty until bead OtherTongue-6l7.65. To add a type, add its name, its version and a payload check. The check refuses extra fields and values out of range. [specs/progress.md](progress.md) section 2 gives the schemas of the Phase 3 types.
