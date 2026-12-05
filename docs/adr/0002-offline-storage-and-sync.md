# ADR-0002: Offline storage, content packs and event sync

- **Status:** Proposed
- **Date:** 2026-12-05
- **Deciders:** Project owner (human approver); architect-frontend, architect-backend
- **Bead:** OtherTongue-iq3.23

## Context

Other Tongue must work with no network. Learners use low-end phones. Many learners use iPhones. See [docs/plan.md](../plan.md) section 1.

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

Use Dexie on IndexedDB for all local data. Store read-only content packs with an atomic version switch. Store user data as an append-only event log with an outbox, and sync it with push-then-pull when the device is online. Ask learners to install the PWA so that the browser keeps their data.

### Sources of each decision

Each row below is a decision. The "Source" column links to where it was decided. "Spike 0004" means the spike proposed it and this ADR adopts it. The human approves it when the human accepts this ADR.

| # | Decision | Source |
|---|---|---|
| D1 | Dexie on IndexedDB for content packs, events, outbox, settings and sync state | [ADR-0001](0001-technology-stack.md) |
| D2 | Content packs are versioned and read-only | [ADR-0001](0001-technology-stack.md), [plan](../plan.md) section 1 |
| D3 | Content pack manifests are signed | [plan](../plan.md) section 1; mechanism in [spike 0004](../spikes/0004-offline-sync.md) section 8, item 2 |
| D4 | User data is an append-only event log with client-generated IDs; the server ignores duplicates | [ADR-0001](0001-technology-stack.md) |
| D5 | No CRDT library | [plan](../plan.md) section 1; [spike 0004](../spikes/0004-offline-sync.md) section 9, item 10 |
| D6 | TLS from the first build that users touch. Start with a local certificate authority (self-signed). | Human, bead [OtherTongue-sup](#links) (comment of 2026-12-05) |
| D7 | Prompt learners to install the PWA so that their data persists | Human, bead OtherTongue-sup and bead OtherTongue-6l7.1 |
| D8 | Pack install, event schema, sync protocol, conflict rules, storage handling and service worker caching (sections below) | [Spike 0004](../spikes/0004-offline-sync.md) sections 2 to 8 |

### Local database

The Dexie database has these tables (from the spike prototype):

| Table | Contents |
|---|---|
| `packs` | One row for each installed pack version, with its state: `staging`, `ready` or `retired` |
| `packItems` | Content items, keyed by pack version and stable item ID |
| `activePacks` | The pointer from each pack ID to its active version |
| `events` | The local copy of the user event log |
| `outbox` | IDs of events that the server has not acknowledged |
| `kv` | Device ID, sync cursor, last sync time, `persist()` result, app settings |

### Content packs

1. **Manifest.** Each pack has a small JSON manifest with these fields: `packId`, `version`, `byteLength`, `sha256`, `itemCount`, `schemaVersion`, `minAppVersion` and a signature.
2. **Fetch.** The app fetches the manifest with `cache: 'no-store'`. Then it fetches the pack file.
3. **Verify before write.** The app checks the size, the SHA-256 and the signature. If one check fails, the app writes nothing and keeps the old version.
4. **Compatibility.** If the app version is lower than `minAppVersion`, or the app cannot read `schemaVersion`, the app refuses the pack and keeps the old version.
5. **Stage.** The app writes items in chunks of 500 rows with state `staging`.
6. **Switch.** In one transaction, the app counts the staged items, marks the new version `ready`, marks the old version `retired`, and moves the `activePacks` pointer. IndexedDB transactions are atomic, so the switch is all or nothing.
7. **Read.** Screens read content only through the pointer, in one read transaction. A screen sees the old version or the new version, never a mix.
8. **Recover.** At app start, the app deletes `staging` rows from an interrupted install. It deletes `retired` versions when no screen reads them.
9. **Versions.** If the version is the same as the active version, the app does nothing. If the version is older, the app refuses it.
10. **Stable item IDs.** An item ID must not change between pack versions. Events refer to content by item ID.
11. **Size.** Keep each pack file below 2 MiB. Split a large language into more than one pack (for example, one pack for each unit).
12. **Telugu text.** Pack text is stored and returned byte-exact. The spike tested conjuncts and virama sequences.

### Signature

The plan says packs are signed. The SHA-256 in the manifest finds only corruption and truncation, because the manifest comes from the same server as the pack. So the manifest also has an Ed25519 signature. The public key is in the app shell. The spike did not verify WebCrypto Ed25519 support on all target browsers. If a target browser does not have it, use a small audited JavaScript library (for example `@noble/ed25519`). See open question Q2 for key management.

### User event log

Each event has this shape:

```ts
interface UserEvent {
  id: string;          // UUIDv7, made on the client; the idempotency key
  userId: string;      // must equal the session user; the server checks
  deviceId: string;    // random UUID for each install, stored in IndexedDB; never from hardware
  type: string;        // 'lesson.started' | 'lesson.completed' | 'lesson.reset' | 'srs.reviewed' | ...
  v: number;           // payload schema version for this type
  occurredAt: string;  // client clock, ISO 8601 UTC; can be wrong
  payload: object;     // refers to content by stable item ID, not by pack version
  serverSeq?: number;  // set by the server; for each user; strictly increasing
}
```

Rules:

1. Events are immutable. To undo, append a new event (for example `lesson.reset`).
2. Use UUIDv7 for event IDs. Do not use `crypto.randomUUID()`. UUIDv7 sorts by time, and the spike generator needs only `crypto.getRandomValues`.
3. `appendEvent` writes the event row and the outbox row in one transaction. An event is never stored without an outbox row.
4. If a payload needs the content version, add `packVersion` to the payload.
5. An old client skips event types and payload versions that it does not know. It must not crash.

### Sync protocol

| Item | Decision |
|---|---|
| Push | `POST /api/v1/sync/events` with `{ events: UserEvent[] }`. The response is `{ accepted: id[], duplicates: id[], rejected: {id, reason}[] }`. HTTP 200 for a processed batch, also if some events are rejected. |
| Pull | `GET /api/v1/sync/events?after=<cursor>&limit=<n>`. The response is `{ events, cursor, hasMore }`. |
| Limits | Push: 100 events or fewer in a batch. Pull: 500 events or fewer in a page. Event: 4 KiB or less. |
| Order | Push first, then pull. The client gets its own events back with `serverSeq`. Put-by-ID merges them. |
| Outbox | The client deletes an outbox row only after the server returns `accepted` or `duplicate` for that ID. |
| Cursor | The per-user `serverSeq` high-water mark. The client stores it in the same transaction as the pulled events. It only moves forward. |
| Server sequence | Each user has a counter column (`users.event_seq`). The push transaction increments it with `UPDATE ... RETURNING`. The row lock serializes pushes for one user. **Do not use a global `bigserial` as the cursor**: a pull can skip an event from a transaction that commits later. |
| Atomicity | The server applies one push in one database transaction. |
| Idempotency | Same user, same ID, same content: `duplicate` (acknowledged). Same ID with other content: `id_conflict` (rejected). IDs are unique for each user, not globally. |
| Rejected events | They leave the outbox. They stay in the local log. The UI shows the count. |
| Retry | On a network error or HTTP 5xx: keep the outbox and back off (2 s, 4 s and up to 5 min, with jitter). On HTTP 401: stop, keep the outbox, and ask the user to sign in. |
| Triggers | App start; the `online` event; 5 s after a new event (debounced); every 5 min while the page is visible. |
| One sync at a time | Wrap `sync` in `navigator.locks.request('sync', ...)`. The protocol is correct without the lock. The lock only saves work. |
| Background Sync API | Do not depend on it. It is not on iOS. |

The PostgreSQL table in spike 0004 section 4 is a proposal. The backend ADR or the sync bead confirms it.

### Derived state and conflict rules

Events do not conflict, because events are only added and each ID is unique. The app solves meaning-level conflicts in a pure fold:

1. `rebuildProgress(events)` removes duplicate IDs, sorts by `(occurredAt, id)`, and folds. It never uses arrival order or `serverSeq`. Every device gets the same result from the same set of events.

| Data | Rule |
|---|---|
| Lesson completion, best score | Order does not matter: `max(score)` and a count of completions |
| Reset ("redo from scratch") | Order matters: use the total order `(occurredAt, id)` |
| Settings that sync (future) | Last writer wins by `(occurredAt, id)` |
| SRS reviews (future) | Replay reviews in `(occurredAt, id)` order. The scheduler must be a pure function of the review history. |

2. At app start, the app rebuilds derived state from all events. If the rebuild becomes too slow, keep a snapshot of the derived state with the last event key, and fold only newer events. Open question Q4 sets the time budget.
3. Client clock skew can put events in the wrong order. Open question Q1 picks the rule.

### Storage durability and eviction

1. **Install prompt** (human decision, bead OtherTongue-6l7.1). After the first lesson, if the app is not installed, show a gentle prompt that the user can dismiss. Show the install steps for the platform. On iOS, show Share, then Add to Home Screen. Remember a dismissal.
2. **Persistent storage.** Call `navigator.storage.persist()` after the user installs the app. Do not call it on the first page load. Store the result and show it in settings. See open question Q3 for a call after the first lesson.
3. **Sync often.** The outbox is the only data at risk. The app can download content packs again.
4. **Eviction detection.** At start, check that the database has the `deviceId` and the active pack pointers. If they are missing, the browser deleted the origin data. Show: "Your offline data was cleared by the browser. Synced progress is safe." Then download the packs again. Eviction deletes all data of the origin, so the app handles only the "all data gone" case.
5. **Quota.** Show `navigator.storage.estimate()` in settings. Catch `QuotaExceededError` on every pack write. Stop the install, keep the old version, and tell the user.
6. **Private browsing.** If `persist()` fails and the quota is small, warn the user that progress does not stay on this device. The spike did not verify private-browsing behaviour.
7. **Sign-out on a shared device.** Clear IndexedDB after the outbox is empty. If the outbox is not empty, clear it only after the user confirms the loss of unsynced events.
8. **Account deletion.** Append-only describes the sync model. It does not stop deletion. Account deletion removes all `user_events` rows of the user.

### Service worker caching

| Content | Where | Strategy |
|---|---|---|
| App shell (HTML, JS, CSS, primary font, icons) | Workbox precache (vite-plugin-pwa) | Precache with revision hashes. The new service worker waits. The app shows "Update ready" and reloads when the user taps it. |
| API: sync and auth | No cache | `NetworkOnly`. The app handles failure. User data goes only through the outbox. |
| Pack manifests | No service worker cache | App code fetches with `cache: 'no-store'`. |
| Pack files (JSON) | IndexedDB, written by app code | See "Content packs". Do not keep a second copy in Cache Storage. |
| Audio | Cache Storage, one cache for each pack version (for example `audio-te-core-v2`) | App code fills it during pack install. The service worker answers with `CacheFirst` and the Workbox `RangeRequestsPlugin`. Delete the old cache after the pointer moves. **Do not use** the Workbox `ExpirationPlugin` here, because it deletes audio that the learner needs offline. |
| Landing site (Astro) | None | Normal HTTP cache. It is not in the PWA scope. |

The fonts ADR ([ADR-0003](0003-telugu-fonts.md)) gives the font caching rules.

### Sync state in the UI

`syncStatus()` gives `pending`, `rejected`, `cursor` and `lastSuccessAt`. The UI shows one of these states: offline, syncing, all synced (with the time), N waiting, N rejected. The ux-designer writes the wording and the layout (follow-up).

### Tests

1. Port the spike tests to Vitest in `apps/web`. Keep the four mutation checks from the spike: each one must make a test fail.
2. Add Playwright offline tests: no network, reload, and sync after the network comes back.
3. Test on real devices: eviction detection on iOS, a quota error, and a tab closed during a pack install.
4. Measure peak memory during a pack install on a low-end Android phone.

## Options considered

| Option | Advantages | Disadvantages |
|---|---|---|
| **Read-only content packs plus an append-only event log in Dexie (chosen)** | Simple; no conflicts at the event level; idempotent sync; small bundle; spike tests pass | The app must write its own sync code; derived state must be a pure fold |
| CRDT library (Yjs, Automerge) | General merge of shared documents | Other Tongue has no shared editing; larger bundle; harder to review |
| Server-authoritative REST with no local log | Least client code | No offline use |
| Whole-database replication (RxDB, PouchDB with CouchDB) | Ready-made sync | Extra server; larger bundle; second database next to PostgreSQL |
| Background Sync API for retries | Sync after the tab closes | Chromium only; not on iOS |
| Pack files in Cache Storage instead of IndexedDB | One storage API for all files | No atomic version switch; no queries; a second copy doubles storage |

## Consequences

- **Good:**
  - All lessons and progress work with no network.
  - Retries are safe. A lost request or a lost response does not lose or duplicate an event.
  - A failed or interrupted pack install never breaks the active version.
  - Every device computes the same progress from the same events.
  - The same model works for more languages: a new language is more content packs.
- **Bad:**
  - TLS is necessary on every deploy that users touch, also on the NAS (decision D6).
  - A learner who uses Safari in a tab, not installed, can lose unsynced events after 7 days without a visit. The install prompt reduces this risk. It does not remove it.
  - Derived state must stay a pure function of the events. Features that need server-side state need a new ADR.
  - The event log grows (estimate: about 4.5 MiB a year for an active learner).
  - Pack signing needs a private key and a release step to sign manifests.
- **Follow-up:**
  - Bead OtherTongue-6l7.1 (install prompt) implements D7.
  - The hosting ADR records D6 (TLS with a local certificate authority first).
  - Beads to create when this ADR is accepted: port the spike code to `apps/web` with Vitest; sync API in `apps/api` with the per-user counter; pack manifest signing in the content build; sync state UI (ux-designer options first); eviction and quota handling; Playwright offline tests (bead OtherTongue-uei.2 covers the CI job).
  - The TTS ADR must check that iOS Safari plays the chosen audio format offline from Cache Storage. Spike 0001 chose Opus. Spike 0004 says to keep an AAC fallback in the plan until this is tested.

## Open questions for the human

Each question has a recommendation. The spike left these choices open.

| # | Question | Recommendation |
|---|---|---|
| Q1 | Client clock skew. A device with a wrong clock puts its events in the wrong place in the `(occurredAt, id)` order. Options: (a) accept it; (b) the server limits `occurredAt` to `received_at` + 5 min and stores both values; (c) hybrid logical clock. | (b). It is simple, and the fold stays pure. Spike 0004 section 5.2 gives the same recommendation. |
| Q2 | Signing key for content packs. Who holds the Ed25519 private key? Where does CI sign? How do we rotate the key? | Keep the private key as a GitHub Actions secret in a protected environment that only the release job can use. Put a list of public keys (current and next) in the app shell, so that a rotation does not lock out old clients. |
| Q3 | `persist()` timing. Bead OtherTongue-6l7.1 calls it after install. Spike 0004 also says "or after the first lesson". Do we also call it after the first lesson for users who do not install (for example desktop Chrome)? | Yes. Call it after the first lesson and again on the first start as an installed app. Chrome and Safari show no prompt. Firefox can show a permission prompt (not verified); if so, call it only after install on Firefox. |
| Q4 | Rebuild time budget. When do we add snapshots of derived state? | Add snapshots when a full rebuild takes more than 100 ms on the reference low-end phone. Measure in Playwright with CPU throttling. |
| Q5 | Pack file size limit. Is 2 MiB for each pack file correct for the reference low-end phone? | Keep 2 MiB as the limit now. Change it after the memory measurement on a real phone. |

## Revisit when

- The app needs shared or collaborative editing.
- A full rebuild of derived state exceeds the budget in Q4, even with snapshots.
- WebKit or Chromium changes its storage or eviction policy.
- Real-device tests show that iOS deletes the data of an installed PWA.
- The Background Sync API becomes available on iOS Safari.

## Links

- [Spike 0004: Offline content packs and event sync](../spikes/0004-offline-sync.md) and its prototype in [`spikes/offline-sync/`](../../spikes/offline-sync/)
- Bead OtherTongue-iq3.10 (spike 0004)
- Bead OtherTongue-sup (human decision: TLS early, install prompt)
- Bead OtherTongue-6l7.1 (install prompt feature)
- [ADR-0001: Technology stack](0001-technology-stack.md)
- [docs/plan.md](../plan.md) section 1
