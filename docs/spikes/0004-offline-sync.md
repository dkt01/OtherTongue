# Spike 0004: Offline content packs and event sync

- **Bead:** OtherTongue-iq3.10
- **Status:** Done. Prototype and tests in [`spikes/offline-sync/`](../../spikes/offline-sync/). The code is throwaway.
- **Date:** 2026-12-05
- **Author:** architect-frontend (agent)

Claims marked **[unverified]** come from memory or from one source. Check them before the offline ADR depends on them.

## 1. Question

ADR-0001 gives a sync model in two lines:

1. Content ships as versioned, read-only content packs in IndexedDB.
2. User data is an append-only event log with client-generated IDs, so the server ignores duplicates.

This spike checks that the model works with Dexie, and that it "survives offline edits then syncs without loss or duplicates" (the bead acceptance criterion).

## 2. What we built

A TypeScript prototype with no UI. It runs in Node 24 with `fake-indexeddb`. Node runs the `.ts` files directly (type stripping). There is no build step.

| File | Purpose |
|---|---|
| `src/db.ts` | Dexie schema: `packs`, `packItems`, `activePacks`, `events`, `outbox`, `kv` |
| `src/packs.ts` | Install, verify, upgrade, recover and garbage-collect content packs |
| `src/events.ts` | Append one event (event row + outbox row in one transaction) |
| `src/uuidv7.ts` | UUIDv7 generator (RFC 9562), monotonic, uses `crypto.getRandomValues` only |
| `src/server.ts` | In-memory stub server, wire types, fault-injection transport |
| `src/sync.ts` | Push outbox in batches, then pull with a cursor; sync status for the UI |
| `src/progress.ts` | Pure fold from events to lesson progress |
| `test/*.test.ts` | 19 tests (node:test) |

### 2.1 Content pack install (atomic upgrade)

1. Fetch the manifest (small JSON: `packId`, `version`, `byteLength`, `sha256`, `itemCount`).
2. Fetch the pack file. Check its size and SHA-256 against the manifest. **No write happens before this check.**
3. Write items in chunks of 500 into rows for the new version, with state `staging`.
4. In **one** transaction: count the stored items, mark the new version `ready`, mark the old version `retired`, and flip the `activePacks` pointer.
5. Readers always go through the pointer, inside one read transaction. They see the old version until step 4 commits, and the new version after it.
6. At app start, `recoverPacks` deletes `staging` rows from an interrupted install. `gcRetiredPacks` deletes `retired` versions when no screen reads them.

If the tab stops at any point before step 4 commits, the old version stays active and complete. IndexedDB transactions are atomic, so step 4 is all or nothing.

### 2.2 Event log and sync

- `appendEvent` writes the event and an outbox row in one transaction. An event is never stored without a queue entry.
- `sync` pushes the outbox in batches (oldest first). It deletes an outbox row only after the server returns `accepted` or `duplicate` for that ID.
- If the network fails, the rows stay. The next run sends them again. The server ignores IDs it already has.
- After the push, `sync` pulls events with `serverSeq > cursor`, in pages. It stores them with put-by-ID and moves the cursor in the same transaction. The cursor never moves back.
- Events the server rejects for good (bad ID, too large, ID reuse) leave the push queue, stay in the local log, and show in `syncStatus().rejected`.

### 2.3 Derived state

`rebuildProgress(events)` is a pure function. It removes duplicate IDs, sorts by `(occurredAt, id)`, and folds. It never uses arrival order or `serverSeq`. So every device gets the same result from the same set of events.

## 3. Test results

Command (from `spikes/offline-sync/`):

```
npm install
npm test          # node --test "test/*.test.ts"
npm run typecheck # tsc --noEmit, strict
```

Result on Windows 11, Node 24.18.1:

```
ℹ tests 19
ℹ pass 19
ℹ fail 0
```

| Test | What it proves |
|---|---|
| **AC: offline edits survive a restart, then sync through failures with no loss and no duplicates** | 250 events made offline. Two app restarts. Batch 2 is stored by the server but the response is lost. Then the retry request is lost. Final state: server, local log and created set have the same 250 IDs. No duplicates. Server sequence 1..250 has no gaps. Outbox is empty. Progress is the same before and after sync. A further sync does nothing. |
| two devices, one user | Both devices edit offline, restart, and reconnect with lost requests, lost responses, a failed pull and small pull pages. All three stores end with every event exactly once. Both devices compute the same progress. |
| two tabs sync at the same time | Two Dexie instances on one database run `sync` in parallel. No duplicates on the server. The cursor ends at the maximum. |
| server idempotency | Duplicate IDs return `duplicates`. Same ID with other content, or from another user, returns `id_conflict`. Wrong user and bad ID are rejected. |
| rejected events | Rejected events are kept locally, are not retried, and show in sync status. |
| packs: install, upgrade, GC | v1 then v2; v1 stays `retired` until GC. |
| packs: interrupted upgrade | Tab "killed" after 3 of 10 chunks. Reads during staging return v1. After restart, v1 is complete and active. Recovery deletes staging rows. Retry succeeds. |
| packs: abort in activation | A throw inside the flip transaction rolls back everything. v1 stays active. |
| packs: tampered or truncated bytes | Refused before any write. |
| packs: same version / downgrade | Same version is a no-op. Older version is refused. |
| packs: Telugu text | Conjuncts and virama sequences round-trip byte-exact. |
| progress: 500 random arrival orders | Same result for every order (seeded PRNG, 400 events, 2 devices, timestamp ties). |
| progress: duplicates, reset order, max score, unknown types | Fold rules hold. |
| uuidv7 | Format, uniqueness, strictly increasing within one ms and after a clock step back. |

**Mutation check.** We broke the code on purpose four times. The tests failed each time:

1. Server without the duplicate check: 4 sync tests fail.
2. Client deletes the outbox row before the server acknowledges: 3 sync tests fail.
3. Fold without the sort: 2 progress tests fail.
4. Pointer flipped during staging (not at the end): 3 pack tests fail.

**Limits of this test.** `fake-indexeddb` is not a real browser. It does not show quota errors, eviction, or a tab killed inside a transaction. Playwright tests in the real app must cover these (see section 8).

## 4. Proposed event schema

```ts
interface UserEvent {
  id: string;          // UUIDv7, made on the client; the idempotency key
  userId: string;      // must equal the session user; server checks
  deviceId: string;    // random UUID per install, stored in IndexedDB; never from hardware
  type: string;        // 'lesson.started' | 'lesson.completed' | 'lesson.reset' | 'srs.reviewed' | ...
  v: number;           // payload schema version for this type
  occurredAt: string;  // client clock, ISO 8601 UTC; can be wrong
  payload: object;     // refers to content by stable itemId, not by pack version
  serverSeq?: number;  // set by the server; per user; strictly increasing
}
```

Rules:

1. Events are immutable. To undo, append a new event (for example `lesson.reset`).
2. Payloads refer to content by **stable item IDs**. Item IDs must not change between pack versions. If a payload needs the content version, add `packVersion` to the payload.
3. Use UUIDv7, not `crypto.randomUUID()`. `randomUUID` needs a secure context. UUIDv7 also sorts by time, which makes outbox order and database index locality good.
4. An old client skips event types and payload versions it does not know. It must not crash.

Proposed PostgreSQL table (for architect-backend to confirm):

```sql
CREATE TABLE user_events (
  user_id     uuid        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id          uuid        NOT NULL,
  server_seq  bigint      NOT NULL,
  device_id   uuid        NOT NULL,
  type        text        NOT NULL,
  v           smallint    NOT NULL,
  occurred_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  payload     jsonb       NOT NULL,
  PRIMARY KEY (user_id, id),
  UNIQUE (user_id, server_seq)
);
```

Note: the stub server keys IDs globally. The table above keys them per user. A per-user key stops one user from learning if an ID exists for another user.

## 5. Proposed sync protocol

| Item | Proposal |
|---|---|
| Push | `POST /api/v1/sync/events` with `{ events: UserEvent[] }`. Response `{ accepted: id[], duplicates: id[], rejected: {id, reason}[] }`. HTTP 200 for a processed batch, also if some events are rejected. |
| Pull | `GET /api/v1/sync/events?after=<cursor>&limit=<n>`. Response `{ events, cursor, hasMore }`. |
| Batch size | Push: at most 100 events. Pull: at most 500 events. Event size: at most 4 KiB. A batch is then at most about 400 KiB, and usually about 25 KiB. |
| Cursor | Per-user `serverSeq` high-water mark. The client stores it in IndexedDB in the same transaction as the pulled events. It only moves forward. |
| Order | Push, then pull. The client gets its own events back with `serverSeq`; put-by-ID merges them. |
| Atomicity | The server applies one push in one database transaction. |
| Idempotency | Same user + same ID + same content = `duplicate` (acknowledged). Same ID with other content = `id_conflict` (rejected; client bug). |
| Retry | On a network error or HTTP 5xx: keep the outbox, back off (for example 2 s, 4 s ... 5 min, with jitter). On HTTP 401: stop and ask the user to sign in; keep the outbox. |
| Triggers | App start; the `online` event; 5 s after a new event (debounced); every 5 min while the page is visible. |
| One sync per origin | Wrap `sync` in `navigator.locks.request('sync', ...)`. The two-tab test shows the protocol is correct without the lock; the lock only saves work. |
| Sync state in the UI | `syncStatus()` gives `pending`, `rejected`, `cursor`, `lastSuccessAt`. The UI shows: offline, syncing, all synced (with time), N waiting, N rejected. |

### 5.1 Cursor safety (important for the Rust server)

**Do not use a global `bigserial` as the cursor.** Two transactions can take sequence values 10 and 11. If 11 commits first, a pull can return 11. The client then sets its cursor to 11 and never sees 10. This is standard PostgreSQL behaviour for sequences.

Fix: give each user a counter column (`users.event_seq`). In the push transaction, run `UPDATE users SET event_seq = event_seq + $n WHERE id = $1 RETURNING event_seq`. The row lock serializes pushes for one user. Pushes for different users still run in parallel. The stub server models this.

### 5.2 Conflict rules

There are no conflicts at the event level. Events are only added, and every ID is unique. Meaning-level conflicts are solved in the fold:

| Data | Rule |
|---|---|
| Lesson completion, best score | Commutative: `max(score)`, count of completions. Order does not matter. |
| Reset / "redo from scratch" | Order matters. Use the total order `(occurredAt, id)`. |
| Settings (future) | Last writer wins by `(occurredAt, id)`. |
| SRS reviews (future) | Replay reviews in `(occurredAt, id)` order. The scheduler must be a pure function of the review history. |

**Risk: client clock skew.** A device with its clock one year ahead puts its events "last". Options for the ADR: (a) accept it; (b) server clamps `occurredAt` to `received_at + 5 min` and stores both; (c) hybrid logical clock. Recommendation: (b), because it is simple and keeps the fold pure. **[decision for the ADR]**

## 6. Storage quotas and eviction

Sources: [MDN, Storage quotas and eviction criteria][mdn-quota]; [WebKit, Updates to Storage Policy (Safari 17)][webkit-17]; [WebKit, Full Third-Party Cookie Blocking and More (2020)][webkit-itp]; [web.dev, Persistent storage][webdev-persist].

| Item | Chrome / Android | Safari / iOS 17+ |
|---|---|---|
| Quota per origin | Up to 60% of total disk, best-effort and persistent ([MDN][mdn-quota]) | Browser app: up to 60% of total disk. Other apps that embed web content: up to 15% ([WebKit][webkit-17]) |
| Quota for all origins | Up to 80% of total disk ([MDN][mdn-quota]) | Browser app: up to 80%. Other apps: up to 20% ([WebKit][webkit-17]) |
| Home Screen web app | Same origin data as the browser | Same quotas as in the browser app ([WebKit][webkit-17]) |
| Before iOS 17 | n/a | 1 GiB first, then Safari asks the user ([MDN][mdn-quota]) |
| `navigator.storage.persist()` | No prompt. Granted by heuristics: engagement, installed or bookmarked, notification permission ([web.dev][webdev-persist]) | No prompt. Granted by heuristics, for example "opened as a Home Screen Web App" ([WebKit][webkit-17]) |
| Eviction under pressure | LRU by origin; all data of the origin at once; persistent origins skipped ([MDN][mdn-quota]) | LRU by origin; persistent origins and origins with an active page can be skipped ([WebKit][webkit-17]) |
| Proactive eviction | None known | With tracking prevention on: script-written storage (IndexedDB, Cache Storage, service worker registration) is deleted after 7 days of Safari use with no user interaction on the site ([WebKit 2020][webkit-itp], [MDN][mdn-quota]) |
| Home Screen exception to 7 days | n/a | Home Screen web apps "have their own counter of days of use". WebKit says it does not expect their first-party data to be deleted ([WebKit 2020][webkit-itp]). Bug reports say otherwise for cookies (for example [WebKit bug 237350][wk-237350]). **[unverified on current iOS]** |

### 6.1 What this means for Other Tongue

1. **A learner who uses Safari in a tab, not installed, can lose all offline data** after 7 days of Safari use without a visit. Unsynced events are then lost for good.
2. **Ask the learner to install the app** (Add to Home Screen) on iOS. The onboarding must explain why, in one sentence. This also helps `persist()` on both platforms.
3. Call `navigator.storage.persist()` after the user installs the app or finishes the first lesson. Do not call it on the first page load. Store and show the result in settings.
4. **Sync often.** The outbox is the only data at risk. Content packs can always be downloaded again.
5. On start, check that the database still has the `deviceId` and the active pack pointer. If they are missing, the origin was evicted: show "Your offline data was cleared by the browser. Synced progress is safe." Then download packs again.
6. Show `navigator.storage.estimate()` in settings. Handle `QuotaExceededError` on every pack write: stop the install, keep the old version, and tell the user.
7. Eviction deletes the whole origin. A half-evicted state is not possible. So the recovery code only needs the "everything gone" case.
8. **[unverified]** Private browsing on all browsers uses a small, temporary store. Detect a failed `persist()` plus a small quota, and warn the user that progress will not stay on this device.

## 7. Service worker caching split

| Content | Where | Strategy | Why |
|---|---|---|---|
| App shell (HTML, JS, CSS, fonts, icons) | Workbox precache (vite-plugin-pwa) | Precache with revision hashes. New service worker waits; the app shows "Update ready" and reloads on tap. | Small, changes with each release, must be in step with itself. |
| API: sync, auth | No cache | `NetworkOnly`. The app handles failure. | User data goes through the outbox, never through the HTTP cache. |
| Pack manifests | No service worker cache | App code fetches with `cache: 'no-store'`. | Must always show the newest version when online. |
| Pack files (JSON) | IndexedDB (Dexie), written by app code | App downloads, verifies SHA-256, stores per section 2.1. | Atomic upgrade and queries need IndexedDB. A copy in Cache Storage would double the storage. |
| Audio | Cache Storage, one cache per pack version (for example `audio-te-core-v2`) | App code fills it during pack install. Service worker answers with `CacheFirst` and the Workbox `RangeRequestsPlugin`. Delete the old cache after the pointer flips. | Audio is large and binary. `<audio>` sends Range requests, Safari especially **[unverified for current Safari]**. **Do not use** the Workbox `ExpirationPlugin` here: it would evict audio that the learner needs offline. |
| Landing site (Astro) | None | Normal HTTP cache. | Not part of the PWA scope. |

Rough sizes (estimates, not measured): 1 000 lexemes at about 1 KiB JSON = about 1 MiB. One audio clip of 1.5 s at 24 kbps Opus = about 4.5 KiB; 3 000 clips = about 14 MiB. Packs and audio fit well inside the quotas above. The risk is eviction, not quota.

**Flag for the TTS spike (iq3.7):** check that iOS Safari plays the chosen audio codec and container offline from Cache Storage. Opus support in Safari depends on version and container **[unverified]**. Keep an AAC fallback in the plan until this is tested.

## 8. Findings and risks

1. **HTTPS is required for offline.** Service workers and `crypto.subtle` (the SHA-256 check) work only in a secure context: HTTPS, or `localhost` ([MDN, Secure contexts][mdn-secure]; [MDN, SubtleCrypto][mdn-subtle]). The plan says "HTTP first, TLS switch documented" for the NAS. Over plain HTTP on a LAN address or DuckDNS name, the PWA has **no offline mode and no install**. Recommendation: deploy with TLS from the first build that users touch. This is a human decision for the hosting ADR (bead OtherTongue-sup, label `human`).
2. **SHA-256 in the manifest finds corruption and truncation only.** It does not protect against a changed server, because the manifest comes from the same server. The plan says packs are "signed". Add an Ed25519 signature on the manifest, with the public key in the app shell. WebCrypto Ed25519 support on all target browsers is **[unverified]**; a small JS library (for example `@noble/ed25519`) is the fallback.
3. **Memory on low-end phones.** The prototype parses the whole pack with one `JSON.parse`. Keep each pack file below 2 MiB. Split large languages into several packs (for example per unit). Measure peak memory on a low-end Android phone in the real app.
4. **Log growth.** Estimate: 50 events a day at about 250 B is about 4.5 MiB a year **[estimate]**. A full rebuild of 400 events took about 0.5 ms in Node on a desktop. A low-end phone is maybe 10 times slower **[unverified]**. Full rebuild at start is fine for years. If it becomes slow, keep a snapshot of the derived state with the last event key, and fold only newer events.
5. **Background Sync API** is Chromium-only **[unverified for 2026]**. Do not depend on it. Use the triggers in section 5.
6. **Account deletion and privacy.** Append-only describes the sync model. It does not stop deletion. Account deletion removes all `user_events` rows (`ON DELETE CASCADE`). Sign-out on a shared device must clear IndexedDB after the outbox is empty, or after the user confirms the loss of unsynced events.
7. **Pack and app compatibility.** A new pack can need a newer app. Add `minAppVersion` and `schemaVersion` to the manifest. The app refuses a pack it cannot read and keeps the old one.

## 9. Draft outline for the offline ADR (ADR-000X: Offline content packs and event sync)

1. **Context:** offline first; low-end phones; iOS eviction rules; HTTPS requirement.
2. **Decision, content packs:** manifest fields (`packId`, `version`, `byteLength`, `sha256`, `itemCount`, `schemaVersion`, `minAppVersion`, signature); stable item IDs; staging + pointer flip; recovery and GC at start; size limit per pack file; audio in Cache Storage per pack version.
3. **Decision, event log:** event schema (section 4); UUIDv7; immutable events; outbox in the same transaction; payload versioning; forward-compatible fold.
4. **Decision, sync protocol:** endpoints, batch and size limits, per-user `serverSeq` cursor with row lock, idempotency and `id_conflict`, retry and backoff, triggers, Web Locks.
5. **Decision, derived state:** pure fold, total order `(occurredAt, id)`, clock-skew rule, snapshot policy.
6. **Decision, storage durability:** install prompt on iOS; when to call `persist()`; eviction detection and message; quota error handling; private browsing warning.
7. **Decision, service worker:** caching table (section 7); update flow for the app shell.
8. **Sync state UX:** states and wording (with ux-designer).
9. **Security and privacy:** server checks `userId` against the session; per-user ID keys; size limits and rate limits; account deletion; sign-out wipe.
10. **Options considered:** CRDT library (Yjs, Automerge) — rejected, no shared editing; server-authoritative REST without a local log — rejected, no offline; whole-database replication (RxDB, PouchDB/CouchDB) — rejected, extra server and bundle size; Background Sync — not available on iOS.
11. **Test plan:** port the spike tests to Vitest in `apps/web`; Playwright offline tests (airplane mode, reload, sync after reconnect); real-device test of eviction detection on iOS.
12. **Revisit when:** shared or collaborative editing is needed; logs exceed the rebuild budget; WebKit changes its storage policy.

[mdn-quota]: https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
[webkit-17]: https://webkit.org/blog/14403/updates-to-storage-policy/
[webkit-itp]: https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/
[webdev-persist]: https://web.dev/articles/persistent-storage
[wk-237350]: https://bugs.webkit.org/show_bug.cgi?id=237350
[mdn-secure]: https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts
[mdn-subtle]: https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto
