# ADR-0004: Authentication, sessions and roles

- **Status:** Accepted (2026-12-05). Amended 2026-12-09: section 10 paths (see the note at the end of section 10).
- **Date:** 2026-12-05
- **Deciders:** Project owner (human approver); architect-backend
- **Bead:** OtherTongue-iq3.24
- **Spec:** [specs/auth.md](../specs/auth.md) gives the tables, routes, bodies, status codes, error codes and rate limits of Alpha 1 (bead OtherTongue-uei.34, added 2026-12-10). It replaces the first draft of section 10 for Alpha 1.

## Context

Other Tongue has user accounts. Each account holds learning progress and, later, teacher and admin rights. The plan asks for "secure, multi-user, reset" sign-in ([plan.md section 1](../plan.md#1-architecture-recommended-each-item-gets-an-adr-in-phase-0), row "Auth"). [ADR-0001](0001-technology-stack.md) chose webauthn-rs, argon2id and server-side sessions in cookies, and left the details to this ADR.

These are the forces:

- **Security comes first.** The order of priority is security, correctness, data integrity, simple operation on one NAS, performance, scale.
- **One API process on one NAS.** The design must work with one process now. It must not block more processes later.
- **Low-end phones and offline use.** A learner signs in rarely. The PWA queues events offline and sends them later ([ADR-0002](0002-offline-storage-and-sync.md), [spike 0004](../spikes/0004-offline-sync.md)).
- **Passkeys depend on the domain.** A passkey is bound to its RP ID forever ([spike 0005 section 5](../spikes/0005-passkeys.md#5-rp-id-and-origin-rules)).
- **HTTPS everywhere users touch.** TLS starts with the first user-facing build ([ADR-0005](0005-hosting-deployment-and-tls.md), human decisions in beads OtherTongue-sup and OtherTongue-uei.13). `Secure` cookies therefore work in every deployed environment.
- **One origin from the start.** The app uses its final `othertongue.net` host name from the first user-facing build ([ADR-0005](0005-hosting-deployment-and-tls.md) D2, bead OtherTongue-uei.13). No user changes origin.
- **Personal data is small.** We store a username, a password hash, recovery code hashes and an optional email address. We do not want more.

### Decisions already taken

This ADR records these decisions. It does not make them again.

| # | Decision | Source |
|---|---|---|
| D1 | Passkeys with webauthn-rs; password fallback hashed with argon2id; email reset by SMTP, configured by environment variables; unique case-folded usernames; server-side sessions in HttpOnly cookies; rate limits. | [plan.md section 1](../plan.md#1-architecture-recommended-each-item-gets-an-adr-in-phase-0), [ADR-0001](0001-technology-stack.md) |
| D2 | Start passkey work only after the app runs on the production-intent domain `othertongue.net` (owned). Use RP ID `othertongue.net`. Do the passkey device tests there. | Human, bead OtherTongue-bsw (2026-12-05); `bd memories tls` |
| D3 | TLS from the first build that users touch, with Let's Encrypt certificates on the final `othertongue.net` host name. | Human, beads OtherTongue-sup and OtherTongue-uei.13 (2026-12-05) |
| D4 | Phase 2 has a roles table. Only the `student` role is exposed. | [plan.md Phase 2](../plan.md#phase-2--walking-skeleton-deployed) |
| D5 | Email provider: Zoho ZeptoMail (human, 2026-12-05). Data center: US (human, 2026-12-06; the first plan was EU or India). Setup is written up: [deploy.md, Email DNS](../deploy.md#email-dns). The API placement check is open (bead OtherTongue-3gg). Beads OtherTongue-uei.20, OtherTongue-uei.27 and OtherTongue-4be. | [plan.md section 6](../plan.md#6-open-questions-decide-at-the-named-gate) |
| D6 | Every account has a recovery path from signup: a verified email or saved recovery codes. Recovery ships in the same release as sign-in. | Human, bead OtherTongue-uei.14 (2026-12-05) |
| D7 | Signup is invite-only for now. | Human: bead OtherTongue-uei.24, 2026-12-05 (former open question Q8 of this ADR) |
| D8 | The API deletes an account and its data after 18 months with no sign-in. It sends a warning email 30 days before, 7 days before and on the day of deletion. The privacy policy must say so. This replaces the earlier decision of 2026-12-05 (no automatic deletion for now). | Human, ADR-0002 Q6 (2026-12-05) |

**Note:** the human decided the former open questions Q2 (recovery) and Q8 (invite-only signup). They are now D6 and D7.

**Note:** D2 changes the order in ADR-0001 and plan.md. They say "passkeys first". After D2, password sign-in ships first and passkeys follow on `othertongue.net`. The human confirms this when they accept this ADR.

## Decision

Ship password sign-in with argon2id, account recovery (verified email or recovery codes), invite-only signup and server-side sessions in the same first release. Add passkeys (webauthn-rs, RP ID `othertongue.net`) only when the app runs on `othertongue.net`.

The "Source" column in each table gives the origin of each item:

- **Spike** — recommended in [spike 0005](../spikes/0005-passkeys.md) and tested in its prototype where it says so.
- **Plan**, **Human** or **Decided** — a decision from the table above.
- **Proposed** — this ADR proposes it. The human accepts or changes it with this ADR.
- **Open** — not decided. The open questions at the end give the options.

### 1. Usernames

| Rule | Source |
|---|---|
| Canonical form: trim, NFKC, Unicode default case folding, NFKC again. `Straße`, `STRASSE` and full-width `ＳＴＲＡＳＳＥ` give the same name. | Spike section 9 (11 unit tests) |
| Length 3 to 32 code points after normalization. | Spike section 9 |
| Each character is "Allowed" in the UTS #39 General Security Profile, or is one of `_ - .`. A separator cannot be first or last. | Spike section 9 |
| One script only (UTS #39). Digits and separators are "Common". | Spike section 9 |
| Store the canonical form and a UTS #39 confusable skeleton in `text` columns. Each column has a unique index. Do not depend on database collation. | Spike section 9 |
| A reserved list blocks names such as `admin`, `root`, `support`, `system`, `api`, `othertongue` and `moderator`. The check uses the skeleton, so look-alike names are blocked too. | Proposed |
| Show the name as the user typed it (trimmed). Use the canonical form only for lookups. | Spike section 9 |
| Crates: `icu_casemap`, `unicode-normalization`, `unicode-security`. | Spike section 9 |

### 2. Passwords

| Item | Value | Source |
|---|---|---|
| Algorithm | argon2id, crate `argon2` (RustCrypto). | Plan, ADR-0001 |
| Parameters | m = 19,456 KiB (19 MiB), t = 2, p = 1. Salt 16 bytes from the OS CSPRNG. Output 32 bytes. | Spike section 9 and [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) |
| Storage | PHC string (`$argon2id$v=19$m=...`). The string holds the parameters, so we can change them later. | Proposed |
| Parameter change | If a stored hash uses old parameters, compute a new hash at the next successful sign-in. | Proposed |
| Benchmark | Measure one hash on the NAS CPU before G2. If one hash takes more than 0.5 s, raise the issue in a bead. Do not lower the parameters below the OWASP minimum. | Spike section 9 |
| CPU and memory limit | Run each hash in `spawn_blocking`. A semaphore allows 2 hashes at the same time on the NAS. | Spike section 9 |
| Queue limit | A request waits at most 2 s for the semaphore. Then the API returns `503 busy` with `Retry-After`. The rate limit check runs before the request joins the queue. Reason: with 2 permits and a hash of 0.5 s or less, about 8 waiting requests finish in 2 s. Tune the value after the NAS benchmark. | Proposed |
| Unknown user | Verify against a dummy hash, so the response time is similar. Do the same for an account that has no password. | Spike section 9 (prototype does this); Proposed (no-password case) |
| Normalization | Apply NFKC to the password before hashing. Count the length after NFKC, in code points. | Proposed |
| Length | Minimum 12 characters. Maximum 128 characters. No composition rules. | Human, 2026-12-05 (Q2). NIST SP 800-63B rev. 4 asks for 15 when a password is the only factor (spike marks this **unverified**), so the breached-password check and the rate limits matter more. |
| Breached passwords | Reject passwords from a list of known breached passwords. | Spike section 8. Method: a local list in the image (human, Q3). |

### 3. Email, verification and password reset

| Item | Value | Source |
|---|---|---|
| Transport | SMTP. Host, port, TLS mode, user name, password and sender address come from environment variables. The final names go in `docs/configuration.md` (bead OtherTongue-uei.7). | Plan |
| Provider | Zoho ZeptoMail, US data center (human, 2026-12-06). Bead OtherTongue-uei.20. Setup: [deploy.md, Email DNS](../deploy.md#email-dns). | Human, 2026-12-05 (Q1) |
| Recovery path | Every account has a recovery path from signup: a verified email or saved recovery codes. Recovery ships in the same release as sign-in. Email stays optional, because every account gets recovery codes (below). | Decided: D6; Proposed (codes for every account) |
| Address comparison | Compare addresses in lowercase. A verified address belongs to one account only: a partial unique index on the lowercase address where `email_verified_at` is set. | Proposed |
| Verification | An address can receive a reset link only after the user verifies it. | Proposed |
| Verification token | Each token stores the target address. The verification succeeds only if that address is still the pending address of the account. | Proposed |
| Address change | A new address goes into `pending_email`. The old verified address stays valid for reset until the new one is verified. The change deletes all open verification and reset tokens of the user. When the new address is verified, the API sends a notice to the old address. | Proposed |
| Address already in use | Signup and address change never say "email taken". The API returns the normal response. It stores the address as `pending_email` but sends no verification link, so the address can never be verified for this account. It sends a notice to the owner of the verified address. | Proposed |
| Concurrent address changes | The last change wins. Each change deletes the older tokens, so only the newest pending address can be verified. A link for an older address returns `400 invalid_token`. | Proposed |
| Token rules | 256 bits from the OS CSPRNG. Store only SHA-256(token). Expires after 30 minutes. | Spike section 8 |
| Single use | Take the token with one atomic statement (`DELETE ... RETURNING` with the expiry check). A new token for the same purpose deletes the older ones. | Spike section 8 (single use); Proposed (method) |
| Token in the link | Put the token in the URL fragment (`#token=...`), so it does not go into server or proxy logs. The page that reads it sends `Referrer-Policy: no-referrer`. The page removes the fragment with `history.replaceState`. Then it sends the token in a JSON `POST`. | Proposed |
| Reset request response | The same response (`202`) for known and unknown usernames or addresses. Send mail from a background task, so the response time does not show if the account exists. | Spike section 8 (same response); Proposed (background task) |
| Reset confirm | One request with the token and the new password. On success: delete all sessions of the user, start one new session, and email a notice. This new session does not count as a step-up (section 4). | Spike sections 8 and 9; Proposed (step-up rule) |
| Security notices | Email a security notice after each password change, each reset, each recovery-code use, each new set of recovery codes and each address change (to the old address). | Spike section 8 (after recovery); Proposed (others) |
| Security notice limits | Security notices have their own reserved daily budget (200). Reset mail and verification mail cannot use this budget. Each user gets at most 10 security notices a day for their own account, and the API always sends the first notice of each kind each day. A user can do at most 5 password changes or new recovery-code sets a day. The API logs an alert when one user reaches a cap. Only a correct password, a valid token or a valid recovery code can trigger a security notice. | Proposed |
| Other mail limits | Per destination address: 3 mails each hour. Per user: 5 mails each hour. Reset mail and the "address already in use" notice share one daily budget (100). Verification mail has another (100). | Proposed |
| Budget alerts | At 80% of any budget, the API logs an alert. At 100%, it stops sending reset and verification mail. It keeps sending security notices and logs an alert. | Proposed |
| Caching | Every `/api/v1/auth/*` response sends `Cache-Control: no-store`, because some responses hold recovery codes. The service worker never caches `/api/*` (ADR-0002). | Proposed |
| SMTP not configured | The API starts and logs a warning. Reset and verification endpoints return `503 email_unavailable`. | Proposed |
| Crate | `lettre`. | Proposed |

#### Recovery codes

| Item | Value | Source |
|---|---|---|
| When | Signup makes 10 recovery codes for every account, with or without an email address. The signup response shows them once. The app asks the user to save them and to confirm. | Decided: D6; Proposed (all accounts) |
| Format | 16 base32 characters each (80 bits from the OS CSPRNG). | Spike section 8 (about 60 bits); Proposed (80 bits, because the database stores a fast hash) |
| Storage | Only SHA-256 of each code, in `recovery_codes`. | Spike section 8 |
| Use | `POST /api/v1/auth/recover` with username, code and new password. One atomic statement takes the code (`DELETE ... RETURNING`). On success: delete all sessions and known devices of the user, start one new session with no `reauth_at`, and send a security notice if the account has a verified email. | Spike section 8; Proposed (details) |
| Wrong code | One response (`400 invalid_recovery`) for an unknown user, a wrong code and a used code. Compare hashes in constant time. Run the same lookup for an unknown user. | Proposed |
| New set | `POST /api/v1/auth/recovery-codes` with `current_password` (step-up). The old set stops working. The API sends a security notice. | Spike section 8 |
| Codes left | `GET /api/v1/auth/session` returns the number of unused codes, so the app can warn when few remain. | Proposed |

The restricted recovery session from spike section 8 (it can only add a passkey or set a password) comes with the passkey work. Before passkeys, the reset confirm and recover requests set the new password directly. A restricted session is therefore not necessary.

### 4. Sessions

| Item | Value | Source |
|---|---|---|
| Token | 256 bits from the OS CSPRNG, in the cookie. The database stores only SHA-256(token). | Spike section 9 |
| Table | `sessions(id_hash bytea primary key, user_id, created_at, last_seen_at, expires_at, reauth_at, auth_method, user_agent_summary)`. | Spike section 9; Proposed (`reauth_at`) |
| Cookie | `__Host-ot_session`; `Secure`; `HttpOnly`; `SameSite=Lax`; `Path=/`; no `Domain`. | Spike section 9 |
| Local development | Over `http://localhost`, the API uses the cookie `ot_session` without `Secure`. The API allows this only when the public origin is `http://localhost:<port>`. In every other case it refuses to start. | Spike section 9 (problem); Proposed (rule) |
| Lifetime | Idle timeout 30 days. Absolute limit 90 days. Update `last_seen_at` at most once each hour. | Spike section 9 |
| Lifetime rationale | A learner uses a phone, often offline, and signs in rarely. Short sessions make learners type passwords often, and lost sessions stop sync. The risk is a stolen or shared device. "Sign out on all devices" and the absolute limit reduce it. Teacher and admin sessions get shorter limits before Phase 5. | Spike section 9; Proposed (rationale, Phase 5 rule) |
| Rotation | New token at each sign-in, at each password reset, at each recovery-code use, and at each password change. Delete the old row in the same transaction. | Spike section 9 (sign-in, recovery); Proposed (password change) |
| Step-up | These actions need a password check in the last 10 minutes: set or change the password, change the email, add or remove a passkey, make recovery codes, delete the account. | Spike section 9 |
| Step-up method | Before passkeys, the request itself carries `current_password` (section 10). A correct password sets `reauth_at`. With passkeys, a re-authentication ceremony also sets `reauth_at`. A session from reset confirm starts with no `reauth_at`. | Proposed |
| Revocation | "Sign out" deletes the current session. "Sign out on all devices" deletes all sessions of the user. Password change, password reset and recovery-code use also delete all other sessions. | Spike section 9 |
| Offline PWA | If sync gets `401`, the app keeps its outbox and asks the user to sign in. Then it sends the queue again. The server accepts an event only if its `userId` is the session user. The outbox belongs to one `userId` ([ADR-0002](0002-offline-storage-and-sync.md)). | Spike 0005 section 9; ADR-0002 |
| Logs | Log user IDs. Do not log usernames, email addresses, passwords, tokens or credential IDs. | Spike section 9 |
| Security log | Record security events in a table in Phase 2: sign-in, failed sign-in, password change, address change, reset, recovery-code use, invite use, revocation, role change and rate-limit hits. Bead OtherTongue-uei.17. | Proposed |
| Admin log | Add an append-only log of admin actions before Phase 5. Bead OtherTongue-8ul.1. | Proposed |

### 5. CSRF defense and security headers

All three CSRF layers are necessary. The spike prototype does all three (spike section 9).

1. The session cookie is `SameSite=Lax`.
2. State-changing requests accept only `Content-Type: application/json`. Other content types get `415`. A cross-site JSON request needs a CORS preflight. The API sends no CORS headers, so the browser stops it.
3. The API checks the `Origin` header on each request that is not `GET` or `HEAD`. If the header is missing or is not the configured public origin, the API returns `403 bad_origin`.

`GET` and `HEAD` handlers must not change state.

Proposed: Caddy adds these security headers to every response ([ADR-0005](0005-hosting-deployment-and-tls.md) section 2).

- `Content-Security-Policy` with `script-src 'self'`, `object-src 'none'`, `base-uri 'none'`, `form-action 'self'` and `frame-ancestors 'none'`.
- `X-Content-Type-Options: nosniff`.
- `Referrer-Policy: strict-origin-when-cross-origin` (`no-referrer` on the pages that read tokens).
- `Permissions-Policy` with unused features off.
- `Cross-Origin-Opener-Policy: same-origin`.

### 6. Rate limits and abuse controls

| Item | Value | Source |
|---|---|---|
| Endpoints | Sign-in, signup, reset request, email verification request, password change, address change, recovery-code use, passkey sign-in start (later). | Spike section 9; Proposed (signup, verification, password and address change) |
| Order | Check the rate limit before any password hash. A refused request costs no argon2 work. | Proposed |
| IP key | The client IP from Caddy ([ADR-0005](0005-hosting-deployment-and-tls.md) section 2). For IPv6, use the /64 prefix as the key. | Spike section 9; Proposed (/64) |
| Account key | Use the submitted identifier (canonical username or lowercase address), whether or not the account exists. Then the limit does not show which accounts exist. | Proposed |
| Sign-in delay | Count failed sign-ins for each pair of identifier and IP. After 5 failures in 15 minutes, the API adds a delay of 1 s. Each further failure doubles the delay, up to 15 minutes. A pair key stops an attacker from blocking the user's own device. | Proposed |
| Cap per identifier | 100 failed sign-ins for one identifier in an hour (OWASP ASVS 2.2.1). Above the cap, the API refuses sign-in for that identifier for the rest of the hour. The cap does not apply to a known device of that account. Failures from a known device do not count toward the cap. They still count toward the sign-in delay. | Proposed |
| Known device | At each successful sign-in, the API sets the cookie `__Host-ot_device`: `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`, `Max-Age` 30 days. The value is 256 bits from the OS CSPRNG. The database stores only its SHA-256 and the `user_id`. | Proposed |
| Known device check | The API accepts the cookie only if its `user_id` is the account of the submitted identifier. For an unknown identifier, the API runs the same lookup, so the timing does not show if the account exists. | Proposed |
| Known device removal | Delete the rows of a user on password reset, password change, recovery-code use and "sign out on all devices". Delete a row after 30 days with no sign-in from it. Delete all rows with the account. | Proposed |
| Step-up failures | Count wrong `current_password` values on password change and address change for each `user_id`. After 5 failures in 15 minutes, the same doubling delay applies. | Proposed |
| Per-IP limit | 10 requests each minute on each endpoint. | Proposed |
| Signup limit | 5 accounts created from each IP each day. Refused attempts do not count. Reason: a household can share one IP. Revisit for classroom signups (Phase 5) and before the open beta. | Proposed |
| Global signup limit | 20 accounts created each hour. Above it, signup returns `429` and the API logs an alert. Reason: the closed alpha has about 5 users (plan G3), so 20 each hour is far above normal use and limits account farming. Tune it before the open beta. | Proposed |
| Global sign-in alert | More than 1,000 failed sign-ins in an hour, over all identifiers, logs an alert. | Proposed |
| Reset request | 3 reset requests for each identifier each hour. | Proposed |
| Lockout | No permanent lockout. A permanent lockout lets an attacker block a user. The cap per identifier lasts at most one hour and never blocks a known device. | Proposed |
| Invite-only signup | Signup needs a valid invite code (section 7). | Decided: D7 |
| Storage | In memory in the API process (for example `governor`). The state resets when the API restarts. | Proposed. Revisit with more than one API process. |
| Response | `429 rate_limited` with a `Retry-After` header. | Proposed |
| Tuning | Tune all numbers after G2 from real logs. | Proposed |

### 7. Roles and invites

| Item | Value | Source |
|---|---|---|
| Invite-only | Signup needs an invite code. | Decided: D7 |
| Invite creation | An admin subcommand of the API binary, run inside the container, makes single-use invite codes. Each code expires (default 14 days). No HTTP endpoint makes invites in Phase 2. | Proposed |
| Invite code | 128 bits from the OS CSPRNG, as base32. Store only SHA-256(code) in `invites`. | Proposed |
| Redemption | Signup takes the invite with one atomic statement, in the same transaction that makes the user. If the signup fails, the invite stays unused. Order: rate limit, invite check, then the password hash. | Proposed |
| Wrong invite | `403 invalid_invite` for a wrong, used or expired code. | Proposed |
| Teacher invites | Phase 5 adds invite codes from teachers to students. | Plan Phase 5 |
| Model | Table `roles` (`student`, `teacher`, `admin`). Table `user_roles(user_id, role)`. | Plan Phase 2 (roles table); Proposed (shape) |
| Phase 2 | Signup gives `student`. No endpoint grants or removes a role. | Plan Phase 2 |
| Checks | Each protected handler takes an auth extractor (for example `CurrentUser`, `RequireRole<Admin>`). A test lists the public routes. A route that is not on that list and has no extractor fails the test. Deny by default. | Proposed |
| Freshness | Read roles from the database on each request. Do not copy roles into the session. A role change then has effect at once. | Proposed |
| First admin | A command-line subcommand of the API binary, run inside the container. Not an HTTP endpoint. Needed in Phase 5. | Proposed |

Bead OtherTongue-uei.17 records invite use in the security log.

Amended 2026-12-12 (bead OtherTongue-fx8t.7). The `roles` table has a fourth role, `reviewer`, for the native speaker review portal (bead OtherTongue-fx8t.6, [specs/auth.md](../specs/auth.md) section 4.1). Only the admin command `reviewer grant` gives it. No HTTP route grants or removes it. [ADR-0016](0016-native-speaker-review-portal.md) section 3 gives its rules.

### 8. Passkeys (after the app runs on `othertongue.net`)

| Item | Value | Source |
|---|---|---|
| When | Start the work only after the app runs on its `othertongue.net` host with a public certificate. Device tests: bead OtherTongue-uei.6. | Human D2 |
| RP ID | `othertongue.net`. The RP origin is the app host, for example `https://app.othertongue.net` (the host name is open in ADR-0005). | Human D2; spike section 5 |
| Other hosts | The API does not offer passkeys on `localhost` for users or on a LAN-only test name. Passkeys stay off until the RP ID setting is present. | Human D2 |
| Crate | `webauthn-rs` 0.6.x, features `conditional-ui` and `danger-allow-state-serialisation`. License MPL-2.0; we do not patch it. | Spike sections 3 and 4 |
| Origins | Keep `allow_subdomains` off. | Spike section 5.1 |
| Attestation | `none`. | Spike section 6 |
| User verification | `required`. Do not ask for a second factor after a passkey sign-in. Do not enable `danger-user-presence-only-security-keys`. | Spike section 7 |
| Ceremony state | PostgreSQL table with `expires_at`. Take the row with `DELETE ... RETURNING`, so each row is single-use. | Spike section 4.4 |
| Credential storage | `Passkey` as JSONB, plus the credential ID in its own unique column. After each sign-in, call `Passkey::update_credential()` and store the result. | Spike sections 4.1 and 4.4 |
| Sign-in UI | Username field with `autocomplete="username webauthn"`, plus a "Sign in with a passkey" button. | Spike section 4.3, option A |
| Discoverable credentials | Decide after the device tests in OtherTongue-uei.6 (human agreed, Q5). | Spike section 4.3 |
| Recovery | Restricted recovery session from an email link or a recovery code. It can only add a passkey or set a password. After recovery, delete all other sessions and send a notice. | Spike section 8 |

### 9. Data shape

Auth tables hold no language content, so they have no `language_id`. Each migration has a reversible down step. [specs/auth.md](../specs/auth.md) section 4 gives the exact columns for Alpha 1.

The API deletes an account after 18 months with no sign-in (D8). Before it deletes, it sends the three warning emails of D8. These emails go to the verified email address only. A sign-in is the only activity: a sign-in with a password, a passkey or a recovery code resets the 18 months. A session lasts at most 90 days, so a person who uses the app signs in again within that time. An account with no verified email gets no warning email. The sign-in response for such an account carries a notice flag, and the app shows a notice on every sign-in: the account is deleted after 18 months with no sign-in, and an email address gives a warning first. The API then deletes the account at 18 months, as for every other account (human decision, 2026-12-05, bead OtherTongue-uei.25). The warning emails are not security notices. They use the reset and verification email budget. The privacy policy must state the period.

A repeated signup does not give the same result. If a client sends a signup again after a lost response, it gets `409 username_taken`. The client then offers sign-in with the same username.

| Table | Main columns |
|---|---|
| `users` | `id uuid`, `username_display`, `username_canonical` (unique), `username_skeleton` (unique), `email` (nullable), `email_verified_at`, `pending_email` (nullable), `password_hash` (nullable, so a passkey-only account is possible later), `created_at` |
| `sessions` | See section 4 |
| `known_devices` | `token_hash` (primary key), `user_id`, `last_sign_in_at` (for the cap per identifier, section 6) |
| `recovery_codes` | `code_hash` (primary key), `user_id`, `created_at` (section 3) |
| `invites` | `code_hash` (primary key), `created_at`, `expires_at`, `used_at`, `used_by` (section 7) |
| `email_tokens` | `token_hash` (primary key), `user_id`, `purpose` (`verify` or `reset`), `email` (the target address), `expires_at` |
| `roles`, `user_roles` | See section 7 |
| `security_events` | See bead OtherTongue-uei.17 |
| `webauthn_credentials`, `webauthn_ceremonies` | Later, with passkeys (section 8) |

### 10. API contract (first draft)

[specs/auth.md](../specs/auth.md) replaces this first draft for Alpha 1. Its section 12 lists the differences. These paths let `builder-web` and `builder-rust` work in parallel. The OpenAPI file from utoipa becomes the source of truth when the code exists. The paths use the version prefix `/api/v1` of [ADR-0015](0015-api-versioning.md). Errors use a JSON body with a stable snake_case code, for example `{"error": "username_taken"}`.

| Method and path | Request | Success | Errors |
|---|---|---|---|
| `POST /api/v1/auth/signup` | `invite_code`, `username`, `password`, `email` (optional) | `201`, session cookie, `recovery_codes` (shown once) | `403 invalid_invite`, `409 username_taken`, `422 invalid_username`, `422 weak_password`, `429`, `503 busy` |
| `POST /api/v1/auth/login` | `username`, `password` | `200`, session cookie | `401 invalid_credentials`, `429`, `503 busy` |
| `POST /api/v1/auth/logout` | none | `204` | `401` |
| `POST /api/v1/auth/logout-all` | none | `204` | `401` |
| `GET /api/v1/auth/session` | none | `200` with `user_id`, `username`, `roles`, `recovery_codes_left`, `deletion_notice` (true when the account has no verified email) | `401` |
| `POST /api/v1/auth/password` | `current_password`, `new_password` | `204`, new session cookie | `401`, `403 step_up_failed`, `422 weak_password`, `429`, `503 busy` |
| `POST /api/v1/auth/email` | `email`, `current_password` | `202` | `401`, `403 step_up_failed`, `429`, `503 busy`, `503 email_unavailable` |
| `POST /api/v1/auth/email/verify` | `token` | `204` | `400 invalid_token` |
| `POST /api/v1/auth/reset/request` | `username` or `email` | `202` always | `429`, `503 email_unavailable` |
| `POST /api/v1/auth/reset/confirm` | `token`, `new_password` | `204`, new session cookie | `400 invalid_token`, `422 weak_password`, `429` |
| `POST /api/v1/auth/recover` | `username`, `code`, `new_password` | `204`, new session cookie | `400 invalid_recovery`, `422 weak_password`, `429`, `503 busy` |
| `POST /api/v1/auth/recovery-codes` | `current_password` | `200` with new `recovery_codes` | `401`, `403 step_up_failed`, `429`, `503 busy` |

Every non-`GET` path above can also return `403 bad_origin` and `415`. `POST /api/v1/auth/email` returns `202` also when the address belongs to another account (section 3).

Every path above can also return `400 update_required` (ADR-0015 section 4).

Amended 2026-12-09 (bead OtherTongue-uei.15). The human chose the `/api/v1` prefix in chat on 2026-12-09 (ADR-0015). The amendment changes every `/api/auth/` path in this ADR to `/api/v1/auth/`, replaces the sentence "The version prefix of the paths is not decided: see bead OtherTongue-uei.15." and adds the `400 update_required` line.

## Options considered

### Sign-in method at first

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Password first, passkeys on `othertongue.net` later (chosen, human D2)** | No passkey migration. Passkeys survive a move from the NAS to a cloud host. One RP ID in the code. | Users have only a password at first, which phishing can steal. The `othertongue.net` host must run before passkeys ship. |
| B. Passkeys first on the DuckDNS host (DuckDNS is dropped, ADR-0005 D4), Related Origin Requests later | Phishing-resistant sign-in from day one. | The DuckDNS host must serve `/.well-known/webauthn` forever. If we lose the name, a new owner can phish those passkeys. Firefox support is unclear (spike section 5.3). |
| C. Passkeys for testers on the DuckDNS host, deleted at the move | Early device feedback. | Each tester must enroll again. Work that we throw away. |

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
  - Rate limits and email responses do not show which accounts or addresses exist. Only signup shows that a username is taken.
- **Bad:**
  - Until passkeys ship, phishing and password reuse are the main risks. Rate limits, the breached-password check and the 12-character minimum reduce them.
  - Each request reads the session and the roles from PostgreSQL. This is a small cost on one NAS.
  - Rate limit state resets when the API restarts.
  - Email reset makes account security equal to email security (spike section 8). Users must know this.
  - A user who loses both the recovery codes and the email address loses the account.
  - The global signup limit lets an attacker stop new signups for an hour.
- **Follow-up:**
  - Beads for the implementation: users and sessions, password sign-in, email verification and reset, rate limits, roles, security headers. `pm` makes them under epic OtherTongue-uei.
  - Passkey implementation: a bead that depends on the `othertongue.net` deployment and on OtherTongue-uei.6.
  - OtherTongue-uei.15: API versioning.
  - OtherTongue-uei.17: security event log in Phase 2.
  - OtherTongue-8ul.1: append-only admin action log before Phase 5.
  - `legal-privacy` reviews email storage, `user_agent_summary` and `known_devices` before G2.
  - The privacy policy states that the API deletes inactive accounts after 18 months (D8).
  - OtherTongue-uei.20: email provider (Q1).
  - `docs/configuration.md` (OtherTongue-uei.7) lists the SMTP, origin and session settings.

## Questions and decisions

| # | Question | When | Recommendation | Human decision (2026-12-05) |
|---|---|---|---|---|
| Q1 | Which email provider sends reset, verification and notice mail? Bead OtherTongue-uei.20. | G2 (plan section 6) | The comparison in bead OtherTongue-uei.20 recommends Zoho ZeptoMail, with Amazon SES (EU) second. `legal-privacy` checks the terms. | **Zoho ZeptoMail.** Data center: **US** (human, 2026-12-06). The first plan was EU or India. |
| Q2 | Minimum password length: 15, 12 or 8 characters? | Before the password bead starts | 15 while the password is the only factor (NIST SP 800-63B rev. 4). Confirm the NIST figure first; the spike marks it unverified. | **12 characters.** This is below the NIST figure of 15, so keep the breached-password check and the rate limits. |
| Q3 | How do we check breached passwords: a local list, the Have I Been Pwned range API, or no check? | Before the password bead starts | A local list of common breached passwords in the image. The range API sends part of a hash to a third party and needs the network. | Agreed: a local list in the image. |
| Q4 | Can usernames contain ZWNJ (used in Telugu text to choose a glyph form)? | After merge (native speaker) | Keep the spike rule (reject) until the native speaker answers. | **Usernames may contain Unicode (UTF-8) characters**, Telugu included, under the rules in section 1 (one script, normalization, confusable check). ZWNJ and ZWJ stay rejected, because they are invisible characters (human confirmed, 2026-12-05). |
| Q5 | Do we request discoverable credentials (`residentKey: "preferred"`) through `webauthn-rs-core`? | After OtherTongue-uei.6 | Decide from the Android results of test T11 (spike section 4.3). | Agreed: decide from the Android test results. |
| Q6 | Do you accept the new order (password first, passkeys later) against ADR-0001 and plan.md? G2 asks for passkeys on iOS, Android and desktop. The app runs on `othertongue.net` from the first build (ADR-0005 D2), so passkeys can ship before G2. | At acceptance of this ADR | Accept. Update plan.md Phase 2 and G2 in a separate PR. | **Accepted.** Password first, passkeys later. The domain and certificate come first, because passkeys need them. A separate PR updates plan.md Phase 2 and G2 (bead created). |
| Q7 | Is this ADR acceptable as the interim auth API contract (section 10) until utoipa generates the OpenAPI file? | At acceptance of this ADR | Yes. The first auth bead replaces it with the generated file. | Agreed. |

## Revisit when

- The API runs as more than one process. Move rate limits to shared storage.
- Passkeys are available to all users. Look again at the password minimum and at making passwords optional.
- Phase 5 adds teachers and admins. Look again at step-up rules, session limits and hardware keys for admins.
- A security review or an incident finds a weakness in this design.
