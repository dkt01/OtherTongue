# ADR-0015: API versioning with a path prefix

- **Status:** Proposed
- **Date:** 2026-12-09
- **Deciders:** Project owner (human approver); architect-backend
- **Bead:** OtherTongue-uei.15
- **Decision record:** in the `--design` field of the bead. Accepted by `pm` (2026-12-09), after the skeptic answer and the human's scope answer ("Keep both").
- **Spec:** none. This ADR is short.
- **Relation to other ADRs:** This ADR changes the paths in [ADR-0004](0004-authentication-and-sessions.md) section 10 to `/api/v1/auth/*`. It gives the "App too old" mechanism that [ADR-0002](0002-offline-storage-and-sync.md) ("Sync protocol") leaves to a later ADR.

## Context

The API has two routes now: `GET /api/health` and `GET /api/openapi.json`. Before this ADR, ADR-0004 section 10 drafted the auth paths as `/api/auth/*`, and ADR-0002 drafted the sync paths as `/api/v1/sync/events`. The two drafts did not agree.

These are the forces:

1. An installed PWA can run an old build for weeks, because a new service worker waits for "Reload" ([ADR-0002](0002-offline-storage-and-sync.md)).
2. The app keeps user data offline in an outbox (ADR-0002). An old build must not lose that data when the server changes.
3. The TypeScript client `@othertongue/api-client` is generated from the OpenAPI document that utoipa makes ([docs/building.md](../building.md)). Each app build bundles its own copy of the client.
4. The server runs on one host (ADR-0005). Each old version that the server keeps is old code and old SQL to maintain.
5. A `410 account_deleted` response deletes the local data of a user (ADR-0002). No other response may look like it.

The human decided on 2026-12-09 (chat) to use a version prefix, because installed PWAs update late.

## Decision

Every app route of the API is under the path prefix `/api/v1`. A breaking change goes into a new prefix (`/api/v2`). The path is the only version signal: there is no version negotiation. The app sends its build number in the `OT-App-Build` header. The server refuses a build that is too old, and every path of a retired prefix, with HTTP 400 and the error code `update_required`.

### 1. Routes

1. All app routes are under `/api/v1/`. This includes auth (`/api/v1/auth/*`, ADR-0004 section 10), sync (`/api/v1/sync/events`, ADR-0002) and every later area.
2. Two operations routes stay unversioned and are exempt from section 4:
   - `GET /api/health`. The app must not call it.
   - `GET /api/openapi.json`. It serves the document of the current prefix only.
3. Do not add another unversioned route under `/api/` without an amendment to this ADR.
4. Caddy and the service worker need no change. Both match `/api/` (`infra/caddy/Caddyfile`; [ADR-0002](0002-offline-storage-and-sync.md) "Service worker caching").

### 2. Breaking changes

A change is breaking if a client built for the current prefix can fail or misread data after the change.

| Breaking (needs a new prefix) | Not breaking (stays in the prefix) |
|---|---|
| Remove or rename a path, a method, a field or an enum value | Add a path |
| Change a type, a unit or a meaning | Add an optional request field |
| Make an optional request field required, or add a required request field | Add a response field. Clients must ignore unknown response fields. |
| Reject input that was valid | Add an error code on a new path |
| Change the status or the error code for an existing case | |
| Add an error code or a `4xx` status to an existing path | |
| Add an enum value to a response | |

Rules:

1. A new `5xx` status on an existing path is not breaking. Clients treat every `5xx` as a temporary server error.
2. A response enum that can grow gets all its planned values in the first `/api/v1` release of its path. Examples: `roles` (`student`, `teacher`, `admin` and `reviewer`, ADR-0004 section 7 and [ADR-0016](0016-native-speaker-review-portal.md)) and the sync `rejected[].reason` (ADR-0002, "Sync protocol", row "Rejected events"). A value that is not planned then needs a new prefix.
3. Sync event payloads keep their own `(type, v)` versions (ADR-0002, "User event log"). A new event type or payload version is not an API version change.
4. Do not make a breaking change inside a prefix. Avoid a breaking change where you can. Add a path or a field instead.
5. **CI check.** CI generates the OpenAPI document of the PR and of `main`. It compares them with [oasdiff](https://github.com/oasdiff/oasdiff) (`oasdiff breaking --fail-on <level> main.json pr.json`). CI fails on a breaking change inside the same prefix. A new prefix is not checked against the old one.
6. **Tool.** oasdiff is a command-line tool in Go, licence [Apache-2.0](https://github.com/oasdiff/oasdiff/blob/main/LICENSE) (checked 2026-12-09). CI only runs it. It is not shipped, and the project already allows Apache-2.0 for its own dependencies (`deny.toml`). It reads OpenAPI 3.1, which utoipa makes. It has three levels: `ERR` (breaking), `WARN` (cannot be confirmed from the document) and `INFO` ([BREAKING-CHANGES.md](https://github.com/oasdiff/oasdiff/blob/main/docs/BREAKING-CHANGES.md)). It reads every 3.1 schema as JSON Schema 2020-12. That is the default dialect of OpenAPI 3.1, and utoipa does not set another one. CI pins the release and checks its SHA-256. Go is not needed in CI.
7. The CI bead tests each row of the "Breaking" column with a fixture pair. It picks `--fail-on ERR` or `--fail-on WARN` so that each row fails. If the tool cannot see a row (for example "change a meaning"), the row stays a review check for architect-backend.
8. A deliberate breaking change inside a prefix is not allowed. The only exception is a security fix that the human approves on the PR. The PR records the approval.

### 3. Grace period

1. Only a breaking change makes a new prefix.
2. At most two prefixes are live: the current one and the one before it.
3. The old prefix stays live for at least 90 days after the first app build that uses the new prefix ships.
4. Then the old prefix is retired. Every path under it answers `update_required` (section 4). One catch-all handler does this. Build it only when `/api/v2` exists.
5. The bead that makes `/api/v2` writes the retire procedure in the runbook.

### 4. Build number and "update needed"

1. **Header.** The app sends `OT-App-Build: <build>` on every request to an app route (section 1, rule 1). The name has no `X-` prefix (RFC 6648). HTTP header names are not case-sensitive.
2. **Format.** `<build>` is a positive decimal integer: 1 to 15 ASCII digits, no leading zero, no sign. It fits a JavaScript safe integer and a Rust `u64`. Exactly one `OT-App-Build` field is allowed.
3. **Source.** The build number is the number of commits in the history of the built commit (`git rev-list --count HEAD`). `main` is never rewritten, so the number only grows on `main`. Only releases of commits on `main` are deployed (draft ADR-0014, [PR #137](https://github.com/dkt01/OtherTongue/pull/137)). Each release records its build number in its release notes, so the operator can read it. The web build fails if the clone is shallow or git is missing. It never falls back to a default number.
4. **Minimum.** The server reads one optional setting, `OT_MIN_APP_BUILD`, in the same format. If it is not set, the server accepts every valid build number. If it is set but not valid, the server does not start, and the error names the variable (as for the other `OT_*` settings). A higher minimum refuses requests that the server accepted before. This is the intended "update needed" path, not a breaking change in the sense of section 2.
5. **Deploy order.** `OT_MIN_APP_BUILD` is never higher than the build number of the deployed web app. Otherwise every user gets "Update needed" and no new build exists. To raise it: deploy the new web app first, then raise the minimum. To roll back to an older release: lower or unset the minimum first, then deploy the older release. The runbook gives these steps (follow-up 5).
6. **Check.** One middleware layer checks every request whose path starts with a live version prefix (section 3, rule 2). Now this is only `/api/v1/`. It runs before authentication, the `Origin` check and body parsing. It refuses the request if the header is missing, is malformed, occurs more than once, or is lower than `OT_MIN_APP_BUILD`.
7. **Refusal.** HTTP 400, body `{"error": "update_required"}`, `Cache-Control: no-store`. The four refusal cases have the same response. The server logs the case (`missing`, `malformed`, `repeated`, `too_old`) at `info`, with no other request data. It logs the received build number only when the value is valid. For a malformed value it logs only the length in bytes.
8. **Exempt.** `GET /api/health` and `GET /api/openapi.json` (section 1, rule 2) do not check the header. A path outside `/api/` does not reach the API.
9. **Not a security control.** A client can send any number. The check protects honest old builds from a server change. It does not stop an attacker. Authentication and input checks stay as they are.
10. **Status.** The status is 400, not 410, so that no client confuses it with `410 account_deleted` (ADR-0002), the only response that deletes local data. A client acts on the error code, not on the status alone.

### 5. App behaviour on `update_required`

1. The app stops sync. It keeps the outbox and all local data. It does not sign the user out.
2. The app shows "Update needed". The message offers to load the new build (the service worker update). This is not the "Update ready" notice, which shows when a new build waits.
3. The app does not retry the request until a new build runs.
4. The app treats `update_required` the same on every path, also on auth paths.

### 6. Generated TypeScript client

1. `@othertongue/api-client` is generated from the document of the current prefix only.
2. The full path, with `/api/v1`, comes from the `#[utoipa::path]` annotations. The client has no separate base-path setting.
3. One app build calls one prefix. An old installed build keeps its own bundled client. There is never a client for two prefixes.
4. The app sets `OT-App-Build` once, in the client configuration. The OpenAPI document does not list the header as a parameter of each operation, because then each call would need it. The document's `info.description` names the header and links to this ADR.
5. Each `/api/v1` operation lists the `400 update_required` response in its `#[utoipa::path]` annotation.

## Options considered

### Version signal

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Path prefix `/api/v1` (chosen)** | Visible in access logs, Caddy rules and the OpenAPI document. A retired prefix is one catch-all route. The generated client needs no version logic. | The prefix is in every path. A breaking change in one endpoint moves all endpoints to `/api/v2`. |
| B. No prefix, never break | No prefix in paths. No old handlers. | An installed old build breaks with no warning when a change is needed. The human chose a prefix. |
| C. Version in a header (`Accept: application/vnd...`) | Paths stay short. | Not visible in access logs or Caddy rules. The generated client must set it. A missing header needs a default version, which hides errors. |
| D. Date versions per request (Stripe style) | Fine-grained changes. | Needs a translation layer for each change. Too much code for one host and one small team. |
| E. Version per endpoint (`/api/auth/v1`) | Only the changed area moves. | One app build mixes versions. The breaking-change check and the retire rule become per area. |
| F. Keep every old version forever | No old build is ever refused. | Old handlers and old SQL stay forever. More code to secure. |

### Build number source

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Commit count of the built commit (chosen)** | Grows on every merge to `main`. Same number for the same commit. No human step. | Needs a full clone in CI. Branch builds can have numbers that `main` also uses later, but they are never deployed. |
| B. `version` in `apps/web/package.json` (semver) | The pack check (`minAppVersion`, ADR-0002) uses it already. | Nobody bumps it on each build. A build that must be refused can have the same version as the fixed build. |
| C. Build time (UTC) | Needs no git. | Two builds of one commit get different numbers. Depends on the build machine's clock. |

### Missing or malformed header

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Same `update_required` response (chosen)** | One client path. A build with a broken header gets the right fix: a new build. | A developer with a bad tool sees "update required", not the exact cause. The server log gives the cause. |
| B. Separate `400 invalid_app_build` | The exact cause is in the response. | A second code that each client must handle. The fix is the same. |
| C. Accept a missing header | `curl` and scripts need no header. | Builds without the header can never be refused. No such build exists yet, so nothing needs this. |

## Consequences

- **Good:** An old installed build gets a clear "Update needed" and keeps its data. The auth and sync drafts now agree. CI finds the breaking changes that oasdiff can see in the OpenAPI document before review.
- **Bad:** Every app request has one more header. Test clients and scripts must send it. CI needs a full clone for the web build and one more tool (oasdiff). A breaking change moves every endpoint to the new prefix.
- **Amendments:** ADR-0004 section 10 paths change to `/api/v1/auth/*` (amendment note there). ADR-0002 "App too old" points to this ADR.
- **Follow-up (beads to create):**
  1. API: the `OT-App-Build` layer, `OT_MIN_APP_BUILD`, the `update_required` error, the OpenAPI notes (section 6, rules 4 and 5), tests for the four refusal cases and the two exempt routes, and docs in `docs/building.md`. It must merge before or with the first `/api/v1` route (beads OtherTongue-uei.34, OtherTongue-uei.46).
  2. Web build and app: the build number in the web build (section 4, rule 3), the header in the client configuration, the CI full clone, also in the release build, and the docs in `docs/building.md`.
  3. CI: the oasdiff breaking-change check (section 2, rules 5 to 7), and the docs in `docs/building.md`. The bead decides how CI gets the OpenAPI document of `main`. Options: a command that prints the document with no database (utoipa builds it from the code), run for both commits; or start the API of each commit against the PostgreSQL service of CI.
  4. App: handling of `update_required` (section 5). It must merge before the first sync or auth client ships.
  5. Runbook (`docs/deploy.md`): the deploy order for `OT_MIN_APP_BUILD` (section 4, rule 5), and where to read the build number of a release. It must merge before the first deploy that sets `OT_MIN_APP_BUILD`.

## Revisit when

- A breaking change is needed and 90 days of two live prefixes is too long or too short.
- oasdiff changes its licence, or stops reading the documents that utoipa makes.
- A second client (for example a native app) has its own build numbers.
- The app stops being a PWA that updates late.
