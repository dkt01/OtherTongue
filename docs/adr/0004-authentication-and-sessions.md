# ADR-0004: Authentication, sessions and roles

- **Status:** Proposed
- **Date:** 2026-12-05
- **Deciders:** Project owner (human approver); architect-backend
- **Bead:** OtherTongue-iq3.24

## Context

Other Tongue has user accounts. Each account holds learning progress and, later, teacher and admin rights. The plan asks for "secure, multi-user, reset" sign-in ([plan.md section 1](../plan.md#1-architecture-recommended-each-item-gets-an-adr-in-phase-0), row "Auth"). [ADR-0001](0001-technology-stack.md) chose webauthn-rs, argon2id and server-side sessions in cookies, and left the details to this ADR.

These are the forces:

- **Security comes first.** The order of priority is security, correctness, data integrity, simple operation on one NAS, performance, scale.
- **One API process on one NAS.** The design must work with one process now. It must not block more processes later.
- **Low-end phones and offline use.** A learner signs in rarely. The PWA queues events offline and sends them later ([spike 0004](../spikes/0004-offline-sync.md)).
- **Passkeys depend on the domain.** A passkey is bound to its RP ID for ever ([spike 0005 section 5](../spikes/0005-passkeys.md#5-rp-id-and-origin-rules)).
- **HTTPS everywhere users touch.** TLS starts with the first user-facing build ([ADR-0005](0005-hosting-deployment-and-tls.md), human decision in bead OtherTongue-sup). `Secure` cookies therefore work in every deployed environment.
- **Personal data is small.** We store a username, an optional email address and a password hash. We do not want more.

### Decisions already taken

This ADR records these decisions. It does not make them again.

| # | Decision | Source |
|---|---|---|
| D1 | Passkeys with webauthn-rs; password fallback hashed with argon2id; email reset by SMTP, configured by environment variables; unique case-folded usernames; server-side sessions in HttpOnly cookies; rate limits. | [plan.md section 1](../plan.md#1-architecture-recommended-each-item-gets-an-adr-in-phase-0), [ADR-0001](0001-technology-stack.md) |
| D2 | Start passkey work only after the app runs on the production-intent domain `othertongue.net` (owned). Use RP ID `othertongue.net`. Do the passkey device tests there. | Human, bead OtherTongue-bsw (2026-12-05); `bd memories tls` |
| D3 | TLS from the first build that users touch, with a local CA first. | Human, bead OtherTongue-sup (2026-12-05) |
| D4 | Phase 2 has a roles table. Only the `student` role is exposed. | [plan.md Phase 2](../plan.md#phase-2--walking-skeleton-deployed) |
| D5 | Email provider for password reset: decide at gate G2. | [plan.md section 6](../plan.md#6-open-questions-decide-at-the-named-gate) |

**Note:** D2 changes the order in ADR-0001 and plan.md. They say "passkeys first". After D2, password sign-in ships first and passkeys follow on `othertongue.net`. The human confirms this when they accept this ADR.

## Decision

Ship password sign-in with argon2id, verified-email reset and server-side sessions first. Add passkeys (webauthn-rs, RP ID `othertongue.net`) only when the app runs on `othertongue.net`.

The "Source" column in each table gives the origin of each item:

- **Spike** — recommended in [spike 0005](../spikes/0005-passkeys.md) and tested in its prototype where it says so.
- **Plan** or **Human** — a decision from the table above.
- **Proposed** — this ADR proposes it. The human accepts or changes it with this ADR.

### 1. Usernames

| Rule | Source |
|---|---|
| Canonical form: trim, NFKC, Unicode default case folding, NFKC again. `Straße`, `STRASSE` and full-width `ＳＴＲＡＳＳＥ` give the same name. | Spike section 9 (11 unit tests) |
| Length 3 to 32 code points after normalization. | Spike section 9 |
| Each character is "Allowed" in the UTS #39 General Security Profile, or is one of `_ - .`. A separator cannot be first or last. | Spike section 9 |
| One script only (UTS #39). Digits and separators are "Common". | Spike section 9 |
| Store the canonical form and a UTS #39 confusable skeleton in `text` columns. Each column has a unique index. Do not depend on database collation. | Spike section 9 |
| Show the name as the user typed it (trimmed). Use the canonical form only for lookups. | Spike section 9 |
| Crates: `icu_casemap`, `unicode-normalization`, `unicode-security`. | Spike section 9 |

### 2. Passwords

| Item | Value | Source |
|---|---|---|
| Algorithm | argon2id, crate `argon2` (RustCrypto). | Plan, ADR-0001 |
| Parameters | m = 19 456 KiB (19 MiB), t = 2, p = 1. Salt 16 bytes from the OS CSPRNG. Output 32 bytes. | Spike section 9 and [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) |
| Storage | PHC string (`$argon2id$v=19$m=...`). The string holds the parameters, so we can change them later. | Proposed |
| Parameter change | If a stored hash uses old parameters, compute a new hash at the next successful sign-in. | Proposed |
| Benchmark | Measure one hash on the NAS CPU before G2. If one hash takes more than 0.5 s, raise the issue in a bead. Do not lower the parameters below the OWASP minimum. | Spike section 9 |
| CPU and memory limit | Run each hash in `spawn_blocking`. A semaphore allows 2 hashes at the same time on the NAS. | Spike section 9 |
| Unknown user | Verify against a dummy hash, so the response time is similar. | Spike section 9 (prototype does this) |
| Length | Minimum 15 characters while the password is the only factor. Maximum 128 characters. No composition rules. | Proposed, from NIST SP 800-63B rev. 4 (spike marks this **unverified**). Open question Q3. |
| Breached passwords | Reject passwords from a list of known breached passwords. | Spike section 8. Method is open question Q4. |

### 3. Email and password reset

| Item | Value | Source |
|---|---|---|
| Transport | SMTP. Host, port, TLS mode, user name, password and sender address come from environment variables. The final names go in `docs/configuration.md` (bead OtherTongue-uei.7). | Plan |
| Provider | Not decided. Decide at G2. | Plan section 6. Open question Q1. |
| Email at signup | Optional. Open question Q2. | Spike section 8 recommends optional |
| Verification | An address can receive a reset link only after the user verifies it. The verification link uses the same token rules as the reset link. | Proposed |
| Reset token | 256 bits from the OS CSPRNG. Store only SHA-256(token). Single use. Expires after 30 minutes. | Spike section 8 |
| Reset request response | The same response (`202`) for known and unknown usernames or addresses. Send mail from a background task, so the response time does not show if the account exists. | Spike section 8 (same response); Proposed (background task) |
| Reset confirm | One request with the token and the new password. On success: delete all sessions of the user, start one new session, and email a notice. | Spike section 8 and 9 |
| SMTP not configured | The API starts and logs a warning. Reset and verification endpoints return `503 email_unavailable`. | Proposed |
| Crate | `lettre`. | Proposed |

The restricted recovery session from spike section 8 (it can only add a passkey or set a password) comes with the passkey work. Before passkeys, the reset confirm request sets the new password directly, so no restricted session is necessary.

### 4. Sessions

| Item | Value | Source |
|---|---|---|
| Token | 256 bits from the OS CSPRNG, in the cookie. The database stores only SHA-256(token). | Spike section 9 |
| Table | `sessions(id_hash bytea primary key, user_id, created_at, last_seen_at, expires_at, auth_method, user_agent_summary)`. | Spike section 9 |
| Cookie | `__Host-ot_session`; `Secure`; `HttpOnly`; `SameSite=Lax`; `Path=/`; no `Domain`. | Spike section 9 |
| Local development | Over `http://localhost`, the API uses the cookie `ot_session` without `Secure`. The API allows this only when the public origin is `http://localhost:<port>`. In every other case it refuses to start. | Spike section 9 (problem); Proposed (rule) |
| Lifetime | Idle timeout 30 days. Absolute limit 90 days. Update `last_seen_at` at most once each hour. | Spike section 9 |
| Rotation | New token at each sign-in, at each password reset, and at each password change. Delete the old row in the same transaction. | Spike section 9 (sign-in, recovery); Proposed (password change) |
| Step-up | Ask for the current password (or, later, a fresh passkey check) within the last 10 minutes before: set or change the password, change the email, add or remove a passkey, make recovery codes, delete the account. | Spike section 9 |
| Revocation | "Sign out" deletes the current session. "Sign out on all devices" deletes all sessions of the user. Password change and password reset also delete all other sessions. | Spike section 9 |
| Offline PWA | If sync gets `401`, the app keeps its outbox and asks the user to sign in. Then it sends the queue again. Client event IDs make the resend safe. | Spike 0005 section 9; [spike 0004 section 5](../spikes/0004-offline-sync.md) |
| Logs | Log user IDs. Do not log usernames, email addresses, passwords, tokens or credential IDs. | Spike section 9 |

### 5. CSRF defense

All three layers are necessary. The spike prototype does all three (spike section 9).

1. The session cookie is `SameSite=Lax`.
2. State-changing requests accept only `Content-Type: application/json`. Other content types get `415`. A cross-site JSON request needs a CORS preflight. The API sends no CORS headers, so the browser stops it.
3. The API checks the `Origin` header on each request that is not `GET` or `HEAD`. If the header is missing or is not the configured public origin, the API returns `403 bad_origin`.

`GET` and `HEAD` handlers must not change state.

### 6. Rate limits

| Item | Value | Source |
|---|---|---|
| Endpoints | Sign-in, signup, reset request, email verification request, recovery-code use (later), passkey sign-in start (later). | Spike section 9; Proposed (signup, verification) |
| Keys | Per client IP and per target account. | Spike section 9 |
| Starting values | Per IP: 10 requests each minute on each endpoint. Per account: 5 failed sign-ins in 15 minutes, then a delay that doubles up to 15 minutes. Reset request: 3 for each account each hour. Tune these values after G2. | Proposed |
| Lockout | No permanent lockout. A permanent lockout lets an attacker block a user. | Proposed |
| Storage | In memory in the API process (for example `governor`). The state resets when the API restarts. | Proposed. Revisit with more than one API process. |
| Client IP | Read it from `X-Forwarded-For` only when the request comes from Caddy. See [ADR-0005](0005-hosting-deployment-and-tls.md). | Proposed |
| Response | `429 rate_limited` with a `Retry-After` header. | Proposed |

### 7. Roles

| Item | Value | Source |
|---|---|---|
| Model | Table `roles` (`student`, `teacher`, `admin`). Table `user_roles(user_id, role)`. | Plan Phase 2 (roles table); Proposed (shape) |
| Phase 2 | Signup gives `student`. No endpoint grants or removes a role. | Plan Phase 2 |
| Checks | Each protected handler takes an auth extractor (for example `CurrentUser`, `RequireRole<Admin>`). A test lists the public routes. A route that is not on that list and has no extractor fails the test. Deny by default. | Proposed |
| Freshness | Read roles from the database on each request. Do not copy roles into the session. A role change then has effect at once. | Proposed |
| First admin | A command-line subcommand of the API binary, run inside the container. Not an HTTP endpoint. Needed in Phase 5. | Proposed |

### 8. Passkeys (after the app runs on `othertongue.net`)

| Item | Value | Source |
|---|---|---|
| When | Start the work only after the app runs on its `othertongue.net` host with a public certificate. Device tests: bead OtherTongue-uei.6. | Human D2 |
| RP ID | `othertongue.net`. The RP origin is the app host, for example `https://app.othertongue.net` (the host name is open in ADR-0005). | Human D2; spike section 5 |
| Other hosts | The API does not offer passkeys on `localhost` for users, on a LAN host with the local CA, or on a DuckDNS host. Passkeys stay off until the RP ID setting is present. | Human D2 |
| Crate | `webauthn-rs` 0.6.x, features `conditional-ui` and `danger-allow-state-serialisation`. Licence MPL-2.0; we do not patch it. | Spike sections 3 and 4 |
| Origins | Keep `allow_subdomains` off. | Spike section 5.1 |
| Attestation | `none`. | Spike section 6 |
| User verification | `required`. Do not ask for a second factor after a passkey sign-in. Do not enable `danger-user-presence-only-security-keys`. | Spike section 7 |
| Ceremony state | PostgreSQL table with `expires_at`. Take the row with `DELETE ... RETURNING`, so each row is single-use. | Spike section 4.4 |
| Credential storage | `Passkey` as JSONB, plus the credential ID in its own unique column. After each sign-in, call `Passkey::update_credential()` and store the result. | Spike section 4.1, 4.4 |
| Sign-in UI | Username field with `autocomplete="username webauthn"`, plus a "Sign in with a passkey" button. | Spike section 4.3, option A |
| Discoverable credentials | Not decided. Decide after the device tests in OtherTongue-uei.6. | Spike section 4.3. Open question Q6. |
| Recovery | Restricted recovery session from an email link or a recovery code. It can only add a passkey or set a password. After recovery, delete all other sessions and send a notice. | Spike section 8 |
| Recovery codes | Not decided. | Spike section 8. Open question Q2. |

### 9. Data shape

Auth tables hold no language content, so they have no `language_id`. Signup is idempotent through the unique canonical username: a repeated signup gets `409 username_taken`. Each migration has a reversible down step.

| Table | Main columns |
|---|---|
| `users` | `id uuid`, `username_display`, `username_canonical` (unique), `username_skeleton` (unique), `email` (nullable), `email_verified_at`, `password_hash` (nullable, so a passkey-only account is possible later), `created_at` |
| `sessions` | See section 4 |
| `email_tokens` | `token_hash` (primary key), `user_id`, `purpose` (`verify` or `reset`), `expires_at`, `used_at` |
| `roles`, `user_roles` | See section 7 |
| `webauthn_credentials`, `webauthn_ceremonies` | Later, with passkeys (section 8) |

### 10. API contract (first draft)

These paths let `builder-web` and `builder-rust` work in parallel. The OpenAPI file from utoipa becomes the source of truth when the code exists. The path prefix follows the API versioning decision, which is not part of this ADR. Errors use a JSON body with a stable snake_case code, for example `{"error": "username_taken"}`.

| Method and path | Request | Success | Errors |
|---|---|---|---|
| `POST /api/auth/signup` | `username`, `password`, `email` (optional) | `201`, session cookie | `409 username_taken`, `422 invalid_username`, `422 weak_password`, `429` |
| `POST /api/auth/login` | `username`, `password` | `200`, session cookie | `401 invalid_credentials`, `429` |
| `POST /api/auth/logout` | none | `204` | `401` |
| `POST /api/auth/logout-all` | none | `204` | `401` |
| `GET /api/auth/session` | none | `200` with `user_id`, `username`, `roles` | `401` |
| `POST /api/auth/password` | `current_password`, `new_password` | `204`, new session cookie | `401`, `403 step_up_required`, `422 weak_password`, `429` |
| `POST /api/auth/email` | `email`, `current_password` | `202` (verification mail sent) | `401`, `403 step_up_required`, `503 email_unavailable` |
| `POST /api/auth/email/verify` | `token` | `204` | `400 invalid_token` |
| `POST /api/auth/reset/request` | `username` or `email` | `202` always | `429`, `503 email_unavailable` |
| `POST /api/auth/reset/confirm` | `token`, `new_password` | `204`, new session cookie | `400 invalid_token`, `422 weak_password`, `429` |

Every non-`GET` path above can also return `403 bad_origin` and `415`.

## Options considered

### Sign-in method at first

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Password first, passkeys on `othertongue.net` later (chosen, human D2)** | No passkey migration. Passkeys survive a move from the NAS to a cloud host. One RP ID in the code. | Users have only a password at first, which phishing can steal. The `othertongue.net` host must run before passkeys ship. |
| B. Passkeys first on the DuckDNS host, Related Origin Requests later | Phishing-resistant sign-in from day one. | The DuckDNS host must serve `/.well-known/webauthn` for ever. If we lose the name, a new owner can phish those passkeys. Firefox support is unclear (spike section 5.3). |
| C. Passkeys for testers on the DuckDNS host, deleted at the move | Early device feedback. | Each tester must enrol again. Work that we throw away. |

### Session mechanism

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Opaque token in a cookie, hash in PostgreSQL (chosen, plan and spike)** | Instant revocation. A database leak gives no live sessions. Simple to review. | One database read on each request. |
| B. Signed stateless token (JWT) in a cookie | No database read. | No instant revocation without a deny list, which is a session table again. More ways to get the crypto wrong. |
| C. Token in `localStorage` with an `Authorization` header | No CSRF exposure. | Any XSS can read the token. HttpOnly cookies prevent this. |

### Rate limit storage

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. In memory in the API process (proposed)** | No extra service. Fast. Simple. | Resets on restart. Does not work across more than one API process. |
| B. PostgreSQL counters | Survives restarts. Works with more processes. | A database write on each attempt. An attacker can use it to load the database. |
| C. Redis | Fast and shared. | A fourth service to run and back up on the NAS. |

## Consequences

- **Good:**
  - The first user-facing build has a complete, reviewed sign-in that does not depend on the domain.
  - Passkeys arrive once, on their final RP ID, with no migration.
  - A database leak gives no live sessions and no reset tokens.
  - Role changes and sign-out have effect at once.
- **Bad:**
  - Until passkeys ship, phishing and password reuse are the main risks. Rate limits, the breached-password check and the 15-character minimum reduce them.
  - Each request reads the session and the roles from PostgreSQL. This is a small cost on one NAS.
  - Rate limit state resets when the API restarts.
  - Email reset makes account security equal to email security (spike section 8). Users must know this.
- **Follow-up:**
  - Beads for the implementation: users and sessions, password sign-in, email verification and reset, rate limits, roles. `pm` makes them under epic OtherTongue-uei.
  - Passkey implementation and recovery codes: a bead that depends on the `othertongue.net` deployment and on OtherTongue-uei.6.
  - `security` reviews this ADR (threat model for sessions and recovery). `legal-privacy` reviews email storage and `user_agent_summary` before G2.
  - `docs/configuration.md` (OtherTongue-uei.7) lists the SMTP, origin and session settings.

## Open questions for the human

| # | Question | When | Recommendation |
|---|---|---|---|
| Q1 | Which email provider sends reset and verification mail? | G2 (plan section 6) | A transactional SMTP provider that signs a data processing agreement. `legal-privacy` checks the terms. |
| Q2 | Is an email address required at signup? If it is optional, do we add recovery codes? | Before the signup bead starts | Optional email, as spike section 8 recommends. Add recovery codes with the passkey work. Until then, tell a user without an email that a lost password means a lost account. |
| Q3 | Minimum password length: 15, 12 or 8 characters? | Before the password bead starts | 15 while the password is the only factor (NIST SP 800-63B rev. 4). Confirm the NIST figure first; the spike marks it unverified. |
| Q4 | How do we check breached passwords: a local list, the Have I Been Pwned range API, or no check? | Before the password bead starts | A local list of common breached passwords in the image. The range API sends part of a hash to a third party and needs the network. |
| Q5 | Can usernames contain ZWNJ (used in some Telugu text)? | After merge (native speaker) | Keep the spike rule (reject) until the native speaker answers. |
| Q6 | Do we request discoverable credentials (`residentKey: "preferred"`) through `webauthn-rs-core`? | After OtherTongue-uei.6 | Decide from the Android results of test T11 (spike section 4.3). |
| Q7 | Do you accept the new order (password first, passkeys later) against ADR-0001 and plan.md? G2 asks for passkeys on iOS, Android and desktop, so `othertongue.net` must run before G2. | At acceptance of this ADR | Accept. Update the plan Phase 2 and G2 text in a separate PR. |

## Revisit when

- The API runs as more than one process. Move rate limits to shared storage.
- Passkeys are available to all users. Look again at the password minimum and at making passwords optional.
- Phase 5 adds teachers and admins. Look again at step-up rules and at hardware keys for admins.
- A security review or an incident finds a weakness in this design.
