# ADR-0016: Native speaker review portal

- **Status:** Proposed
- **Date:** 2026-12-12
- **Deciders:** Project owner (human approver); architect-backend (author); architect-frontend (client section). Consults: security, legal-privacy, linguist, skeptic.
- **Bead:** OtherTongue-fx8t.7 (epic OtherTongue-fx8t)
- **Decision record:** in the `--design` field of the bead. Accepted by the human on 2026-12-12 ("I accept fx8t.7."), after the skeptic answer and the human's scope answer of 2026-12-11.
- **Spec:** [docs/specs/review-portal.md](../specs/review-portal.md). The stub is in this PR. Bead OtherTongue-fx8t.8 completes it.
- **Relation to other ADRs:** [ADR-0008](0008-content-schema.md) gets Amendment 2 in the same PR (section 13, "Amendment 2: portal batch tables"). This ADR adds a fourth role to [ADR-0004](0004-authentication-and-sessions.md) section 7 and to the example of [ADR-0015](0015-api-versioning.md) section 2, rule 2 (bead OtherTongue-fx8t.6 built the role). It does not change [ADR-0002](0002-offline-storage-and-sync.md) (section 7).

## Context

The native speaker reviews content in batch files (`content/review/`). Until now the batches went by email ([docs/review-email.md](../review-email.md)). The human wants a web portal next to the app (epic OtherTongue-fx8t, 2026-12-11): a queue of items with choices and a free "other" answer, each answer saved at once, and an admin export. "The most important part is to make the process easy for the native speaker reviewers."

These are the forces:

1. **Proof.** ADR-0008 section 10 makes the batch files the only proof behind evidence. A question is on `main` before its answer. Only the human writes answer cells (question H12). Answer and evidence are never in one PR. A portal must not weaken these rules.
2. **Identity and privacy.** The repository and the content packs carry role IDs only, such as `ns-1` ([ADR-0007](0007-content-licence-and-source-use.md) section 5). The reviewer's account is personal data. The reviewer notice ([docs/legal/reviewer-notice.md](../legal/reviewer-notice.md)) promises what the portal keeps and for how long.
3. **Accounts exist.** Invite-only accounts, server-side sessions, the `Origin` check, rate limits and the security log come from ADR-0004 and [docs/specs/auth.md](../specs/auth.md).
4. **Short visits.** The reviewer answers on a phone for 1 to 5 minutes at a time. The human: "The portal will make it easier to give little bits of feedback at a time when it's convenient" (bead OtherTongue-fx8t.2, 2026-12-11).
5. **One host.** The API runs on one NAS (ADR-0005). The admin has shell access to the host.
6. **Pending batches.** No batch has gone to the speaker by email yet. Every pending text batch waits for the portal (human, bead OtherTongue-fx8t.3, 2026-12-11). Batch 1 and batch 2 are on `main`, and batch file rule 5 freezes their header rows.

Human answers that this ADR applies:

| Bead | Answer (2026-12-11 unless noted) |
|---|---|
| fx8t.1 | Option A: an invited account plus the role `reviewer`, granted by an admin command. The session lasts 30 days from the last use. |
| fx8t.2 | Text items only in v1. Admin work by commands only. After export, an item is read-only with a comment field. |
| fx8t.3 | No batch goes by email. Every pending text batch waits for the portal. |
| fx8t.4 | Archived answers are kept 90 days after the answers PR merges. Then the admin purge command deletes them. |
| fx8t.7 (scope) | Online only (no offline queue). Keep append-only answers. No `export get`. Two reviewers can get one set (keep `review_assignments`). Keep the `Category` column and all planned values. Keep the comment field. Add a command that marks an export applied. |
| fx8t.10 (2026-12-12) | Design option B of bead OtherTongue-fx8t.9: a queue list, items open in place. |
| fx8t.11 (2026-12-12) | An export that is never applied: 90 days after the export. Answers of a cancelled or closed set: 90 days after the close. Security log: 90 days. Portal has `ns-1` only in v1. |

## Decision

The review portal is a lazy `/review` route in the PWA. It is a front end over the batch files of ADR-0008. A reviewer with an invited account and the `reviewer` role answers text rows on a phone. The admin exports the answers with a command. The human applies the export to the batch file with a local tool and commits it. So the proof rules of ADR-0008 section 10 do not change. ADR-0008 gets an additive amendment: a text batch table can have a `Category` column and a `Choices` column, each row asks for one sub-answer, and each answer cell holds one canonical text.

### 1. Scope of v1

1. **In v1:** text rows only. Choices, Other, Not sure and Skip. Free text for a row with no choices. Progress, resume, "My answers", a change before export and a comment after export. The admin commands of section 8. The local tools `npm run review:set` and `npm run review:apply`.
2. **Not in v1:** audio rows and vulgar words (epic OtherTongue-kd8s; ADR-0009 amendment in bead OtherTongue-fx8t.31). An admin web page (bead OtherTongue-fx8t.37, deferred). An offline queue on the device. `review export get`.
3. **Planned values now.** Every planned `Category` value, also `audio` and `vulgar`, is in the first enum of the batch file rules and of the API (ADR-0008 Amendment 2, rule P2; ADR-0015 section 2, rule 2). So the later epic needs no breaking change.
4. **Reviewers.** V1 has the reviewer `ns-1` only (human, bead OtherTongue-fx8t.11, 2026-12-12). The tables allow more (section 4, rule 7).

### 2. The flow

1. The linguist writes a text batch file with the columns of ADR-0008 Amendment 2. A PR merges it to `main`.
2. The human runs `npm run review:set -- <batch file>`. The tool reads the committed file and the records that it names. It writes a review set JSON to the git-ignored folder `review-email-out/`. The set holds the open rows only.
3. The admin loads the set: `docker exec -i <api container> othertongue-api review load < <set file>`. The API assigns it to the reviewer whose role ID equals the `**Reviewer:**` line of the batch.
4. The reviewer answers in `/review`. Each answer goes to the server at once.
5. The admin runs `review export create`. The command prints the export JSON to standard output. The admin redirects it to a file outside the repository.
6. The human runs `npm run review:apply -- <export file>`. The tool fills the answer cells of the open rows. The human reads the result and commits it in a PR (ADR-0008 Amendment 2, rule P7).
7. After that PR merges, a linguist PR adds evidence (ADR-0008 section 10, change rule 6). This step does not change.
8. The admin runs `review export applied <export id> --date <merge date>`. The retention clock starts (section 10).

### 3. Access and roles

1. **Role.** The `roles` table has the value `reviewer` (bead OtherTongue-fx8t.6, auth spec section 4.1). Sign-up never gives it. No HTTP route grants or removes it.
2. **Grant and revoke.** Only two admin commands change it: `reviewer grant <username> <role ID>` and `reviewer revoke <username>`. Grant adds the `user_roles` row and a `reviewer_profiles` row that maps the user to one role ID. Revoke removes the `user_roles` row. It keeps the profile.
3. **Role IDs.** A role ID matches the pattern of ADR-0008 section 11, rule 1. One user has at most one role ID. The API never gives a role ID to a second user, also after the first account is deleted (ADR-0008 section 11, rule 5). The spec gives the table shape that keeps this.
4. **Every route checks the role.** Each review route takes `RequireRole<Reviewer>`. A user with no `reviewer` role gets `403 forbidden`. The deny-by-default test of auth spec section 7.2 lists no review route as public.
5. **Object checks.** A reviewer reads and writes only her own assignments, answers and comments. Any other assignment, item, answer or comment gives `404 not_found`, never `403`. So a reviewer cannot learn that another object exists.
6. **Session.** A reviewer session has the learner limits: 30 days idle, 90 days at most (ADR-0004 section 4). The security consult suggested a shorter limit (SHOULD). The human chose option A with the 30-day session (bead OtherTongue-fx8t.1), because visits are short and rare. The admin has no web session in v1, so ADR-0004's shorter admin limit has no route to protect yet.
7. **Roles in the session.** `GET /api/v1/auth/session` returns `reviewer` in `roles` (auth spec section 5.1). The client shows `/review` only to a user with that role.

### 4. Data model

The spec gives the DDL. Each migration has a down step. These rules are fixed here:

1. **Tables.** `reviewer_profiles`, `review_sets`, `review_items`, `review_assignments`, `review_answers`, `review_comments`, `review_exports` and a table for the terms acceptances. The spec can merge or split tables if the rules below still hold.
2. **Language.** Each table that holds language content has `language_id` (`te` now): `review_sets`, `review_items`, `review_answers` and `review_comments`.
3. **One item for each row.** A review item is one batch row: one row ID, one answer cell. The client shows the rows of one group (for example `B3-107a` and `B3-107b`) as parts of one card. The server stores and checks each row on its own.
4. **Append-only answers.** An answer is a new row. A change before export adds a new row. The latest row for the pair (assignment, item) wins. "Latest" is the server insert order, never a client clock. No route updates or deletes an answer row.
5. **Idempotent writes.** The client makes a UUIDv7 for each answer and each comment. It is the key in the path. The pair (user, key) is unique. The same key with the same body gives the stored result again (`200`). The same key with another body gives `409 idempotency_conflict`. A retry after a lost response reuses the key.
6. **After export.** When an export holds the latest answer of a pair, that pair is read-only. A new answer for it gets `409 item_exported`. The reviewer can add a short comment to it. A comment is append-only, idempotent like an answer, and goes into the next export. The apply tool never writes a comment into an answer cell (ADR-0008 Amendment 2, rule P8).
7. **Two reviewers.** A set can have more than one assignment. `review load` makes the first one. `review assign <batch> <role ID>` adds another. Each assignment has its own answers. Only the answers of the role ID on the `**Reviewer:**` line can fill the cells of that batch file (ADR-0008 Amendment 2, rule P9). What to do when two reviewers disagree is the deferred human bead OtherTongue-fx8t.5.
8. **Closed sets.** `review set close <batch>` stops new answers and comments for the set (`409 set_closed`). The export still takes its unexported answers.
9. **Terms.** Before the first answer, the reviewer accepts the contribution terms (CC BY-SA 4.0) of the reviewer notice. The server stores each acceptance with the terms version and the time. It never overwrites an earlier acceptance. Each answer and comment route refuses a reviewer with no acceptance of the current version (`403 terms_required`). The spec says where the server reads the current version.

### 5. API contract

All paths are under `/api/v1/review/` (ADR-0015). The spec gives the types, the full error list and the OpenAPI notes.

| Method and path | Purpose | Main errors |
|---|---|---|
| `GET /api/v1/review/queue` | The reviewer's assignments, with answered and left counts | `401`, `403 forbidden` |
| `GET /api/v1/review/assignments/{id}/items` | The items of one assignment in batch order, each with the latest own answer and its state (not answered, sent, exported) | `401`, `403 forbidden`, `404 not_found` |
| `PUT /api/v1/review/answers/{client_answer_id}` | Store one answer | `403 terms_required`, `404 not_found`, `409 idempotency_conflict`, `409 item_exported`, `409 set_closed`, `422 invalid_choice`, `422 invalid_text`, `429 rate_limited` |
| `PUT /api/v1/review/comments/{client_comment_id}` | Store one comment on an exported item | as above, and `409 item_not_exported` |
| `POST /api/v1/review/terms` | Accept a terms version | `422 invalid_terms_version` |

1. Every route can also return `400 update_required` (ADR-0015 section 4). Each `PUT` and `POST` can return `403 bad_origin`, `413 payload_too_large` and `415` (auth spec sections 2 and 5.11).
2. Each response has `Cache-Control: no-store` (auth spec section 5.11).
3. The response enum `category` has every value of ADR-0008 Amendment 2, rule P2, from the first release (ADR-0015 section 2, rule 2).
4. **Rate limit.** About 120 answer and comment writes for each user each minute. Above it: `429 rate_limited` with `Retry-After` (auth spec section 6.2). The spec gives the exact number.

### 6. Input rules

1. The server applies NFC to each text field.
2. A text field has at most 1,000 characters after NFC. A request body has at most 16 KiB.
3. The server refuses control characters (U+0000 to U+001F, U+007F to U+009F; so also line breaks) and the bidi controls U+202A to U+202E and U+2066 to U+2069, with `422 invalid_text`. It allows ZWJ (U+200D) and ZWNJ (U+200C).
4. A choice answer must equal one of the choices of the item. Otherwise `422 invalid_choice`. The choice `no` can carry a text (ADR-0008 Amendment 2, rule P5). A row with choices also takes Other with a text, Not sure and Skip. A row with no choices takes free text, Not sure or Skip only.
5. Each text field is trimmed, and must not be empty.
6. The server never logs answer text or comment text. Logs hold the user ID (auth spec section 2, rule 8).

### 7. Client (architect-frontend)

1. **Route.** `/review` is a lazy route in `apps/web`. It shares the session cookie, the sign-in screens, the Telugu font, the generated API client and the release of the app. Its chunk has a budget of 25 KiB gzip (a second budget in `scripts/check-bundle-size.mjs`). The initial budget does not change.
2. **Guard.** A signed-out user goes to sign-in and comes back to `/review`. A signed-in user with no `reviewer` role sees a short "not a reviewer" page. A reviewer with no current terms acceptance sees the notice of the reviewer notice, Part 1, first.
3. **Online only.** The portal keeps no review data on the device: no IndexedDB store, no outbox, no prefetch, no Cache Storage entry. The service worker keeps `/api/` on `NetworkOnly` (ADR-0002, "Service worker caching"). An unsent answer stays in memory only, with its key, until it is sent or the page closes.
4. **Answer states.** Each answer shows one state: Sending, Sent (the server confirmed it), or Not sent with Retry. Retry sends the same key. When the browser is offline, a banner says that answers cannot be sent now. If the page closes with an unsent answer, the browser asks first.
5. **Layout.** Design option B of bead OtherTongue-fx8t.9: a queue list, items open in place. No choice is selected at the start. The order of the choices is random. The current value is one choice, never a default. There is no "approve all".
6. **Safe text.** The client shows every text from the server as text, never as HTML (no `{@html}`). The CSP of ADR-0004 section 5 applies. Telugu text has `lang="te"`.
7. **ADR-0002.** Review answers are not learner events. They never enter the user event log or the outbox. Sign-out has no review data to delete. The ADR-0002 rule "User data goes only through the outbox" covers the event log only, so this ADR does not change it.

### 8. Admin commands

All commands are subcommands of the API binary, as `invite create` (auth spec section 10): `docker exec [-i] <api container> othertongue-api <command>`. No HTTP route does this work in v1.

| Command | Effect |
|---|---|
| `reviewer grant <username> <role ID>` | Add the role and the profile (section 3) |
| `reviewer revoke <username>` | Remove the role. Keep the profile. |
| `review load` | Read a review set JSON from standard input, check it, store it, assign it (section 2, step 3) |
| `review assign <batch> <role ID>` | Add an assignment for a second reviewer |
| `review set close <batch>` | Stop new answers and comments |
| `review export create` | Claim and print an export (section 9) |
| `review export void <export id>` | Free the rows of an export that is not marked applied |
| `review export applied <export id> --date <YYYY-MM-DD>` | Record the merge date of the answers PR |
| `review purge [--dry-run]` | Delete the rows that are past their retention (section 10) |

1. **Audit.** Each command records one event with the export ID or the batch, the role ID, the row count and the time. A grant or revoke is a role change in the security log (ADR-0004 section 4, row "Security log"; auth spec section 9). The spec decides where the export and purge events go, because the security log has no column for an export ID or a count.
2. **No export rate limit.** The security consult asked for an export rate limit (SHOULD). It is for an HTTP export route. V1 has none: the export needs shell access to the host. The admin page of bead OtherTongue-fx8t.37 must add a rate limit if it comes.

### 9. Export

1. **Claim.** `review export create` runs one transaction. It gives a new export ID to each answer row and each comment row that has no export ID. So it claims exactly the rows that no export holds. An answer that commits after the claim waits for the next export. Nothing is deleted at export.
2. **Content.** The export JSON holds, for each pair (assignment, item) with a claimed answer, the latest answer only, and each claimed comment. Each entry has the batch, the row ID, the role ID, and the SHA-256 and git commit of the batch file that the set came from. An answer entry also has the canonical cell text (ADR-0008 Amendment 2, rule P5). A comment entry has the comment text. It never holds a user ID, a username, an email address, an IP address or a session detail.
3. **Stored data.** The server keeps the export ID, the SHA-256 of the printed JSON, the row count, the time and the state (created, voided or applied with its date). It does not keep the export body. There is no `review export get`.
4. **Lost file.** If the admin loses the file before the apply step, `review export void <id>` frees its rows. A new export then gives the same answers. Void refuses an export that is marked applied.
5. **The file.** The admin keeps the file outside the repository. The apply tool refuses an export file inside the repository. `.gitignore` also ignores the export file name (bead OtherTongue-fx8t.16). The admin deletes the file when the answers PR merges, or 90 days after the export if the answers never merge (human, bead OtherTongue-fx8t.11, 2026-12-12). The apply tool prints this reminder.

### 10. Retention and privacy

1. `review purge` deletes answer and comment rows by these rules (human answers, beads OtherTongue-fx8t.4 and OtherTongue-fx8t.11):
   - rows of an export that is marked applied: 90 days after the applied date.
   - rows of an export that is not marked applied: 90 days after the export.
   - unexported rows of a closed set: 90 days after the close.
2. The purge is a command, not a timer. The admin runs it; the guide of bead OtherTongue-fx8t.27 says when.
3. Account deletion (ADR-0004 D8 and bead OtherTongue-uei.26) also deletes the answers, comments, assignments and terms acceptances of the user. The profile keeps its role ID with no user, so the role ID is never used again (section 3, rule 3).
4. The portal has no device ID of its own and no analytics. Logs hold user IDs, never answer text. The proxy log is kept at most 14 days (ADR-0013).
5. Answers in a batch file on GitHub are public and stay (reviewer notice, "The licence cannot be taken back").

### 11. Batch files with no Choices column

Batch file rule 5 freezes the header rows of tables in the base. So batch 1, batch 2 and the other batch files on `main` cannot get a `Choices` column. The portal shows each open row of such a table as an open question: free text, Not sure and Skip. Its category is `open-question`. The rows stay valid, and no question is asked twice.

A table with two or more answer columns cannot go into a set. On 2026-12-12 no text batch file on `main` has such a table: each question table has one answer column. `review:set` refuses such a table, as the email tools do. The linguist asks one thing in each row (ADR-0008, question H16).

## Options considered

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Lazy `/review` route in the PWA, invited account, admin commands, human apply step (chosen)** | One sign-in, cookie, font, API client and release. Proof rules unchanged. Small admin surface. | The reviewer needs an account. The admin works in a shell. A weak signal needs a manual Retry. |
| B. A personal long-lived link for each reviewer, no account | Least friction | The link is a bearer secret. It leaks by forward, history or screenshot. It cannot use the session, rate limit and role checks of ADR-0004. The human chose A (bead fx8t.1). |
| C. A separate app, or a page on the Astro site | Independent of the app release | Two sign-in flows, two cookies, two font and API client copies, two releases. |
| D. An admin web page for load, export and void | No shell for the admin | More routes with the highest privilege, plus UI and tests. One admin runs these steps a few times a month. The human chose commands (bead fx8t.2). |
| E. Re-issue the questions of the old batch files in a new batch file | Every row gets choices | Each question is asked twice, and the old rows stay open for ever. |
| F. The server writes the batch file or opens the PR | No manual apply step | The server needs write access to the repository, and H12 needs the human to commit the reply. |
| G. A full correction answer after export | A reviewer can fix a mistake in the portal | A second answer for an exported row needs void and merge rules. The human chose read-only plus a comment (bead fx8t.2). |
| H. An offline queue on the device (Dexie store, outbox, prefetch) | Works with no signal | About 400 more client lines and sync tests. The human cut it (scope answer). |

## Consequences

- **Good:** The reviewer answers small parts on a phone, when it suits her. The proof chain of ADR-0008 stays: the batch file on `main` is still the only proof, and the human still writes every answer cell. Role IDs are the only identity in the repository. The canonical cells let the linguist map answers with less work.
- **Bad:** The server now keeps reviewer answers (personal data), so the purge command and the reviewer notice must stay in step. The admin runs four or five commands for each round. A reviewer with a weak signal must tap Retry. Old batch files show only open questions.
- **Follow-up:**
  - Bead OtherTongue-fx8t.8 completes [docs/specs/review-portal.md](../specs/review-portal.md).
  - Bead OtherTongue-fx8t.14 adds Amendment 2 to the validator. No batch file uses the new columns before it merges.
  - Beads that this ADR and the scope answer change (spec stub, section 11): fx8t.15 (rows with no Choices are open questions), fx8t.18 (more than one assignment for each set), fx8t.20 (`409 item_exported` and the comment route), fx8t.21 (no `export get`; `export applied`; purge rules), fx8t.23 (no device store), fx8t.26 (online answer states).
  - The deployment guide (bead OtherTongue-fx8t.27) documents the commands and the purge time. `docs/deploy.md` and `docs/configuration.md` change in the build beads (factory hard rule 9).

## Revisit when

- The pilot (bead OtherTongue-fx8t.30) shows that manual Retry loses answers or time: reconsider an offline queue.
- A second reviewer starts (bead OtherTongue-fx8t.5): decide the rules for disagreement.
- The admin runs the commands more than about once a week: reconsider the admin page.
- The audio and vulgar milestone starts (epic OtherTongue-kd8s): its ADR amendment adds the item rules.
