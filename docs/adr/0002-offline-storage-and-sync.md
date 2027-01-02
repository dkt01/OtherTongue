# ADR-0002: Offline storage, content packs and event sync

- **Status:** Accepted (2026-12-05)
- **Date:** 2026-12-05
- **Deciders:** Project owner (human approver); architect-frontend, architect-backend
- **Bead:** OtherTongue-iq3.23

## Context

Other Tongue must work with no network. The app must run well on low-power phones ([ADR-0001](0001-technology-stack.md)). iOS Safari is a target browser, because the spike found that its storage rules are the strictest ([spike 0004](../spikes/0004-offline-sync.md) section 6). See [docs/plan.md](../plan.md) section 1.

In this ADR, the **reference phone** is the low-end Android phone of Gate G3 ([plan](../plan.md) section 4, Phase 3).

[ADR-0001](0001-technology-stack.md) (accepted) gives the sync model in two lines:

1. Content (words, lessons, audio) ships as versioned, read-only content packs. The client keeps them in IndexedDB through Dexie.
2. User data (progress, review results, reports) is an append-only event log. Each event has a client-generated ID, so the server ignores duplicates.

[docs/plan.md](../plan.md) section 1 adds two points: content packs are **signed**, and the app needs **no CRDTs**, because content is read-only and user events are only appended.

[Spike 0004](../spikes/0004-offline-sync.md) (bead OtherTongue-iq3.10) built a prototype of this model with Dexie. Its 19 tests pass. The main acceptance test makes 250 events offline, restarts the app twice, loses one response and one request, and then syncs. The result has no lost events and no duplicates. The spike also found these forces:

- **HTTPS is necessary.** Service workers and `crypto.subtle` work only in a secure context (HTTPS or `localhost`). Over plain HTTP, the PWA has no offline mode and no install.
- **Safari can delete all site data.** If tracking prevention is on, Safari deletes script-written storage of a site after 7 days of Safari use with no visit to the site. Unsynced events are then lost. Home Screen web apps have their own day counter. WebKit says it does not expect to delete their first-party data. This is **not verified** on current iOS.
- **Quota is not the risk.** The estimated data (about 1 MiB of lexemes and about 14 MiB of audio for 3 000 clips) is far below the quotas of Chrome and Safari. Eviction is the risk.
- **Memory on low-end phones.** The prototype parses a whole pack file with one `JSON.parse`. A large pack file uses a lot of memory.
- **The test database is not a real browser.** `fake-indexeddb` does not show quota errors, eviction, or a tab that stops inside a transaction.

## Decision

Keep read-only, signed content packs and a per-user, append-only event log in Dexie on IndexedDB. Sync the log with push-then-pull when the device is online, and ask learners to install the PWA so that the browser keeps their data.

### Sources of each decision

Each row below is a decision. The "Source" column gives where it was decided. "Spike 0004" means the spike proposed it and this ADR adopts it. "Review" means the review panel of this ADR asked for it (PR #21, run 1). The human approves these rows when the human accepts this ADR.

| # | Decision | Source |
|---|---|---|
| D1 | Dexie on IndexedDB for content packs, events, outbox, settings and sync state | [ADR-0001](0001-technology-stack.md) |
| D2 | Content packs are versioned and read-only | [ADR-0001](0001-technology-stack.md), [plan](../plan.md) section 1 |
| D3 | Content pack manifests are signed | [plan](../plan.md) section 1; mechanism in [spike 0004](../spikes/0004-offline-sync.md) section 8, item 2 |
| D4 | User data is an append-only event log with client-generated IDs. The server ignores duplicates. | [ADR-0001](0001-technology-stack.md) |
| D5 | No CRDT library | [plan](../plan.md) section 1; [spike 0004](../spikes/0004-offline-sync.md) section 9, item 10 |
| D6 | TLS from the first build that users touch. Use real Let's Encrypt certificates on `othertongue.net`, with no local CA. | Human, bead OtherTongue-sup (2026-12-05); bead OtherTongue-uei.13; [ADR-0005](0005-hosting-deployment-and-tls.md) D2 |
| D7 | Prompt learners to install the PWA so that their data persists | Human, bead OtherTongue-sup; bead OtherTongue-6l7.1 |
| D8 | Pack install, event schema, sync protocol, conflict rules, storage handling and service worker caching (sections below) | [Spike 0004](../spikes/0004-offline-sync.md) sections 2 to 8 |
| D9 | Integrity checks for audio and font files, server limits on push, one database for each user, signature format, key custody | Review (security, skeptic, legal-privacy) |

### TLS and the origin (D6)

1. The human decision (bead OtherTongue-sup) is TLS from the first build that users touch.
2. [ADR-0005](0005-hosting-deployment-and-tls.md) D2 gives the method: real Let's Encrypt certificates on `othertongue.net`, with no local CA. No user has an earlier origin.
3. IndexedDB data does not move between origins. If the origin ever changes, keep the old origin running. It must sync until its outbox is empty.

### Local databases

Use these Dexie databases:

| Database | Tables | Contents |
|---|---|---|
| `ot-content` (one for each device) | `packs`, `packItems`, `activePacks`, `device` | Pack versions with their state: `staging`, `ready` or `retired`. Content items keyed by pack version and stable item ID. The pointer from each pack ID to its active version, with the reader revision of that version ("Content packs", rule 14). The `device` table holds the current user pointer and the guest pointer. |
| `ot-user-<userId>` (one for each user who signed in on the device, and one for each guest) | `events`, `outbox`, `kv` | The local copy of the user's event log; IDs of events that the server has not acknowledged; device ID, sync cursor, last sync time, `persist()` result and the personal app settings that do not sync. A setting that syncs is an event in `events`, not a value in `kv` |
| `ot-settings` (one for each device) | `kv` | Device and keyboard preferences only (keyboard mode, panel hidden, hint seen, color choice, festival decorations, closed festival notices). It survives sign-out. It holds no personal data. Personal settings go in `ot-user-<userId>`. Keys use the prefix `setting:`. |

Amended 2026-12-06 (uei.11). The human approved this in chat on 2026-12-06. The amendment adds the `ot-settings` row, adds sentences to sign-out rule 5, rewords the `ot-user-<userId>` row and rule 2, and changes the table lead-in from "Use two kinds of Dexie database:" to "Use these Dexie databases:".

The app also keeps one value in `localStorage`: the key `otTheme`. It is a copy of the color choice in `ot-settings`, so that the first paint has the chosen colors. It holds only `light` or `dark` (the choice "System" removes it), so it holds no personal data. It survives sign-out, and every user of the device shares it.

Amended 2026-12-12 (gi70). The human approved this in chat on 2026-12-12. The amendment adds the `otTheme` paragraph above, adds the color choice to the `ot-settings` row and to sign-out rule 5, and adds `otTheme` to rule 5.

Amended 2027-01-01 (bead OtherTongue-cdta.36). Approval of this text is pending: the human approves it at the merge of the PR of that bead. The amendment adds 2 device preferences to the `ot-settings` row and to sign-out rule 5. The [festival spec](../specs/festivals.md) gives their rules (section 9):

| Key | Value |
|---|---|
| `setting:festivalDecorations` | A boolean. The default is `true`. It is the switch "Show festival decorations" of Settings |
| `setting:festivalClosed` | A list of keys `<festival id>:<start>`: one key for each festival notice that a person closed on this device. `<start>` is the first date of the date row of that festival. The settings store removes a key whose `<start>` is more than 7 days before the day of the device |

- The 2 values hold no personal data: a boolean, and IDs and dates of the content pack. They survive sign-out, and each user and each language of the device shares them.
- They are not events. They do not sync, and the app sends them to no server. The festival feature adds no event and no telemetry.
- The festival feature adds no key to `localStorage`.

Rules:

1. The `device` table in `ot-content` holds `currentUserId`: the user who last signed in on this device. The app sets it at sign-in. Sign-out and account deletion clear it.
2. The app opens only the user database of `currentUserId`. With no network, the app continues as that user only until the `expires_at` of the session that the last online check found valid ([auth spec](../specs/auth.md) section 4.2). The server also ends a session after 30 days idle ([auth spec](../specs/auth.md) section 7.2). Offline use does not reset that limit. So the app also stops offline use 30 days after the last online check. The earlier of the two limits applies. After the limit, the app shows the sign-in screen. When the network returns, the user signs in. The database and the outbox stay. No code does this yet. A later bead builds it.
3. The app pushes events only in a session of the user who owns them.
4. The app never shows, folds or pushes the events of another user.
5. The `deviceId` is a random UUID for each install. Use it only for sync and idempotency. Do not use it for analytics or tracking.
6. **Guest.** With no current user, a person can choose to use the app without an account. The app then opens the database of that guest, which has a new random guest ID in place of the user ID. The app never pushes the events of a guest, and the offline limit of rule 2 does not apply. A person whose session ended is still the current user, not a guest.
7. **From guest to account.** After a sign-up or a sign-in, the app asks if it adds the progress of the guest to the account or discards it. "Add" copies the events into the database of the account, with the same IDs and times and with the user ID of the account. It is the one exception to rules 2 and 4. The question also has "Sign out", which is a way out and not a third answer. [Guest mode](../specs/guest-mode.md) has the full rules.

Amended 2026-12-29 (bead OtherTongue-oacy.2). The human accepted the decision record of this amendment on 2026-12-29. The question asked if v1 can be simpler. The human selected "Keep all (Recommended)", with the text: "The plan as described. The iPhone rule stops a guest from installing into an empty app." On 2026-12-30 the human accepted the text: "Yes, I accept it" (notes of OtherTongue-oacy.2). The amendment makes these changes:

- "Local databases": rules 6 and 7 (new), and the rows `ot-content` and `ot-user-<userId>`.
- "Storage durability and eviction", rule 1: no install prompt for a guest on iOS (an iPhone or iPad).
- "Shared devices and sign-out", rule 7 (new).
- Q1: the lower limit of `occurredAt` is 365 days before the account creation, not 1 day. With 1 day, the move puts all older guest practice on the day before the account creation. The cost: an event from a device with a slow clock can keep a wrong time, up to 365 days before the account creation.

Amended 2027-01-01 (bead OtherTongue-oacy.16). On 2026-12-31 the human answered the question about a way out after a sign-in to the wrong account: "Yes, add a sign out option". Approval of this text is pending: the human approves it at the merge of the PR of that bead. The amendment makes these changes:

- "Local databases", rule 7: the question also has "Sign out".
- "Shared devices and sign-out", rule 7: "Sign out" on the question cancels a move that is not complete.

### Content packs

1. **Manifest.** Each pack has a JSON manifest with these fields: `packId`, `version`, `byteLength`, `sha256`, `itemCount`, `schemaVersion`, `minAppVersion` and `files`. A detached signature file comes with the manifest (see "Signature").
2. **Files list.** `files` lists every audio and font file of the pack. Each entry has `path`, `byteLength` and `sha256`.
3. **Fetch.** The app fetches the manifest and its signature with `cache: 'no-store'`. Then it fetches the pack file. Rule 4 gives one case in which the app does not fetch the signature.
4. **Verify before write.** The app checks the signature over the raw manifest bytes first. It parses only bytes that it verified. Then it checks that `packId` and `version` in the signed manifest are the pack and version it asked for. Then it checks the size and the SHA-256 of the pack file. If one check fails, the app writes nothing and keeps the old version. **Exception for an unchanged manifest:** when a manifest of the installed version passes the signature check, the app stores the SHA-256 of that manifest. A new manifest with the same SHA-256 is unchanged. The app does not fetch or check its signature again. This applies only if the installed version has a checked signature ([ADR-0012](0012-alpha-mode-draft-lessons-and-draft-audio.md) section 8, item 6). The other manifest checks still apply, including rule 5 and the minimum version ("Signature", item 4). The app does not fetch the pack file, and it installs nothing from this manifest. Rule 14 gives one exception: for an old reader revision, the app checks the signature again and fetches the pack file. Each other manifest gets the full check with the current key list.
5. **Compatibility.** If the app version is lower than `minAppVersion`, the app refuses the pack. If the app cannot read `schemaVersion`, the app refuses the pack. In both cases, it keeps the old version.
6. **Stage items.** The app writes items in chunks of 500 rows with state `staging`.
7. **Stage files.** The app fetches each file in `files`. It checks the size and the SHA-256 of each file before `cache.put`. If one check fails, the install stops and the old version stays active. The app fills the cache of the new version **before** the switch.
8. **Switch.** First, the app checks that every file in `files` is in the cache. Then, in one transaction, the app counts the staged items, marks the new version `ready`, marks the old version `retired`, and moves the `activePacks` pointer. IndexedDB transactions are atomic, so the switch is all or nothing.
9. **Read.** Screens read content only through the pointer, in one read transaction. A screen sees the old version or the new version, never a mix.
10. **Cache names.** Every pack cache name starts with the reserved prefix `ot-pack-`. Pack code never opens, changes or deletes a cache without this prefix. The Workbox precache uses other names, so pack clean-up cannot delete it. A version cache is named `ot-pack-<packId>-v<version>`. The app builds this name from `packId` and `version`. It never parses a name, because a `packId` can contain `-v2`. The font cache has the fixed name `ot-pack-fonts`. The orphan clean-up in rule 11 skips it. A `packId` matches `^[a-z0-9-]{1,64}$`, as an item ID does.
11. **Recover.** At app start, `initializePacks` first deletes the `staging` items of an interrupted install. It deletes the `staging` version too, unless that version is newer than each installed version and the device has stored one of its files. A file in the pack cache or in the shared font cache counts. A failed install applies the same test, so a kept version lets the next try download only the missing files. The next try checks the size and the SHA-256 of each kept file again. It also deletes each kept file that the manifest does not list. If the device has no room, the install deletes each `staging` version with its files. After an install copies the files that it needs, it deletes each other kept version of the pack. When the server offers the installed version again, the app also deletes each kept version. Then `initializePacks` deletes each `ot-pack-` cache that has no `ready` or `staging` pack version (an orphan cache). The shared font cache `ot-pack-fonts` ([ADR-0003](0003-telugu-fonts.md) Q3) follows its own clean-up rule.
12. **Clean up.** The app deletes a `retired` version when no screen reads it. It deletes the rows first, in one transaction. Then it deletes the cache of that version. Cache Storage is not part of an IndexedDB transaction. If the app stops between the two steps, the app deletes the orphan cache at the next start.
13. **One pack task at a time.** Install, recover and clean-up run inside one Web Lock: `navigator.locks.request('packs', ...)`. Two tabs cannot then change packs at the same time. At app start, recovery and clean-up do not wait for the lock (`ifAvailable`). If another tab holds it, they do nothing, so that this tab reads the installed pack at once. A later start does the work.
14. **Versions.** If the version is the same as the active version, the app does not change the active version. If the version is lower than the highest version that this device installed, the app refuses it.

    **Exception: an old reader revision.** A pack has lists of records next to `items`, for example `notes` and `festivals`. An app stores the lists that it knows, and it drops each list that it does not know. The **reader revision** is the set of list names that the app stored. The app writes it in the `activePacks` row in the transaction that installs or reinstalls a version. A stored revision is **old** if there is none, or if it lacks a list name that the running app stores. If the server offers the installed version and the stored revision is old, the app installs that version again:

    1. Rules 3 to 5, "Signature" and the minimum version apply. The app checks the signature again with the current key list, also for an unchanged manifest (rule 4). Then it fetches and checks the pack file.
    2. The manifest must list the same files, by `path` and `sha256`, as the installed version. The app then downloads no file and changes no cache. If the manifest lists other files, the app keeps the old items and the old revision. A later pack version then brings the lists. Until that version, the revision stays old. Thus the app checks the signature at each start that gets the manifest.
    3. In one transaction, the app replaces the items of the version with the records of the pack file and writes the new reader revision. It marks the version as signed only if it checked the signature. It does not use the state `staging`, so rules 6 to 8 do not apply.
    4. If the app has no network, or if a check or the write fails, the old items and the old revision stay. A later start tries again.

    This exception has two effects after an app update that adds a list:

    - The items of a version can change once. A reader that keeps items in memory by version must read them again after an install that gives `installed`. Today the Dictionary keeps only records of `items`, so it shows nothing wrong. It must do this before it shows records of a list (bead OtherTongue-cdta.35).
    - Each device that installed the active version before the update reads `pack.json` one more time. The file is below 2 MiB (rule 16). The device also reads it when the pack has no record of the new list. This occurs once for each update that adds a list.
15. **Stable item IDs.** An item ID must not change between pack versions. Events refer to content by item ID. An item ID matches `^[a-z0-9-]{1,64}$`.
16. **Size.** Keep each pack file below 2 MiB. Split a large language into more than one pack (for example, one pack for each unit).
17. **Telugu text.** Pack text is stored and returned byte-exact. The spike tested conjuncts and virama sequences.

Amended 2026-12-20 (bead OtherTongue-0y1c). The human approved this on 2026-12-20: "Approve resume". The amendment makes these changes:

- Rule 11: an interrupted or failed install keeps its verified files.
- Rules 11 and 12: they name the app-start work as it is now.
- Rule 13: at app start, the app does not wait for the lock.
- Rule 14: the first sentence now applies only to the active version.
- "Service worker caching", audio row: it includes the kept version.

Amended 2026-12-23 (bead OtherTongue-xikk). The human approved this on 2026-12-23. The question was: "do you approve that the app does not check the content pack signature again when the downloaded manifest is byte-identical to the one it already verified for the installed pack?" The answer was: "Approve the amendment (Recommended)". PR #476 (bead OtherTongue-6l7.251) added this behavior before the approval. The amendment changes rules 3 and 4: the app does not check the signature of an unchanged manifest again. The check costs much CPU time on a slow phone. The removal of a public key does not remove an installed pack. This was also true before the amendment. It also adds a pointer to "Signature", item 2. ADR-0012 section 8, item 5, now states the exception.

Amended 2026-12-27 (bead OtherTongue-cdta.80). The human selected the mechanism on 2026-12-27: "Reader revision (Recommended)". Approval of the text is pending: the human approves it at the merge of the PR of that bead. Without it, a device whose old app installed a pack version never gets a list that the old app dropped, until a later pack version. The amendment makes these changes:

- Rule 14: the exception for an old reader revision.
- Rule 4: it names that exception. The app checks the signature again in that case.
- "Local databases", row `ot-content`: the `activePacks` table holds the reader revision.
- ADR-0012 section 8, item 5, names the second signature check.

### Signature

1. **Algorithm.** Ed25519. The spike did not verify WebCrypto Ed25519 support on all target browsers. If a target browser does not have it, use an audited JavaScript library (for example `@noble/ed25519`).
2. **Signed bytes.** The signature is a detached file next to the manifest. It covers the ASCII prefix `othertongue-pack-manifest-v1`, one zero byte, and the raw bytes of the manifest file. The prefix stops the use of a pack signature for another purpose. The app verifies the raw bytes before it parses them. "Content packs", rule 4, gives one exception.
3. **Public keys.** The app shell has a list of public keys: the current key and the next key. A key rotation then does not lock out old clients.
4. **Rollback.** The app shell has a minimum version for each pack. The app also keeps the highest installed version of each pack in IndexedDB. It refuses a pack version below either value. An attacker cannot then send an old, signed pack that has a known error.
5. **Threat model.** The signature protects against a changed mirror, CDN or separate pack store. It does not protect against a compromised app server, because that server also sends the app shell and its public keys.
6. **Key custody.** See open question Q2.
7. **Alpha 0.** [ADR-0012](0012-alpha-mode-draft-lessons-and-draft-audio.md) section 10, row A7 lets Alpha 0 packs ship with no signature, from the same origin as the app shell. Alpha 1 and later packs are signed.

### User event log

Each event has this shape:

```ts
interface UserEvent {
  id: string;          // UUIDv7, made on the client; the idempotency key
  userId: string;      // must equal the session user; the server checks
  deviceId: string;    // random UUID for each install; sync and idempotency only
  type: string;        // 'lesson.started' | 'lesson.completed' | 'lesson.reset' | 'srs.reviewed' | ...
  v: number;           // payload schema version for this type
  occurredAt: string;  // client clock, ISO 8601 UTC; can be wrong
  payload: object;     // item IDs, numbers and enum values only
  serverSeq?: number;  // set by the server; for each user; strictly increasing
}
```

Rules:

1. Events are immutable. To undo, append a new event (for example `lesson.reset`).
2. Use UUIDv7 for event IDs. Do not use `crypto.randomUUID()`. UUIDv7 sorts by time, and the spike generator needs only `crypto.getRandomValues`.
3. `appendEvent` writes the event row and the outbox row in one transaction. An event is never stored without an outbox row.
4. Payloads contain only item IDs, numbers and enum values. Do not put free text in a payload. This keeps personal data to a minimum. The schema for each `(type, v)` gives the range of each number. A Boolean counts as an enum of 2 values.
5. If a payload needs the content version, add `packVersion` to the payload.
6. An old client skips event types and payload versions that it does not know. It must not crash.
7. The event log is personal data. Only its owner can read it. Data export includes it (bead OtherTongue-0qc).
8. `occurredAt` is the time of the client clock. **One exception:** a new `setting.changed` event gets the time of the event that gives the value of that setting now, plus 1 ms, if that is later than the clock. So the latest choice also wins after the learner corrects a fast clock ([progress spec](../specs/progress.md) section 2.2, rule 6).

### Sync protocol

| Item | Decision |
|---|---|
| Push | `POST /api/v1/sync/events` with `{ events: UserEvent[] }`. The response is `{ accepted: id[], duplicates: id[], rejected: {id, reason}[] }`. HTTP 200 for a processed batch, also if some events are rejected. |
| Pull | `GET /api/v1/sync/events?after=<cursor>&limit=<n>`. The response is `{ events, cursor, hasMore }`. Pull has no user parameter. The server takes the user from the session. |
| Content type | The server accepts only `application/json`. It rejects other content types with HTTP 415. |
| Schema check | The server checks each event against the schema for its `(type, v)`. It rejects extra fields and values out of range (permanent). It rejects unknown types and unknown versions as `unknown_type_or_version` (retryable). |
| Limits | Push: 100 events or fewer in a batch. Pull: 500 events or fewer in a page. Event: 4 KiB or less. |
| Server limits | The server has a request body limit, rate limits and an event quota for each user ([spike 0004](../spikes/0004-offline-sync.md) section 9, item 9). The body limit starts at 512 KiB. Q8 gives the starting rate limits and quota. |
| Limit reached | If a rate limit or the quota is reached, the server answers the whole request with HTTP 429 and `Retry-After`. It never puts these events in `rejected`. The client keeps its outbox and waits for the `Retry-After` time. |
| Order | Push first, then pull. The client gets its own events back with `serverSeq`. Put-by-ID merges them. |
| Outbox | The client deletes an outbox row only after the server returns `accepted` or `duplicate` for that ID. |
| Cursor | The per-user `serverSeq` high-water mark. The client stores it in the same transaction as the pulled events. It only moves forward. |
| Server sequence | Each user has a counter column (`users.event_seq`). The push transaction increments it with `UPDATE ... RETURNING`. The row lock serializes pushes for one user. **Do not use a global `bigserial` as the cursor.** If you do, a pull can skip an event from a transaction that commits later. |
| Atomicity | The server applies one push in one database transaction. |
| Idempotency | Same user, same ID, same content: `duplicate` (acknowledged). Same ID with other content: `id_conflict` (rejected). IDs are unique for each user, not globally. The server compares the `occurredAt` that the client sent, not a changed value (see Q1). |
| Rejected events | There are two kinds of rejection reason. **Permanent** (`id_conflict`, invalid payload): the event leaves the outbox and stays in the local log with a `rejected` mark. The fold does not use it. The UI shows the count. **Retryable** (`unknown_type_or_version`, for example after a server rollback): the event stays in the outbox. The client sends it again at the next sync. The event becomes permanent 30 days after the first `unknown_type_or_version` answer for that event. |
| Retry | On a network error or HTTP 5xx, keep the outbox. Then back off: 2 s, 4 s and up to 5 min, with jitter. |
| Busy (HTTP 429 or 503) | Keep the outbox. If the response has `Retry-After`, wait at least that time. If it does not, back off as for HTTP 5xx. This matches [ADR-0004](0004-authentication-and-sessions.md). |
| Sign-in expired (HTTP 401) | Stop sync. Keep the outbox. Ask the user to sign in. |
| Deleted account (HTTP 410 `account_deleted`) | Stop sync. Delete the database of that user on the device. See "Account deletion". |
| App too old | The server can refuse an app version that is too old. The app then shows "Update needed". The hosting or API ADR gives the mechanism: [ADR-0015](0015-api-versioning.md) section 4 (`400 update_required`). |
| Triggers | App start; the `online` event; 5 s after a new event (debounced); every 5 min while the page is visible. |
| One sync at a time | Wrap `sync` in `navigator.locks.request('sync', ...)`. The protocol is correct without the lock. The lock only saves work. |
| Background Sync API | Do not depend on it. It is not on iOS. |

Other server rules:

1. A teacher view gets summaries from the server. It never gets the raw event log of a learner.
2. The server never trusts progress that a client computed for another user.
3. The PostgreSQL table in spike 0004 section 4 is a proposal. The backend ADR or the sync bead confirms it.

### Derived state and conflict rules

Events do not conflict, because events are only added and each ID is unique. The app solves meaning-level conflicts in a pure fold.

`rebuildProgress(events)` removes duplicate IDs and rejected events. Then it sorts by `(occurredAt, id)` and folds. It never uses arrival order or `serverSeq`. Every device gets the same result from the same set of events.

| Data | Rule |
|---|---|
| Lesson completion | A count of completions since the last reset. The "Reset" row gives the order. v1 has no score ([progress spec](../specs/progress.md) section 1, rule 3). |
| Reset ("redo from scratch") | Order matters: use the total order `(occurredAt, id)` |
| Settings that sync (`setting.changed`) | Last writer wins by `(occurredAt, id)`, for each setting. Fields and writer rules: [progress spec](../specs/progress.md) section 2.2. |
| SRS reviews (future) | Replay reviews in `(occurredAt, id)` order. The scheduler must be a pure function of the review history. Scheduler: [ADR-0011](0011-spaced-repetition-scheduler.md). |

Amended 2026-12-08 (bead OtherTongue-6l7.26). The human approved this in chat on 2026-12-08: "Drop score (Recommended)". The first row was "Lesson completion, best score", with the rule "Order does not matter: `max(score)` and a count of completions". Event rule 4 and the `payload` comment also lose their score examples. The [progress spec](../specs/progress.md) gives the Phase 3 event types, the fold output, redo and the time budget.

Amended 2026-12-26 (bead OtherTongue-cdta.74.13). The human approved this in chat on 2026-12-26: "Approve". The daily goal, "Show the day count" and "the learner saw the note" now sync, with one new event type, `setting.changed`. The conflict rule does not change. The amendment makes these changes:

- "Derived state and conflict rules": the row "Settings that sync" loses "(future)", names the event and links to its rules.
- "Local databases", row `ot-user-<userId>`: a setting that syncs is in `events`, not in `kv`.
- "Local databases", row `ot-settings`: personal settings go in `ot-user-<userId>`. The row no longer says "in `kv` of", because a setting that syncs is in `events`.
- "User event log", rule 4: a Boolean counts as an enum of 2 values.
- "User event log", rule 8 (new): the time of a `setting.changed` event can be later than the client clock. The human approved this as rule 3 of the decision record "sync the daily goal, the day switch and the note-seen state" (in the `--design` field of bead OtherTongue-cdta.74.13).

Rules:

1. At app start, the app rebuilds derived state from all events.
2. If the rebuild becomes too slow, keep a snapshot of the derived state with the last event key. Then fold only newer events. Open question Q4 sets the time budget.
3. Client clock skew can put events in the wrong order. Open question Q1 picks the rule.

### Storage durability and eviction

1. **Install prompt** (human decision, bead OtherTongue-sup; feature bead OtherTongue-6l7.1). After the first lesson, if the app is not installed, show a gentle prompt. The user can dismiss it. Show the install steps for the platform. On iOS, show Share, then Add to Home Screen. Remember a dismissal. On iOS, do not show the prompt to a guest: the app on the home screen starts empty, and a guest has no account that brings the progress back.
2. **Prompt wording.** Say that installing helps the device keep progress. Do not promise that data is permanent. The browser can still delete it.
3. **Persistent storage.** Call `navigator.storage.persist()` after the user installs the app. Do not call it on the first page load. Store the result. Show the result in settings. See Q3 for a call after the first lesson.
4. **Sync often.** The outbox is the only data at risk. The app can download content packs again.
5. **Eviction detection.** At start, check that `ot-content` has the active pack pointers and the user database exists. If they are missing and there is evidence of earlier use, show this message: "This browser cleared the app's offline data. Synced progress is safe. Activity that was not synced may be lost." Evidence of earlier use is a session that was already valid at app start, with no user database. A session from a sign-in after app start does not count. Then download the packs again.
6. **Whole-origin eviction.** Eviction deletes all data of the origin. So the app handles only the "all data gone" case.
7. **Quota.** Show `navigator.storage.estimate()` in settings. Catch `QuotaExceededError` on every pack write. If it occurs, stop the install and keep the old version. Then tell the user.
8. **Private browsing.** If `persist()` fails and the quota is small, warn the user that progress does not stay on this device. The spike did not verify private-browsing behaviour.

### Shared devices and sign-out

1. **Session expired, then another user signs in.** The app closes the database of user A. If the outbox of user A is empty, the app deletes that database. If it is not empty, the app keeps only the outbox events and the device ID of user A. User A's events sync when user A signs in again. Then the app opens the database of user B.
2. **Maximum age.** A database that waits for its user has a maximum age. After that age, the app deletes it. The value is 18 months (Q6).
3. **Sign-out.** If the outbox is empty, delete the database of the user. If the outbox is not empty, ask the user to confirm the loss of unsynced events. Delete the database only after the user confirms.
4. **Cancelled sign-out.** If the user cancels, the user stays signed in. Nothing is deleted.
5. **What sign-out deletes.** The user database, including `kv`. No Cache Storage cache holds personal data now (see "Service worker caching"). If a later feature adds one, sign-out deletes it too. Content packs and their caches stay, because they hold no personal data. `ot-settings` stays too. It holds only device and keyboard preferences (mode, panel hidden, hint seen, color choice, festival decorations, closed festival notices). Every user of the device shares it. The `localStorage` key `otTheme` stays too.
6. **Limit.** A database that waits for a sign-in stays on the device. A person with access to the browser developer tools can read it. The UI never shows it to another user.
7. **Guest.** A guest has no sign-out. The app deletes the database of a guest after the move, after "discard", or after "Delete my progress" in Settings. Until then, each person who opens the app continues as that guest. A move that is not complete waits for its account, with the maximum age of rule 2. "Sign out" on the question about that progress cancels the move, and the person is the guest again. If the device already has a newer guest, the move continues to wait ([guest mode](../specs/guest-mode.md) section 3, "Sign out").

### Account deletion

1. Append-only describes the sync model. It does not stop deletion.
2. Account deletion removes all `user_events` rows of the user.
3. Deletion leaves a record that is not in the database. The record holds the user ID and the deletion date. The server uses the user ID only to apply the deletion again after a restore (rule 7). It never uses the user ID to answer a request. The record also holds the hashes of the session tokens that were live at deletion. The server uses these hashes only to answer HTTP 410.
4. Before the server deletes the session rows, it writes each live `id_hash` into the record ([auth spec](../specs/auth.md) section 4.2). A request with such a token gets HTTP 410 `account_deleted`. The device then deletes the database of that user. The answer depends on the token hash, never on a user ID that the client sends. The API contract for 401 and 410 is bead OtherTongue-uei.26.
5. A device whose session expired before it got a 410 keeps the waiting database. It keeps it until the maximum age of "Shared devices and sign-out", rule 2 (18 months). A 401 never deletes a database. A 401 is also the answer for an expired session. The server never reuses a user ID. The human accepted this gap on 2026-12-21. Bead OtherTongue-uei.26 gives the 401 or 410 contract.
6. Deletion also reaches the backups. Deleted rows leave the backups when the backup rotation removes the last backup that holds them. [ADR-0005](0005-hosting-deployment-and-tls.md) gives the rotation. After that rotation, the server deletes the record.
7. The server keeps the record outside the database that a backup restores: in a store copied off the database host. Only rule 6 removes entries from it. The target of that copy is not chosen yet (ADR-0005 Q5). The restore steps will be in the runbook of bead OtherTongue-tqm.1 (open). After a restore from a backup, apply the deletion of every user in the record again before the server accepts requests. This also deletes accounts that had no live session.
8. The retention period for inactive accounts is 18 months, with warning emails (Q6).

Amended 2026-12-21 (bead OtherTongue-uei.18). This closes the open minor findings of review panel run 3 (PR #21). The human approved this amendment in chat on 2026-12-21 (PR #424). The rules that change a decision are: the contents of the deletion record, the offline continuation limit in "Local databases" rule 2, the 30-day limit for `unknown_type_or_version`, a 401 never deletes a database ("Account deletion" rule 5) and the waiting-database gap (rule 5). The agent `legal-privacy` must review the deletion record before Gate G2. The record holds the user ID of a deleted person for up to the backup retention. The amendment makes these changes:

- D6, "TLS and the origin" and Q7: they follow ADR-0005 D2 (Let's Encrypt, no local CA).
- "Local databases": rule 2 limits offline continuation. Rule 1 says that sign-out and account deletion clear `currentUserId`.
- "Content packs", rule 10: it names the cache names and the `packId` pattern. Rule 11 names `ot-pack-fonts`.
- "Sync protocol": a retryable `unknown_type_or_version` becomes permanent 30 days after the first `unknown_type_or_version` answer for that event.
- "Account deletion": the deletion record holds the user ID, the deletion date and the hashes of the session tokens that were live at deletion. It is kept outside the restored database. A 401 never deletes a database (rule 5).

### Service worker caching

| Content | Where | Strategy |
|---|---|---|
| App shell (HTML, JS, CSS, icons) | Workbox precache (vite-plugin-pwa) | Precache with revision hashes. The new service worker waits. The app shows "Update ready". It reloads when the user taps it. |
| Primary font | Workbox precache, with the app shell | See [ADR-0003](0003-telugu-fonts.md). |
| Real-world lesson fonts | Cache Storage, filled during pack install with the hash check above | See [ADR-0003](0003-telugu-fonts.md), Q3. The service worker answers with `CacheFirst`. |
| All `/api/` routes | No cache | No service worker route: network only, never cached. Exclude `/api/` from the `navigateFallback` with `navigateFallbackDenylist`. The server sends `Cache-Control: no-store`. User data goes only through the outbox. |
| Pack manifests | No service worker cache | App code fetches with `cache: 'no-store'`. |
| Pack files (JSON) | IndexedDB, written by app code | See "Content packs". Do not keep a second copy in Cache Storage. |
| Audio | Cache Storage, one cache for each pack version (for example `ot-pack-audio-te-core-v2`) | App code fills it during pack install, with the hash check above. If the old version or a kept `staging` version has a file with the same SHA-256, copy it from that cache. Do not download it again. The service worker answers with `CacheFirst` and the Workbox `RangeRequestsPlugin`. Delete the cache when its version is deleted (rules 11 and 12). **Do not use** the Workbox `ExpirationPlugin` here, because it deletes audio that the learner needs offline. |
| Landing site (Astro) | None | Normal HTTP cache. It is not in the PWA scope. |

Amended 2026-12-29 (bead OtherTongue-vptw). The human approves this text at the merge of PR 610. The amendment changes the "All `/api/` routes" row: it replaces `NetworkOnly` with no service worker route. The decision does not change: `/api/` is network only and never cached. No worker route may match `/api/`, also not with `NetworkOnly`, because a worker that holds a request cannot activate a new version.

### Sync state in the UI

`syncStatus()` gives `pending`, `rejected`, `cursor` and `lastSuccessAt`. The UI shows one of these states: offline, syncing, all synced (with the time), N waiting, N rejected. The ux-designer writes the wording and the layout (follow-up).

### Tests

1. Port the spike tests to Vitest in `apps/web`. Keep the four mutation checks from the spike. Each one must make a test fail.
2. Add Playwright offline tests: no network, reload, and sync after the network comes back.
3. Add tests for two users on one device: user B never sees user A's events, and user A's outbox survives.
4. Add tests for a pack file or audio file with a wrong hash: the old version stays active.
5. Test on real devices: eviction detection on iOS, a quota error, and a tab closed during a pack install.
6. Measure peak memory during a pack install on the reference phone.

## Options considered

| Option | Advantages | Disadvantages |
|---|---|---|
| **Read-only content packs plus an append-only event log in Dexie (chosen)** | Simple; no conflicts at the event level; idempotent sync; small bundle; spike tests pass | The app must have its own sync code. Derived state must be a pure fold. |
| CRDT library (Yjs, Automerge) | General merge of shared documents | Other Tongue has no shared editing; larger bundle; harder to review |
| Server-authoritative REST with no local log | Least client code | No offline use |
| Whole-database replication (RxDB, PouchDB with CouchDB) | Ready-made sync | Extra server; larger bundle; second database next to PostgreSQL |
| Background Sync API for retries | Sync after the tab closes | Chromium only; not on iOS |
| Pack files in Cache Storage instead of IndexedDB | One storage API for all files | No atomic version switch; no queries; a second copy doubles storage |
| One local database for all users | Simpler code | A second user on the device can see or lose the first user's data |

## Consequences

- **Good:**
  - All lessons and progress work with no network.
  - Retries are safe. A lost request or a lost response does not lose or duplicate an event.
  - A failed or interrupted pack install never breaks the active version. This includes its audio and font files.
  - Every device computes the same progress from the same events.
  - Two users on one device do not see each other's data.
  - The same model works for more languages: a new language is more content packs.
- **Bad:**
  - TLS is necessary on every deploy that users touch, also on the NAS (D6).
  - A learner who uses Safari in a tab, not installed, can lose unsynced events after 7 days of Safari use without a visit. The install prompt reduces this risk. It does not remove it. The spike did not verify that iOS keeps the data of an installed app.
  - Derived state must stay a pure function of the events. Features that need server-side state need a new ADR.
  - The event log grows (estimate: about 4.5 MiB a year for an active learner).
  - Pack signing needs a private key and a release step to sign manifests.
  - A user database that waits for its user's next sign-in stays readable in the browser developer tools.
- **Follow-up:**
  - Bead OtherTongue-6l7.1 (install prompt) implements D7.
  - Bead OtherTongue-0qc: data export of the event log.
  - Bead OtherTongue-i3w.3 (label `human`): retention period (Q6, decided: 18 months).
  - The hosting ADR ([ADR-0005](0005-hosting-deployment-and-tls.md)) records the TLS decision (D2).
  - When this ADR is accepted, create these beads:
    - Port the spike code to `apps/web` with Vitest, with one database for each user.
    - Add the sync API in `apps/api` with the per-user counter, the schema check and the server limits.
    - Sign pack manifests in the content build, with the key custody in Q2.
    - Add the sync state UI (ux-designer options first).
    - Add eviction and quota handling.
  - Bead OtherTongue-uei.2 covers the Playwright offline tests in CI.
  - The TTS ADR must check that iOS Safari plays the chosen audio format offline from Cache Storage. Spike 0001 chose Opus. Spike 0004 says to keep an AAC fallback in the plan until this is tested.

## Questions and decisions

Each question has a recommendation. The human answered all of them on 2026-12-05.

| # | Question | Recommendation | Human decision (2026-12-05) |
|---|---|---|---|
| Q1 | Client clock skew. A device with a wrong clock puts its events in the wrong place in the `(occurredAt, id)` order. Options: (a) accept it; (b) the server limits `occurredAt` and stores both values; (c) hybrid logical clock. | (b), as spike 0004 section 5.2 recommends. Upper limit: `received_at` + 5 min. Lower limit (new in this ADR, not in the spike): the account creation time minus 1 day. Keep the value that the client sent for the idempotency check. | Agreed. Amended 2026-12-29 ("Local databases"): the lower limit is the account creation time minus 365 days. |
| Q2 | Signing key for content packs. Who holds the Ed25519 private key? Where does CI sign? How do we rotate and revoke the key? | Keep the private key as a GitHub Actions secret in a protected environment. The environment needs a required reviewer (the human) and runs only on `main`. Never expose the key to pull request workflows. Keep an offline, encrypted backup of the key. To revoke a key, remove its public key from the app shell list and ship a new release. | Agreed. [ADR-0014](0014-publish-only-from-a-github-release.md) section 7 replaces "runs only on `main`": the environment is `release`, and it allows tags `v*` only. |
| Q3 | `persist()` timing. Bead OtherTongue-6l7.1 calls it after install. Spike 0004 also says "or after the first lesson". Do we also call it after the first lesson for users who do not install (for example desktop Chrome)? Is Firefox a target browser? | Yes, call it after the first lesson and again on the first start as an installed app. Chrome and Safari show no prompt. Firefox can show a permission prompt (not verified). If Firefox is a target, call it only after install on Firefox. | Agreed. Firefox, Chrome and mobile Safari are target browsers. Call `persist()` after the first lesson and on the first start as an installed app. On Firefox, call it only after install. |
| Q4 | Rebuild time budget. When do we add snapshots of derived state? | Add snapshots when a full rebuild takes more than 100 ms on the reference phone. Measure in Playwright with CPU throttling. | Agreed. |
| Q5 | Pack file size limit. Is 2 MiB for each pack file correct for the reference phone? | Keep 2 MiB now. Change it after the memory measurement on the reference phone. | Agreed. |
| Q6 | Retention. How long does the server keep the event log of an inactive account? Bead OtherTongue-i3w.3 (label `human`). | As in bead OtherTongue-i3w.3: delete the account data after N months with no sign-in, with an email warning first. The human picks N. | **18 months with no sign-in** (an active session that syncs counts as sign-in). Then the server deletes the account data. The server sends a warning email 30 days before, 7 days before and on the day of deletion. Backups keep the data for up to 6 more months (ADR-0005). This replaces the earlier "no automatic deletion for now" decision. |
| Q7 | The scope of the local CA in D6 (test devices only, or alpha users too) and the move to `othertongue.net` before Gate G2. | Follow the decision in bead OtherTongue-uei.13. | Agreed. Superseded by bead OtherTongue-uei.13: real Let's Encrypt certificates on `othertongue.net` from the first build, no local CA. See [ADR-0005](0005-hosting-deployment-and-tls.md) D2. |
| Q8 | Server rate limits and event quota for sync. | Start with 60 push requests each minute for each user. Start with 60 pull requests each minute for each user. Allow 10 000 events each day for each user. Apply a limit for each IP address only to routes that need no sign-in, because many users can share one IP address behind a NAT. Tune the values after the alpha. The sync bead sets the final values. | Agreed. |

## Revisit when

- The app needs shared or collaborative editing.
- A full rebuild of derived state exceeds the budget in Q4, even with snapshots.
- WebKit or Chromium changes its storage or eviction policy.
- Real-device tests show that iOS deletes the data of an installed PWA.
- The Background Sync API becomes available on iOS Safari.
- The app must change its origin.

## Links

- [Spike 0004: Offline content packs and event sync](../spikes/0004-offline-sync.md) and its prototype in [`spikes/offline-sync/`](../../spikes/offline-sync/)
- Bead OtherTongue-iq3.10 (spike 0004)
- Bead OtherTongue-sup (human decision: TLS early, install prompt)
- Bead OtherTongue-6l7.1 (install prompt feature)
- Bead OtherTongue-i3w.3 (retention, human decision)
- Bead OtherTongue-0qc (data export)
- [ADR-0001: Technology stack](0001-technology-stack.md)
- [Spec: learner progress events, the progress fold and redo](../specs/progress.md)
- [ADR-0005: Hosting, deployment and TLS](0005-hosting-deployment-and-tls.md)
- [docs/plan.md](../plan.md) section 1
