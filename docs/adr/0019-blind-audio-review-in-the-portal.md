# ADR-0019: Blind audio review in the portal

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** Project owner (human approver); architect-backend (decision record); skeptic (consult)
- **Bead:** OtherTongue-fx8t.31 (epic OtherTongue-kd8s)
- **Decision record:** in the notes of the bead. The human gave the scope answers in chat on 2026-12-15, and accepted the record with the skeptic fixes on the same day.
- **Spec:** [docs/specs/review-portal.md](../specs/review-portal.md) section 13, "Audio items". It is a stub. Bead OtherTongue-fx8t.32 completes it. Bead OtherTongue-fx8t.34 completes the export and apply parts.
- **Relation to other ADRs:** This ADR amends rules of [ADR-0009](0009-generated-audio-build-storage-and-pinning.md), [ADR-0016](0016-native-speaker-review-portal.md) and [ADR-0008](0008-content-schema.md), and adds to two rules of [ADR-0017](0017-render-audio-on-a-local-machine.md). Section 8 lists them. Each one gets a one-line pointer. Their rule text does not change. [ADR-0006](0006-tts-model-credits-and-clip-replacement.md) does not change.

## Context

The native speaker approves audio by ear. [ADR-0009](0009-generated-audio-build-storage-and-pinning.md) section 3, rule 10 gives the audio batch file, its rows, its repeat pairs and its sets. It also says that the reviewer gets a listening list, which a person makes, sends and copies back. [ADR-0016](0016-native-speaker-review-portal.md) built a review portal for text rows and left audio out.

These are the forces:

1. **Blind review.** The reviewer must not learn that two clips are the same, or which entry a clip is. The noise check (ADR-0009 section 6, rule 8) depends on this.
2. **Byte binding.** An approval binds the exact bytes that the reviewer heard (ADR-0009 D3 and section 6, rule 6).
3. **Proof.** The batch file on `main` stays the only proof (ADR-0016). A batch has only open rows, or no open row.
4. **Store.** The clips are in the host mirror folder, which the portal reads ([ADR-0017](0017-render-audio-on-a-local-machine.md) section 6).

The human answered these points. This ADR applies them.

| Date | Answer |
|---|---|
| 2026-12-13 (bead OtherTongue-kd8s.2) | Design option B of bead OtherTongue-kd8s.1. In a group with one approved clip: "Do not reject the others". "Approve none": "Reject all". The Telugu text can show a repeat pair: "Accept the risk". Scores and verdicts in My answers: "Hide them". An approve with a low score or a wrong sound: "Say so" before the save. |
| 2026-12-15 (chat) | Vulgar rules are not in this ADR. Keep Not sure and Skip. Accept the group rule, the priming rule and the equal byte length of a repeat pair. Check the clip SHA-256 at load and at every play. |

## Decision

The portal serves the clips of one audio batch file blind. `npm run review:set` fixes a random order. The API sends the exact stored bytes from the read-only mirror folder, and finds each clip by an opaque item ID. No response holds a SHA-256 or a row ID. An audio set is exported one time, after `review set close`. In one write, the apply tool fills every row, with `-` for each clip that has no answer.

In this ADR, a **group** is what ADR-0009 section 3, rule 10 calls a "set": the `pick / reject` rows of one batch file for two or more masters of one text group. A group is not a text group, and it is not a review set. An **audio set** is a review set that comes from an audio batch file (`**Batch:** A<n>`).

## 1. Scope

1. Audio sets join the portal. The text rules of ADR-0016 stay for text sets.
2. **Vulgar audio is not in this ADR.** `review:set` refuses an audio row whose text belongs to a vulgar holder. Beads OtherTongue-fx8t.35 and OtherTongue-7yp1.5 decide the vulgar rules, after gate G3.
3. The email listening list of bead OtherTongue-6l7.45 stays as a tool. A batch file goes to one path only, the portal or the list.

## 2. Blind order and opaque IDs

1. **Order.** `review:set` makes the listening order with the function `listeningOrder` of bead OtherTongue-6l7.45. The order is random. The rows of a group stay together. The two copies of a repeat pair are at least `min(15, floor(rows / 2))` positions apart.
2. **Fixed.** `review load` stores the positions. They do not change for the life of the set. For a text set, the same batch file gives the same set file, byte for byte (spec section 3.1, rule 1). For an audio set, each run of `review:set` makes a new random order, so the bytes change. That spec rule does not apply to audio sets. `review load` refuses a second load of the same audio batch.
3. **IDs.** Each row has its own random item ID (UUID), so the two rows of a repeat pair have two IDs. Each group has a random group ID.
4. **One assignment.** An audio set has exactly one assignment. `review assign` refuses it.
5. **What a response holds.** An audio item holds its item ID, position, group ID (in a group only), Telugu text, the two bars of the batch, and the own answer state (section 4, rule 5). No response, header or file name holds a SHA-256, a row ID, a `Repeat of` value, a text group ID, a duration or a store path. The set intro is portal text. It never comes from the prose of the batch file.
6. **Telugu text.** The open item shows the Telugu text. A queue row shows "Clip N" only. The reviewer can see that two clips have the same text. The human accepted this risk.
7. **Byte length.** The two rows of a repeat pair give the same number of bytes. Only the developer tools of a browser show it. The human accepted this.

## 3. Clip route

`GET /api/v1/review/assignments/{assignment_id}/items/{item_id}/audio`, with `RequireRole<Reviewer>`.

| Status | When |
|---|---|
| `200` | The clip |
| `401`, `403 forbidden` | As the other review routes (ADR-0016 section 5) |
| `404 not_found` | The assignment belongs to another user, or the item is not an audio item of its set |
| `404 clip_unavailable` | The file is not in the mirror folder, is larger than the size cap, or has the wrong SHA-256 |
| `409 set_closed` | The set is closed |

1. **Mirror folder.** The API container mounts it read-only. The API builds the file name only from the stored rendition SHA-256 and a fixed extension that matches ADR-0017 section 2, rule 3. No request value goes into a path. The size cap is the rendition limit, 2 MB (ADR-0009 section 7.4, step 1).
2. **Hash at load and at every play.** `review load` checks that each clip of the set is in the folder and has the SHA-256 of its batch row. It refuses a set with a missing clip or a wrong one. The clip route reads the whole file, checks the SHA-256 again, and then sends those bytes. So a file that changes after the load never plays.
3. **Response.** The body is the exact bytes of the rendition. `Content-Type` comes from the stored extension (`audio/webm` for `webm`, the only rendition profile now). `Cache-Control: no-store`. No `ETag`, `Last-Modified` or `Content-Disposition` header, and no `Range` support.
4. **No change of bytes.** The API never encodes a clip again and never pads it. This would break the byte binding of ADR-0009 D3.
5. **Client.** ADR-0016 section 7, rule 3 stays: online only, no prefetch, no Cache Storage. The client loads the clips of the open item into memory, plays each from a blob URL, and frees them after the answer. The card uses no native audio controls, and it shows no duration and no time position. The app CSP must allow `media-src 'self' blob:` (bead OtherTongue-fx8t.33).

## 4. Audio answers

1. **Kinds.** An audio item takes the kind `audio`, `not_sure` or `skipped`. A text item never takes `audio`.
2. **The `audio` answer.** It holds a verdict (`approve` or `not_approve`), the score "correct sounds" (1 to 5), the score "natural" (1 to 5) and the wrong-sound answer (yes or no). An `approve` needs all three. A `not_approve` can leave each one empty.
3. **Not sure and Skip.** Both buttons stay, as in design option B. Both give `-` in all four answer cells.
4. **Before the save.** The card says when an approve counts as "Not approve": a score below its bar, or a wrong sound (ADR-0009 section 3, rule 10, "Standing verdict"). For this, the item holds the two bars. The card does not show the bar values.
5. **Hidden answers.** The server never returns the content of an audio answer. An audio item gives only the `client_answer_id` of the latest own answer, with no kind and no content. The client sends it as `replaces`, so a normal new answer is not forked (spec section 2.5, step 8, and section 4.2). A replay of an answer returns the status and the IDs only. My answers and the queue show the position number and "Answered" only.
6. **Undo.** Undo opens the item again. The latest answer wins. No route deletes an answer. So the last answer stays until a new one replaces it.
7. **No comments.** The comment route refuses an audio item.

## 5. Group rule

1. **One approved clip.** The reviewer approves at most one clip of a group. Each other row of the group gets the answer `skipped`, so its cells are `-`. It gives no record, and its entry keeps its status. A later batch can ask again only as rule 6 allows.
   - **No lost "no" (ADR-0009 Q9).** The reviewer gives no verdict on the other clips. The human said "Do not reject the others", and the card has no single reject (rule 4). So the reviewer expresses no "no", and no "no" is lost. Also, only `approved` clips ship ([ADR-0017](0017-render-audio-on-a-local-machine.md) section 5, rule 1). A clip with no record cannot ship.
2. **Approve none.** It gives `not_approve` to every clip of the group, also to a clip that the reviewer skipped before. The client enables its save only after each clip of the group played one time to the end. If a clip of the group does not load, the reviewer cannot save Approve none.
3. **Order of a save.** A group save sends one answer for each row. Answers that remove an approve go first. A new approve goes last. So the server does not hold two approves during a save.
4. **No single reject.** The reviewer cannot reject one clip of a group and approve another. The human accepted this.
5. **Two approves.** Two open tabs can still give two approves. Then those rows have no valid answer, so the group gives no approve record (ADR-0009 section 3, rule 10, "valid answer"). The apply tool lists this case.
6. **Later batches.** The audio batch tool adds no row for an entry that is not `approved` when its text group has an `approved` entry. The one exception is a planned replacement candidate (ADR-0009 section 4, rule 6), which the human names with a tool option. So a clip that lost a group vote does not come back by accident.
7. **Requests.** The decision record had a step: "`--record` removes the requests" of the other clips of a group. This ADR drops that step, so `--record` does not change. A clip with no record keeps its line in `requests.json`. That is safe. The clip has an entry, and the render tool skips a key that has an entry ([ADR-0017](0017-render-audio-on-a-local-machine.md) section 1, rule 6). So no tool renders it again. ADR-0009 rule 4.8.6 bars only a request that matches the recipe of a `rejected`, `superseded` or `withdrawn` entry, so CI stays green.

The batch file format does not change. ADR-0009 section 6, rule 8 does not change. A group with one `pick` row and `-` rows already gives one record.

## 6. Close, export and apply

1. **Open set.** `review export create` takes no answer of an open audio set.
2. **One export.** The admin runs `review set close <batch>` and then `review export create`. That export holds the latest answer of every answered item. It marks the set as closed. If the file is lost, `review export void` and a new export give it again (ADR-0016 section 9, rule 4).
3. **Apply.** `npm run review:apply` refuses an audio set with no close mark. In one write, it fills all four answer cells of every row of the batch file. It writes nothing if the file already has a filled cell.
4. **Cells.** `approve` gives the first value of the `Choices` cell of the row. `not_approve` gives the second value. A missing score or wrong-sound answer gives `-`. A row with no answer, `not_sure` or `skipped` gives `-` in all four cells.
5. **Forked answers.** For a forked answer (spec section 4.2), the tool writes a `not_approve` as it is, because a "no" must not be lost. It writes `-` for a forked `approve`. It lists both under CHECK THESE.
6. **Record date.** For a portal set, the record date is the date of `review set close`. The human gives it to `--record --date`. The export holds no time of an answer, and the validator compares the date with nothing (ADR-0009 section 3, rule 10, "Record").
7. **No answers.** A closed set with no answer is in no export. The human abandons the batch by hand (ADR-0009 section 3, rule 10, "Abandon a batch").

## 7. Priming and storage

1. **Priming.** The same reviewer can judge a replacement candidate, or check an approved clip again, after the reviewer heard that clip in a lesson. No tool tracks lessons for this. The server never joins learner progress with review data. Bead OtherTongue-fx8t.48 can replace this rule.
2. **Clip table.** An additive migration adds a clip table: item ID, `language_id`, rendition SHA-256 and extension.
3. **Answer columns.** The migration adds nullable verdict, score and wrong-sound columns to the answers table, with `CHECK` constraints, and the kind `audio`. It lets `review_sets.batch_number` take `A<n>`.
4. **Down step.** It deletes the audio sets and their rows, and drops the new table and columns. The runbook closes and exports every audio set first.
5. **Retention.** Audio answers follow ADR-0016 section 10. An export must come before the purge of a closed set (90 days).

## 8. Changes to accepted rules

| # | Accepted rule | Change |
|---|---|---|
| C1 | ADR-0009 section 3, rule 10, "What the speaker sees" | The portal can show the clips in place of a listening list. The human keeps no map (sections 2 and 3). |
| C2 | ADR-0009 section 3, rule 10, "All answers in one PR" | For a portal set, the apply tool writes every row. A forked approve is `-` (section 6). |
| C3 | ADR-0009 section 4, rules 2 (`--record`) and 5, and Q10 | In a portal group with an approved clip, the other clips get no `reject` record (section 5). Approve none still rejects each one. |
| C4 | ADR-0009 section 6, rule 8, step 5 | The "not picked in a set" cost does not apply to a portal group with an approved clip. |
| C5 | ADR-0016 section 1, rule 2; section 4, rules 4 to 6 and 9; section 5 | Audio items, the clip route, the `audio` answer kind, hidden answer content, no comments, one assignment. |
| C6 | ADR-0016 section 7, rule 3, and options G and H | The client holds the clips of the open item in memory. Audio takes no correction and no comment after export. |
| C7 | ADR-0016 section 8 and section 9, rules 1 and 2 | `review assign` refuses an audio set. The export claim skips an open audio set, and the export marks a closed one. |
| C8 | ADR-0008 Amendment 2, rule P2, row `audio` | Audio rows stay in audio batch files. The portal loads them as audio sets. |
| C9 | ADR-0017 section 5, rule 2, and section 6, rule 2 | The portal checks the SHA-256 at load and at every play. It reads the mirror folder. |
| C10 | ADR-0009 section 3, rule 10, "Record" | For a portal set, `date` is the date of `review set close`, not the day of the listening session (section 6, rule 6). |
| C11 | ADR-0009 Q9 | A clip that is not picked in a portal group gets no record. This is no lost "no": the reviewer gives no verdict on it, and only `approved` clips ship (section 5, rule 1). |

## Options considered

| Option | Advantages | Disadvantages |
|---|---|---|
| **The portal serves clips by opaque IDs from the mirror folder (chosen)** | Blind, exact bytes, one place to answer, no hand copy of cells | A new route, table and apply path |
| Keep the listening list by email or file | Built (bead 6l7.45) | A person sends files and types every answer |
| The server makes the order at load | No order in the set file | A second copy of `listeningOrder` in Rust |
| Caddy serves clips by a hash URL | No API code | The URL shows the SHA-256, so it shows each repeat pair |
| Encode or pad each response | Hides the byte length | Breaks the byte binding (ADR-0009 D3) |
| Prefetch 5 clips into Cache Storage | Faster on a weak signal | Review data on the device, against ADR-0016 section 7 |
| A reject for each clip in a group | The reviewer can bar one bad clip | More questions on each card. The human accepted no single reject (section 5, rule 4). |
| A new "not picked" verdict | The batch file shows why a row is empty | A new batch format and validator rules. `-` already does the work. |
| Partial exports of an open audio set | Earlier records | A batch cannot mix open and answered rows |
| One route that saves a whole group | No half-saved group | A second write route. The save order of section 5 is enough. |

## Consequences

- **Good:** The reviewer hears and answers audio on a phone. No person sends files or types answers. The batch file, the validator and the record rules stay. An approval still binds the bytes that the reviewer heard.
- **Bad:**
  - The admin must close a set before the answers can leave the server.
  - A reviewer with a weak signal waits for each clip, and no clip plays offline.
  - A clip that lost a group vote stays open, with no record. A later batch asks again only for a planned replacement candidate (section 5, rule 6).
  - A Skip or Not sure on one copy of a repeat pair makes the pair disagree (ADR-0009 section 6, rule 8). A noisy batch gives no approve record. The reviewer guide says that each clip needs an answer. The card says nothing about pairs.
  - The batch file and the releases are public. A reviewer who looks for them can break the blind. The listening list has the same gap.
  - The API reads and hashes a file at each play. Clips are small.
- **Follow-up:**
  - OtherTongue-fx8t.32: the migration, `review:set` and `review load` for audio, the clip route, the audio answers, the close and export rules, the read-only mount, `docs/deploy.md`, `docs/configuration.md`, and the spec. It also orders batch numbers of the form `A<n>` in the queue and the export (spec sections 2.3 and 4.1 order them "as a number").
  - OtherTongue-fx8t.33: the card of design option B. It has no prefetch, no Cache Storage and no native audio controls. It adds `media-src 'self' blob:` to the app CSP.
  - OtherTongue-fx8t.34: the apply tool, the export schema, the batch tool rule of section 5, rule 6, and the reviewer guide line.
  - The reviewer notice must name the audio answers (scores, wrong sound and verdict) before the first audio set.

## Revisit when

- The reviewer often wants to reject one bad clip of a group.
- A second reviewer judges audio. Then the one-assignment rule needs a new design.
- A rendition format other than WebM comes, or clips become large enough that a hash at each play is slow.
