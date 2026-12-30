# ADR-0016: Native speaker review portal

- **Status:** Accepted (2026-12-12). The human approved this ADR in chat ("I accept ADR-0016"). Changed 2026-12-14: section 1, rule 4 applies the human answer of bead OtherTongue-fx8t.46 (bead OtherTongue-fx8t.53).
- **Date:** 2026-12-12
- **Deciders:** Project owner (human approver), architect-backend (author), architect-frontend (client section). Consults: security, legal-privacy, linguist, skeptic.
- **Bead:** OtherTongue-fx8t.7 (epic OtherTongue-fx8t)
- **Decision record:** in the `--design` field of the bead. Accepted by the human on 2026-12-12 ("I accept fx8t.7."), after the skeptic answer and the human's scope answer of 2026-12-11.
- **Spec:** [docs/specs/review-portal.md](../specs/review-portal.md): tables, routes, the review set and export JSON Schemas, admin commands and retention. Bead OtherTongue-fx8t.8 completed it from the stub of this ADR.
- **Relation to other ADRs:** [ADR-0008](0008-content-schema.md) gets Amendment 2 in the same PR (section 13, "Amendment 2: portal batch tables"). This ADR adds a fourth role to [ADR-0004](0004-authentication-and-sessions.md) section 7 and to the example of [ADR-0015](0015-api-versioning.md) section 2, rule 2 (bead OtherTongue-fx8t.6 built the role). It does not change [ADR-0002](0002-offline-storage-and-sync.md) (sections "Service worker caching" and "User event log"). Section 7 of this ADR gives the reason.
- **Amendments:** [Amendment 1: several reviewers, split only](#amendment-1-several-reviewers-split-only) (bead OtherTongue-fx8t.49, Proposed). It adds ADR-0008 Amendment 3 in the same PR. [Amendment 2: review chunk budget of 36 KiB](#amendment-2-review-chunk-budget-of-36-kib) (bead OtherTongue-5ry8, Accepted; changed 2026-12-29, bead OtherTongue-fx8t.33).

## Context

The native speaker reviews content in batch files (`content/review/`). Until now the batches went by email ([docs/review-email.md](../review-email.md)). The human wants a web portal next to the app (epic OtherTongue-fx8t, 2026-12-11). It has a queue of items with choices and a free "other" answer. Each answer is saved at once, and the admin exports the answers. "The most important part is to make the process easy for the native speaker reviewers."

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
| fx8t.1 | "Invited account (Recommended)", and "A" in chat. Option A is an invited account plus the role `reviewer`, granted by an admin command. Option A said that the session lasts 30 days from the last use. |
| fx8t.2 | Text items only in v1. Admin work by commands only. After export, an item is read-only with a comment field. |
| fx8t.3 | No batch goes by email. Every pending text batch waits for the portal. |
| fx8t.4 | Archived answers are kept 90 days after the answers PR merges. Then the admin purge command deletes them. |
| fx8t.7 (scope) | Online only (no offline queue). Keep append-only answers. No `export get`. Two reviewers can get one set (keep `review_assignments`). Keep the `Category` column and all planned values. Keep the comment field. Add a command that marks an export applied. |
| fx8t.10 (2026-12-12) | Design option B of bead OtherTongue-fx8t.9: a queue list, items open in place. |
| fx8t.11 (2026-12-12) | An export that is never applied: 90 days after the export. Answers of a cancelled or closed set: 90 days after the close. Security log: 90 days. Portal has `ns-1` only in v1. |
| fx8t.46 (2026-12-13) | "Accept all (Recommended)". More reviewers can start after the credit and notice update (bead OtherTongue-fx8t.53). This replaces "`ns-1` only" of fx8t.11. Credit text for any number of reviewers, with no names. The tick box of the reviewer notice is the grant of a new reviewer; lawyer check L1 stays open before G6. The terms version stays if nobody accepted before the update. |

## Decision

The review portal is a lazy `/review` route in the PWA. It is a front end over the batch files of ADR-0008. A reviewer with an invited account and the `reviewer` role answers text rows on a phone. The admin exports the answers with a command. The human applies the export to the batch file with a local tool and commits it. So the proof rules of ADR-0008 section 10 do not change. ADR-0008 gets an additive amendment. A text batch table can have a `Category` column and a `Choices` column. Each row asks for one sub-answer, and each answer cell holds one canonical text.

### 1. Scope of v1

1. **In v1:** text rows only. Choices, Other, Not sure and Skip. Free text for a row with no choices. Progress, resume, "My answers", a change before export and a comment after export. The admin commands of section 8. The local tools `npm run review:set` and `npm run review:apply`.
2. **Not in v1:** audio rows and vulgar words (epic OtherTongue-kd8s, and the ADR-0009 amendment in bead OtherTongue-fx8t.31). An admin web page (bead OtherTongue-fx8t.37, deferred). An offline queue on the device. `review export get`.
   - [ADR-0019](0019-blind-audio-review-in-the-portal.md) section 1: audio sets join the portal. Vulgar audio stays out.
3. **Planned values now.** Every planned `Category` value, also `audio` and `vulgar`, is in the first enum of the batch file rules (ADR-0008 Amendment 2, rule P2). It is also in the first enum of the API (ADR-0015 section 2, rule 2). So the later epic needs no breaking change.
4. **Reviewers.** V1 can have more than one reviewer (human, bead OtherTongue-fx8t.46, 2026-12-13: "Accept all (Recommended)"). This answer replaces the rule "`ns-1` only" of bead OtherTongue-fx8t.11 (2026-12-12). Each reviewer has a role ID of their own (section 3, rule 3) and accepts the reviewer notice first (section 4, rule 11). The tick box of the notice is the grant of a new reviewer. The credit text is in [ADR-0007](0007-content-licence-and-source-use.md) section 5 (Q12). Amendment 1 (Proposed) splits the rows of a round between the reviewers. The tables also allow two reviewers for one set (section 4, rule 9). Under Amendment 1 (Proposed, rule A5), a round does not use this.

### 2. The flow

1. The linguist writes a text batch file with the columns of ADR-0008 Amendment 2. A PR merges it to `main`.
2. The human runs `npm run review:set -- <batch file>`. The tool reads the committed file and the records that it names. It writes a review set JSON to the git-ignored folder `review-email-out/`. The set holds the open rows only.
3. The admin loads the set: `docker exec -i <api container> othertongue-api review load < <set file>`. The API assigns it to the reviewer whose role ID equals the `**Reviewer:**` line of the batch. Each batch file goes into the portal once. A new question after the load goes in a new batch file (ADR-0008 Amendment 2, rule P6).
4. The reviewer answers in `/review`. Each answer goes to the server at once.
5. The admin runs `review export create`. The command prints the export JSON to standard output. The admin redirects it to a file outside the repository.
6. The human runs `npm run review:apply -- <export file>`. The tool fills the answer cells of the open rows. The human reads the result and commits it in a PR (ADR-0008 Amendment 2, rule P7).
7. After that PR merges, a linguist PR adds evidence (ADR-0008 section 10, change rule 6). This step does not change.
8. The admin runs `review export applied <export id> --date <merge date>`. The retention clock starts (section 10).

**What a reviewer confirms.** Each value that a row asks about is in the question cells of the row (ADR-0008 Amendment 2, rule P3). So the committed batch file shows all that an answer confirms. The card can also show context from the records, such as an example. The context is display-only. The card marks it as context, and `covers` never rests on it. A row of an old-style table shows its question cells only, with no context (section 11).

### 3. Access and roles

1. **Role.** The `roles` table has the value `reviewer` (bead OtherTongue-fx8t.6, auth spec section 4.1). Sign-up never gives it. No HTTP route grants or removes it.
2. **Grant and revoke.** Only two admin commands change it: `reviewer grant <username> <role ID>` and `reviewer revoke <username>`. Grant adds the `user_roles` row and a `reviewer_profiles` row that maps the user to one role ID. Revoke removes the `user_roles` row. It keeps the profile.
3. **Role IDs.** A role ID matches the pattern of ADR-0008 section 11, rule 1. One account has at most one role ID. ADR-0008 section 11, rule 5 says that a role ID is never used for another person. So the API never gives a role ID to another account, also after the first account is deleted. There is one exception. `reviewer grant --rebind` gives the role ID to a new account of the same person, for example after the person deleted the old account. The admin checks that it is the same person before the command. The spec gives the table shape that keeps this.
4. **Every route checks the role.** Each review route takes `RequireRole<Reviewer>`. A user with no `reviewer` role gets `403 forbidden`. A test calls each review route as a signed-in user with no `reviewer` role and expects `403 forbidden`. The deny-by-default test lists no review route as public (ADR-0004 section 7, row "Checks", and auth spec section 7.2). The API reads roles from the database on each request (ADR-0004 section 7, row "Freshness"). So a revoke has effect on the next request.
5. **Object checks.** A reviewer reads and writes only the assignments, answers and comments of that reviewer. Any other assignment, item, answer or comment gives `404 not_found`, never `403`. So a reviewer cannot learn that another object exists.
6. **Session.** Option A (bead OtherTongue-fx8t.1) gives a reviewer the learner limits: 30 days idle, 90 days at most (ADR-0004 section 4). The security consult suggested a shorter limit for reviewers (SHOULD). The human decided to keep the learner limits in v1 (2026-12-12). The admin has no web session in v1. So the shorter admin limit of ADR-0004 has no route to protect yet.
7. **Roles in the session.** `GET /api/v1/auth/session` returns `reviewer` in `roles` (auth spec section 5.1). The client shows `/review` only to a user with that role.

### 4. Data model

The spec gives the DDL. Each migration has a down step. These rules are fixed here:

1. **Tables.** `reviewer_profiles`, `review_sets`, `review_items`, `review_assignments`, `review_answers`, `review_comments`, `review_exports` and a table for the terms acceptances. The spec can merge or split tables if the rules below still hold.
2. **Language.** Each table that holds language content has `language_id` (`te` now): `review_sets`, `review_items`, `review_answers` and `review_comments`.
3. **One item for each row.** A review item is one batch row: one row ID, one answer cell. The client shows the rows of one group (for example `B3-107a` and `B3-107b`) as parts of one card. The server stores and checks each row on its own.
4. **Append-only answers.** An answer is a new row. A change before export adds a new row. The latest row for the pair (assignment, item) wins. "Latest" is the server insert order, never a client clock. No route updates or deletes an answer row.
   - [ADR-0019](0019-blind-audio-review-in-the-portal.md) section 4: the server never returns the content of an audio answer.
5. **Idempotent writes.** The client makes a UUIDv7 for each answer and each comment. It is the key in the path. The pair (user, key) is unique. The same key with the same body gives the stored result again (`200`). The same key with another body gives `409 idempotency_conflict`. A retry after a lost response reuses the key.
   - [ADR-0019](0019-blind-audio-review-in-the-portal.md) section 4, rule 5: a replay of an audio answer returns the status and the IDs only.
6. **After export.** When an export holds the latest answer of a pair, that pair is read-only. A new answer for it gets `409 item_exported`. The reviewer can add a short comment to it. A comment is append-only, idempotent like an answer, and goes into the next export. The apply tool never writes a comment into an answer cell (ADR-0008 Amendment 2, rule P8). If a comment shows a wrong answer, the linguist asks the question again in a new batch file (rules P6 and P8).
   - [ADR-0019](0019-blind-audio-review-in-the-portal.md) section 4, rule 7: an audio item takes no comment.
7. **Exported mark.** The export claim also writes an exported mark for each pair that it claims. The mark holds the pair and the export ID, and no answer text. Purge deletes the answer rows and the export record, but it keeps the marks (section 10, rule 1). So a pair stays read-only after its answers are purged. Account deletion deletes the marks with the assignments of the user (section 10, rule 3). A void (section 9, rule 4) removes the marks of its export. Void refuses an export that purge deleted.
8. **No lost change.** An answer write, a comment write and the export claim all lock the assignment row first. So they run one after the other. An answer or comment that commits first goes into the export. An answer that comes after the claim gets `409 item_exported`. A comment that comes after the claim waits for the next export. A change never lands unseen behind an export.
9. **Two reviewers.** A set can have more than one assignment. `review load` makes the first one. `review assign <batch> <role ID>` adds another. Each assignment has its own answers. Only the answers of the role ID on the `**Reviewer:**` line can fill the cells of that batch file (ADR-0008 Amendment 2, rule P9). The human accepted the rules for a disagreement between reviewers (bead OtherTongue-fx8t.5, 2026-12-13). They belong to the later overlap work (bead OtherTongue-fx8t.56). A round with several reviewers does not use `review assign`. It has one batch file for each reviewer (Amendment 1).
   - [ADR-0019](0019-blind-audio-review-in-the-portal.md) section 2, rule 4: an audio set has exactly one assignment.
10. **Closed sets.** `review set close <batch>` stops new answers and comments for the set (`409 set_closed`). The export still takes its unexported answers and comments. The reviewer notice says that a question group is "cancelled or closed". Both use `review set close`.
11. **Terms.** Before the first answer, the reviewer accepts the contribution terms (CC BY-SA 4.0) of the reviewer notice. The server stores each acceptance with the terms version and the time. It never overwrites an earlier acceptance. Each answer and comment route refuses a reviewer with no acceptance of the current version (`403 terms_required`). The spec says where the server reads the current version.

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
5. [ADR-0019](0019-blind-audio-review-in-the-portal.md) sections 3 and 4 add the clip route and the answer kind `audio`.

### 6. Input rules

1. The server applies NFC to each text field.
2. A text field has at most 1,000 characters after NFC. A request body has at most 16 KiB.
3. The server refuses control characters with `422 invalid_text`. These are U+0000 to U+001F and U+007F to U+009F. Line breaks are in this range. It also refuses the bidi controls U+202A to U+202E and U+2066 to U+2069. It allows ZWJ (U+200D) and ZWNJ (U+200C). The client changes each typed line break to a space before it sends, so a line break never fails the send.
4. A choice answer must equal one of the choices of the item. Otherwise `422 invalid_choice`. The choice `no` can carry a text (ADR-0008 Amendment 2, rule P5). A row with choices also takes Other with a text, Not sure and Skip. A row with no choices takes free text, Not sure or Skip only.
5. Each text field is trimmed. It must pass the valid-answer test of ADR-0008 section 10, batch file rule 4. So it is not empty, `?`, `-`, `not sure`, `unknown` or `skipped`, in any case and with or without one trailing `.`. Otherwise `422 invalid_text`. The reviewer uses Not sure or Skip for these.
6. The server never logs answer text or comment text. Logs hold the user ID (auth spec section 2, rule 8).

### 7. Client (architect-frontend)

1. **Route.** `/review` is a lazy route in `apps/web`. It shares the session cookie, the sign-in screens, the Telugu font, the generated API client and the release of the app. Its chunk has a budget of 25 KiB gzip (a second budget in `scripts/check-bundle-size.mjs`; Amendment 2 raises it to 36 KiB). The initial budget does not change.
2. **Guard.** A signed-out user goes to sign-in and comes back to `/review`. A signed-in user with no `reviewer` role sees a short "not a reviewer" page. A reviewer with no current terms acceptance sees the notice of the reviewer notice, Part 1, first.
3. **Online only.** The portal keeps no review data on the device: no IndexedDB store, no outbox, no prefetch, no Cache Storage entry. The service worker has no route for `/api/`: these requests are network only and never cached (ADR-0002, "Service worker caching"). An unsent answer stays in memory only, with its key, until it is sent or the page closes.
   - [ADR-0019](0019-blind-audio-review-in-the-portal.md) section 3, rule 5: the client loads the clips of the open item into memory only.
4. **Answer states.** Each answer shows one state: Sending, Sent (the server confirmed it), or Not sent with Retry. Retry sends the same key. When the browser is offline, a banner says that answers cannot be sent now. If the page closes with an unsent answer, the browser asks first.
5. **Layout.** Design option B of bead OtherTongue-fx8t.9: a queue list, items open in place. No choice is selected at the start. The order of the choices is random. The current value is one choice, never a default. There is no "approve all".
6. **Safe text.** The client shows every text from the server as text, never as HTML (no `{@html}`). The CSP of ADR-0004 section 5 applies. Telugu text has `lang="te"`.
7. **ADR-0002.** Review answers are not learner events. They never enter the user event log or the outbox. Sign-out has no review data to delete. The ADR-0002 rule "User data goes only through the outbox" covers the event log only. So this ADR does not change it.

### 8. Admin commands

All commands are subcommands of the API binary, as `invite create` (auth spec section 10): `docker exec [-i] <api container> othertongue-api <command>`. No HTTP route does this work in v1.

| Command | Effect |
|---|---|
| `reviewer grant <username> <role ID> [--rebind]` | Add the role and the profile. `--rebind` moves a free role ID to a new account of the same person (section 3, rule 3). |
| `reviewer revoke <username>` | Remove the role. Keep the profile. |
| `review load` | Read a review set JSON from standard input, check it, store it, assign it (section 2, step 3) |
| `review assign <batch> <role ID>` | Add an assignment for a second reviewer |
| `review set close <batch>` | Stop new answers and comments |
| `review export create` | Claim and print an export (section 9) |
| `review export void <export id>` | Free the rows of an export that is not marked applied and not purged (section 9, rule 4) |
| `review export applied <export id> --date <YYYY-MM-DD>` | Record the merge date of the answers PR. Refuse an export that purge deleted. |
| `review purge [--dry-run]` | Delete the rows that are past their retention (section 10) |

1. **Audit.** Each command records one event. The event holds these fields where they apply:
   - the export ID: the key of the `review_exports` row.
   - the batch number of the set (`**Batch:**` line).
   - the reviewer role ID, for example `ns-1`.
   - the user ID of the reviewer account (the `users` key), for a grant or a revoke only.
   - the row count and the UTC time.

   An event holds no answer text and no comment text. `review purge` deletes each event 90 days after its time. The human confirmed these 90 days (2026-12-12). A command has no signed-in user, so the event has no admin user ID. A grant or revoke is a role change in the security log (ADR-0004 section 4, row "Security log", and auth spec section 9). The security log has no column for an export ID or a count. So the spec decides where the export and purge events go.
2. **No export rate limit.** The security consult asked for an export rate limit (SHOULD). It is for an HTTP export route. V1 has no such route, because the export needs shell access to the host. The admin page of bead OtherTongue-fx8t.37 must add a rate limit if it comes.
3. [ADR-0019](0019-blind-audio-review-in-the-portal.md) section 2, rule 4: `review assign` refuses an audio set.

### 9. Export

1. **Claim.** `review export create` runs one transaction. It gives a new export ID to each answer row and each comment row that has no export ID. So it claims exactly the rows that no export holds. It locks each assignment row first and writes the exported marks (section 4, rules 7 and 8). Nothing is deleted at export.
   - [ADR-0019](0019-blind-audio-review-in-the-portal.md) section 6: the claim takes no answer of an open audio set.
2. **Content.** The command builds the export JSON only from the rows that the claim returns. It never reads the tables again for the body. The JSON holds, for each pair (assignment, item) with a claimed answer, the latest answer only, and each claimed comment. Each entry has the batch, the row ID and the role ID. It also has the SHA-256 and git commit of the batch file that the set came from. An answer entry also has the canonical cell text (ADR-0008 Amendment 2, rule P5). A comment entry has the comment text. It never holds a user ID, a username, an email address, an IP address or a session detail.
   - [ADR-0019](0019-blind-audio-review-in-the-portal.md) section 6: the export marks a closed audio set.
3. **Stored data.** The server keeps the export ID, the SHA-256 of the printed JSON, the row count and the time. It also keeps the state: created, voided, or applied with its date. It does not keep the export body. There is no `review export get`. This is the export record. Purge deletes it with the rows of the export (section 10, rule 1).
4. **Lost file.** If the admin loses the file before the apply step, `review export void <id>` frees its rows. A new export then gives the same answers and comments. Void refuses an export that is marked applied. It also refuses an export that purge deleted, because the void would open answered pairs again. Each run of `review purge` deletes the record of each voided export, of any age.
5. **The file.** The admin keeps the file outside the repository. The apply tool refuses an export file inside any git work tree, also another clone or a worktree. `.gitignore` also ignores the export file name (bead OtherTongue-fx8t.16). The admin deletes the file right after a void. Otherwise, the admin deletes it when the answers PR merges, or 90 days after the export if the answers never merge (human, bead OtherTongue-fx8t.11, 2026-12-12). The apply tool prints this reminder.

### 10. Retention and privacy

1. `review purge` deletes answer and comment rows by these rules (human answers, beads OtherTongue-fx8t.4 and OtherTongue-fx8t.11):
   - rows of an export that is marked applied: 90 days after the applied date.
   - rows of an export that is not marked applied: 90 days after the export.
   - unexported rows of a closed set: 90 days after the close.
   - a replaced, unexported answer row of an open set: 90 days after the server stored the next newer row of the same pair (human, bead OtherTongue-fx8t.8, 2026-12-12: "90 days is good").

   The claim gives the export ID to every answer row of a pair, also the older versions. So purge deletes the older versions with their archived answer. When purge deletes the rows of an export, it also deletes the export record (section 9, rule 3). Purge keeps the exported marks (section 4, rule 7). A pair of a purged export that never went into a batch file stays read-only. The linguist asks that row again in a new batch file (ADR-0008 Amendment 2, rule P6).
2. The purge is a command, not a timer. The admin runs it. The guide of bead OtherTongue-fx8t.27 says when.
3. Account deletion (ADR-0004 D8 and bead OtherTongue-uei.26) also deletes the answers, comments, assignments, exported marks and terms acceptances of the user. The profile keeps its role ID with no user. So no other person gets the role ID (section 3, rule 3).
4. **Deletion before publication.** The reviewer notice promises that the admin removes the answers of a deleted reviewer from the export files before they are published. This step covers the comments of the reviewer too. For a deletion request, the admin does these steps in this order:
   1. Find each export that holds answers or comments of the user and is not marked applied. If its answers are already merged into `main`, mark the export applied. Otherwise, close its PR without a merge and delete its branch, if they exist. Then run `review export void` for it and delete its file at once.
   2. Delete the account. This deletes the answers, comments and exported marks of the user.
   3. Run `review export create`. The new export holds the answers and comments of the other reviewers only.
   4. If the human applied a voided file and did not push it, the human discards that change and applies the new file.

   Answers merged into `main` stay there (rule 6). Text in a pushed branch or a closed PR can stay readable on GitHub. The admin does not promise to remove it.
5. The portal has no device ID of its own and no analytics. Logs hold user IDs, never answer text. The proxy log is kept at most 14 days (ADR-0013).
6. Answers in a batch file on `main` are public and stay (reviewer notice, "The licence cannot be taken back").
7. **Copy and stop future use.** The reviewer notice gives the reviewer these two rights. The admin does them by hand, within 30 days:
   - **Copy.** The admin runs the read-only queries of the spec for the user. They give the account data, the answers, the comments, the terms acceptances and the exported marks. The admin sends them to the reviewer in one file and then deletes the file.
   - **Stop future use.** The admin runs `reviewer revoke <username>`. The human applies no more answers of the role ID of the reviewer, also from an export that exists now. The linguist writes no new evidence that cites a row with that role ID. The human records the request and its date in a local bead, not in the repository.

### 11. Batch files with no Choices column

Batch file rule 5 freezes the header rows of tables in the base. So batch 1, batch 2 and the other batch files on `main` cannot get a `Choices` column. The portal shows each open row of such a table as an open question: free text, Not sure and Skip. Its category is `open-question`. The rows stay valid, and no question is asked twice.

These rows were written for email, so the reviewer saw only the file. The card shows the same: the question cells and the instruction text above the table (for example "How to answer"). It shows no context from the records. The rules of ADR-0008 section 10 for these rows do not change.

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

[ADR-0019](0019-blind-audio-review-in-the-portal.md) section 8 (C6): audio takes no correction and no comment after export (option G), and it adds no offline queue or prefetch (option H).

## Consequences

- **Good:** The reviewer answers small parts on a phone, when it suits the reviewer. The proof chain of ADR-0008 stays: the batch file on `main` is still the only proof, and the human still writes every answer cell. Role IDs are the only identity in the repository. The canonical cells let the linguist map answers with less work.
- **Bad:** The server now keeps reviewer answers (personal data), so the purge command and the reviewer notice must stay in step. The admin runs four or five commands for each round. A reviewer with a weak signal must tap Retry. Old batch files show only open questions.
- **Follow-up:**
  - Bead OtherTongue-fx8t.8 completed [docs/specs/review-portal.md](../specs/review-portal.md).
  - Bead OtherTongue-fx8t.14 adds Amendment 2 to the validator. No batch file uses the new columns before it merges.
  - The spec lists the beads that this ADR and the scope answer change, in section 12.2.
  - The deployment guide (bead OtherTongue-fx8t.27) documents the commands, the purge time and the deletion steps of section 10, rule 4. `docs/deploy.md` and `docs/configuration.md` change in the build beads (factory hard rule 9).
  - The notice owner (bead OtherTongue-fx8t.12, and bead OtherTongue-fx8t.39 for the change in progress) updates the notice to this ADR:
    - The row "Reviewer link" says that the code stays reserved with no account (section 10, rule 3).
    - The notice must name the exported marks (pair and export ID, no answer text). They are kept after purge and deleted with the account (section 4, rule 7).
    - The 90-day rule for replaced answer versions (section 10, rule 1).
    - The row "Security log" names the audit events of the admin commands (section 8, rule 1).

## Revisit when

- The pilot (bead OtherTongue-fx8t.30) shows that manual Retry loses answers or time: reconsider an offline queue.
- The overlap work starts (bead OtherTongue-fx8t.56): it designs the rows that two or more reviewers answer, with the accepted rules for disagreement (bead OtherTongue-fx8t.5). Amendment 1 splits the rows until then.
- The admin runs the commands more than about once a week: reconsider the admin page.
- The audio and vulgar milestone starts (epic OtherTongue-kd8s): its ADR amendment adds the item rules.

## Amendment 1: several reviewers, split only

- **Status:** Proposed (2026-12-14).
- **Bead:** OtherTongue-fx8t.49. The decision record is in the `--design` field of the bead. `pm` accepted it on 2026-12-14. The skeptic answer and the human's scope answers came first, on the same day.
- **Changes:** section 4, rule 9 and the "Revisit when" list. [ADR-0008](0008-content-schema.md) gets Amendment 3 in the same PR (section 13). Section 1, rule 4 does not change here (rule A5).

### Context

The human plans more than one native speaker reviewer. The human chose to split the rows first (chat, 2026-12-14, "Split only first (Recommended)"): "Each reviewer gets different rows, in their own batch file. No row is asked twice yet." The human answers of beads OtherTongue-fx8t.5, OtherTongue-fx8t.44 and OtherTongue-fx8t.45 (two answers for a row, sample rows) stay accepted. The overlap ADR (bead OtherTongue-fx8t.56) restates them and designs their rows. This amendment does not restate them.

### Decision

V1 splits the rows of a review round between the active reviewers. Each reviewer gets a separate batch file, with a separate `**Batch:**` number and that reviewer's `**Reviewer:**` line. In v1, no open row and no valid answer goes to two reviewers. ADR-0008 rule P9 and the built portal tables and commands stay as they are.

Rules P1 to P10 are the rules of ADR-0008 Amendment 2. These terms apply:

- **Round:** the text batch files that one linguist PR adds for the active reviewers.
- **Active reviewer:** a role ID of kind `native-speaker` in `content/reviewers.json` that the human puts in the round. Its account has the `reviewer` role (section 3, rule 2).
- **Value:** a value that a row asks the reviewer to confirm, for example a spelling, a meaning or a form (ADR-0008 Amendment 2, rule P3).
- **Valid answer:** an answer cell that passes ADR-0008 batch file rule 4.

**Rule A1. One file for each reviewer.** For each active reviewer, the linguist writes one text batch file in the round. All files of a round go in one PR. Batch file rules 1 and 2 of ADR-0008 apply to each file: a unique batch number, and row IDs with that number. Rule P9 does not change. Only the answers of the role ID on the `**Reviewer:**` line fill the cells of a file. The split covers text batch files only. Audio batch files stay under ADR-0009.

**Rule A2. Split by unit.** The linguist gives out units, not single rows. Two rows are in one unit if one of these is true:

- They share a group ID (ADR-0008 change rule 9 and rule P4).
- They ask about the same record.
- One row must be compared with the other.

A row that is in two units joins them into one unit. So a chain of rows that share records is one unit. The lines of one lesson are one unit. Rows that set a habit for many records (for example a romanization convention) all go to one reviewer. These rows do not join those records into one unit. The human can ask the linguist to move a unit to another reviewer. The repository records no reason for the move and no personal attribute of a reviewer. The linguist guide (bead OtherTongue-fx8t.51) says how to divide the units, so that the files are about equal.

**Rule A3. One reviewer for a value, in every round.** When a value has an open row or a valid answer, no row about that value goes to another reviewer. This applies in later rounds too. A follow-up row goes to the reviewer who gave the answer. A follow-up row comes from an Other answer, a comment (rule P8) or a doubt of the linguist. If that reviewer is not active, the follow-up row waits, or the human decides.

There is one exception (human, chat, 2026-12-14, "Yes, with limits (Recommended)"). A row with no valid answer can go to another reviewer as a new row. All of these must be true:

1. On `main`, each answer cell of the old row is `not sure`, `skipped` or `-` (the texts of rule P5). Rule P5 also accepts `not sure` and `skipped` in any case and with one trailing `.`.
2. The old row has no comment (rule P8).
3. The old row is not compared with rows that the first reviewer answered.

The new row has a new row ID in the batch file of the other reviewer. The old row is not answered, so a PR can replace the old ID with the new ID in `questions` (ADR-0008 change rule 10).

**Rule A4. `verification.reviewer` stays one role ID.** No schema change and no validator change. ADR-0008 Amendment 3 says which role ID it holds when the evidence of a record has more than one reviewer. The credit for each answer is in `evidence[].reviewer`. It already must equal the `**Reviewer:**` line of the batch file (ADR-0008 section 10, evidence item).

**Rule A5. Built commands stay, and a start gate.** `review assign` stays as built (section 4, rule 9, and section 8). A round does not use it (human, chat, 2026-12-14, "Keep, unused (Recommended)"). No code changes, and [docs/specs/review-portal.md](../specs/review-portal.md) does not change. A reviewer other than `ns-1` starts only after bead OtherTongue-fx8t.53 merges. Until then, section 1, rule 4 stays in force. That bead, not this amendment, removes the "`ns-1` only" text from section 1, rule 4 and from the reviewer notice. Bead OtherTongue-fx8t.55 (start the first reviewer other than `ns-1`) waits for it.

### A round with 3 reviewers

Example: the reviewers `ns-1`, `ns-2` and `ns-3` get batches 7, 8 and 9. Before their first round, the human adds `ns-2` and `ns-3` to `content/reviewers.json` (ADR-0008 section 11, rule 4). The admin runs `reviewer grant` for each (section 3, rule 2, and bead OtherTongue-fx8t.55).

1. A linguist PR adds the 3 batch files. The human merges it.
2. The human runs `npm run review:set -- <batch file>` once for each file (3 runs).
3. The admin runs `docker exec -i <api container> othertongue-api review load < <set file>` once for each set (3 runs). Each load assigns its set to the role ID of its `**Reviewer:**` line (section 2, step 3).
4. The admin runs `review export create > <file outside the repository>` one time. The export holds the answers of the 3 sets.
5. The human runs `npm run review:apply -- <export file>` and reads the result. Then the human runs it again with `--write` (rule P7). The second run, with `--write`, fills the 3 files. The human commits them in one answers PR.
6. After that PR merges, a linguist PR adds evidence. The admin runs `review export applied <export id> --date <merge date>` one time.

### Options not chosen

| Option | Why not |
|---|---|
| Overlap in v1 (a link column, a validator link check, merge rules, a seeded sample) | The human chose split only first (2026-12-14). Bead OtherTongue-fx8t.56 designs it. |
| Split by row, by record or by category | Rows that must be compared, rows of one group and the lines of one lesson can then go to 2 reviewers. |
| `verification.reviewer` as an array of role IDs | A breaking change: a `schema_version` bump, a migration and a pack change. `evidence[].reviewer` already holds each author. |
| Cut `review assign` | It is built and tested. A cut costs code, spec and doc changes and reverses the scope answer of bead fx8t.7. The human chose to keep it. |
| `review load` with several files in one run | It saves 2 commands in a round, but changes a built command. A shell loop does the same. |

### Consequences

- **Good:** More reviewers share the work, and the proof rules of ADR-0008 do not change. No code, schema or spec changes.
- **Bad:** No row gets a second answer in v1, so no other reviewer checks an answer. The admin runs one `review load` for each reviewer.
- **Follow-up:** Bead OtherTongue-fx8t.51 writes the linguist guide for the split. Bead OtherTongue-fx8t.53 adds the credit and the notice (the start gate). Bead OtherTongue-fx8t.27 adds a round with several reviewers to the round guide. Bead OtherTongue-fx8t.56 is the overlap ADR. Beads OtherTongue-fx8t.50 and OtherTongue-fx8t.52 wait for the overlap ADR.

## Amendment 2: review chunk budget of 36 KiB

- **Status:** Accepted (2026-12-15). The human decided in chat (bead OtherTongue-v1tw): "Raise the budget (Recommended)" and "30 KiB (Recommended)". Changed 2026-12-29: the budget goes from 30 KiB to 36 KiB (bead OtherTongue-fx8t.33). The human chose "Raise to 36 KiB (Recommended)".
- **Bead:** OtherTongue-5ry8. Bead OtherTongue-fx8t.33 for the change of 2026-12-29.
- **Changes:** section 7, rule 1: the budget of the `/review` chunk.

### Context

The chunk was 24.2 KiB of its 25 KiB budget. The blind audio review card (bead OtherTongue-fx8t.33) and the content warning for vulgar items (bead OtherTongue-fx8t.36) add UI to it.

**Change of 2026-12-29.** The build of the audio card (bead OtherTongue-fx8t.33) made the chunk 32.8 KiB, which is over the 30 KiB budget. The audio card adds about 7 KiB of gzip JavaScript. To get to 30 KiB, the audio card would have had to lose some of its behavior: the removal of duplicate code did not make the gzip size smaller. The other choices were a separate lazy chunk for the audio card or for the reviewer notice. The content warning for vulgar items (bead OtherTongue-fx8t.36) is still to come. The human decided at 32.8 KiB. The fixes from the review of the audio card then made the chunk 33.6 KiB.

### Decision

The JS and CSS of `/review` together are at most 36 KiB gzip. This value replaces the 25 KiB of section 7, rule 1. The other rules of section 7 and the budgets of the initial JS and CSS do not change. A second named chunk with its own budget was the other choice.

### Consequences

- **Good:** The audio card fits, and 2.4 KiB stays free for the content warning.
- **Bad:** The budget lets the chunk be 11 KiB larger than the old budget of 25 KiB. A reviewer downloads that size when `/review` opens. A learner does not download the chunk.
