# Spec: native speaker review portal

- **Status:** Stub. To be completed in bead OtherTongue-fx8t.8.
- **Decisions:**
  - [ADR-0016](../adr/0016-native-speaker-review-portal.md): the portal.
  - [ADR-0008](../adr/0008-content-schema.md) section 13, "Amendment 2: portal batch tables": rules P1 to P10.
  - [ADR-0004](../adr/0004-authentication-and-sessions.md) and [specs/auth.md](auth.md): accounts, sessions, `Origin`, rate limits, security log.
  - [ADR-0015](../adr/0015-api-versioning.md): `/api/v1`, fixed enums.
  - [ADR-0002](../adr/0002-offline-storage-and-sync.md): service worker.
- **Rank:** If this spec and an ADR disagree, the ADR wins.
- **Notice:** [docs/legal/reviewer-notice.md](../legal/reviewer-notice.md) (the first-sign-in text, the terms version, the retention promises).
- **Design:** option B of [design/OtherTongue-fx8t.9](../../design/OtherTongue-fx8t.9/README.md), chosen by the human on 2026-12-12 (bead OtherTongue-fx8t.10).

This stub lists what the spec must hold. The panel of the ADR PR reviews only this stub and its links. Bead OtherTongue-fx8t.8 writes the full text, and its panel reviews it. Each section below names the ADR rules that it must follow. A point already fixed by ADR-0016 is marked "fixed".

## 1. Tables

To be completed: the DDL of each table, its down step, its indexes and its foreign keys.

- `reviewer_profiles`: user to role ID. Fixed: one role ID for each account. A role ID never goes to another person, also after the account is deleted. `reviewer grant --rebind` can give it to a new account of the same person (ADR-0016 section 3, rule 3, and section 10, rule 3). Vulgar opt-in is not in v1 (epic OtherTongue-kd8s adds it).
- Terms acceptances: each acceptance with the terms version and the time. Append-only (ADR-0016 section 4, rule 11).
- `review_sets`: one row for each loaded batch file. It has `language_id`, the batch, the reviewer role ID and the close time. It also has the SHA-256 and the git commit of the batch file.
- `review_items`: one row for each batch row, with `language_id`, the row ID, the position, the category, the choices and the prompt.
- `review_assignments`: a set and a reviewer. A set can have more than one (ADR-0016 section 4, rule 9).
- `review_answers`: append-only (ADR-0016 section 4, rules 4 and 5). It has `language_id`, the idempotency key (unique with the user), the answer kind, the choice and the text. It also has the export ID (null until claimed) and the insert order.
- `review_comments`: append-only, with `language_id`, the key, the text and the export ID (ADR-0016 section 4, rule 6).
- Exported marks: one row for each pair (assignment, item) that an export claimed, with the export ID. No answer text. Purge keeps them. A void removes them. Account deletion deletes them with the assignments (ADR-0016 section 4, rule 7). The export ID stays in a mark after purge deletes its export record.
- `review_exports`: the export record. The export ID, the SHA-256 of the printed JSON, the row count, the time, the state, the applied date. No body (ADR-0016 section 9, rule 3). Purge deletes it with the rows of the export. Each run of purge deletes each voided record, of any age.

## 2. Routes, types and error codes

To be completed: the request and response types, every status code and error code and the OpenAPI notes. Also the order of checks (as auth spec section 2, rule 3).

- Fixed: the five routes of ADR-0016 section 5, under `/api/v1/review/`, with `RequireRole<Reviewer>` and `404` for any object of another user.
- New error codes: `forbidden`, `terms_required`, `idempotency_conflict`, `item_exported`, `item_not_exported`, `set_closed`, `invalid_choice`, `invalid_text`, `invalid_terms_version`. Each is a variant of `ApiError`.
- The answer body: the item, the kind (`choice`, `other`, `text`, `not_sure`, `skipped`), the choice, and the text. The spec maps each kind to the canonical cell of ADR-0008 Amendment 2, rule P5.
- The response enum `category` with every value of rule P2.
- The exact rate limit for answer and comment writes (about 120 each minute for each user).
- Where the server reads the current terms version, and the setting for the reviewer contact address on the notice page. Bead OtherTongue-fx8t.8 defines this setting (human answer in bead OtherTongue-fx8t.11: a server setting, not in the public release). [configuration.md](../configuration.md) changes in the build bead.

## 3. Review set JSON

To be completed: the JSON Schema of the file that `npm run review:set` writes and `review load` reads.

- The batch, the reviewer role ID (from the `**Reviewer:**` line), the language, the SHA-256 and the git commit of the batch file.
- For each open row: the row ID, the position, the category and the choices (empty for a free-text row). Also whether Other is allowed, the question cells by header, the context, and a reason line for a doubtful row.
- Position: groups in batch order, doubtful groups first. The rows of one group stay together, in the order of their letter suffix.
- Context: the Telugu script, romanizations, gloss, register and one example of the records that the row names. It is display-only. The card shows it apart from the question cells and marks it as context. Each value that the row asks the reviewer to confirm is in the question cells (ADR-0016 section 2, ADR-0008 Amendment 2, rule P3).
- A row of an old-style table has the category `open-question`, no choices and no context. The set holds the instruction text above its table, for example "How to answer" (ADR-0016 section 11).
- Refusals: a file with uncommitted changes, an audio batch, a row with `audio` or `vulgar`, a table with two or more answer columns.
- `review load`: the same SHA-256 again does nothing. Other content for a loaded batch fails. New questions go in a new batch file (ADR-0008 Amendment 2, rule P6).
- A PR changes the question cells of an open row after `review load`: the apply tool does not fill that row, so it stays open. The linguist asks again in a new batch file (rule P6).
- Optional: `review:set` warns when the current value of a record is not one of the choices of its row (rule P3).

## 4. Export JSON

To be completed: the JSON Schema of the export.

- Fixed (ADR-0016 section 9, rule 2): the latest claimed answer of each pair (assignment, item), each claimed comment, and the canonical cell text. Role IDs only. The SHA-256 and the git commit of each batch file.
- Fixed (ADR-0016 section 9, rule 2): the command builds the body only from the rows that the claim returns.
- The apply tool refuses a file that holds any other field for a person (username, email, IP address, user ID).

## 5. Canonical cells

To be completed: the table that maps each answer kind to its cell, with examples in Telugu and English. The rule is ADR-0008 Amendment 2, rule P5. Do not copy it: link to it, and give the examples only.

## 6. Category to aspects, and the display of each category

To be completed: for each category of rule P2, what the card shows and how. Fixed by the linguist consult and the design:

- Each card shows the question cells first. Then it shows the context: the Telugu script large, the romanization, the English meaning, the current register and one example, if the records have them. An old-style row shows no context (ADR-0016 section 11).
- A doubtful row shows its reason line.
- A spelling card hides the romanization until its main-spelling part is answered (design README, "What the reviewer needs").
- The rows of one group show as parts of one card (ADR-0016 section 4, rule 3).
- The "may cover" list is rule P2. Do not copy it.

## 7. Input limits

To be completed: the test cases. The rules are ADR-0016 section 6: NFC, 1,000 characters for each text field and 16 KiB for each body. Also the refused control and bidi characters, ZWJ and ZWNJ allowed, the valid-answer test of batch file rule 4 and the choice check. The client changes a typed line break to a space.

## 8. Client

To be completed by architect-frontend with the build beads. These points are fixed by ADR-0016 section 7 and the human's scope answer of 2026-12-11.

1. **Route.** A lazy route `/review` in `apps/web`. Same session cookie, sign-in screens, Telugu font, generated API client and release. A second budget in `scripts/check-bundle-size.mjs`: the review chunk at most 25 KiB gzip.
2. **Guard.** Signed out: sign-in, then back to `/review`. No `reviewer` role: a short "not a reviewer" page. No acceptance of the current terms version: the notice of the reviewer notice, Part 1, with the agree tap.
3. **Online only.** No review database on the device (no `ot-review-<userId>`), no outbox, no prefetch of items, no Cache Storage entry. The service worker keeps `/api/` on `NetworkOnly`. An unsent answer stays in memory with its UUIDv7 key until it is sent or the page closes.
4. **Answer states.** Sending. Sent (the server confirmed it). Not sent, with Retry (the same key). An offline banner when the browser is offline. A prompt before the page closes with an unsent answer. There is no "Saved on phone" state and no "N waiting" count.
5. **On errors.** `401`: sign in again. The page keeps the unsent answer in memory while it stays open. `409 item_exported`: show the item as read-only with the comment field. `409 set_closed`: show that the set is closed. `429`: wait for `Retry-After`. `400 update_required`: the update flow of ADR-0015 section 5.
6. **Screens.** The screens of design option B, without the "Saved on phone" state and the offline queue:
   - notice, queue, and the item cards (spelling, word, phrase or line, confirm list, open question).
   - Other field, Not sure and Skip with Undo, and the answer states.
   - My answers: change before export, read-only with a comment after export.
   - end of visit, queue empty, loading, load error.
7. **Choices.** A radio group. No choice selected at the start. Random order on each show. The current value is a choice, not a default. No "approve all".
8. **Text.** Every server text is shown as text (no `{@html}`). Telugu has `lang="te"` and a line height of 1.8.

## 9. Admin commands

To be completed: the arguments, the output and the exit codes (as auth spec section 10, rule 4). Also the audit event of each command, its place, and the steps for [deploy.md](../deploy.md). The command list is ADR-0016 section 8. Fixed: audit events hold no answer or comment text. `review purge` deletes each event 90 days after its time. The human has not yet confirmed these 90 days (ADR-0016 section 8, rule 1, and "Questions for the human"). `review export void` and `review export applied` refuse an export ID with no export record.

## 10. Retention

To be completed: the SQL of `review purge` and its `--dry-run` output. The rules are ADR-0016 section 10. Also the rows of a closed set (items, assignments) and of a voided export. The query that finds the unapplied exports that hold answers or comments of one user (ADR-0016 section 10, rule 4). The read-only queries for the notice right "Copy" (ADR-0016 section 10, rule 7).

Fixed (ADR-0016 section 10, rules 1 and 3):

- Purge deletes the rows of an export and its export record together. It keeps the exported marks.
- Purge deletes the older answer versions of a pair with its archived answer.
- In an open set, purge deletes a replaced, unexported answer row 90 days after the server stored the next newer row of the same pair.
- Account deletion deletes the answers, comments, assignments, exported marks and terms acceptances of the user.

## 11. Build order and bead map

To be completed: a table that maps each section to a bead, as in auth spec section 11. The human's scope answer and ADR-0016 change these beads. The spec bead (or `pm`) updates each one:

| Bead | Change |
|---|---|
| OtherTongue-fx8t.15 | A row with no `Choices` is an open question, not a refusal. It has no context, and the set holds the instruction text above its table (ADR-0016 section 11). |
| OtherTongue-fx8t.16 | Refuse an export file inside any git work tree (ADR-0008 Amendment 2, rule P7). |
| OtherTongue-fx8t.17 | Add `reviewer grant --rebind` (ADR-0016 section 3, rule 3). |
| OtherTongue-fx8t.18 | A set can have more than one assignment. Add `review assign`. Each batch file is loaded once. |
| OtherTongue-fx8t.20 | After export, an answer gets `409 item_exported`. A comment has its own route. No correction answer. The answer write, the comment write and the export claim lock the assignment row (ADR-0016 section 4, rule 8). |
| OtherTongue-fx8t.21 | No `review export get`. No stored body. Add `review export applied`, the exported marks and the purge rules. Purge deletes the export record, the audit events after 90 days, and the replaced versions of an open set after 90 days. Void and applied refuse a purged export. `review set close` is in v1 (the accepted decision record lists it). |
| OtherTongue-fx8t.23 | No device store and no outbox. Only an in-memory retry. |
| OtherTongue-fx8t.26 | The answer states of section 8, rule 4. |

## 12. Open points for the spec bead

1. The place of the export and purge audit events (security log with new columns, or a review audit table).
2. The table shape that keeps a role ID after account deletion, and `reviewer grant --rebind`.
3. Whether an applied date can be corrected, and how.
4. The JSON shape of the question cells and the context for each category.
5. The shorter reviewer session, if the human wants it (ADR-0016, "Questions for the human").
6. The order of the idempotency replay and the `409 item_exported` check. A retry of an answer that the server stored before the export gets `200`.

## Links

- [ADR-0016](../adr/0016-native-speaker-review-portal.md): the portal decision
- [ADR-0008](../adr/0008-content-schema.md), section 10 (batch file rules) and section 13, Amendment 2
- [docs/review-email.md](../review-email.md): the email path and `review:parse`
- [docs/legal/reviewer-notice.md](../legal/reviewer-notice.md): notice, terms version, retention promises
