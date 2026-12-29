# Spec: native speaker review portal

- **Status:** Complete (bead OtherTongue-fx8t.8). The human accepts it when its PR merges. Section 11 lists the build beads.
- **Decisions:**
  - [ADR-0016](../adr/0016-native-speaker-review-portal.md): the portal.
  - [ADR-0008](../adr/0008-content-schema.md) section 13, "Amendment 2: portal batch tables": rules P1 to P10.
  - [ADR-0004](../adr/0004-authentication-and-sessions.md) and [specs/auth.md](auth.md): accounts, sessions, `Origin`, rate limits, security log.
  - [ADR-0015](../adr/0015-api-versioning.md): `/api/v1`, fixed enums.
  - [ADR-0002](../adr/0002-offline-storage-and-sync.md): service worker.
- **Rank:** If this spec and an ADR disagree, the ADR wins. Section 12.2 lists where this spec differs from older text in the build beads.
- **Notice:** [docs/legal/reviewer-notice.md](../legal/reviewer-notice.md) (the first-sign-in text, the terms version, the retention promises).
- **Design:** option B of [design/OtherTongue-fx8t.9](../../design/OtherTongue-fx8t.9/README.md), chosen by the human on 2026-12-12 (bead OtherTongue-fx8t.10).
- **JSON Schemas:** [review-set.json](../../content/schema/review/v1/review-set.json), [review-audio-set.json](../../content/schema/review/v1/review-audio-set.json) (section 13.4) and [review-export.json](../../content/schema/review/v1/review-export.json) in `content/schema/review/v1/`. Examples: [content/fixtures/review-portal/](../../content/fixtures/review-portal/).

This spec gives the contract of the portal: tables, routes, bodies, error codes, the JSON files, the admin commands and the retention. When the code of a route exists, its OpenAPI document (from utoipa) becomes the source of truth for that route. The JSON Schema files stay the source of truth for the JSON files.

## 1. Tables

### 1.1 Conventions

1. Bead OtherTongue-fx8t.17 adds the migration of section 1.2. Bead OtherTongue-fx8t.18 adds one migration for sections 1.3 to 1.6. Each migration has an up step and a down step in `apps/api/migrations/`. A down step drops tables and their data. Before a down step runs on the host, the operator makes a backup (ADR-0005 section 5, row "Migrations").
2. Times are `timestamptz`, and the database clock sets them. An answer row and a comment row take `clock_timestamp()` after the assignment lock (section 2.1, rule 9). So in one pair, the time grows with `seq`.
3. `language_id` is `text NOT NULL CHECK (language_id ~ '^[a-z]{2,3}$')` (`te` now). A composite foreign key makes it equal to the `language_id` of the parent row (ADR-0016 section 4, rule 2).
4. A **pair** is one assignment and one item: `(assignment_id, item_id)`.
5. No route updates or deletes a row of `review_answers`, `review_comments` or `reviewer_terms_acceptances`. Only the admin commands of section 9 and account deletion delete them.

### 1.2 `reviewer_profiles` and `reviewer_terms_acceptances` (bead OtherTongue-fx8t.17)

`reviewer_profiles` has one row for each role ID that the API ever gave. No command deletes a row. So a role ID never goes to another person (ADR-0016 section 3, rule 3).

| Column       | Type                   | Rule                                                                                                                     |
| ------------ | ---------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `role_id`    | `text`                 | Primary key. `CHECK (role_id ~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$' AND length(role_id) <= 32)` (ADR-0008 section 11, rule 1) |
| `user_id`    | `uuid`                 | `UNIQUE`. `REFERENCES users (id) ON DELETE SET NULL`. Null after account deletion.                                       |
| `created_at` | `timestamptz NOT NULL` | Default `now()`                                                                                                          |

`UNIQUE (user_id)` gives one role ID for each account. Account deletion sets `user_id` to null and keeps `role_id`. Only `reviewer grant --rebind` sets `user_id` on a row whose `user_id` is null (section 9.2). See section 12.1, point 2. Vulgar opt-in is not in v1 (bead OtherTongue-fx8t.35 adds a column).

`reviewer_terms_acceptances` is append-only (ADR-0016 section 4, rule 11).

| Column          | Type                   | Rule                                          |
| --------------- | ---------------------- | --------------------------------------------- |
| `id`            | `bigint`               | Primary key. Identity.                        |
| `user_id`       | `uuid NOT NULL`        | `REFERENCES users (id) ON DELETE CASCADE`     |
| `terms_version` | `text NOT NULL`        | `CHECK (terms_version ~ '^[a-z0-9-]{1,64}$')` |
| `accepted_at`   | `timestamptz NOT NULL` | Default `now()`                               |

`UNIQUE (user_id, terms_version)`. A second acceptance of the same version stores nothing, so the first time stays (section 2.6).

### 1.3 `review_sets`, `review_items`, `review_assignments` (bead OtherTongue-fx8t.18)

`review_sets` has one row for each loaded batch file. No command deletes a set.

| Column             | Type                   | Rule                                                                                              |
| ------------------ | ---------------------- | ------------------------------------------------------------------------------------------------- |
| `id`               | `uuid`                 | Primary key. Default `gen_random_uuid()`. Also `UNIQUE (id, language_id)` for the composite keys. |
| `language_id`      | `text NOT NULL`        | Section 1.1, rule 3                                                                               |
| `batch`            | `text NOT NULL`        | `UNIQUE`. The batch file name without `.md`, as the evidence field `batch` (ADR-0008 section 10). |
| `batch_number`     | `text NOT NULL`        | `UNIQUE`. `CHECK (batch_number ~ '^[1-9][0-9]{0,5}$')`. The `**Batch:**` line.                    |
| `reviewer_role_id` | `text NOT NULL`        | `REFERENCES reviewer_profiles (role_id)`. The `**Reviewer:**` line.                               |
| `title`            | `text NOT NULL`        | The `#` heading of the file                                                                       |
| `intro`            | `jsonb NOT NULL`       | Blocks (section 3.2)                                                                              |
| `source_path`      | `text NOT NULL`        | For example `content/review/2026-12-12-example-portal-batch.md`                                   |
| `source_sha256`    | `text NOT NULL`        | `CHECK (source_sha256 ~ '^[0-9a-f]{64}$')`                                                        |
| `source_commit`    | `text NOT NULL`        | `CHECK (source_commit ~ '^([0-9a-f]{40}\|[0-9a-f]{64})$')`                                        |
| `set_sha256`       | `text NOT NULL`        | SHA-256 of the bytes that `review load` read. The same check as `source_sha256`.                  |
| `loaded_at`        | `timestamptz NOT NULL` | Default `now()`                                                                                   |
| `closed_at`        | `timestamptz`          | `review set close` sets it                                                                        |

`review_items` has one row for each open batch row of the set.

| Column         | Type               | Rule                                                                         |
| -------------- | ------------------ | ---------------------------------------------------------------------------- |
| `id`           | `uuid`             | Primary key. Default `gen_random_uuid()`. Also `UNIQUE (id, language_id)`.   |
| `set_id`       | `uuid NOT NULL`    | `FOREIGN KEY (set_id, language_id) REFERENCES review_sets (id, language_id)` |
| `language_id`  | `text NOT NULL`    | Section 1.1, rule 3                                                          |
| `row_id`       | `text NOT NULL`    | `UNIQUE (set_id, row_id)`                                                    |
| `group_id`     | `text NOT NULL`    | The row ID without its letter suffix                                         |
| `position`     | `integer NOT NULL` | `CHECK (position >= 1)`. `UNIQUE (set_id, position)`.                        |
| `category`     | `text NOT NULL`    | `CHECK` with all 13 values of ADR-0008 Amendment 2, rule P2                  |
| `heading`      | `text NOT NULL`    |                                                                              |
| `instructions` | `jsonb NOT NULL`   | Blocks (section 3.2)                                                         |
| `question`     | `jsonb NOT NULL`   | Question cells (section 3.2)                                                 |
| `choices`      | `text[] NOT NULL`  | Empty for a row with no choices                                              |
| `reason`       | `text`             |                                                                              |
| `context`      | `jsonb`            | Null, or the context records of section 3.3                                  |

`review_assignments` joins a set and a reviewer. A set can have more than one (ADR-0016 section 4, rule 9).

| Column       | Type                   | Rule                                                                                                                 |
| ------------ | ---------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `id`         | `uuid`                 | Primary key. Default `gen_random_uuid()`.                                                                            |
| `set_id`     | `uuid NOT NULL`        | `REFERENCES review_sets (id)`                                                                                        |
| `user_id`    | `uuid NOT NULL`        | `REFERENCES users (id) ON DELETE CASCADE`. Index. Also `UNIQUE (id, user_id)` for the composite keys of section 1.4. |
| `role_id`    | `text NOT NULL`        | `REFERENCES reviewer_profiles (role_id)`. `UNIQUE (set_id, role_id)`.                                                |
| `created_at` | `timestamptz NOT NULL` | Default `now()`                                                                                                      |

The commands take `user_id` from the profile of `role_id` (section 9.3). Account deletion deletes the assignments of the user. The cascade deletes their answers, comments and exported marks (ADR-0016 section 10, rule 3).

### 1.4 `review_answers` and `review_comments` (bead OtherTongue-fx8t.18)

`review_answers` is append-only (ADR-0016 section 4, rules 4 and 5).

| Column             | Type                   | Rule                                                                                                                                                         |
| ------------------ | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `seq`              | `bigint`               | Primary key. Identity. The server insert order.                                                                                                              |
| `user_id`          | `uuid NOT NULL`        | `REFERENCES users (id) ON DELETE CASCADE`. `UNIQUE (user_id, client_answer_id)`.                                                                             |
| `client_answer_id` | `uuid NOT NULL`        | The idempotency key (UUIDv7)                                                                                                                                 |
| `assignment_id`    | `uuid NOT NULL`        | `FOREIGN KEY (assignment_id, user_id) REFERENCES review_assignments (id, user_id) ON DELETE CASCADE`. So a row always belongs to the user of its assignment. |
| `item_id`          | `uuid NOT NULL`        | `FOREIGN KEY (item_id, language_id) REFERENCES review_items (id, language_id)`                                                                               |
| `language_id`      | `text NOT NULL`        | Section 1.1, rule 3                                                                                                                                          |
| `kind`             | `text NOT NULL`        | `CHECK (kind IN ('choice', 'other', 'text', 'not_sure', 'skipped'))`                                                                                         |
| `choice`           | `text`                 | `CHECK ((choice IS NOT NULL) = (kind = 'choice'))`                                                                                                           |
| `text`             | `text`                 | `CHECK (kind = 'choice' OR (text IS NOT NULL) = (kind IN ('other', 'text')))`. A `choice` row has a text only for the choice `no` (section 2.5, step 7).     |
| `replaces`         | `uuid`                 | The `client_answer_id` that the card showed as the latest answer, or null. No foreign key.                                                                   |
| `forked`           | `boolean NOT NULL`     | The server sets it at insert (section 4.2)                                                                                                                   |
| `export_id`        | `uuid`                 | `REFERENCES review_exports (id) DEFERRABLE INITIALLY DEFERRED`. Null until an export claims the row.                                                         |
| `created_at`       | `timestamptz NOT NULL` | `clock_timestamp()` after the lock                                                                                                                           |

Indexes: `(assignment_id, item_id, seq)`, `(export_id)`, and `(assignment_id) WHERE export_id IS NULL` for the claim.

`review_comments` is append-only (ADR-0016 section 4, rule 6). It has the columns of `review_answers` without `kind`, `choice`, `replaces` and `forked`. Its key column is `client_comment_id`, with `UNIQUE (user_id, client_comment_id)`. `text` is `NOT NULL`. Indexes: `(assignment_id, item_id, seq)` and `(export_id)`.

### 1.5 `review_exports` and `review_exported_marks` (bead OtherTongue-fx8t.18)

`review_exports` holds the export record (ADR-0016 section 9, rule 3). It has no body.

| Column          | Type                   | Rule                                                              |
| --------------- | ---------------------- | ----------------------------------------------------------------- |
| `id`            | `uuid`                 | Primary key. The export ID. The command makes it (UUIDv4).        |
| `sha256`        | `text NOT NULL`        | SHA-256 of the printed bytes. `CHECK (sha256 ~ '^[0-9a-f]{64}$')` |
| `answer_count`  | `integer NOT NULL`     | Answer entries in the JSON                                        |
| `comment_count` | `integer NOT NULL`     | Comment entries in the JSON                                       |
| `created_at`    | `timestamptz NOT NULL` | The transaction time of the claim                                 |
| `state`         | `text NOT NULL`        | `CHECK (state IN ('created', 'voided', 'applied'))`               |
| `applied_on`    | `date`                 | `CHECK ((applied_on IS NOT NULL) = (state = 'applied'))`          |
| `voided_at`     | `timestamptz`          | `CHECK ((voided_at IS NOT NULL) = (state = 'voided'))`            |

`review_exported_marks` has one row for each pair that an export claimed (ADR-0016 section 4, rule 7). It holds no answer text.

| Column          | Type            | Rule                                                                                 |
| --------------- | --------------- | ------------------------------------------------------------------------------------ |
| `assignment_id` | `uuid NOT NULL` | `REFERENCES review_assignments (id) ON DELETE CASCADE`                               |
| `item_id`       | `uuid NOT NULL` | `REFERENCES review_items (id)`                                                       |
| `export_id`     | `uuid NOT NULL` | No foreign key, because the mark stays after purge deletes the export record. Index. |

Primary key `(assignment_id, item_id)`. A pair has at most one mark, because an exported pair takes no new answer.

### 1.6 `review_audit_events` (bead OtherTongue-fx8t.18)

See section 12.1, point 1. The events of `review load`, `review assign`, `review set close`, the export commands and `review purge` go in this table. A grant, a rebind and a revoke are role changes, so they go in `security_events` (section 9.1).

- **Chosen:** a new table. The events need an export ID, a batch number, a role ID and a count, and `security_events` has no column for them.
- **Not chosen:** 4 new nullable columns in `security_events`, with a `CHECK` for each event. It mixes sign-in events and content events in one table, and it changes a table of the auth spec.
- **Disadvantage of the choice:** an auditor reads two tables.

| Column         | Type                   | Rule                                                        |
| -------------- | ---------------------- | ----------------------------------------------------------- |
| `id`           | `bigint`               | Primary key. Identity.                                      |
| `event`        | `text NOT NULL`        | `CHECK` with the `review_audit_events` names of section 9.1 |
| `export_id`    | `uuid`                 | No foreign key                                              |
| `batch_number` | `text`                 |                                                             |
| `role_id`      | `text`                 |                                                             |
| `row_count`    | `integer`              |                                                             |
| `created_at`   | `timestamptz NOT NULL` | Default `now()`. Index.                                     |

The table has no user ID, no answer text and no comment text (ADR-0016 section 8, rule 1). `review purge` deletes each row 90 days after `created_at`.

## 2. Routes, types and error codes

### 2.1 Conventions

1. **Paths.** Every route is under `/api/v1/review/` (ADR-0015 section 1).
2. **Order of checks.** The order is that of auth spec section 2, rule 3:
   1. `update_required`.
   2. The `Origin` check, on `PUT` and `POST`.
   3. The session, then the role.
   4. The body.
   5. The rate limit.
   6. The handler. Each route section gives its steps.
3. **Role.** Each route takes `RequireRole<Reviewer>`. A signed-in user with no `reviewer` role gets `403 forbidden`. No review route is in the public list of the deny-by-default test (auth spec section 7.2). A second test calls each review route as a signed-in user with the `student` role only, and expects `403 forbidden` (ADR-0016 section 3, rule 4).
4. **Objects.** An assignment, item, answer or comment of another user gives `404 not_found`, never `403` (ADR-0016 section 3, rule 5).
5. **Bodies.** JSON objects with `snake_case` fields. The API ignores unknown request fields (auth spec section 2, rule 4). The body limit is 16 KiB (`413 payload_too_large`).
6. **Keys in the path.** `client_answer_id` and `client_comment_id` are UUIDv7 values in lowercase with hyphens. Another form or another UUID version gives `400 invalid_path`. `assignment_id` is a UUID in the same form.
7. **Cache and logs.** Each response has `Cache-Control: no-store`. Logs hold the user ID, the assignment ID and the item ID. They never hold answer text or comment text (ADR-0016 section 6, rule 6).
8. **Enums.** The OpenAPI enum `ReviewCategory` has all 13 values of rule P2 from the first release (ADR-0015 section 2, rule 2). This spec fixes the enums `AnswerKind` and `ItemState`. A new value of a response enum needs a new prefix.
9. **Lock order.** Each transaction that writes review rows first locks assignment rows, in `id` order, with `SELECT ... FOR UPDATE`. Then it locks an export record if it needs one. The answer route, the comment route, `review export create`, `review export void`, `review set close` and `review purge` follow this order (ADR-0016 section 4, rule 8).

### 2.2 Summary

| Method and path                                                        | Request                     | Success                        | Errors (besides section 2.1, rules 3 and 5)                                                                                                                                                          | Bead    |
| ---------------------------------------------------------------------- | --------------------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| `GET /api/v1/review/queue`                                             | none                        | `200 ReviewQueue`              | `401 unauthenticated`                                                                                                                                                                                | fx8t.19 |
| `GET /api/v1/review/assignments/{assignment_id}/items`                 | none                        | `200 ReviewItems`              | `401`, `400 invalid_path`, `404 not_found`                                                                                                                                                           | fx8t.19 |
| `PUT /api/v1/review/answers/{client_answer_id}`                        | `AnswerBody`                | `201` or `200`, `AnswerSaved`  | `401`, `400 invalid_path`, `403 terms_required`, `404 not_found`, `409 idempotency_conflict`, `409 set_closed`, `409 item_exported`, `422 invalid_choice`, `422 invalid_text`, `429 rate_limited`    | fx8t.20 |
| `PUT /api/v1/review/comments/{client_comment_id}`                      | `CommentBody`               | `201` or `200`, `CommentSaved` | `401`, `400 invalid_path`, `403 terms_required`, `404 not_found`, `409 idempotency_conflict`, `409 set_closed`, `409 item_not_exported`, `409 comment_limit`, `422 invalid_text`, `429 rate_limited` | fx8t.20 |
| `POST /api/v1/review/terms`                                            | `{"terms_version": string}` | `204`                          | `401`, `422 invalid_terms_version`, `429 rate_limited`                                                                                                                                               | fx8t.17 |
| `GET /api/v1/review/assignments/{assignment_id}/items/{item_id}/audio` | none                        | `200`, the clip                | Section 13.7                                                                                                                                                                                         | fx8t.32 |

Every route can return `400 update_required` and `503 database_unavailable` ([auth spec](auth.md) section 8). Each `PUT` and `POST` can also return `403 bad_origin`, `415 unsupported_media_type`, `400 invalid_json` and `422 invalid_body`.

### 2.3 `GET /api/v1/review/queue`

```json
{
  "terms": { "current_version": "reviewer-terms-2026-12-11-1", "accepted": true },
  "contact_email": "reviews@example.net",
  "assignments": [
    {
      "assignment_id": "6d1f0a52-3b7e-4c11-9a0e-1f2b3c4d5e6f",
      "batch_number": "900",
      "title": "Native speaker review — batch 900 (synthetic example)",
      "language": "te",
      "closed": false,
      "items": 4,
      "answered": 2,
      "skipped": 0,
      "left": 2,
      "exported": 0
    }
  ]
}
```

| Field                   | Rule                                                                                                                             |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `terms.current_version` | The constant `REVIEWER_TERMS_VERSION` in the API code (section 2.6)                                                              |
| `terms.accepted`        | True if `reviewer_terms_acceptances` has a row for the user and the current version                                              |
| `contact_email`         | `OT_CONTACT_EMAIL` (section 2.7), or null when it is not set                                                                     |
| `assignments`           | Each assignment of the user, also of a closed set. Text batches by `batch_number` as a number, then audio batches `A<n>` by `n`. |
| `items`                 | The number of items of the set                                                                                                   |
| `answered`              | Pairs with an exported mark, and pairs whose latest answer is not `skipped`                                                      |
| `skipped`               | Pairs with no mark whose latest answer is `skipped`                                                                              |
| `left`                  | Pairs with no mark and no answer                                                                                                 |
| `exported`              | Pairs with an exported mark                                                                                                      |

For an audio set, a skip counts as answered, so `skipped` is 0 (section 13.6). `answered + skipped + left = items`. The route does not need a terms acceptance, because the client reads `terms` here. The client makes a time estimate from `left`. One query reads the counts of all assignments.

### 2.4 `GET /api/v1/review/assignments/{assignment_id}/items`

The route gives the items of one assignment in `position` order, all in one response. A set has at most 500 items (section 3.4). An assignment of another user gives `404 not_found`.

```json
{
  "assignment_id": "6d1f0a52-3b7e-4c11-9a0e-1f2b3c4d5e6f",
  "batch_number": "900",
  "title": "Native speaker review — batch 900 (synthetic example)",
  "language": "te",
  "intro": [
    { "kind": "p", "text": "**How to answer:** pick one choice, or tap Not sure or Skip." }
  ],
  "closed": false,
  "items": [
    {
      "item_id": "0c9a8b7d-6e5f-4a3b-8c2d-1e0f9a8b7c6d",
      "row_id": "B900-01a",
      "group": "B900-01",
      "position": 1,
      "category": "romanization",
      "heading": "Part A. Spelling in English letters",
      "instructions": [{ "kind": "h", "level": 2, "text": "Part A. Spelling in English letters" }],
      "question": [{ "header": "Question", "text": "Do people type తాతయ్య as *thathayya*?" }],
      "choices": ["yes", "no"],
      "reason": "Two seed lists spell this word in two ways.",
      "context": [
        {
          "type": "lexeme",
          "script": "తాతయ్య",
          "romanizations": ["thathayya", "tatayya"],
          "meanings_en": ["grandfather"],
          "register": "neutral",
          "example": null
        }
      ],
      "state": "sent",
      "answer": {
        "client_answer_id": "01937a4e-1c2d-7e3f-8a4b-5c6d7e8f9a0b",
        "kind": "choice",
        "choice": "yes",
        "text": null
      },
      "comments": []
    }
  ]
}
```

| Field      | Rule                                                                                                                            |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `category` | `ReviewCategory`, all 13 values                                                                                                 |
| `state`    | `ItemState`: `not_answered`, `sent` (an answer exists and the pair has no mark), or `exported` (the pair has a mark)            |
| `answer`   | The latest own answer of the pair (highest `seq`), or null. It is also null when purge deleted the answers of an exported pair. |
| `comments` | Own comments of the pair, in `seq` order: `{"client_comment_id", "text", "exported": boolean}`                                  |

An audio set has an empty `items` and the field `audio` (section 13.6). `title` and `language` are the set fields. The other item fields are the set fields of section 3.2. For a text set, the route uses four queries: the set, which checks the owner of the assignment; the items with their marks; the latest answers (`DISTINCT ON (item_id) ... ORDER BY item_id, seq DESC`); and the comments.

### 2.5 `PUT /api/v1/review/answers/{client_answer_id}`

`AnswerBody`:

```json
{
  "assignment_id": "6d1f0a52-3b7e-4c11-9a0e-1f2b3c4d5e6f",
  "item_id": "0c9a8b7d-6e5f-4a3b-8c2d-1e0f9a8b7c6d",
  "kind": "choice",
  "choice": "no",
  "text": "we type tatayya only",
  "replaces": "01937a4e-1c2d-7e3f-8a4b-5c6d7e8f9a0b"
}
```

| Field           | Rule                                                                                                                                                                                                                                           |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `assignment_id` | The assignment of the items route that showed the card. It must be an assignment of the session user. So an answer that the client made for one user never goes into the data of another user who signed in later, for example in another tab. |
| `item_id`       | An item of the set of that assignment                                                                                                                                                                                                          |
| `kind`          | `SentKind`: `choice`, `other`, `text`, `not_sure`, `skipped`, `audio`. `audio` is for a clip only (section 13.8)                                                                                                                               |
| `choice`        | Required for `choice`. Not allowed for the other kinds.                                                                                                                                                                                        |
| `text`          | Required for `other` and `text`. Optional for `choice` (step 7 allows it for `no` only). Not allowed for `not_sure` and `skipped`.                                                                                                             |
| `replaces`      | The `client_answer_id` of the answer that the card showed as the latest one, or null when the card showed no answer                                                                                                                            |

A missing field is the same as `null`. A field that the `kind` does not allow, or a missing required field, gives `422 invalid_body`.

Handler steps, after the checks of section 2.1, rule 2:

1. If the user has no acceptance of the current terms version, return `403 terms_required`.
2. Apply the text rules of section 7 to `choice` and `text`. A failure gives `422 invalid_text`.
3. Begin a transaction. Lock the assignment row of `assignment_id` and the session user (`FOR UPDATE`). If there is no such row, or `item_id` is not an item of its set, return `404 not_found`.
4. **Replay.** Read the row of `(user_id, client_answer_id)`. If it exists and its `assignment_id`, `item_id`, `kind`, `choice`, `text` and `replaces` equal the request after step 2, return `200 AnswerSaved`. If it exists with another value, return `409 idempotency_conflict`. This step comes before steps 5 and 6. So a retry of an answer that the server stored before the export or the close gets `200` (section 12.1, point 5).
5. If the set has a `closed_at`, return `409 set_closed`.
6. If the pair has an exported mark, return `409 item_exported`.
7. **Choice check.** The failures of this step give `422 invalid_choice`.
   - A row with choices takes `choice`, `other`, `not_sure` and `skipped`. `choice` must equal one of `choices`. A `choice` answer has no `text`, except for the `no` choice (section 5). A row with choices does not take `text`.
   - A row with no choices takes `text`, `not_sure` and `skipped`.
8. Read the latest row of the pair. Set `forked` to true when `replaces` is not the `client_answer_id` of that row. If the pair has no row, `forked` is true when `replaces` is not null.
9. Insert the row with `created_at = clock_timestamp()`. Commit. Return `201 AnswerSaved`.

`AnswerSaved`: `{"client_answer_id": string, "item_id": string, "latest": boolean}`. `latest` is true when the row is the latest row of its pair. A replay of a row that a newer row replaced gives `false`. The client then reads the items again.

### 2.6 `POST /api/v1/review/terms`

Request: `{"terms_version": string}`.

1. The API has one constant, `REVIEWER_TERMS_VERSION`, now `reviewer-terms-2026-12-11-1`. A unit test reads [reviewer-notice.md](../legal/reviewer-notice.md) and checks that its "Terms version" line has the same string. So when the notice gets a new version, the test fails until the code has it too.
2. A version that is not the constant gives `422 invalid_terms_version`. The client sends the version of the text that it showed. So an old client cannot accept terms that it did not show.
3. `INSERT ... ON CONFLICT (user_id, terms_version) DO NOTHING`. Return `204`. The first acceptance stays (ADR-0016 section 4, rule 11).

### 2.7 The reviewer contact address

1. The API reads `OT_CONTACT_EMAIL` at start. It is optional. A set value must pass the rules of auth spec section 3.3: ASCII, at most 254 bytes, and it parses as `lettre::Address`. A wrong value stops the start, and the error names the variable. A blank value counts as not set.
2. If it is not set, the API logs a `warn` at start, and the queue returns `contact_email: null`. `reviewer grant` refuses to run without it (section 9.2). So a reviewer cannot start with no contact address.
3. The address is not a secret. It is not in the release (human answer in bead OtherTongue-fx8t.11). The web app shows it on the Part 2 page of the notice. It is one setting for all users: `GET /api/v1/contact` gives `{"contact_email": string or null}` to anyone, without a session (bead OtherTongue-6l7.211).
4. [configuration.md, API](../configuration.md#api) lists it, and `.env.example` and the Compose stack pass it.

### 2.8 `PUT /api/v1/review/comments/{client_comment_id}`

`CommentBody`: `{"assignment_id": string, "item_id": string, "text": string}`, with the field rules of section 2.5. `CommentSaved`: `{"client_comment_id": string, "item_id": string}`.

The route does steps 1 to 5 of section 2.5, with the key `client_comment_id`. The replay compares `assignment_id`, `item_id` and `text`. Then:

1. If the pair has no exported mark, return `409 item_not_exported`.
2. If the pair already has 20 comment rows, return `409 comment_limit`. The lock of section 2.5, step 3 makes the count exact. A comment is a rare fix after export, so 20 is far above real use. The limit keeps the export of one pair small.
3. Insert the row with `created_at = clock_timestamp()`. Commit. Return `201 CommentSaved`.

A comment that commits after a claim waits for the next export (ADR-0016 section 4, rule 8).

### 2.9 Rate limit

| Limit                | Key     | Value                                                                                                        | Routes                        |
| -------------------- | ------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------- |
| Review writes        | User ID | 120 requests in each window of 60 seconds, with the window type of the per-IP limit of auth spec section 6.2 | answers, comments, terms      |
| Review clips         | User ID | 60 requests in each window of 60 seconds, with the same window type                                          | the clip route (section 13.7) |
| Review clips at once | User ID | 4 reads that run at the same time                                                                            | the clip route                |

1. Each request that reaches the rate limit check counts. A replay counts, and so does a request that the handler refuses. A request that an earlier check of section 2.1, rule 2 refuses does not count. Above the limit: `429 rate_limited` with `Retry-After`.
2. Each refusal goes to the security log module with the limit name `review_writes`, `review_clips` or `review_clips_at_once` (auth spec section 9, rule 4).
3. `RateLimits::alpha1()` gets the values. The unit test of auth spec section 6.5, rule 2 checks it.
4. The other `GET` routes have no limit of their own. They need a reviewer session. The clip route has two, because each request reads and hashes a file of up to 2 MB. A refusal for reads at once has `Retry-After: 1`, and it counts in the window of the clip reads.

### 2.10 Error codes

| Code                    | Status | Meaning                                                                      | Added by |
| ----------------------- | ------ | ---------------------------------------------------------------------------- | -------- |
| `forbidden`             | 403    | The user has no `reviewer` role                                              | fx8t.17  |
| `invalid_terms_version` | 422    | Section 2.6, rule 2                                                          | fx8t.17  |
| `terms_required`        | 403    | No acceptance of the current terms version                                   | fx8t.20  |
| `idempotency_conflict`  | 409    | The same key with another body                                               | fx8t.20  |
| `set_closed`            | 409    | The set is closed                                                            | fx8t.20  |
| `item_exported`         | 409    | The pair has an exported mark                                                | fx8t.20  |
| `item_not_exported`     | 409    | A comment on a pair with no exported mark                                    | fx8t.20  |
| `comment_limit`         | 409    | The pair has 20 comments (section 2.8), or the item is a clip (section 13.8) | fx8t.20  |
| `invalid_choice`        | 422    | Section 2.5, step 7                                                          | fx8t.20  |
| `invalid_text`          | 422    | Section 7                                                                    | fx8t.20  |
| `clip_unavailable`      | 404    | The server does not have the clip (section 13.7)                             | fx8t.32  |

Each code is a variant of `ApiError`. The unit test of `error.rs` lists it. These codes of the review routes exist already: `update_required`, `bad_origin`, `unauthenticated`, `not_found`, `invalid_path`, `invalid_json`, `invalid_body`, `unsupported_media_type`, `payload_too_large` and `rate_limited`.

## 3. Review set JSON

### 3.1 The file

Schema: [review-set.json](../../content/schema/review/v1/review-set.json). Example: [review-set.example.json](../../content/fixtures/review-portal/review-set.example.json). `npm run review:set -- <batch file>` writes it to `review-email-out/<batch>-set.json`. Git ignores that folder. `review load` reads it from standard input.

1. The output is deterministic: the same batch file and the same records give the same bytes. The file has no time of its making, and `source.commit` is the last commit that changed the batch file, not `HEAD`. So an unrelated commit does not change the bytes, and `review load` can compare SHA-256 values (section 9.3). A change to a record that gives context does change the bytes. `review load` then refuses the new file, and the loaded set stays.
2. UTF-8, no byte order mark, LF line ends, an indent of two spaces, one final LF. Telugu is literal, not `\u` escapes.
3. All text is NFC. It has no character that section 7, rule 3 refuses.

### 3.2 Fields

| Field                             | Rule                                                                                                                                                                                                                                                                                                               |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `format`, `version`               | `othertongue-review-set`, `1`                                                                                                                                                                                                                                                                                      |
| `language`                        | The language of the batch (`te`)                                                                                                                                                                                                                                                                                   |
| `batch`                           | The file name without `.md`                                                                                                                                                                                                                                                                                        |
| `batch_number`                    | The `**Batch:**` line                                                                                                                                                                                                                                                                                              |
| `reviewer`                        | The `**Reviewer:**` line                                                                                                                                                                                                                                                                                           |
| `source`                          | `path`, `sha256` (of the file bytes at `commit`) and `commit` (the full SHA of the last commit that changed the file: `git log -1 --format=%H -- <file>`)                                                                                                                                                          |
| `title`                           | The `#` heading                                                                                                                                                                                                                                                                                                    |
| `intro`                           | The prose before the first `##` heading, as blocks                                                                                                                                                                                                                                                                 |
| `items[].row_id`, `items[].group` | The row ID, and the row ID without its letter suffix                                                                                                                                                                                                                                                               |
| `items[].position`                | Section 3.4                                                                                                                                                                                                                                                                                                        |
| `items[].category`                | The `Category` cell. `open-question` for a row of an old-style table (ADR-0016 section 11).                                                                                                                                                                                                                        |
| `items[].heading`                 | The nearest heading above the table                                                                                                                                                                                                                                                                                |
| `items[].instructions`            | The headings above the row, each with the prose right under it. This is the `chain` of `parseBatch` in `packages/content-tools/src/review/batch.ts`. After it comes the prose between the table above and the table of the row (ADR-0016 section 11). This applies only when no heading is between the two tables. |
| `items[].question`                | Each question cell as `{"header", "text"}`, in column order. It does not hold the row ID, the `Category` cell, the `Choices` cell, the `Why we ask` cell or the answer cell. An empty cell is left out.                                                                                                            |
| `items[].choices`                 | The `Choices` cell, split at `;`. Each choice is trimmed, and its runs of spaces are collapsed. Nothing else changes: section 3.5, rule 7 refuses a choice with a Markdown mark or text that is not NFC. Empty for `alt-word`, `open-question` and an old-style row.                                               |
| `items[].reason`                  | The cell under the header `Why we ask`, or null                                                                                                                                                                                                                                                                    |
| `items[].context`                 | Section 3.3. Null for an old-style row.                                                                                                                                                                                                                                                                            |

A **block** is `{"kind": "h", "level": <2 to 6>, "text"}`, `{"kind": "p", "text"}` or `{"kind": "li", "text"}`. The text of a block and of a question cell keeps `**bold**` and `*italic*` marks, because batch files use italics for "our guess". The tool removes code marks, and a link becomes its text. The client shows a `**` pair as bold and a `*` pair as italic (section 8, rule 10). `parseBatch` now turns bold into CAPS and drops italics for the email. For `review:set`, its option `keepMarks` keeps the two marks. The email output does not change. The tool drops an intro paragraph that starts with `**Date:**`, `**Bead:**`, `**Batch:**` or `**Reviewer:**`.

The `Why we ask` column is a question column of a portal table. Rule P1 allows such columns. Bead OtherTongue-fx8t.13 adds it to the batch guide. Its cell is frozen like the other question cells (rule P6), and the apply tool compares it with them.

### 3.3 Context

The context of a row comes from each `lexeme` and `example` record whose `questions` holds the row ID or its group ID (ADR-0008 section 3). A `kin-rule` or `note` record gives no context: it has no script and no romanization, and its question cells already say what the row asks. At most 5 records, in record ID order. For each record:

| Field           | `lexeme`                                                                | `example`                       |
| --------------- | ----------------------------------------------------------------------- | ------------------------------- |
| `type`          | `lexeme`                                                                | `example`                       |
| `script`        | `script`                                                                | `script`                        |
| `romanizations` | `romanization_casual`, in order. Not the `forms`.                       | `romanization_casual`, in order |
| `meanings_en`   | `gloss_en` (a list)                                                     | `[translation_en]`              |
| `register`      | `register`                                                              | `register`                      |
| `example`       | The first record of `examples`: `{"script", "translation_en"}`, or null | null                            |

1. The context is display-only. The card marks it as context. `covers` never rests on it (ADR-0016 section 2, and rule P3). If no record gives context, `context` is null.
2. The schema caps are above the data of 2026-12-12: at most 50 romanizations (the data has 12 at most) and 10 meanings (4 at most). `review:set` refuses a record above a cap (section 3.5). It never cuts a list.
3. The card hides the context field that the row asks about (section 6, rule 2).

### 3.4 Position

1. A group is **doubtful** when one of its rows has a `Why we ask` cell.
2. Doubtful groups come first, then the other groups. In each of the two parts, groups keep the batch file order.
3. The rows of one group stay together, in the order of their letter suffix.
4. Positions are 1 to n with no gap. A set has at most 500 items.

### 3.5 Refusals of `npm run review:set` (bead OtherTongue-fx8t.15)

The tool exits with code 2 and writes nothing in these cases:

1. The batch file has uncommitted changes, or it is not in `HEAD`.
2. It is an audio batch (`**Batch:** A<n>`) and one of the audio refusals A1 to A7 below applies. An audio batch makes an audio set (section 13.4), not a text set.
3. A row has the category `audio` or `vulgar`.
4. A table has two or more answer columns (ADR-0016 section 11).
5. The batch file has no open row.
6. The set fails the schema. This includes a context record above a cap of section 3.3, rule 2.
7. A choice has a Markdown mark (`*`, `` ` ``, `[`) or a `|`, or its text is not NFC. The tool names the row. It never rewrites a choice.
8. A context record has the register `vulgar`. Vulgar words are not in v1 (ADR-0016 section 1).
9. The batch file is not in `content/review/`. Or it fails a check that the content validator makes on the text of this one file. Or the tool cannot read one of its question rows, so no open row drops out in silence. Checks against other batch files or the base commit do not run here. CI runs them.

For an audio batch, rules 1, 5, 6 and 9 apply. Rules 3, 4, 7 and 8 are for text batches. Rule 6 is for the schema of section 13.4. Rule 9 runs the checks of an audio batch file. The tool also refuses these cases, and names the row where it can:

- **A1.** A row has a filled answer cell.
- **A2.** A row has a master with no audio entry, or with more than one.
- **A3.** The audio entry of a row does not list the rendition of the row.
- **A4.** The audio entries of the rows are of more than one language.
- **A5.** A clip is vulgar (ADR-0019 section 1, rule 2). This is so when its text group is that of a vulgar holder of the same language. It is also so when a vulgar holder lists the audio key of the clip, whatever other text the holder has. A retired holder counts too. A holder is a lexeme, an item of `forms` or an example. A form with no `register` of its own has the register of its lexeme.
- **A6.** A `pick / reject` row is the only one of its text, or two rows that are not a repeat pair have one rendition. `review load` refuses such a set.
- **A7.** The tool cannot read an audio entry file in `content/audio/<language>/entries`; it names the file.

`review:set` warns, and still writes the set, when the current value of a record is not one of the choices of its row (rule P3). A row with no `Choices` column is an open question, not a refusal (ADR-0016 section 11).

The warning skips a row whose choices hold both `yes` and `no`, because the value is in the question cell. It also skips a `confirm-list` row. The values of the forms of a record count too. A `register` row compares `casual`, `normal` and `bookish` as the record values `colloquial`, `neutral` and `literary`. A `kin` row with no choice in Telugu script is skipped. Any other `kin` row needs only one of its words among the choices.

The tool also warns when the commit of the batch file is not on `origin/main`, and when `content/` outside `content/review/` has uncommitted changes. An audio set gets only these two warnings.

### 3.6 Checks of `review load` beyond the schema

The API code checks the rules of the schema. Section 11.3, rules 2 and 3 give the tests that keep the two the same: the examples and the invalid cases. The command also checks:

1. Positions are 1 to n, row IDs are unique, and each `group` is its row ID without the letter.
2. A `B<n>-` row ID has `n` equal to `batch_number`. A short row ID is allowed only when `batch_number` is 1 or 2 (batch file rule 2).
3. The choices of one item are unique after the compare of rule P3. Each choice passes the valid-answer test of batch file rule 4.
4. Each text passes section 7, rules 1 and 3.
5. Standard input has at most 4 MiB.

## 4. Export JSON

### 4.1 The file

Schema: [review-export.json](../../content/schema/review/v1/review-export.json). Example: [review-export.example.json](../../content/fixtures/review-portal/review-export.example.json). `review export create` prints it, in the format of section 3.1, rules 2 and 3.

| Field               | Rule                                                                                                                                                                                                          |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `format`, `version` | `othertongue-review-export`, `1`                                                                                                                                                                              |
| `export_id`         | The key of the `review_exports` row                                                                                                                                                                           |
| `created_at`        | The UTC time of the claim, in whole seconds                                                                                                                                                                   |
| `sets[]`            | Each set with a claimed answer or comment. Text sets come first, ordered by `batch_number` as a number. Audio sets follow (section 13.1). `batch`, `batch_number`, `language` and `source` come from the set. |
| `answers[]`         | For each pair with claimed answers, the latest one (highest `seq`), in item `position` order, then in `reviewer` order: `row_id`, `reviewer` (the `role_id` of the assignment), `kind`, `cell`, `fork`        |
| `comments[]`        | Each claimed comment, in item `position` order, then in `seq` order: `row_id`, `reviewer`, `text`                                                                                                             |

The arrays have no `maxItems`: the claim takes every unclaimed row, and the schema must not refuse a real export. `answers[]` has at most 500 entries for each assignment of the set. `comments[]` has at most 20 entries for each pair (section 2.8). `cell` has at most 1,007 characters: the prefix `other: ` and a text of 1,000 (section 7, rule 2). `cell` and the comment `text` have no character that section 7, rule 3 refuses.

1. **People.** Every object of the schema has `additionalProperties: false`, and a role ID is the only field for a person. So a file with a user ID, a username, an email address, an IP address or a session detail fails the schema. The apply tool checks the schema first and refuses such a file (bead OtherTongue-fx8t.16).
2. **Corrections.** There is no correction answer (ADR-0016 section 4, rule 6). A comment is the only change after export. It is in `comments[]`, never in `answers[]`. The apply tool lists each comment and never writes it into a cell (rule P8).
3. **Cell.** `cell` is the canonical cell of section 5, before the escapes of the apply tool.
4. **Times.** The file has no time of an answer or of a comment.
5. **Changed questions.** For each row, the apply tool compares the non-answer cells in the batch file now with the same cells at `source.commit`. If a cell differs, the tool does not fill the row and lists it. The linguist asks again in a new batch file (rule P6).

### 4.2 The latest answer and the fork mark

This answers the note of 2026-12-11 on bead OtherTongue-fx8t.8 (skeptic finding 1).

1. Each answer row has `replaces`: the key of the answer that the card showed as the latest one, or null.
2. The server keeps all rows. The latest row of a pair is the row with the highest `seq` (ADR-0016 section 4, rule 4). A device clock never takes part.
3. At insert, the server sets `forked` (section 2.5, step 8). A row is forked when it does not replace the row that was latest at that moment. Examples:
   - Two tabs answer the same item from the same base. The second insert is forked.
   - A phone retries an old answer after a second device answered the item. The retry is forked.
4. The export gives `fork: true` when the latest row of the pair is forked.
5. The apply tool lists a row with `fork: true` under CHECK THESE, with its cell. It does not fill the row. The human asks the reviewer, then fills the cell by hand or leaves the row open (bead OtherTongue-fx8t.16).
6. If a later answer replaces a forked row in the normal way, the mark stops. The reviewer saw the forked answer and chose again.

The server sets `forked` once, at insert. It does not read older rows after that. So the mark still works after purge deletes older rows (section 10.3).

## 5. Canonical cells

The rule is ADR-0008 Amendment 2, rule P5. This table maps each answer kind to its cell, with examples.

| `kind`     | Request                       | Cell                                 | Example request                                  | Example cell                |
| ---------- | ----------------------------- | ------------------------------------ | ------------------------------------------------ | --------------------------- |
| `choice`   | `choice`                      | The choice, as in the `Choices` cell | `"choice": "yes"`                                | `yes`                       |
| `choice`   | `choice` (Telugu)             | The choice                           | `"choice": "బావ"`                                 | `బావ`                        |
| `choice`   | The `no` choice with a `text` | `no: <text>`                         | `"choice": "no", "text": "we type tatayya only"` | `no: we type tatayya only`  |
| `other`    | `text`                        | `other: <text>`                      | `"text": "taatayya"`                             | `other: taatayya`           |
| `text`     | `text`                        | The text                             | `"text": "చెల్లి, for a younger sister"`            | `చెల్లి, for a younger sister` |
| `not_sure` | none                          | `not sure`                           | `"kind": "not_sure"`                             | `not sure`                  |
| `skipped`  | none                          | `skipped`                            | `"kind": "skipped"`                              | `skipped`                   |

The `no` choice is the choice whose compare form (rule P3) is `no`. Its cell starts with `no: ` in lower case. The apply tool writes `|` as `\|` (rule P5).

## 6. Category to aspects, and the display of each category

The "may cover" list is rule P2. The layout is design option B (bead OtherTongue-fx8t.10). Every card shows the question cells first. Then it shows the context of section 3.3, marked as context.

| Category                                                                         | Answer controls                                                                     |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `romanization`, `main-spelling`, `script`, `meaning`, `register`, `kin`, `forms` | A radio group of the choices, Other with a text field, Not sure, Skip               |
| `phrase`                                                                         | The same. The `no` choice opens a field for an alternative (the cell `no: <text>`). |
| `confirm-list`                                                                   | The same. The card shows every item of the list on one screen. No "approve all".    |
| `alt-word`, `open-question`                                                      | A text field, Not sure, Skip                                                        |

1. A row with a `reason` shows it under the question cells as "Why we ask".
2. The context must not show the current value as a hint. A card hides the context field that a part asks about until every such part of the card has an answer: `romanizations` for `romanization` and `main-spelling`, `script` and `example` for `script`, `meanings_en` and `example` for `meaning`, and `register` for `register`. The `example` shows a spelling in Telugu script and an English meaning, so it is hidden for these two categories too. So a spelling card, with the `romanization` and `main-spelling` rows of one group, shows the romanizations after its `main-spelling` part has an answer (design README, "What the reviewer needs").
3. The rows of one group show as parts of one card (ADR-0016 section 4, rule 3). Each part sends its own answer.
4. A row of an old-style table shows its instructions and its question cells, and no context (ADR-0016 section 11). A portal row shows its heading.
5. The set `intro` shows at the start of each visit to an assignment, in a panel that the reviewer can close.
6. A text set never holds `audio` or `vulgar`, because `review:set` and `review load` refuse them (sections 3.5 and 3.6). Audio clips are in audio sets (section 13).

## 7. Input limits

The rules are ADR-0016 section 6. They apply to `choice`, to `text` and to the comment `text`.

1. Apply NFC. Then trim white space at both ends.
2. A text has at most 1,000 characters (Unicode scalar values) after rule 1. A body has at most 16 KiB.
3. Refuse these characters:
   - the controls U+0000 to U+001F and U+007F to U+009F (ADR-0016 section 6).
   - the bidi controls U+202A to U+202E and U+2066 to U+2069 (ADR-0016 section 6).
   - the bidi marks U+061C, U+200E and U+200F.
   - the invisible U+00AD (soft hyphen), U+200B (zero width space), U+2060 to U+2064 (word joiner and invisible operators), U+FEFF (byte order mark), and the tag characters U+E0000 to U+E007F.
   - the line and paragraph separators U+2028 and U+2029.

   Allow U+200C (ZWNJ) and U+200D (ZWJ) anywhere in a text, also at its end: they are not white space, so rule 1 does not trim them. Telugu needs no character of the list above.

4. Refuse a text that fails the valid-answer test of batch file rule 4. Before the test, remove each ZWNJ and ZWJ from a copy of the text. A text fails when the copy is one of these, in any case, with or without one trailing `.`:
   - empty, so a text of ZWNJ and ZWJ only fails.
   - `?` or `-`.
   - `not sure`, `unknown` or `skipped`.
5. A failure of rules 2 to 4 for a text gives `422 invalid_text`. A body over the limit gives `413 payload_too_large`.
6. The client changes each typed line break to a space before it sends.

Test cases (bead OtherTongue-fx8t.20):

| Case                                                    | Expected                                              |
| ------------------------------------------------------- | ----------------------------------------------------- |
| `other` with a text in NFD form                         | `201`. The stored text is NFC.                        |
| `other` with 1,000 Telugu characters                    | `201`                                                 |
| `other` with 1,001 characters                           | `422 invalid_text`                                    |
| `text` with a line break (U+000A)                       | `422 invalid_text`                                    |
| `text` with U+202E                                      | `422 invalid_text`                                    |
| `text` with U+2066                                      | `422 invalid_text`                                    |
| `text` with ZWNJ in a Telugu word                       | `201`                                                 |
| `text` with ZWJ in a Telugu word                        | `201`                                                 |
| `text` with U+200B, U+FEFF, U+00AD or U+2028            | `422 invalid_text`                                    |
| `text` with U+200F, U+2060 or U+E0041                   | `422 invalid_text`                                    |
| `text` that ends with ZWNJ after a Telugu letter        | `201`. The stored text keeps the ZWNJ.                |
| `text` of ZWNJ and ZWJ only                             | `422 invalid_text`                                    |
| `other` with `"  Not sure. "`                           | `422 invalid_text`                                    |
| `other` with `"?"` or `"-"`                             | `422 invalid_text`                                    |
| `choice` `"maybe"` on a row whose choices are `yes; no` | `422 invalid_choice`                                  |
| `choice` `"yes"` with a `text`                          | `422 invalid_choice`                                  |
| `choice` `"no"` with `"we type tatayya only"`           | `201`. The export cell is `no: we type tatayya only`. |
| `text` on a row with choices                            | `422 invalid_choice`                                  |
| `other` on a row with no choices                        | `422 invalid_choice`                                  |
| `not_sure` with a `text`                                | `422 invalid_body`                                    |
| A body of 17 KiB                                        | `413 payload_too_large`                               |

## 8. Client

ADR-0016 section 7 and the human's scope answer of 2026-12-11 fix these points. Architect-frontend owns this section in the build beads.

1. **Route.** A lazy route `/review` in `apps/web`. Same session cookie, sign-in screens, Telugu font, generated API client and release. The build names the review chunk `review-<hash>.js` and its style file `review-<hash>.css`. A `chunkFileNames` rule and an `assetFileNames` rule in `apps/web/vite.config.ts` give these names to the chunk of the `/review` route module, to its style file and to no other file. A second budget in `scripts/check-bundle-size.mjs` finds the two files by these names: together at most 30 KiB gzip (ADR-0016, Amendment 2). For each of the two types, the script fails when no file or more than one file has the name. It also fails when the service worker precaches one of the two files. The precache leaves them out with the `globIgnores` entry `**/review-*.{js,css}` in `apps/web/src/lib/pwa/workbox.ts`. So a learner never downloads them, and the browser loads them from the network when `/review` opens.
2. **Guard.** Signed out: sign-in, then back to `/review`. No `reviewer` role: a short "not a reviewer" page. `terms.accepted` is false in the queue: the notice of the reviewer notice, Part 1, with the agree tap. The tap sends `POST /api/v1/review/terms` with the version of the shown text.
3. **Contact.** The Part 2 page shows `contact_email` from the queue. If it is null, the page shows no address.
4. **Online only.** No review database on the device (no `ot-review-<userId>`), no outbox, no prefetch of items, no Cache Storage entry. The service worker keeps `/api/` on `NetworkOnly`. Unsent answers and comments live in one in-memory store, a module of the review chunk. Nothing else holds them.
   - Each entry holds its UUIDv7 key, its body and the user ID of the session that made it.
   - The send loop sends an entry only while the session user is the user of the entry.
   - When the client sees another user ID in `GET /api/v1/auth/session` (a sign-in as another account), it clears the store before the first request of that user. If the store held an entry, the client then shows a notice with the number of answers and comments that were not sent. A sign-out clears it too (rule 13). The server refuses an entry of another user in any case, because the body names the assignment (section 2.5).
   - The store goes when the page closes.
5. **Answer states.** Sending. Sent (the server confirmed it). Not sent, with Retry, while the entry stays in the store: Retry sends the same key and the same body. Not sent, with no Retry, when the entry left the store after an error (rule 9). An offline banner when the browser is offline. A prompt before the page closes while the store holds an entry. There is no "Saved on phone" state and no "N waiting" count.
6. **`replaces` and the send order.** The client sends the answers of one pair one at a time, in the order of the taps. Each answer sends as `replaces` the `client_answer_id` of the answer before it:
   - The first answer of a visit sends the key of the answer that the card showed from the items route, or null.
   - If the reviewer changes an answer that is Sending or Not sent with Retry, the new answer gets a new key and waits in the store. The card shows the waiting answer with the state of the earlier answer. Retry sends the earlier answer first, with its key and body, then the waiting answer.
   - An answer that the client has not sent yet (a waiting answer, or a held answer of rule 7) leaves the store when the reviewer makes a newer answer of the pair. The newer answer takes its `replaces` value. So the store holds at most one unsent answer for each pair, behind at most one sent one.
   - If the earlier answer gets `201` or `200`, the waiting answer sends the key of the earlier answer as `replaces`.
   - If the earlier answer leaves the store after an error (rule 9), the waiting answer sends the `replaces` value of the earlier answer.
   - The card shows one state for the pair: the state of the newest answer.

   So a first send that reached the server, whose response was lost, never makes the next answer `forked`.

7. **Undo of Not sure and Skip.** A Not sure or Skip tap makes a held answer in the store: the client does not send it while its Undo shows. Undo deletes it, and nothing goes to the server. The next answer of the pair then sends the `replaces` value that the deleted answer had. A newer answer of the pair also deletes it (rule 6). Otherwise the client sends it when the Undo goes: at the next action of the reviewer on another pair or another assignment, or when the page becomes hidden. Until then, the close prompt and the sign-out dialog count it as unsent. No answer kind returns a pair to `not_answered`, so Undo of a sent answer is not possible. "My answers" changes a sent answer instead.
8. **Check before the send.** The client applies section 7, rules 1 to 4 to each text before it makes an answer or a comment. A text that fails shows the reason at its field, and the send button stays off. A choice comes from the `choices` of the item. So a `422` comes only from a fault of the client or a change of the rules. Rule 9 says what the client does then.
9. **On errors.** The entry stays in the store, with the state Not sent with Retry, in these cases only:
   - No response (a network failure or a timeout), or a `5xx` status. When the browser has a connection again (its `online` event), the client also sends again each entry that got no response, with the same key and body. An entry with a `5xx` status waits for Retry.
   - `401`: sign in again. Rule 4 clears the store if another user signs in.
   - `403 terms_required`: show the notice again (the terms version changed). After the agree tap, send the same key and body.
   - `429`: send again after `Retry-After`.
   - `400 update_required`: stop the send loop (ADR-0015 section 5). The "Update needed" message also gives the number of unsent answers and comments. It says that the update loses them, because the store is in memory (rule 4).

   After every other error, the entry leaves the store, and the card shows Not sent with no Retry. The client also does this:
   - `403 forbidden`: the role was revoked. Clear the store. Show the "not a reviewer" page.
   - `403 bad_origin`, `400 invalid_path`, `400 invalid_json`, `413`, `415`, `422 invalid_body`: a client fault. Log the code (no text) to the console.
   - `404 not_found`: the item or the assignment is not there for the session user, for example after a sign-in as another user in another tab. Read the session and the queue again.
   - `409 item_exported`: show the item as read-only with the comment field.
   - `409 item_not_exported`: read the items again.
   - `409 comment_limit`: show that the item takes no more comments.
   - `409 set_closed`: show that the set is closed.
   - `409 idempotency_conflict`: a client fault. Read the items again.
   - `422 invalid_text`: keep the text in its field with the reason, so the reviewer can change it. A change makes a new answer with a new key.
   - `422 invalid_choice`: read the items again.

   `"latest": false` in `AnswerSaved` is a success: the entry leaves the store, and the client reads the items again.

10. **Text.** Every server text is shown as text (no `{@html}`). In a block or a question cell, a `**` pair becomes bold and a `*` pair becomes italic, made with text nodes only.
11. **Language marks.** The client marks each run of Telugu script (U+0C00 to U+0C7F, with ZWNJ and ZWJ) in a `span lang="te"`, also inside an English sentence. The context fields `script` and `example.script`, and each Telugu choice, have `lang="te"`. Romanizations have `lang="te-Latn"`. English text has no `lang="te"`. Telugu has a line height of 1.8.
12. **Choices.** A radio group. No choice selected at the start. Random order on each show. The current value is a choice, not a default. No "approve all".
13. **Sign-out with unsent answers.** This answers the note of 2026-12-11 on bead OtherTongue-fx8t.8 (skeptic finding 2), for the online-only client. If the store holds an answer or a comment, sign-out first tries to send each one once, in the order of rule 6. If one is still not sent, a dialog shows the count and two buttons: stay, or sign out and lose the answers. Sign-out goes on only after the second button, and it clears the store. Bead OtherTongue-fx8t.23 writes the dialog text.
14. **Screens.** The screens of design option B, without the "Saved on phone" state and the offline queue:
    - the notice, the queue and the item cards of section 6.
    - Not sure and Skip with Undo (rule 7), and the answer states.
    - "My answers": change before export, read-only with a comment after export. It is a second view of the card list of one set. It shows each card that has an answer that is not a skip.
    - The progress of a set: the answered cards of the cards that this version can show, and an estimate of 15 seconds for each row with no answer. A skipped row has no answer here.
    - the end of a visit, an empty queue, loading and a load error.

Test cases of the send loop (bead OtherTongue-fx8t.23), with a stub API:

| Case                                                                                         | Expected                                                                                                     |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Answer A is stored, but its response is lost. The reviewer changes it to B, then taps Retry. | The client sends A again (same key, `200`), then B with `replaces` = the key of A. B is not `forked`.        |
| Answer A gets `422 invalid_choice`. The reviewer had changed it to B.                        | A leaves the store. B sends the `replaces` value of A.                                                       |
| Skip, then Undo, then the choice `yes`                                                       | One request with `kind` `choice`. Its `replaces` is the value that the Skip had.                             |
| Skip, then Not sure on the same item                                                         | One request with `kind` `not_sure`. Its `replaces` is the value that the Skip had.                           |
| Skip, then the next item                                                                     | One request with `kind` `skipped`                                                                            |
| A network failure, then a `503`, then Retry with a `201`                                     | The entry stays as Not sent with Retry after each failure. Retry sends the same key and body.                |
| A `401`, then a sign-in as another user                                                      | The store is empty, and the notice of rule 4 shows the count. No request carries an entry of the first user. |
| Another tab signs in as another user. Then the entry sends.                                  | `404`. The entry leaves the store. The client reads the session and clears the store.                        |
| A text of ZWNJ only in Other                                                                 | No request. The field shows the reason.                                                                      |

## 9. Admin commands

### 9.1 Common rules and audit events

1. Each command is a subcommand of the API binary, as `invite create` (auth spec section 10): `docker exec [-i] <api container> othertongue-api <command>`. The image has no shell. No HTTP route does this work in v1.
2. A command reads `OT_DATABASE_URL_FILE`, `OT_LOG_FORMAT` and `RUST_LOG`. `reviewer grant` also reads `OT_CONTACT_EMAIL`. A command runs no migration. If a table does not exist, it exits with an error that tells the operator to start the API once.
3. Exit codes: 0 on success, also for a repeat that changes nothing. 1 on an error. 2 on a wrong argument, with a usage line.
4. Messages for the operator go to standard error. Only `review export create` writes to standard output (the JSON). Each command logs its event to standard error, so with `docker exec` the line shows in the terminal of the operator.
5. Each command writes its event in the transaction of its change (auth spec section 9, rule 1). A repeat that changes nothing writes no event. A `--dry-run` writes no event.
6. `<batch>` is the batch number, for example `900`.

| Command                   | Event                   | Table                 | Fields                                                |
| ------------------------- | ----------------------- | --------------------- | ----------------------------------------------------- |
| `reviewer grant`          | `reviewer_granted`      | `security_events`     | `user_id`                                             |
| `reviewer grant --rebind` | `reviewer_rebound`      | `security_events`     | `user_id`                                             |
| `reviewer revoke`         | `reviewer_revoked`      | `security_events`     | `user_id`                                             |
| `review load`             | `review_set_loaded`     | `review_audit_events` | `batch_number`, `role_id`, `row_count` (items)        |
| `review assign`           | `review_assigned`       | `review_audit_events` | `batch_number`, `role_id`                             |
| `review set close`        | `review_set_closed`     | `review_audit_events` | `batch_number`                                        |
| `review export create`    | `review_export_created` | `review_audit_events` | `export_id`, `row_count` (answer and comment entries) |
| `review export void`      | `review_export_voided`  | `review_audit_events` | `export_id`, `row_count` (freed rows)                 |
| `review export applied`   | `review_export_applied` | `review_audit_events` | `export_id`                                           |
| `review purge`            | `review_purged`         | `review_audit_events` | `row_count` (deleted rows)                            |

Bead OtherTongue-fx8t.17 adds the three `security_events` names to its `CHECK` in a migration, and to auth spec section 9. The security log has no column for the role ID. `reviewer_profiles` holds the role ID of a user.

### 9.2 Reviewers (bead OtherTongue-fx8t.17)

```sh
othertongue-api reviewer grant <username> <role ID> [--rebind]
othertongue-api reviewer revoke <username>
```

1. The command finds the user by the canonical form of the username (auth spec section 3.1, rule 10). An unknown user exits 1.
2. `grant` exits 1 when `OT_CONTACT_EMAIL` is not set, or when the role ID fails the pattern of section 1.2.
3. `grant` without `--rebind` works in one transaction:
   - No profile has the role ID, and the user has no profile: insert the profile and the `user_roles` row.
   - The user has the profile of this role ID: insert the `user_roles` row if it is missing (a grant after a revoke). If the row exists, change nothing.
   - The role ID belongs to the profile of another user: exit 1.
   - The role ID belongs to a profile with no user (the account was deleted): exit 1. The message names `--rebind`.
   - The user has a profile with another role ID: exit 1.
4. `grant --rebind`: the profile of the role ID must have a null `user_id`, and the user must have no profile. Then set `user_id` and insert the `user_roles` row. Otherwise exit 1. Before the command, the admin checks that it is the same person (ADR-0016 section 3, rule 3).
5. `revoke`: delete the `user_roles` row of `reviewer`. Keep the profile. If the row does not exist, change nothing.

### 9.3 Sets (beads OtherTongue-fx8t.18 and OtherTongue-fx8t.21)

```sh
docker exec -i <api container> othertongue-api review load < review-email-out/<batch>-set.json
othertongue-api review assign <batch> <role ID>
othertongue-api review set close <batch>
```

**`review load`** (bead fx8t.18):

1. Read standard input (at most 4 MiB). Compute its SHA-256. Parse and check it (section 3.6). A failure exits 1 and names the field and the problem.
2. If a set with this `batch` exists: the same `set_sha256` changes nothing. Another `set_sha256` exits 1, because a new question goes in a new batch file (rule P6).
3. If another set has this `batch_number`, exit 1.
4. The profile of `reviewer` must have a user with the `reviewer` role. Otherwise exit 1.
5. In one transaction: insert the set, the items and one assignment for that user and role ID. Write the event.
6. Print the batch number, the item count and the role ID.

An audio set file (section 13.4) takes the same command. Section 13.5 gives its checks.

**`review assign`** (bead fx8t.18): an audio set takes no new assignment (section 13.5). The profile of the role ID must have a user with the `reviewer` role. If the set already has an assignment for the role ID, change nothing, also when the set is closed. Otherwise, a closed set exits 1, and an open set gets the new assignment. The command locks the set row. Only the answers of the `**Reviewer:**` role ID fill cells (rule P9).

**`review set close`** (bead fx8t.21): lock the assignment rows of the set in `id` order. Then lock the set row. If `review assign` added an assignment before that lock, release all locks and start again. Set `closed_at = now()` if it is null. A closed set does not change. After the close, the answer and comment routes give `409 set_closed`. The next export still takes the unexported rows of the set (ADR-0016 section 4, rule 10). Run `review purge` before the close (section 10.3, rule 3).

### 9.4 Exports (bead OtherTongue-fx8t.21)

```sh
(umask 077; docker exec <api container> othertongue-api review export create > <file outside the repository>)
othertongue-api review export void <export ID>
othertongue-api review export applied <export ID> --date <YYYY-MM-DD>
```

The `umask 077` makes a new export file readable by its owner only, because it holds answer text. It does not change the mode of an existing file, so use a new file name for each export.

**`review export create`** works in one transaction:

1. Find the assignments that have an answer row or a comment row with no `export_id`, and that are not of an open audio set (section 13.1). Lock them in `id` order. If there is none, print "Nothing to export." to standard error, write nothing to standard output, and exit 0.
2. Make the export ID (UUIDv4). Use `now()` as the export time.
3. `UPDATE review_answers SET export_id = $1 WHERE export_id IS NULL AND assignment_id = ANY($2) RETURNING ...`. Do the same for `review_comments`. This claim is the "clear" of the epic. Nothing is deleted.
4. Build the JSON only from the returned rows and the set and item fields (ADR-0016 section 9, rule 2). For each pair, the entry is the latest returned answer.
5. Insert one exported mark for each pair with a returned answer.
6. Insert the export record: the SHA-256 of the bytes that step 8 prints, the counts, and `state = 'created'`.
7. Write the event. Commit. The deferred foreign keys are checked at the commit.
8. Print the JSON to standard output. Print the export ID, the SHA-256 and the counts to standard error. If the write to standard output fails, exit 1 with this message: "The export exists but was not printed. Run review export void <id>, then export again."

An answer that comes after step 1 for a claimed pair gets `409 item_exported`. An answer for another pair, and every comment that comes after step 1, wait for the next export (ADR-0016 section 4, rule 8).

**`review export void <id>`**:

1. Read the record. If there is no record (purge deleted it, or the ID is wrong), exit 1. If the state is `applied`, exit 1. If the state is `voided`, change nothing.
2. Lock the assignments of its rows in `id` order. Then lock the record and read its state again.
3. Set `export_id` to null on its answer rows and comment rows. Delete its exported marks. Set `state = 'voided'` and `voided_at = now()`. Write the event.
4. Print the number of freed rows and this reminder: "Delete the export file now."

The server keeps no export body (ADR-0016 section 9, rule 3). So void deletes no body. It keeps the record until the next `review purge` (section 10.1, R3). After a void, the pairs are open again, and a new answer can replace a freed answer.

**`review export applied <id> --date <date>`**:

1. The date is the UTC date of the merge of the answers PR. It becomes `applied_on`, and rule R1 counts the 90 days from it in UTC. It must not be more than 1 day before the UTC date of the export, and not more than 1 day after the UTC date of today. Otherwise exit 2.
2. If there is no record, exit 1. If the state is `voided`, exit 1.
3. State `created`: set `state = 'applied'` and `applied_on`. State `applied` with the same date: change nothing. State `applied` with another date: set the new date, and print the old and the new date. See section 12.1, point 3. The event records each change.

### 9.5 Purge (bead OtherTongue-fx8t.21)

```sh
othertongue-api review purge [--dry-run]
```

Section 10 gives the rules and the SQL. `--dry-run` prints the count of each rule and rolls back. Both forms print one line for each rule:

```text
R1 rows of applied exports: 0
R2 rows of exports not applied: 0
R1, R2 export records: 0
R3 voided export records: 1
R4 unexported rows of closed sets: 0
R5 replaced answers of open sets: 3
R6 audit events: 0
```

`--dry-run` also prints one more line after these lines: "Dry run: nothing was deleted."

## 10. Retention

### 10.1 Rules

The rules are ADR-0016 section 10. `review purge` runs them in one transaction. "90 days" is `interval '90 days'` on a `timestamptz`, and the integer `90` on a `date`.

| #   | Rows                                                                           | Deleted when                                            |
| --- | ------------------------------------------------------------------------------ | ------------------------------------------------------- |
| R1  | Answer and comment rows of an export in state `applied`, and its export record | `applied_on + 90` is on or before the UTC date of today |
| R2  | Answer and comment rows of an export in state `created`, and its export record | `created_at + 90 days <= now()`                         |
| R3  | The record of each export in state `voided`                                    | Each run, at any age                                    |
| R4  | Unexported answer and comment rows of a closed set                             | `closed_at + 90 days <= now()`                          |
| R5  | A replaced, unexported answer row of an open set                               | `replaced_at + 90 days <= now()` (section 10.3)         |
| R6  | Rows of `review_audit_events`                                                  | `created_at + 90 days <= now()`                         |

Purge keeps the exported marks (ADR-0016 section 4, rule 7). It keeps sets, items and assignments, because they hold no answer. A set and its items are question text from the public repository. Account deletion deletes the assignments (section 10.4).

The claim gives the export ID to every answer row of a pair, also the older versions. So R1 and R2 delete the older versions with their archived answer (ADR-0016 section 10, rule 1, and the note of bead OtherTongue-fx8t.38).

### 10.2 SQL

```sql
-- Lock order (section 2.1, rule 9): all assignments, then the export records.
SELECT id FROM review_assignments ORDER BY id FOR UPDATE;

-- R1 and R2
SELECT id FROM review_exports
WHERE (state = 'applied' AND applied_on + 90 <= (now() AT TIME ZONE 'UTC')::date)
   OR (state = 'created' AND created_at + interval '90 days' <= now())
ORDER BY id
FOR UPDATE;                                                     -- gives $due
DELETE FROM review_answers  WHERE export_id = ANY($due);
DELETE FROM review_comments WHERE export_id = ANY($due);
DELETE FROM review_exports  WHERE id = ANY($due);

-- R3
DELETE FROM review_exports WHERE state = 'voided';

-- R4
DELETE FROM review_answers a USING review_assignments s, review_sets t
WHERE a.assignment_id = s.id AND s.set_id = t.id
  AND a.export_id IS NULL AND t.closed_at + interval '90 days' <= now();
DELETE FROM review_comments c USING review_assignments s, review_sets t
WHERE c.assignment_id = s.id AND s.set_id = t.id
  AND c.export_id IS NULL AND t.closed_at + interval '90 days' <= now();

-- R5
DELETE FROM review_answers a
USING (
  SELECT seq, lead(created_at) OVER (PARTITION BY assignment_id, item_id ORDER BY seq) AS replaced_at
  FROM review_answers
) n, review_assignments s, review_sets t
WHERE a.seq = n.seq AND a.assignment_id = s.id AND s.set_id = t.id
  AND a.export_id IS NULL AND t.closed_at IS NULL
  AND n.replaced_at + interval '90 days' <= now();

-- R6
DELETE FROM review_audit_events WHERE created_at + interval '90 days' <= now();
```

Then the command writes the `review_purged` event with the sum of the deleted rows, and commits. A run that deletes no row writes no event (section 9.1, rule 5).

### 10.3 Replaced versions in an open set

The human chose 90 days on 2026-12-12 ("90 days is good"). These rules answer the three questions of the panel of bead OtherTongue-fx8t.39 (PR 227).

1. **The start of the 90 days.** `replaced_at` is the `created_at` of the next row of the same pair in `seq` order. The `replaces` value has no effect. So for a fork, the first row that the server stored after the base starts the 90 days of the base. The same applies to a forked row and the row after it.
2. **The clock stops at collection.** R5 takes the unexported rows of an open set only. A claim gives the export ID to every row of the pair. From then on, R1 or R2 deletes the older versions with the archived answer. This also applies to a version that a newer one replaced less than 90 days before the claim. The reviewer notice says the same: "at the same time as the archived answer, or earlier".
3. **Close.** R5 takes the rows of an open set only. After `review set close`, R4 deletes the unexported rows 90 days after the close. So a replaced version that the 90 days of R5 did not reach before the close waits for R4. To keep this wait short, the admin runs `review purge` right before `review set close` (bead OtherTongue-fx8t.27).
4. **Void.** A void sets the export ID of its rows to null. Then R5 applies to them again, with their first `replaced_at`. A version that a newer one replaced more than 90 days before goes at the next purge.
5. **No row stays.** R5 deletes the whole row. No row with answer content or a time stays.
6. **The chain after a deletion.** The newer rows keep their `replaces` values. A deleted row is never the latest row of its pair, so no new answer needs it as a base.
7. **The fork check after a deletion.** The server sets `forked` at insert (section 4.2). A deletion does not change it.
8. **A late retry after a deletion.** The key of a deleted row is free again. So a retry with that key is a new insert, not a replay. Its `replaces` is older than the latest row, so the insert is forked (section 4.2), and the export marks it. The apply tool does not fill a forked row. The client retries only while its page stays open, so this case needs a page that stayed open for more than 90 days.

### 10.4 Account deletion

Account deletion is bead OtherTongue-uei.26 (ADR-0004 D8). One `DELETE FROM users WHERE id = $1` does all the review deletion through the foreign keys:

| Table                                   | Effect                                                                            |
| --------------------------------------- | --------------------------------------------------------------------------------- |
| `review_answers`, `review_comments`     | Deleted (by `user_id`, and by the cascade from `review_assignments`)              |
| `review_assignments`                    | Deleted                                                                           |
| `review_exported_marks`                 | Deleted (cascade from `review_assignments`)                                       |
| `reviewer_terms_acceptances`            | Deleted                                                                           |
| `reviewer_profiles`                     | `user_id` becomes null. The role ID stays reserved (ADR-0016 section 10, rule 3). |
| `security_events`                       | `user_id` becomes null (auth spec section 4.6)                                    |
| `review_exports`, `review_audit_events` | No user column. No change.                                                        |

Until bead uei.26 exists, the [review portal guide](../review-portal.md#requests-from-a-reviewer) gives this one statement to the admin, to run with `psql` in the database container.

### 10.5 Deletion before publication

The reviewer notice promises that the admin removes the answers of a deleted reviewer from the export files before publication. ADR-0016 section 10, rule 4 gives the steps. This query finds the exports of step 1. `$1` is the role ID:

```sql
SELECT e.id, e.created_at
FROM review_exports e
WHERE e.state = 'created'
  AND EXISTS (
    SELECT 1 FROM review_assignments s
    WHERE s.role_id = $1
      AND (EXISTS (SELECT 1 FROM review_answers a WHERE a.export_id = e.id AND a.assignment_id = s.id)
        OR EXISTS (SELECT 1 FROM review_comments c WHERE c.export_id = e.id AND c.assignment_id = s.id)))
ORDER BY e.created_at;
```

For each export, the admin first checks the answers PR. If its answers are already merged into `main`, the admin marks the export applied and does not void it. Otherwise, the admin closes the PR without a merge, deletes its branch, runs `review export void` and deletes the file. Then the admin deletes the account (section 10.4) and runs `review export create`. ADR-0016 section 10, rule 4 gives the full steps, also the step for a voided file that the human applied and did not push.

### 10.6 Copy for the reviewer

These are the read-only queries for the right "Copy" (ADR-0016 section 10, rule 7, and the [reviewer notice](../legal/reviewer-notice.md), which also promises the list of question groups). `$1` is the role ID. The admin runs them in one read-only transaction and puts the output in one file.

```sql
SELECT u.username_display, u.email, u.created_at, u.last_sign_in_at
FROM users u JOIN reviewer_profiles p ON p.user_id = u.id WHERE p.role_id = $1;

SELECT t.terms_version, t.accepted_at
FROM reviewer_terms_acceptances t JOIN reviewer_profiles p ON p.user_id = t.user_id
WHERE p.role_id = $1 ORDER BY t.accepted_at;

SELECT r.batch_number, s.created_at
FROM review_assignments s JOIN review_sets r ON r.id = s.set_id
WHERE s.role_id = $1 ORDER BY ltrim(r.batch_number, 'A')::int, r.batch_number;

-- The admin's work on the question groups of this account. The time limit keeps out the
-- rows of an earlier account with the same role ID (`reviewer grant --rebind`).
SELECT e.event, e.batch_number, e.created_at
FROM review_audit_events e
JOIN reviewer_profiles p ON p.role_id = e.role_id
JOIN users u ON u.id = p.user_id
WHERE e.role_id = $1 AND e.created_at >= u.created_at
ORDER BY e.created_at;

-- An open audio set gives the clip number, not the row ID, so the reviewer stays blind.
SELECT r.batch_number, i.position,
    CASE WHEN r.batch_number NOT LIKE 'A%' OR r.closed_at IS NOT NULL THEN i.row_id END AS row_id,
    a.kind, a.choice, a.text, a.verdict, a.score_correct, a.score_natural, a.wrong_sound,
    a.created_at, a.export_id
FROM review_answers a
JOIN review_assignments s ON s.id = a.assignment_id
JOIN review_sets r ON r.id = s.set_id
JOIN review_items i ON i.id = a.item_id
WHERE s.role_id = $1 ORDER BY ltrim(r.batch_number, 'A')::int, r.batch_number, i.position, a.seq;

SELECT r.batch_number, i.row_id, c.text, c.created_at, c.export_id
FROM review_comments c
JOIN review_assignments s ON s.id = c.assignment_id
JOIN review_sets r ON r.id = s.set_id
JOIN review_items i ON i.id = c.item_id
WHERE s.role_id = $1 ORDER BY ltrim(r.batch_number, 'A')::int, r.batch_number, i.position, c.seq;

SELECT r.batch_number, i.row_id, m.export_id
FROM review_exported_marks m
JOIN review_assignments s ON s.id = m.assignment_id
JOIN review_sets r ON r.id = s.set_id
JOIN review_items i ON i.id = m.item_id
WHERE s.role_id = $1 ORDER BY ltrim(r.batch_number, 'A')::int, r.batch_number, i.position;

SELECT e.event, e.limit_name, e.created_at
FROM security_events e JOIN reviewer_profiles p ON p.user_id = e.user_id
WHERE p.role_id = $1 ORDER BY e.created_at;
```

The other account data (sessions, invite use) follows the auth spec. For progress and problem report receipts, see "Copy of your data" (point 5) of the [Alpha 1 privacy note](../legal/alpha-1-privacy-note.md). The [review portal guide](../review-portal.md#requests-from-a-reviewer) gives the `psql` command.

## 11. Build order and bead map

### 11.1 Order

```text
fx8t.17 ── fx8t.18 ── fx8t.19 ── fx8t.20 ── fx8t.21 ─┬─ fx8t.27 ───────────────────────┐
fx8t.14 ── fx8t.15 ── fx8t.16 ───────────────────────┤                                 │
fx8t.17 ── fx8t.22 ── fx8t.23 ── fx8t.24 ── fx8t.25 ─┴─ fx8t.26 ── fx8t.28 ── fx8t.29 ─┼─ fx8t.30
fx8t.13 ───────────────────────────────────────────────────────────────────────────────┤
fx8t.41 ───────────────────────────────────────────────────────────────────────────────┘
```

Bead OtherTongue-fx8t.18 adds all the tables of sections 1.3 to 1.6 in one migration. So the read routes (fx8t.19) can show answers and marks before the write route (fx8t.20) exists. Their tests insert rows directly.

| Bead                         | Builds                                                                                                                                                                                     | Sections                                 |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------- |
| OtherTongue-fx8t.13          | The batch guide: the `Why we ask` column, doubtful groups first, one example batch in `content/fixtures/`                                                                                  | 3.2, 3.4                                 |
| OtherTongue-fx8t.14          | The validator for `Category` and `Choices` (rules P1 to P6, P10)                                                                                                                           | 5                                        |
| OtherTongue-fx8t.15          | `npm run review:set`. An Ajv test of its output against the schema (the fixture test of section 11.3 exists).                                                                              | 3                                        |
| OtherTongue-fx8t.16          | `npm run review:apply`. The schema check of the export file. The fork rule. The list of comments.                                                                                          | 4, 5                                     |
| OtherTongue-fx8t.17          | Migration of 1.2; `reviewer grant` and `revoke`; `POST /terms`; `REVIEWER_TERMS_VERSION` and its test; `OT_CONTACT_EMAIL`; `RequireRole<Reviewer>` and `forbidden`; the security log names | 1.2, 2.1, 2.6, 2.7, 2.10, 9.1, 9.2       |
| OtherTongue-fx8t.18          | Migration of 1.3 to 1.6; `review load`; `review assign`; their audit events; the schema test of section 11.3                                                                               | 1.3 to 1.6, 3.6, 9.1, 9.3, 11.3          |
| OtherTongue-fx8t.19          | The queue and items routes; the deny-by-default and role tests                                                                                                                             | 2.1 to 2.4                               |
| OtherTongue-fx8t.20          | The answer and comment routes; the input rules; the rate limit; the error codes                                                                                                            | 2.5, 2.8, 2.9, 2.10, 4.2, 7              |
| OtherTongue-fx8t.21          | `review export create`, `void` and `applied`; `review set close`; `review purge`; the schema test of section 11.3                                                                          | 4, 9.3, 9.4, 9.5, 10, 11.3               |
| OtherTongue-fx8t.22          | The route, the guard, the notice, the agree tap, the contact address                                                                                                                       | 8 (rules 1 to 3)                         |
| OtherTongue-fx8t.23          | The in-memory send loop, Retry, sign-out with unsent answers                                                                                                                               | 8 (rules 4 to 9, 13, and the test cases) |
| OtherTongue-fx8t.24, fx8t.25 | The item cards                                                                                                                                                                             | 6, 8 (rules 10 to 12, 14)                |
| OtherTongue-fx8t.26          | Answer states, progress, resume, "My answers", comments                                                                                                                                    | 2.3, 8                                   |
| OtherTongue-fx8t.27          | The guide: the commands, when to run purge, the deletion steps, the copy queries                                                                                                           | 9, 10                                    |
| OtherTongue-fx8t.28          | The end-to-end test. An Ajv check of each export.                                                                                                                                          | All                                      |
| OtherTongue-fx8t.29          | The security check of v1                                                                                                                                                                   | All                                      |
| OtherTongue-fx8t.30          | The pilot with `ns-1` on one real batch. It waits for fx8t.13, fx8t.27, fx8t.29 and fx8t.41.                                                                                               | All                                      |
| OtherTongue-fx8t.41          | The notice names the exported marks, the assignments (a mark names an assignment and an item) and the audit events                                                                         | 1.5, 1.6, 9.1                            |

### 11.2 Doc updates in the same PR

Hard rule 9 in [factory.md](../factory.md):

| Bead                         | Doc                                                        | Change                                                               |
| ---------------------------- | ---------------------------------------------------------- | -------------------------------------------------------------------- |
| OtherTongue-fx8t.17          | [configuration.md](../configuration.md), `.env.example`    | Move `OT_CONTACT_EMAIL` from "Planned settings" to the API table     |
| OtherTongue-fx8t.17          | [auth.md](auth.md) section 9, [deploy.md](../deploy.md)    | The three event names of section 9.1. The grant and revoke commands. |
| OtherTongue-fx8t.15          | [building.md](../building.md)                              | `npm run review:set`                                                 |
| OtherTongue-fx8t.16          | [review-email.md](../review-email.md), or the portal guide | `npm run review:apply`                                               |
| OtherTongue-fx8t.18, fx8t.21 | [deploy.md](../deploy.md)                                  | The review commands                                                  |
| OtherTongue-fx8t.27          | New `docs/review-portal.md`, [README.md](../README.md)     | The guide                                                            |

### 11.3 How the tools and the API tests use the JSON Schemas

1. The tools (beads fx8t.15 and fx8t.16) load the two files with Ajv (draft 2020-12) and the options `allErrors: true, strict: true, strictRequired: false` of `newAjv()` in `packages/content-tools/src/schemas.ts`, which the content checks use too. Strict mode alone does not compile the schemas. The export schema takes its shared definitions from the set schema (`$ref` to `review-set.json`), so a validator loads both files. Ajv is already a dependency of `packages/content-tools`.
2. **Fixtures.** [content/fixtures/review-portal/](../../content/fixtures/review-portal/) has the two valid examples and the folder `invalid/` with one cases file for each schema: `review-set.cases.json` and `review-export.cases.json`. An audio set has its own example and cases file, `audio-review-export.*` (section 13.1), for the same export schema. The audio set file has `audio-review-set.*` (section 13.4), for its own schema. The test of the tools and a Rust test read it. A case has a `name`, the `changes` that it makes to a copy of the example (a JSON Pointer with a new value, or with `remove: true`), and the expected error: the schema `keyword` and the `error_path` (a JSON Pointer). The test `packages/content-tools/test/review-schemas.test.ts` checks that each example passes, and that each case fails with an error of its keyword at its path. So a case cannot fail for another reason after a schema change. A new rule of a schema gets a new case.
3. The API tests (beads fx8t.18 and fx8t.21) load the same files. They use the `jsonschema` crate, which is a normal dependency of `apps/api`. CI checks its licence with `cargo deny`. The test of fx8t.18 checks that each example file of [content/fixtures/review-portal/](../../content/fixtures/review-portal/) passes the schema, and that `review load` takes the set example. It reads `invalid/review-set.cases.json`, applies each case to the set example, and checks that the schema and `review load` both refuse the result. So the Rust checks and the schema agree on each case. The Ajv test of rule 2 pins the keyword and the path; the Rust test does not compare them, because each validator reports the errors under `oneOf` and `if` in its own way. The test of fx8t.21 checks each export that it makes against the export schema. The API binary does not read these schema files: the image build has no `content/` folder.
4. A change to a schema file changes the API code and the tools in the same PR. A breaking change makes `version` 2, with new files in `content/schema/review/v2/`. One exception: bead OtherTongue-fx8t.34 added the audio set of section 13.1 to the schema and the tools only. Bead OtherTongue-fx8t.32 added it to the API.
5. The content checks skip the folders `content/schema/` and `content/fixtures/` (ADR-0008 section 1, rule 5). So `npm run content:validate` does not read these files.

## 12. Decisions on the open points, and differences from bead text

### 12.1 Open points of the spec stub

The first version of this file was a stub from bead OtherTongue-fx8t.7. It left these points open.

1. **The place of the export and purge events.** `review_audit_events` (section 1.6).
2. **The role ID after account deletion, and `--rebind`.** `reviewer_profiles` has `role_id` as its key and a nullable `user_id` (sections 1.2 and 9.2).
3. **The correction of an applied date.** `review export applied` with another date replaces it (section 9.4).
4. **The JSON shape of the question cells and the context.** One shape for all categories (sections 3.2 and 3.3). The card picks the layout (section 6).
5. **The replay and `409 item_exported`.** The replay comes first (section 2.5, step 4).

### 12.2 Differences from the text of the build beads

The ADR wins over older bead text (ADR-0016, "Follow-up"). `pm` updates these beads with this table:

| Bead                           | Older bead text                                                                                                         | This spec                                                                                                                                                                                             |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| fx8t.8, note of 2026-12-11 (3) | `review purge --before <date>`                                                                                          | `review purge [--dry-run]`. The rules compute the dates (ADR-0016 section 8). The admin still starts each run.                                                                                        |
| fx8t.8, note of 2026-12-11 (4) | `review set close` moves to milestone 2                                                                                 | In v1 (ADR-0016 section 4, rule 10, and section 8)                                                                                                                                                    |
| fx8t.8, note from fx8t.11      | Say if void deletes the stored export body                                                                              | The server stores no body. Void frees the rows and deletes the marks. Purge deletes the record (section 9.4).                                                                                         |
| fx8t.8, description            | Corrections marked in the export                                                                                        | No correction answer. Comments are a separate list (section 4.1, rule 2).                                                                                                                             |
| fx8t.15                        | A row with no `Choices` is refused                                                                                      | It is an open question with no context (ADR-0016 section 11).                                                                                                                                         |
| fx8t.16                        | An export path inside the repository is refused                                                                         | An export file inside any git work tree is refused (rule P7). A fork row is listed, not filled (section 4.2).                                                                                         |
| fx8t.17                        | `reviewer_profiles` with `user_id` as its key, `vulgar_opt_in`, `terms_version` and `terms_accepted_at`. No `--rebind`. | `role_id` is the key, and `user_id` can be null. Acceptances are rows of the append-only `reviewer_terms_acceptances`. No vulgar column in v1 (section 1.2). `reviewer grant --rebind` (section 9.2). |
| fx8t.18                        | One active assignment for each set                                                                                      | A set can have more than one assignment. `review assign` (section 9.3).                                                                                                                               |
| fx8t.19                        | Progress with an estimate                                                                                               | Counts only. The client makes the estimate (section 2.3).                                                                                                                                             |
| fx8t.20                        | A new answer after export is a correction                                                                               | `409 item_exported`. A comment has its own route (section 2.8).                                                                                                                                       |
| fx8t.21                        | `review export get` and a stored body                                                                                   | No `get` and no body. `review export applied` (section 9.4).                                                                                                                                          |
| fx8t.23                        | Dexie store, outbox, sign-out deletes the store                                                                         | Online only, with an in-memory retry. Sign-out with unsent answers asks first (section 8, rule 13).                                                                                                   |
| fx8t.24                        | Fetch the next 20 items into the store. The answer goes to the outbox.                                                  | All items of an assignment in one response, held in memory only. The answer goes to the in-memory send loop (section 8, rules 4 and 6).                                                               |
| fx8t.26                        | "Saved on phone", "N waiting", "send a correction"                                                                      | Sending, Sent, Not sent with Retry. A comment after export (section 8).                                                                                                                               |
| fx8t.29                        | Audit lines for export, get and void                                                                                    | No `get`. The audit events of section 9.1.                                                                                                                                                            |

## 13. Audio items

- **Status:** The export, apply and batch tool parts are complete (bead OtherTongue-fx8t.34, sections 13.1 to 13.3). The API parts are complete (bead OtherTongue-fx8t.32, sections 13.4 to 13.8). `npm run review:set` writes the audio set file (bead OtherTongue-kd8s.4, section 13.4). The audio card is complete (bead OtherTongue-fx8t.33, section 13.9).
- **Decisions:** [ADR-0019](../adr/0019-blind-audio-review-in-the-portal.md).

The other sections of this spec describe text sets, and name where audio sets differ. The beads add:

| Part                                                                                         | ADR-0019         | Bead                            |
| -------------------------------------------------------------------------------------------- | ---------------- | ------------------------------- |
| Set file for an audio batch and the load checks. The listening order comes from `review:set` | sections 2 and 3 | fx8t.32 (the file and the load) |
| Clip table, answer columns and the down step                                                 | section 7        | fx8t.32                         |
| Item fields, the clip route and the answer kind `audio`                                      | sections 2 to 5  | fx8t.32                         |
| Close mark in the export, apply rules and the batch tool rule                                | sections 5 and 6 | fx8t.34                         |

### 13.1 Audio sets in the export

This is the contract of `review export create` for an audio set. The schema is [review-export.json](../../content/schema/review/v1/review-export.json) (`$defs/audioSet` and `$defs/audioAnswer`). The example is [audio-review-export.example.json](../../content/fixtures/review-portal/audio-review-export.example.json). The file stays `version` 1: each export with text sets only stays valid, and its bytes do not change.

1. **Which sets.** `review export create` takes no answer of an open audio set (no `closed_at`). It claims the answers of a closed one as it claims text answers (section 9.4). So an audio set is in one export, unless the admin voids it.
2. **Set.** A set is an audio set when `batch_number` starts with `A`. It has these fields, each required:

   | Field                         | Value                                                                                                            |
   | ----------------------------- | ---------------------------------------------------------------------------------------------------------------- |
   | `batch`, `language`, `source` | As for a text set (section 4.1)                                                                                  |
   | `batch_number`                | `A<n>`, the `**Batch:**` line of the batch file                                                                  |
   | `closed_at`                   | The close mark: `review_sets.closed_at` in UTC, in whole seconds, as `created_at`                                |
   | `answers`                     | For each item with claimed answers, the latest one (highest `seq`), in item `position` order. At least one entry |
   | `comments`                    | `[]`. An audio item takes no comment                                                                             |

3. **Order of the sets.** Text sets come first, as section 4.1 orders them. Audio sets follow, ordered by `n` as a number.
4. **Answer.** Each field is required. A field with no value is `null`, not absent.

   | Field                       | Value                                                                              |
   | --------------------------- | ---------------------------------------------------------------------------------- |
   | `row_id`                    | The row of the item, `A<n>-<nnn>`                                                  |
   | `position`                  | The position of the item in the listening order, from 1. The reviewer saw "Clip N" |
   | `reviewer`                  | The `role_id` of the one assignment                                                |
   | `kind`                      | `audio`, `not_sure` or `skipped`                                                   |
   | `verdict`                   | `approve` or `not_approve` for `audio`, else `null`                                |
   | `correct_sounds`, `natural` | 1 to 5, or `null`                                                                  |
   | `wrong_sound`               | `true` (yes), `false` (no) or `null`                                               |
   | `fork`                      | As section 4.2                                                                     |

   An `approve` has all of `correct_sounds`, `natural` and `wrong_sound`. A `not_approve` can leave each one `null`. A `not_sure` or `skipped` answer has `null` in `verdict` and in all three.

5. **Not in the file.** No `cell`, item ID, SHA-256, duration or time of an answer. The values are the ones that the reviewer gave: the server does not turn an approve below a bar into `not_approve`.

### 13.2 Apply

`npm run review:apply` reads an audio set from the same export file as the text sets. The schema refuses an audio set with no `closed_at`, so the whole export is refused. For each audio set, the tool writes all four answer cells of every row of the batch file in one write (ADR-0019 section 6):

| Answer of the row                  | Correct sounds, natural, wrong sound            | Verdict                       |
| ---------------------------------- | ----------------------------------------------- | ----------------------------- |
| `approve`                          | The numbers, and `yes` or `no`                  | The first value of `Choices`  |
| `not_approve`                      | Each number or `yes` or `no`, or `-` for `null` | The second value of `Choices` |
| `approve` with `fork: true`        | `-`                                             | `-`                           |
| `not_sure`, `skipped` or no answer | `-`                                             | `-`                           |

- A `not_approve` with `fork: true` is written. CHECK THESE lists each forked answer of any kind, because an earlier "not approve" can be behind a later skip.
- CHECK THESE also lists the rows of a group that has two or more approves that meet the bars. The cells are written, and `--record` makes no approve record for them.
- **Nothing is written** for a batch in these cases. The report says why.
  - The file has a filled cell.
  - Git cannot read the batch file of the set.
  - A header line, or a row without its answer cells, differs from the file of the set.
  - An answer has a role ID that is not the one on the `**Reviewer:**` line.
  - An answer names no row of the file.
  - A row has two answers.
- The command refuses the whole export, with exit code 2, in these cases:
  - The batch number differs.
  - The batch file does not parse.
  - A master has no audio entry, or more than one.
  - The tool cannot read the audio entries.
- The tool parses the filled file with the parser of `--record` before it writes. It prints the `--record` command with the record date: the local date of `closed_at` on the computer that runs the tool.
- The other rules of the command hold as for text sets (`--write` only for the human, no export file in a git work tree, no uncommitted changes).

### 13.3 The audio batch tool

`npm run content:audio-bundle` refuses a clip whose entry is not `approved` when its text group has an `approved` entry ([ADR-0019](../adr/0019-blind-audio-review-in-the-portal.md) section 5, rule 6). The human names a planned replacement candidate with `--replacement <key>`. The option also refuses a key that is `approved`, or whose text has no `approved` clip. The other refusals of the tool hold (see [building.md](../building.md#audio-review-bundle)).

### 13.4 The audio set file

`review load` reads it from standard input, as a text set file. Schema: [review-audio-set.json](../../content/schema/review/v1/review-audio-set.json). Example: [audio-review-set.example.json](../../content/fixtures/review-portal/audio-review-set.example.json). Invalid cases: `invalid/audio-review-set.cases.json`. `npm run review:set -- <audio batch file>` writes it to `review-email-out/<batch>-set.json` (bead OtherTongue-kd8s.4). Section 3.5 gives its refusals. Rules 2 and 3 of section 3.1 apply. Rule 1 does not: each run makes a new random order (ADR-0019 section 2, rule 2). The text and the language of a clip come from the audio entry whose master is the master of the row. The text is the `text` of its recipe.

| Field                                           | Rule                                                                                                           |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `format`, `version`                             | `othertongue-review-audio-set`, `1`. `review load` reads the kind of set from `format`                         |
| `language`, `batch`, `reviewer`, `source`       | As for a text set (section 3.2)                                                                                |
| `batch_number`                                  | `A<n>`, the `**Batch:**` line                                                                                  |
| `bars`                                          | `{"correct_sounds", "natural"}`, the `**Bars:**` line, each 1 to 5                                             |
| `clips[].row_id`                                | `<batch_number>-<nnn>`                                                                                         |
| `clips[].position`                              | The place in the listening order, 1 to n                                                                       |
| `clips[].group`                                 | A number (1 to 999) for the `pick / reject` rows of one group, else null. The API replaces it with a random ID |
| `clips[].text`                                  | The Telugu text that the voice must say                                                                        |
| `clips[].rendition_sha256`, `clips[].extension` | The rendition of the row, and `webm`                                                                           |

The file has no title and no prose of the batch file (ADR-0019 section 2, rule 5). The writer of the file makes the order random (ADR-0019 section 2, rule 1) and refuses vulgar audio (ADR-0019 section 1, rule 2). `review load` cannot check that the order is random. It cannot find vulgar audio, because the API has no content records.

A set has 1 to 999 clips. `review load` also checks that positions are 1 to n, that row IDs are unique, that a group has two or more clips at positions next to each other, and that one rendition is in the set at most twice (a repeat pair). The two clips of a pair are at least `min(15, floor(n / 2))` positions apart. The clips of a group have one `text`, and so have the two clips of a pair. This comparison does not count ZWNJ (U+200C) and ZWJ (U+200D).

### 13.5 Load and storage

1. `review load` checks that each clip is the file `<rendition_sha256>.<extension>` in the folder `OT_AUDIO_DIR`, at most 2,000,000 bytes, with that SHA-256. One bad clip, or no folder, refuses the set and names the row. It stores nothing.
2. The same bytes again change nothing, and the command does not read the clips then. Other bytes for a loaded batch are refused. So one audio batch has one listening order.
3. An audio set has exactly one assignment. `review assign` for another role ID exits 1.
4. The migration of bead fx8t.32 adds:

   | Table                | Columns                                                                                                                                               |
   | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
   | `review_sets`        | `bar_correct`, `bar_natural` (`smallint`, set for an `A<n>` batch only). `batch_number` takes `A<n>`                                                  |
   | `review_clips` (new) | `item_id` (primary key), `language_id`, `rendition_sha256`, `extension`, `script`, `group_id` (`uuid` or null)                                        |
   | `review_answers`     | `verdict`, `score_correct`, `score_natural`, `wrong_sound`, each nullable, and the `kind` `audio`. `CHECK` constraints keep the rules of section 13.8 |

5. An audio item is a `review_items` row with the category `audio`. Its `group_id` is empty: the group of a clip is in `review_clips`. The set has a portal title (`Audio clips, batch A<n>`) and an empty intro. The app owns the text of the card.
6. The down step deletes every audio set with its assignment, answers and marks. [operations.md](../operations.md#database-migrations) gives the steps before it.

### 13.6 Items and queue

`GET .../items` of an audio set has an empty `items` and this field. A text set has no such field.

```json
"audio": {
  "bars": { "correct_sounds": 4, "natural": 3 },
  "items": [
    {
      "item_id": "0c9a8b7d-6e5f-4a3b-8c2d-1e0f9a8b7c6d",
      "position": 1,
      "group_id": null,
      "text": "తాతయ్య",
      "state": "not_answered",
      "client_answer_id": null
    }
  ]
}
```

1. `group_id` marks a group. The card shows the note "approve at most one" for its clips. An item holds no `Choices` cell: the verdict is always `approve` or `not_approve`.
2. `client_answer_id` is the key of the latest own answer, for `replaces`. The response has no kind and no content of an answer.
3. `state` is as for a text item. So a skip is `sent`, and the queue counts it in `answered`.
4. No reviewer response holds a SHA-256, a row ID, a text group ID, a duration or a file path.

### 13.7 The clip route

`GET /api/v1/review/assignments/{assignment_id}/items/{item_id}/audio`, with `RequireRole<Reviewer>`. It needs no terms acceptance, as the items route.

| Status                                     | When                                                                                                                       |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| `200`                                      | The clip: the exact bytes of the file, `Content-Type: audio/webm`, `Cache-Control: no-store`                               |
| `400 invalid_path`, `401`, `403 forbidden` | As the other review routes                                                                                                 |
| `404 not_found`                            | The assignment belongs to another user, or the item is not a clip of its set                                               |
| `404 clip_unavailable`                     | The file is not in `OT_AUDIO_DIR`, is larger than 2,000,000 bytes, or has the wrong SHA-256. Also with no folder           |
| `409 set_closed`                           | The set is closed                                                                                                          |
| `429 rate_limited`                         | More than 60 requests of the user in 60 seconds, or a fifth read of the user while 4 run, with `Retry-After` (section 2.9) |

1. The file name comes only from the stored SHA-256 and extension. No request value goes into a path.
2. Each request reads the whole file and checks the SHA-256 before it sends a byte.
3. No `ETag`, `Last-Modified` or `Content-Disposition` header, and no `Range` support.
4. A log line holds the user ID, the assignment ID, the item ID and the reason. It never holds the SHA-256.
5. The app must treat `429` as a wait: it asks again after `Retry-After`. It loads at most 4 clips at a time.

### 13.8 Audio answers

`PUT /api/v1/review/answers/{client_answer_id}` takes these fields too (ADR-0019 section 4):

| Field                       | Rule                                                                                                                                     |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `kind`                      | An audio item takes `audio`, `not_sure` or `skipped`. A text item never takes `audio`. A wrong kind for the item is `422 invalid_choice` |
| `verdict`                   | `approve` or `not_approve`. Required for `audio`                                                                                         |
| `correct_sounds`, `natural` | 1 to 5, or null                                                                                                                          |
| `wrong_sound`               | `true`, `false` or null                                                                                                                  |

1. An `approve` needs `correct_sounds`, `natural` and `wrong_sound`. A missing one, a score out of range, or one of the four fields on another kind is `422 invalid_body`. An `audio` answer takes no `choice` and no `text`.
2. The server stores the values as sent. It does not turn an approve below a bar into `not_approve` (section 13.1, rule 5).
3. The response and a replay give IDs only. A replay compares all fields.
4. The comment route refuses an audio item with `409 comment_limit`: the item takes no comment. The code is not new, because a new error code on a path needs a new API prefix (ADR-0015 section 2).

### 13.9 The audio card

The card is option B of the [design](../../design/OtherTongue-kd8s.1/README.md). Where the design and [ADR-0019](../adr/0019-blind-audio-review-in-the-portal.md) differ, the ADR applies.

1. The app reads the clips of the open card only, and frees them when the card closes. It reads at most 4 at a time, and it waits after a `429`.
2. A save of a group with an approved clip sends "skipped" for the other clips (ADR-0019 section 5). The approve goes after the server has those answers. So the card shows no score questions for the other clips. With "Approve none", each clip has optional scores.
3. A clip that the reviewer skipped cannot be the approved one, until the reviewer takes the skip back.
4. The queue and "My answers" show clip numbers and "Answered". "Skipped" shows only for a card that this page skipped, until the next load of the page.
5. "Undo" after a save opens the card again. It sends nothing. The next save replaces the answer.

## Links

- [ADR-0016](../adr/0016-native-speaker-review-portal.md): the portal decision
- [ADR-0008](../adr/0008-content-schema.md), section 10 (batch file rules) and section 13, Amendment 2
- [specs/auth.md](auth.md): conventions, rate limits, the security log, the admin command pattern
- [docs/review-email.md](../review-email.md): the email path and `review:parse`
- [docs/legal/reviewer-notice.md](../legal/reviewer-notice.md): notice, terms version, retention promises
- [configuration.md, API](../configuration.md#api): `OT_CONTACT_EMAIL`
