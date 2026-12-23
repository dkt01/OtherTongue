# Spec: sign-in, sessions and account recovery for Alpha 1

- **Status:** Accepted by the human on 2026-12-10 (bead OtherTongue-uei.34). The build beads are in section 11.
- **Decisions:** [ADR-0004](../adr/0004-authentication-and-sessions.md) (sign-in, sessions, roles), [ADR-0015](../adr/0015-api-versioning.md) (path prefix and `update_required`), [ADR-0005](../adr/0005-hosting-deployment-and-tls.md) section 2 and [ADR-0013](../adr/0013-tls-at-the-front-reverse-proxy.md) section 3 (client IP and headers), [ADR-0002](../adr/0002-offline-storage-and-sync.md) (the app side of sessions and sign-out).
- **Rank:** ADR-0004 section 10 is a first draft (its question Q7). This spec replaces it for Alpha 1. Section 12 lists each difference, also the differences from ADR-0004 sections 1, 4, 5, 6, 7 and 9. For every other part of ADR-0004, the ADR wins if this spec and the ADR disagree.

This spec gives the sign-in contract for Alpha 1: tables, routes, bodies, status codes, error codes and rate limits. Alpha 1 has about 5 invited users ([plan.md](../plan.md), gate G3). When the code of a route exists, its OpenAPI document (from utoipa) becomes the source of truth for that route.

## 1. Scope

| In Alpha 1 | Not in Alpha 1 |
|---|---|
| Invite-only sign-up with a username and a password; an admin command that makes invite codes | Passkeys (ADR-0004 section 8) |
| Sign-in, sign-out and server-side sessions in cookies | Password change with the current password (`POST /api/v1/auth/password`): question S1 |
| `GET /api/v1/auth/session` | "Sign out on all devices" (`POST /api/v1/auth/logout-all`): question S1 |
| Recovery codes: a set at sign-up, a new set on request, use of a code to set a new password | Account deletion, inactive-account deletion and the `410 account_deleted` response (bead OtherTongue-uei.26) |
| An optional email address, its verification, and password reset by email | An admin action log (bead OtherTongue-8ul.1, Phase 5) |
| Rate limits, the hash queue, the `Origin` check, `Cache-Control: no-store`, the security log (section 9) | A role grant or removal. Sign-up gives `student` and no other role. |

## 2. Conventions

1. **Paths.** Every route of this spec is under `/api/v1/auth/` (ADR-0015 section 1).
2. **`update_required`.** Bead OtherTongue-uei.67 adds the `OT-App-Build` check. It runs first, on every `/api/v1/` request (ADR-0015 section 4, rule 6). Each route here can return `400 update_required`. Each `#[utoipa::path]` annotation lists it (ADR-0015 section 6, rule 5).
3. **Order of checks.** Each request goes through these checks in this order:
   1. `update_required`.
   2. The `Origin` check (section 5.11).
   3. The session, on a route that needs one.
   4. The body (`Content-Type`, size and JSON).
   5. The rate limit (section 6).
   6. The handler logic. The handler uses the hash queue (section 6.3) where its steps say so.
4. **Bodies.** Each request body and each response body is a JSON object. Field names are `snake_case`, as in ADR-0004 section 10. Each `POST` route takes a JSON body with `Content-Type: application/json`, also when it has no fields (`{}`). The API ignores unknown request fields. Clients ignore unknown response fields (ADR-0015 section 2).
5. **Errors.** The body is `{"error": "<code>"}` ([`apps/api/src/error.rs`](../../apps/api/src/error.rs)). Section 8 lists every code. A client acts on the code, not only on the status.
6. **Body limit.** The routes under `/api/v1/auth/` read at most 16 KiB of body. A larger body gets `413 payload_too_large`.
7. **Cache.** Each `/api/v1/auth/` response has `Cache-Control: no-store` (ADR-0004 section 3, row "Caching"). Section 5.11 extends this to all of `/api/`.
8. **Logs.** Log user IDs only. Never log a username, an email address, a password, a token, an invite code, a recovery code or a cookie value (ADR-0004 section 4, row "Logs"). The request span already logs the path only ([`apps/api/src/lib.rs`](../../apps/api/src/lib.rs)).
9. **Times.** Time columns are `timestamptz`. The database clock (`now()`) sets them.
10. **Lock order.** A transaction that changes the email tokens of an account, or starts or ends sessions because of its password or its address, first locks the user row (`FOR UPDATE`). Then it changes the tokens and the sessions. So two such transactions for one account run one after the other, and the second one sees what the first one changed. A single statement that only deletes rows (sign-out, the expiry of a session, the cleanup of section 4.5) does not need the lock.

## 3. Input rules

### 3.1 Username

ADR-0004 section 1 gives the rules. This list makes them exact.

1. Reject an input of more than 256 bytes before any other step.
2. Display form: the input with leading and trailing white space removed (`str::trim`).
3. Canonical form: trim, NFKC, Unicode default case folding, NFKC again.
4. Length: 3 to 32 code points in the canonical form.
5. Characters: each code point is "Allowed" in the UTS #39 General Security Profile, or is one of `_`, `-`, `.`. A separator is not the first or the last code point. ZWNJ and ZWJ are rejected (ADR-0004 question Q4).
6. One script only (UTS #39). Digits and separators are "Common".
7. Skeleton: the UTS #39 confusable skeleton of the canonical form.
8. Reserved names: `admin`, `administrator`, `root`, `support`, `system`, `api`, `othertongue`, `moderator`, `help`, `security`. The API rejects a name if one of these two checks matches a reserved name:
   1. The skeleton of the canonical form is the skeleton of the reserved name. This catches `adrnin` and look-alikes in other scripts.
   2. The skeleton of the uppercase canonical form (`str::to_uppercase`) is the skeleton of the uppercase reserved name. This catches `adm1n` and `r00t`. UTS #39 maps `1` and `I` to `l`, and `0` and `O` to `O`. It does not map `i` to `l` or `o` to `O`, so check 1 alone misses these names (checked with `unicode-security` 0.1.3, the exact version in [`apps/api/Cargo.toml`](../../apps/api/Cargo.toml)).

   Check 2 is for the reserved list only. The `username_skeleton` column uses check 1 only.
9. A failure of rules 1 to 8 gives `422 invalid_username`.
10. Lookups (sign-in, recovery, reset) use the canonical form. They do not apply rules 4 to 8. A name that fails rule 1 or 3 matches no account.

The module lives in `apps/api/src/auth/username.rs`. Crates: `icu_casemap`, `unicode-normalization`, `unicode-security` (ADR-0004 section 1).

### 3.2 Password

1. Reject an input of more than 1,024 bytes before NFKC. This limits the NFKC work.
2. Apply NFKC. Hash and compare the NFKC form (ADR-0004 section 2).
3. Length: 12 to 128 code points after NFKC. No composition rules.
4. Breached list: reject the password if its lowercase NFKC form is in the list (section 3.5).
5. A failure of rules 1, 3 or 4 gives `422 weak_password` on a new password.
6. A current password (sign-in, step-up) gets no length or list check. A current password of more than 1,024 bytes counts as wrong. It does not reach the hash.
7. Hash: argon2id, m = 19,456 KiB, t = 2, p = 1, salt 16 bytes, output 32 bytes, PHC string (ADR-0004 section 2). If a stored hash has other parameters, store a new hash after the next correct password.

### 3.3 Email address

1. Remove leading and trailing ASCII white space. Then convert to lowercase.
2. The address is ASCII only, has at most 254 bytes, and parses as `lettre::Address`.
3. A failure gives `422 invalid_email`.
4. The database stores the lowercase form (ADR-0004 section 3, row "Address comparison").

### 3.4 Secret values

| Value | Bits | Text form | Input form | Stored |
|---|---|---|---|---|
| Session token | 256 | base64url, no padding (43 characters) | Exact | SHA-256 of the text |
| Known-device token | 256 | base64url, no padding | Exact | SHA-256 of the text |
| Email token (verify, reset) | 256 | base64url, no padding | Exact | SHA-256 of the text |
| Invite code | 128 | 26 characters of the RFC 4648 base32 alphabet (`A` to `Z`, `2` to `7`). Shown in groups of 4, joined by `-`. | Remove spaces and `-`, convert to uppercase. It must then be 26 characters of the alphabet. | SHA-256 of the 26 characters |
| Recovery code | 80 | 16 base32 characters, shown as 4 groups of 4 joined by `-` | Remove spaces and `-`, convert to uppercase. It must then be 16 characters of the alphabet. | SHA-256 of the 16 characters |

All values come from the OS CSPRNG. A stored hash is `bytea` of 32 bytes. An input of more than 128 bytes for a token or a code is wrong. It does not reach the database. The database looks up a value by its SHA-256 hash. An attacker cannot choose the hash, so this lookup meets the constant-time rule of ADR-0004 section 3.

### 3.5 Breached-password list

1. The list is a text file in `apps/api/data/`. The binary includes it at build time (`include_str!`), so the image needs no extra file.
2. The file keeps only entries of 12 code points or more, in lowercase NFKC form. Shorter entries cannot match, because of section 3.2, rule 3.
3. A `README.md` beside the file names the source, the version and the licence. Question S2 covers the choice of source.

## 4. Tables

Each build bead adds one migration in `apps/api/migrations/` with an up step and a down step. A down step drops tables and their data. Before a down step runs on the host, the operator makes a backup (ADR-0005 section 5, row "Migrations"). Auth tables hold no language content, so they have no `language_id` (ADR-0004 section 9).

### 4.1 `users`, `roles`, `user_roles`, `invites` (bead OtherTongue-uei.35)

`users`:

| Column | Type | Rule |
|---|---|---|
| `id` | `uuid` | Primary key. Default `gen_random_uuid()`. |
| `username_display` | `text not null` | Section 3.1, rule 2 |
| `username_canonical` | `text not null` | Unique |
| `username_skeleton` | `text not null` | Unique |
| `email` | `text` | The verified address, lowercase. Unique. |
| `email_verified_at` | `timestamptz` | `CHECK ((email IS NULL) = (email_verified_at IS NULL))` |
| `pending_email` | `text` | An address that waits for verification |
| `password_hash` | `text` | PHC string. Nullable for passkey-only accounts later (ADR-0004 section 9). Every Alpha 1 account has one. |
| `created_at` | `timestamptz not null` | Default `now()` |
| `last_sign_in_at` | `timestamptz not null` | Default `now()`. Each route that starts a session sets it. Bead OtherTongue-uei.26 reads it for the 18-month rule (ADR-0004 D8). |

The unique constraint on `email` is the partial unique index of ADR-0004 section 3, because `email` holds only verified addresses. The column `event_seq` of ADR-0002 comes with bead OtherTongue-uei.46, in its own migration.

`roles`: `name text primary key`. The migration inserts `student`, `teacher` and `admin` (ADR-0004 section 7). A second migration (bead OtherTongue-fx8t.6) inserts `reviewer`, the role of a native speaker who reviews content (section 12, item 11). No route grants `reviewer`. Bead OtherTongue-fx8t.17 adds the admin command that grants it.

`user_roles`: `user_id uuid not null references users(id) on delete cascade`, `role text not null references roles(name)`, primary key `(user_id, role)`.

`invites`:

| Column | Type | Rule |
|---|---|---|
| `code_hash` | `bytea` | Primary key. `CHECK (octet_length(code_hash) = 32)` |
| `created_at` | `timestamptz not null` | Default `now()` |
| `expires_at` | `timestamptz not null` | |
| `used_at` | `timestamptz` | |
| `used_by` | `uuid` | `references users(id) on delete set null`. `CHECK (used_by IS NULL OR used_at IS NOT NULL)` |

### 4.2 `sessions`, `known_devices` (bead OtherTongue-uei.37)

`sessions`:

| Column | Type | Rule |
|---|---|---|
| `id_hash` | `bytea` | Primary key, 32 bytes |
| `user_id` | `uuid not null` | `references users(id) on delete cascade`. Index. |
| `created_at` | `timestamptz not null` | Default `now()` |
| `last_seen_at` | `timestamptz not null` | Default `now()` |
| `expires_at` | `timestamptz not null` | `created_at` + 90 days (absolute limit) |
| `auth_method` | `text not null` | `CHECK (auth_method IN ('password', 'recovery_code', 'email_reset'))`. Sign-up uses `password`. |

ADR-0004 section 4 also lists `reauth_at` and `user_agent_summary`. Alpha 1 leaves out both (section 12). No Alpha 1 route reads `reauth_at`, because each step-up request carries `current_password`. The passkey bead adds it as a nullable column. `user_agent_summary`: question S3.

`known_devices`: `token_hash bytea primary key` (32 bytes), `user_id uuid not null references users(id) on delete cascade` (index), `last_sign_in_at timestamptz not null default now()`.

### 4.3 `recovery_codes` (bead OtherTongue-uei.40)

`code_hash bytea primary key` (32 bytes), `user_id uuid not null references users(id) on delete cascade` (index), `created_at timestamptz not null default now()`.

### 4.4 `email_tokens` (bead OtherTongue-uei.41)

| Column | Type | Rule |
|---|---|---|
| `token_hash` | `bytea` | Primary key, 32 bytes |
| `user_id` | `uuid not null` | `references users(id) on delete cascade`. Index on `(user_id, purpose)`. |
| `purpose` | `text not null` | `CHECK (purpose IN ('verify', 'reset'))` |
| `email` | `text not null` | The target address (ADR-0004 section 3, row "Verification token") |
| `created_at` | `timestamptz not null` | Default `now()` |
| `expires_at` | `timestamptz not null` | `created_at` + 30 minutes |

### 4.5 Cleanup

One background task runs at API start and then each hour (bead OtherTongue-uei.37). It deletes:

- sessions with `expires_at <= now()` or `last_seen_at <= now() - interval '30 days'`;
- known devices with `last_sign_in_at <= now() - interval '30 days'`;
- email tokens with `expires_at <= now()` (bead OtherTongue-uei.41 adds this statement);
- security events with `created_at <= now() - interval '90 days'` (bead OtherTongue-uei.17). The security log is kept 90 days ([reviewer notice](../legal/reviewer-notice.md), open point 6);
- problem report receipts that are 24 hours old and whose submission ID is more than 24 hours old, and report attempts that are 24 hours old ([problem report](problem-report.md#2-limits-and-duplicate-prevention)).

It keeps invites, because sign-up reads `used_by` to answer a repeat (section 5.2, step 3). A failure goes to the log at `error`. The task tries again at the next hour.

### 4.6 `security_events` (bead OtherTongue-uei.17)

| Column | Type | Rule |
|---|---|---|
| `id` | `bigint` | Primary key. Identity. |
| `user_id` | `uuid` | `references users(id) on delete set null`. Index. Null when no user is known. |
| `event` | `text not null` | `CHECK` with the names of section 9, also of the routes that are not built yet |
| `limit_name` | `text` | The name of the limit that refused a request. `CHECK ((limit_name IS NOT NULL) = (event = 'rate_limited'))` |
| `created_at` | `timestamptz not null` | Default `now()`. Index. |

Deletion of a user keeps its rows and sets their `user_id` to null. So the record of what happened stays until section 4.5 deletes it, with no link to a person. The table holds no username, email address, password or token. It holds no invite code, recovery code or cookie value. It holds no IP address or user agent (section 2, rule 8, and ADR-0004 section 4). A bead that adds an event name adds a migration that extends the `CHECK`.

## 5. Routes

### 5.0 Summary

| Method and path | Session | Request | Success | Errors (besides section 2, rules 2 and 6, and section 5.11) | Bead |
|---|---|---|---|---|---|
| `POST /api/v1/auth/signup` | No | `invite_code`, `username`, `password`, `email` (optional) | `201`, cookies (from uei.37), `SignupResponse` | `403 invalid_invite`, `409 username_taken`, `422 invalid_username`, `422 weak_password`, `422 invalid_email`, `429 rate_limited`, `503 busy` | uei.36 |
| `POST /api/v1/auth/login` | No | `username`, `password` | `200`, cookies, `SessionInfo` | `401 invalid_credentials`, `429 rate_limited`, `503 busy` | uei.37 |
| `POST /api/v1/auth/logout` | Yes | `{}` | `204`, cookie cleared | `401 unauthenticated` | uei.37 |
| `GET /api/v1/auth/session` | Yes | none | `200`, `SessionInfo` | `401 unauthenticated` | uei.37 |
| `POST /api/v1/auth/recover` | No | `username`, `code`, `new_password` | `200`, cookies, `SessionInfo` | `400 invalid_recovery`, `422 weak_password`, `429 rate_limited`, `503 busy` | uei.40 |
| `POST /api/v1/auth/recovery-codes` | Yes | `current_password` | `200`, `RecoveryCodes` | `401 unauthenticated`, `403 step_up_failed`, `429 rate_limited`, `503 busy` | uei.40 |
| `POST /api/v1/auth/email` | Yes | `email`, `current_password` | `202` | `401 unauthenticated`, `403 step_up_failed`, `422 invalid_email`, `429 rate_limited`, `503 busy`, `503 email_unavailable` | uei.41 |
| `POST /api/v1/auth/email/verify` | No | `token` | `204` | `400 invalid_token`, `429 rate_limited` | uei.41 |
| `POST /api/v1/auth/reset/request` | No | `username` or `email` | `202` | `429 rate_limited`, `503 email_unavailable` | uei.41 |
| `POST /api/v1/auth/reset/confirm` | No | `token`, `new_password` | `200`, cookies, `SessionInfo` | `400 invalid_token`, `422 weak_password`, `429 rate_limited`, `503 busy` | uei.41 |

"Cookies" means a new session cookie and a new known-device cookie (section 7). Each `POST` can also return `415 unsupported_media_type`, `400 invalid_json` and `422 invalid_body` ([`apps/api/src/extract.rs`](../../apps/api/src/extract.rs)).

### 5.1 Response types

`SessionInfo`:

```json
{
  "user_id": "0b9f6c3e-6f1d-4a43-9c55-2f1f0f6f7b10",
  "username": "Asha",
  "roles": ["student"],
  "recovery_codes_left": 10,
  "deletion_notice": true
}
```

| Field | Type | Rule |
|---|---|---|
| `user_id` | string | UUID, lowercase with hyphens. The app uses it as `currentUserId` and as the event `userId` (ADR-0002). |
| `username` | string | `username_display` |
| `roles` | array of `"student"`, `"teacher"`, `"admin"`, `"reviewer"` | Read from `user_roles` on each request (ADR-0004 section 7). The OpenAPI enum `Role` lists all four values before the first release of a route that returns it (ADR-0015 section 2, rule 2). |
| `recovery_codes_left` | integer, 0 or more | Unused codes of the user. Bead OtherTongue-uei.40 adds the field. |
| `deletion_notice` | boolean | `true` when `email` is null (ADR-0004 section 9). |

`SignupResponse`: `{"session": SessionInfo, "recovery_codes": [10 strings]}`. A new response field is not a breaking change (ADR-0015 section 2). The response grows with the build beads:

| After bead | Cookies | Body |
|---|---|---|
| OtherTongue-uei.36 | None. No session exists yet. The user signs in with section 5.3 when bead uei.37 is merged. | `{"session": SessionInfo}`. `SessionInfo` has no `recovery_codes_left`. `session` describes the new account. |
| OtherTongue-uei.37 | Session and known device (section 7) | The same as after uei.36. `session` now describes a real session. |
| OtherTongue-uei.40 | The same | Adds `recovery_codes` and `session.recovery_codes_left` (10). |

Bead uei.41 does not change the response.

`RecoveryCodes`: `{"recovery_codes": [10 strings]}`. Each string is a code in its shown form, for example `"K7Q2-MZ4A-P3XW-L5RT"`. The API shows a code only in the response that makes it.

### 5.2 `POST /api/v1/auth/signup`

Request: `{"invite_code": string, "username": string, "password": string, "email": string or null}`. A missing `email` is the same as `null`.

Steps:

1. Rate limit (section 6).
2. Check the username (3.1), the password (3.2) and the email, if present (3.3). These steps make no database call.
3. Read the invite: it must exist, have no `used_at` and have `expires_at > now()`. If not, return `403 invalid_invite`. A wrong format of the code gives the same answer. Exception: if the invite is used and its `used_by` account has the requested canonical username, return `409 username_taken` (a repeat after a lost response, ADR-0004 section 9).
4. Hash the password in the hash queue (section 6.3).
5. In one transaction:
   1. Insert the user. A unique violation on `username_canonical` or `username_skeleton` gives `409 username_taken`.
   2. Insert the `student` role.
   3. Take the invite: `UPDATE invites SET used_at = now(), used_by = $user WHERE code_hash = $1 AND used_at IS NULL AND expires_at > now() RETURNING code_hash`. No row gives `403 invalid_invite`.
   4. If `email` is present, set `pending_email` (bead OtherTongue-uei.41 adds the verification step of section 5.7).
   5. Make the recovery codes (bead OtherTongue-uei.40, section 5.6).
   6. Insert the session and the known device (section 7). Bead OtherTongue-uei.37 adds this step and the cookies.
6. On any error in step 5, roll back. The invite stays unused (ADR-0004 section 7, row "Redemption").
7. Return `201` with `SignupResponse` and, from bead uei.37, the cookies (section 5.1 gives each stage).

Two sign-ups with one invite code at the same time: the second `UPDATE` waits for the row lock of the first. Then it finds `used_at` set and returns no row. So only one sign-up succeeds. A repeated sign-up after a lost response gets `409 username_taken` (ADR-0004 section 9). Sign-up with an email does not fail when SMTP is off. The address then waits in `pending_email`, and the user can send it again with section 5.8.

### 5.3 `POST /api/v1/auth/login`

Request: `{"username": string, "password": string}`.

1. Rate limit (section 6.2), keyed on the canonical username. For the cap per identifier, the API reads the known-device cookie here, before any hash. The cookie is valid if its row exists and its `user_id` is the account of the submitted canonical username.
2. Read the user by canonical username.
3. Verify the password in the hash queue. For an unknown user, or a user with no `password_hash`, verify against a dummy hash. The API makes the dummy hash once at start, with the parameters of section 3.2. So each case runs exactly one argon2 verification.
4. A wrong password or an unknown user gives `401 invalid_credentials`, with the same body and headers. Record a failure (section 6.2).
5. On success, in one transaction: lock the user row and read the password hash again (section 2, rule 10). If it is not the hash of step 3, roll back and answer as in step 4: a password reset ran in between. A parallel sign-in that stored a new hash for old parameters has the same effect, and the next try works. Then delete the session of the request cookie, if there is one (rotation, ADR-0004 section 4); insert the new session and known device (section 7); set `last_sign_in_at`. If the stored hash has old parameters, store a new hash.
6. Return `200` with the cookies and `SessionInfo`.

**Timing test (bead OtherTongue-uei.37).** ADR-0004 gives no number, so this spec gives the bound. The test runs 20 sign-ins with an unknown user and 20 with a wrong password for a known user, in alternation. The two medians differ by less than 25% of the larger median. The test also checks that each case calls the verify function exactly once.

### 5.4 `POST /api/v1/auth/logout`

Delete the session row of the cookie. Return `204` with the session cookie cleared (`Max-Age=0`, same name, path and attributes). The known-device cookie stays. On `401` the app signs out locally all the same (ADR-0002, "Shared devices and sign-out").

### 5.5 `GET /api/v1/auth/session`

Return `200` with `SessionInfo`. This route changes no state, except `last_seen_at` (section 7.2).

### 5.6 Recovery codes

**At sign-up.** Make 10 codes in the sign-up transaction. Store their hashes. Return them in `SignupResponse.recovery_codes`.

**`POST /api/v1/auth/recovery-codes`.** Request: `{"current_password": string}`.

1. Session, then rate limits (section 6.4).
2. Verify `current_password` in the hash queue. A wrong one gives `403 step_up_failed` and records a step-up failure.
3. In one transaction: lock the user row (section 2, rule 10). If the session is gone, because a password reset ran after step 1, return `401 unauthenticated`. Then delete all codes of the user and insert 10 new ones. So two requests at the same time leave one set of 10 codes.
4. Send the security notice `RecoveryCodesRenewed` if the user has a verified email.
5. Return `200` with `RecoveryCodes`.

**`POST /api/v1/auth/recover`.** Request: `{"username": string, "code": string, "new_password": string}`.

1. Rate limit (section 6).
2. Check `new_password` (3.2). A failure gives `422 weak_password` and uses no code. This step makes no database call.
3. Check the code: read the user ID by canonical username (for an unknown user, use the nil UUID), then `SELECT user_id FROM recovery_codes WHERE user_id = $1 AND code_hash = $2`. No row gives `400 invalid_recovery`. An unknown user, a wrong code, a used code and a code of a wrong format get the same answer. This step costs no argon2 work.
4. Hash `new_password` in the hash queue. A `503 busy` here uses no code.
5. In one transaction: lock the user row (section 2, rule 10). Then `DELETE FROM recovery_codes WHERE user_id = $1 AND code_hash = $2 RETURNING user_id`. No row (a parallel request used the code) gives `400 invalid_recovery`.
6. On success, do these changes in the same transaction:
   - Set the new `password_hash` and `last_sign_in_at`.
   - Set `pending_email` to null.
   - Delete all sessions, known devices and email tokens (`verify` and `reset`) of the user.
   - Insert one new session (`auth_method` `recovery_code`) and one known device.
7. Send the security notice `RecoveryCodeUsed` if the user has a verified email.
8. Return `200` with the cookies and `SessionInfo`.

A right code takes longer than a wrong one, because only a right code reaches the hash. This shows nothing that the answer does not show. An unknown user and a wrong code take the same path.

### 5.7 Email verification at sign-up

When sign-up has an `email` (bead OtherTongue-uei.41):

1. If another account has this address as `email`, insert no token. After the commit, send the notice `AddressInUse` to that account (ADR-0004 section 3, row "Address already in use").
2. Otherwise insert a `verify` token with `email` = the address. After the commit, send the `Verification` mail to the address.
3. If SMTP is off, skip both steps.

The mail module gives the link `<OT_PUBLIC_ORIGIN>/verify-email#token=<token>` ([`apps/api/src/mail/templates.rs`](../../apps/api/src/mail/templates.rs)). A refusal of the mail module does not change the response.

### 5.8 `POST /api/v1/auth/email`

Request: `{"email": string, "current_password": string}`. This route adds or changes the address. It also sends the verification mail again.

1. Session, then rate limits (section 6.4).
2. Check the email (3.3).
3. If SMTP is off, return `503 email_unavailable`. This check comes before the hash, so it costs no argon2 work.
4. Verify `current_password` as in section 5.6, step 2.
5. In one transaction: lock the user row (section 2, rule 10). If the session is gone, because a password reset ran after step 1, return `401 unauthenticated`. Then set `pending_email`; delete all `verify` and `reset` tokens of the user (ADR-0004 section 3, row "Address change"); then apply section 5.7, rules 1 and 2.
6. Return `202`. The answer is the same when another account has the address.

The old verified address stays in `email` and stays valid for reset until the new address is verified.

### 5.9 `POST /api/v1/auth/email/verify`

Request: `{"token": string}`. No session is needed, because the user can open the link on another device.

1. Rate limit (section 6).
2. In one transaction: lock the user row of the open token (section 2, rule 10). Then `DELETE FROM email_tokens WHERE token_hash = $1 AND purpose = 'verify' AND expires_at > now() RETURNING user_id, email`. No open token at either statement gives `400 invalid_token`.
3. If `pending_email` is not the token `email`, roll back and return `400 invalid_token`.
4. Set `email` to the address, `email_verified_at` to `now()` and `pending_email` to null. A unique violation on `email` (another account verified it first) rolls back and gives `400 invalid_token`.
5. After the commit, if the old `email` was set and differs, send the notice `AddressChanged` to the old address.
6. Return `204`.

The token is spent only when step 4 succeeds. After a rollback in step 3 or 4, the token stays until it expires.

### 5.10 Password reset by email

**`POST /api/v1/auth/reset/request`.** Request: `{"username": string}` or `{"email": string}`. Exactly one field. Both or neither give `422 invalid_body`.

1. If SMTP is off, return `503 email_unavailable`. This answer does not depend on the account.
2. Rate limit (section 6), keyed on the canonical username or the lowercase address. If the canonical form fails, the key is the trimmed lowercase input.
3. Return `202` at once. A background task does steps 4 and 5, so the response time does not show if the account exists (ADR-0004 section 3, row "Reset request response"). At most 64 of these tasks wait or run, and at most 2 of them run at the same time, so they cannot take the whole database pool. A request over 64 is dropped: it still gets `202`, no mail follows, and the API logs a warning.
4. Find the account by canonical username, or by verified `email`. A pending address never matches. If no account matches, or the account has no verified `email`, stop.
5. In one transaction: lock the user row (section 2, rule 10), delete the open `reset` tokens of the user and insert a new one with `email` = the verified address. Then hand the `Reset` mail for that address to the mail module. Commit only if the module takes the mail. So a refused mail (a limit of the mail module) keeps the old link. If the commit fails after the mail is in the queue, the link in that mail does not work, and the user asks again.

A malformed `email` value also gets `202`, because no account can match it.

**`POST /api/v1/auth/reset/confirm`.** Request: `{"token": string, "new_password": string}`.

1. Rate limit (section 6).
2. Check `new_password` (3.2). A failure gives `422 weak_password` and uses no token. This step makes no database call.
3. Check the token: `SELECT user_id, email FROM email_tokens WHERE token_hash = $1 AND purpose = 'reset' AND expires_at > now()`. No row, or a token `email` that is not the current verified `email` of the user, gives `400 invalid_token`. This step costs no argon2 work.
4. Hash `new_password` in the hash queue. A `503 busy` here uses no token.
5. In one transaction: lock the user row of the open token (section 2, rule 10). Then `DELETE FROM email_tokens WHERE token_hash = $1 AND purpose = 'reset' AND expires_at > now() RETURNING user_id, email`, and check the token `email` again. No open token or a different address gives `400 invalid_token`.
6. In the same transaction: set the new `password_hash` and `last_sign_in_at`; set `pending_email` to null; delete all sessions, known devices and email tokens (`verify` and `reset`) of the user; insert one new session (`auth_method` `email_reset`) and one known device.
7. Send the security notice `PasswordReset` to the verified address.
8. Return `200` with the cookies and `SessionInfo`.

Bead OtherTongue-uei.45 builds the web page `/reset-password`, and bead OtherTongue-uei.73 builds the web page `/verify-email`. The page `/reset-password` reads the token from the URL fragment. It removes the fragment with `history.replaceState`, then sends the token in this JSON `POST` (ADR-0004 section 3, row "Token in the link"). The page `/verify-email` does the same for section 5.9.

### 5.11 `Origin` check and headers (bead OtherTongue-uei.38)

1. A request under `/api/v1/` with a method other than `GET` or `HEAD` must have exactly one `Origin` header. Its value must be equal to the ASCII serialization of `OT_PUBLIC_ORIGIN` (the `url` crate, `origin().ascii_serialization()`). Otherwise the API returns `403 bad_origin`. `Origin: null` is refused.
2. The API sets `Cache-Control: no-store` on each response under `/api/`.
3. Caddy sets the security headers of ADR-0004 section 5 and HSTS on each response ([`infra/caddy/Caddyfile`](../../infra/caddy/Caddyfile)). The API does not set them. Caddy does not set `Cache-Control` on `/api/`. So each header comes from one layer.
4. Caddy sets `Referrer-Policy: no-referrer` on the paths `/reset-password` and `/verify-email`, in place of the default value.
5. For local development and the end-to-end tests, `OT_PUBLIC_ORIGIN` is the origin of the web app in the browser (for example the Vite server), not the API address.
6. The web app sends each API change (a method other than `GET` or `HEAD`) with `fetch` in its default `cors` mode. It does not use `mode: 'same-origin'`, `mode: 'no-cors'` or a native form post. From a page with `Referrer-Policy: no-referrer` (rule 4), those can send `Origin: null`, which rule 1 refuses.

## 6. Rate limits and the hash queue (bead OtherTongue-uei.39)

The state is in memory in the API process. It resets when the API restarts (ADR-0004 section 6, row "Storage"). No setting turns the limits off or changes them (section 6.5).

The limiter removes an entry when its window and its refusal time have ended. It checks all entries every 10 minutes. So the memory stays small. The cleanup task of section 4.5 does not do this.

### 6.1 Client IP

1. `OT_TRUSTED_PROXY` is one IP address: the fixed address of Caddy (ADR-0005 section 2). It is optional. If it is not set and `OT_PUBLIC_ORIGIN` uses `https`, the API logs a `warn` at start: every user then shares the client IP of Caddy.
2. If the TCP peer address is `OT_TRUSTED_PROXY`, the client IP is the rightmost value of the last `X-Forwarded-For` header. If that value is not an IP address, or the header is missing, the client IP is the peer address and the API logs a `warn`.
3. In all other cases, the API ignores `X-Forwarded-For`. The client IP is the peer address. The server needs `into_make_service_with_connect_info` for this.
4. The key for an IPv6 address is its /64 prefix (ADR-0004 section 6, row "IP key").
5. Owners. Bead OtherTongue-uei.39 builds this section in the API and adds `OT_TRUSTED_PROXY` to [configuration.md](../configuration.md). Bead OtherTongue-uei.56 builds the Caddy and Compose side. It gives Caddy a fixed address and sets `OT_TRUSTED_PROXY` to it. The `/api` block of the Caddyfile needs the `trusted_proxies` options and `header_up X-Forwarded-For {client_ip}`. Bead OtherTongue-uei.56 turns on the block only in the same change that adds them (ADR-0013 section 3, and [deploy.md, Client address](../deploy.md#client-address)).

### 6.2 Limits

Each refusal is `429 rate_limited` with `Retry-After`: whole seconds until a request can pass, at least 1. A refusal costs no argon2 work. ADR-0004 section 6 says "delay". The API does not wait: it refuses with `429` until the delay ends, so no connection stays open.

| Limit | Key | Value | Routes |
|---|---|---|---|
| Per IP | Client IP and route | 10 requests each minute | signup, login, recover, recovery-codes, email, email/verify, reset/request, reset/confirm |
| Sign-in delay | Canonical username and client IP | After 5 failures in 15 minutes: refuse for 1 s. Each further failure doubles the time, up to 15 minutes. | login |
| Cap per identifier | Canonical username | 100 failures in one hour: refuse for the rest of the hour. A request with a valid known-device cookie of that account is not refused, and its failures do not count toward the cap. They count toward the sign-in delay. | login |
| Sign-up per IP | Client IP | 5 accounts made each day. Refused attempts do not count. | signup |
| Sign-up, global | none | 20 accounts made each hour. Above it: refuse with `429 rate_limited` and log an alert at `error`, once each hour. | signup |
| Reset request | Section 5.10, step 2 | 3 requests each hour | reset/request |
| Step-up failures | User ID | After 5 wrong `current_password` values in 15 minutes: the doubling time of the sign-in delay | recovery-codes, email |
| New recovery-code sets | User ID | 5 each day (ADR-0004 section 3, row "Security notice limits") | recovery-codes |
| Failed sign-ins, global | none | More than 1,000 in one hour: log an alert at `error`, once each hour. No refusal. | login |
| Review writes | User ID | 120 requests each minute, all routes together ([review portal spec](review-portal.md#29-rate-limit)) | review/terms, review/answers, review/comments |
| Problem reports | User ID | 12 requests each minute. The hourly and daily limits of new reports are in the database ([problem report](problem-report.md#2-limits-and-duplicate-prevention)). | problem-reports |

A key that is a username uses the submitted value, whether or not the account exists (ADR-0004 section 6, row "Account key"). A successful sign-in clears the sign-in delay of its pair. A correct current password clears the step-up delay of its user.

A request that is still running holds its place in a limit that counts failures, accounts or sets. So requests that run at the same time cannot pass a limit together. When only such a request holds the last place, `Retry-After` is 1. This also applies to the sign-in delay and the step-up delay. Before the first delay of a key, its failures and its running requests together cannot pass 5. After the first delay, one request of that key runs at a time. The global sign-up alert counts only accounts that exist, not running requests.

### 6.3 Hash queue

1. Each argon2 hash and verification runs in `spawn_blocking` behind a semaphore of 2 permits (ADR-0004 section 2).
2. A request waits at most 2 s for a permit. Then the API returns `503 busy` with `Retry-After: 5`.
3. Bead OtherTongue-uei.36 adds the queue, because sign-up is the first route that hashes.

### 6.4 Order on step-up routes

On `recovery-codes` and `email`: session, per-IP limit, step-up delay, then the daily cap for `recovery-codes`, then the hash queue.

### 6.5 Tests under the limits

1. No environment variable, file, command-line flag or Cargo feature changes the limits or turns them off. `main.rs` builds the router with `RateLimits::alpha1()` (the values of section 6.2) and the system clock. It has no other path.
2. A unit test checks that `RateLimits::alpha1()` has the values of section 6.2.
3. Rust integration tests build the router with the same library function. They give it a `RateLimits` value and a test clock in code. The timing test of section 5.3 gives limits that let its 40 requests pass. Each limit of section 6.2 has a test with `RateLimits::alpha1()` and the test clock: the refusal, `Retry-After` and the end of the window.
4. End-to-end tests (beads uei.44 and uei.45) run the API binary, so they run with `RateLimits::alpha1()`. The counters are in memory, so the test run starts its own API process. Each test uses its own new username. A test that needs an account but does not test sign-up makes the account in its setup, with a direct database insert. So the run stays under "5 accounts made each day". A `429` fails the test. A test does not retry after a `429`.

## 7. Cookies and sessions

### 7.1 Cookies

| Cookie | Value | Attributes | Set by |
|---|---|---|---|
| `__Host-ot_session` | Session token | `Secure`; `HttpOnly`; `SameSite=Lax`; `Path=/`; no `Domain`; `Max-Age=7776000` (90 days) | Each route that starts a session |
| `__Host-ot_device` | Known-device token | `Secure`; `HttpOnly`; `SameSite=Strict`; `Path=/`; no `Domain`; `Max-Age=2592000` (30 days) | The same routes |

Local development (ADR-0004 section 4): when `OT_PUBLIC_ORIGIN` uses `http` with `localhost` or a loopback address, the names are `ot_session` and `ot_device`, without `Secure`. The other attributes stay. `OT_PUBLIC_ORIGIN` accepts `http` only for these hosts ([`apps/api/src/config.rs`](../../apps/api/src/config.rs)).

`OT_PUBLIC_ORIGIN` becomes required for every start, not only with SMTP. Bead OtherTongue-uei.37 makes this change and moves the row in [configuration.md](../configuration.md) from "Mail" to "API".

Each route that starts a session does these things in its transaction:

1. Insert a new session row.
2. If the request has a known-device cookie of the same user, delete that row. Insert a new known-device row.
3. Set both cookies.

The routes are sign-up, login, recover and reset confirm.

### 7.2 Session check

The extractor `CurrentUser` (bead OtherTongue-uei.37) reads the session cookie. It returns `401 unauthenticated` if the cookie is missing, has a wrong format, has no row, or the row has expired. A row has expired if `expires_at <= now()` or `last_seen_at <= now() - interval '30 days'`. The extractor deletes an expired row. If `last_seen_at` is more than one hour old, it sets `last_seen_at = now()`. It reads the roles in the same query. Bead OtherTongue-uei.46 uses the same extractor for sync.

**Deny by default** (ADR-0004 section 7, row "Checks"). A test lists the public routes: `GET /api/health`, `GET /api/openapi.json`, `GET /api/v1/contact`, `POST /api/v1/auth/signup`, `login`, `recover`, `email/verify`, `reset/request` and `reset/confirm`. Each other route must take `CurrentUser`. A route that is not on the list and has no `CurrentUser` fails the test.

## 8. Error codes

| Code | Status | Meaning | Added by |
|---|---|---|---|
| `update_required` | 400 | App build too old or header wrong (ADR-0015 section 4) | uei.67 |
| `invalid_json` (400), `bad_request` (400), `invalid_query` (400), `invalid_path` (400), `invalid_body` (422), `unsupported_media_type` (415), `payload_too_large` (413), `method_not_allowed` (405), `not_found` (404), `internal` (500) | as shown | Existing ([`apps/api/src/error.rs`](../../apps/api/src/error.rs)) | uei.3 |
| `email_unavailable` | 503 | SMTP is off | uei.22 (exists) |
| `bad_origin` | 403 | Section 5.11, rule 1 | uei.38 |
| `unauthenticated` | 401 | No valid session | uei.37 |
| `invalid_credentials` | 401 | Wrong username or password | uei.37 |
| `forbidden` | 403 | The user does not have the role of the route ([review portal spec](review-portal.md#210-error-codes)) | fx8t.17 |
| `invalid_terms_version` | 422 | Not the current reviewer terms ([review portal spec](review-portal.md#26-post-apiv1reviewterms)) | fx8t.17 |
| `terms_required` | 403 | No acceptance of the current reviewer terms ([review portal spec](review-portal.md#210-error-codes)) | fx8t.20 |
| `idempotency_conflict` (409), `set_closed` (409), `item_exported` (409), `item_not_exported` (409), `comment_limit` (409), `invalid_choice` (422), `invalid_text` (422) | as shown | The review write routes ([review portal spec](review-portal.md#210-error-codes)) | fx8t.20 |
| `invalid_invite` | 403 | Wrong, used or expired invite code | uei.36 |
| `username_taken` | 409 | The canonical form or the skeleton is in use | uei.35 |
| `invalid_username` | 422 | Section 3.1 | uei.36 |
| `weak_password` | 422 | Section 3.2 | uei.36 |
| `invalid_email` | 422 | Section 3.3 | uei.36 |
| `busy` | 503 | Hash queue full (section 6.3) | uei.36 |
| `database_unavailable` | 503 | The API cannot get a database connection within 10 seconds, or a query runs longer than 5 seconds (`statement_timeout`) | uei.60 |
| `rate_limited` | 429 | Section 6.2 | uei.39 |
| `step_up_failed` | 403 | Wrong `current_password` | uei.40 |
| `invalid_recovery` | 400 | Section 5.6 | uei.40 |
| `invalid_token` | 400 | Wrong, used or expired email token | uei.41 |

Each new code is a variant of `ApiError`. The unit test of `error.rs` lists it.

## 9. Security log

Each event below is one row of `security_events` (section 4.6) and one `info` log line. Rule 4 limits the rows of `rate_limited`. The line has `target: "security"`, the field `event` and, when known, `user_id`. It has no other field, except `limit` on `rate_limited`. The row holds the same values. Its column for `limit` is `limit_name`.

The module [`apps/api/src/auth/security_log.rs`](../../apps/api/src/auth/security_log.rs) writes both. No other code logs to the target `security`, and a test checks this. Each API bead records the events of its own routes with this module.

1. An event of a change that the database stores in a transaction goes in the same transaction: `sign_up`, `sign_in`, `invite_created`, `reviewer_granted`, `reviewer_rebound` and `reviewer_revoked`. If the row cannot be stored, the change does not happen. The log line follows the commit.
2. `sign_in_failed` and `sign_out` are stored after the request did its work. If the row cannot be stored, the answer does not change. The API logs the failure at `error`, and the line with `target: "security"` is still there.
3. A bead that adds a route picks rule 1 or rule 2 for each of its events.
4. `rate_limited` follows rule 2, but not each refusal gets a row. A refusal costs little work, so one client could fill the disk with rows.
   - The module stores at most one row for each pair of limit name and `user_id` in 60 seconds. All refusals of a limit with no `user_id` share one pair.
   - It remembers at most 256 pairs. When all 256 got a row in the last 60 seconds, a new pair gets no row.
   - A refusal with no row makes no database write. Each refusal still writes its log line.
   - The memory is in one API process, and a restart clears it.
   - A route passes each refusal to the module and filters nothing.

| `event` | When |
|---|---|
| `sign_up` | A sign-up succeeds (also the invite use) |
| `sign_in` / `sign_in_failed` | Login succeeds / fails (no `user_id` for an unknown user) |
| `sign_out` | Logout |
| `recovery_code_used` / `recovery_codes_renewed` | Section 5.6 |
| `step_up_failed` | A wrong `current_password` |
| `email_change_requested` / `email_verified` | Sections 5.8 and 5.9 |
| `password_reset` | Section 5.10, reset confirm |
| `rate_limited` | Each refusal of section 6.2 (rows: rule 4). The field `limit` has the limit name. The line has no key. |
| `invite_created` | The command of section 10 makes an invite code. The line has no `user_id` and no code. |
| `reviewer_granted` / `reviewer_rebound` / `reviewer_revoked` | The admin commands give the `reviewer` role, move a role ID to a new account, or remove the role ([review portal spec](review-portal.md#92-reviewers-bead-othertongue-fx8t17)). `user_id` is the account. The line has no username and no role ID. |

## 10. Admin command: make an invite code (bead OtherTongue-uei.35)

```sh
othertongue-api invite create [--days <1 to 90>]
```

1. The default is 14 days (ADR-0004 section 7, row "Invite creation").
2. The command reads `OT_DATABASE_URL_FILE` as the server does. For its log, it also reads `OT_LOG_FORMAT` and `RUST_LOG`. It reads no other setting. It does not run migrations. If the `invites` table or the `security_events` table does not exist, it exits with an error that tells the operator to start the API once.
3. It inserts the hash and the `invite_created` row (section 9) in one transaction. Then it prints the code (in groups of 4) and the expiry time in UTC to standard output. It prints the code only once. It does not log the code. It logs `invite_created` (section 9) to standard error. So with `docker exec`, the line shows in the terminal of the operator, not in the container log.
4. Exit code 0 on success, 1 on an error, 2 on a wrong argument (with a usage line).
5. With no argument, the binary starts the server as now.
6. In the container: `docker exec <api container> /usr/local/bin/othertongue-api invite create`. The image has no shell. [deploy.md, Make an invite code](../deploy.md#make-an-invite-code) gives the steps. Bead OtherTongue-uei.59 adds them to the numbered deployment steps.

## 11. Build order and section map

The build order follows the bead dependencies. Bead OtherTongue-uei.67 must merge before or with the first `/api/v1` route (ADR-0015, follow-up 1). The first such route is sign-up, so uei.67 comes before uei.36.

```text
uei.67 ─┐
uei.35 ─┴─ uei.36 ── uei.37 ─┬─ uei.38
                             ├─ uei.39
                             ├─ uei.40 ─┐
                             ├─ uei.41 ─┼─ uei.45
                             └─ uei.44 ─┘
uei.35 ── uei.59 (also needs uei.56 and uei.57)
uei.35 ── fx8t.6 ── uei.37
```

| Bead | Builds | Sections |
|---|---|---|
| OtherTongue-uei.35 | Migration of 4.1; the username module; the `username_taken` error; the invite command and its log line | 3.1, 3.4 (invite code), 4.1, 8 (`username_taken`), 9 (`invite_created`), 10 |
| OtherTongue-uei.17 | Migration of 4.6; the security log module; the rows of the events that exist; the 90-day deletion | 4.5, 4.6, 9, 10 |
| OtherTongue-fx8t.6 | The `reviewer` role: its migration, the `Role` enum in the OpenAPI document, and the function that gives the `student` role at sign-up | 4.1, 5.1, 5.2 (step 5.2) |
| OtherTongue-uei.36 | Sign-up without the session, email verification and recovery codes (`SessionInfo` without `recovery_codes_left`); password rules; breached list; hash queue; the auth router with its body limit and `Cache-Control`; new error codes | 2, 3.2, 3.3, 3.5, 5.0, 5.1, 5.2, 6.3, 8 |
| OtherTongue-uei.37 | Migration of 4.2; cookies; the session at sign-up (5.2, step 5.6); login; logout; session route; `CurrentUser`; the public-route test; the cleanup task; `OT_PUBLIC_ORIGIN` required | 3.4, 4.2, 4.5, 5.3, 5.4, 5.5, 7, 9 |
| OtherTongue-uei.38 | `Origin` check; `Cache-Control` on all `/api/`; the Caddy header split | 5.11 |
| OtherTongue-uei.39 | Client IP and `OT_TRUSTED_PROXY`; all limits; the limit tests. Each refusal goes to the security log module, which limits the rows (section 9, rule 4). | 6, 9 (`rate_limited`) |
| OtherTongue-uei.40 | Migration of 4.3; codes at sign-up; recover; new set; `recovery_codes_left` | 4.3, 5.1, 5.6 |
| OtherTongue-uei.41 | Migration of 4.4; verification at sign-up; email route; verify; reset request and confirm | 4.4, 4.5, 5.7, 5.8, 5.9, 5.10 |
| OtherTongue-uei.44 | Sign-up, sign-in and sign-out screens; session state | 5.1, 5.2, 5.3, 5.4, 5.5, 6.5 (rule 4), 8 |
| OtherTongue-uei.45 | Codes screen; recover; reset request; new password from the link | 5.1, 5.6, 5.10, 6.5 (rule 4), 8 |
| OtherTongue-uei.59 | The invite command in the numbered deployment steps | 10 |
| OtherTongue-uei.46 (sync) | Uses `CurrentUser` | 7.2 |
| OtherTongue-uei.56 (Compose) | The Caddy and Compose side of the client IP | 6.1, rule 5 |

**Doc updates in the same PR** (hard rule 9 in [factory.md](../factory.md)):

| Bead | Doc | Change |
|---|---|---|
| OtherTongue-uei.35 | [deploy.md](../deploy.md), [configuration.md](../configuration.md) | How the owner makes an invite code; the settings that the command reads (section 10). |
| OtherTongue-uei.17 | [deploy.md](../deploy.md) | The invite command also writes the security log (section 10). |
| OtherTongue-uei.37 | [configuration.md](../configuration.md) | Move `OT_PUBLIC_ORIGIN` from "Mail" to "API" and mark it required (section 7.1). |
| OtherTongue-uei.38 | [deploy.md](../deploy.md) | In the list of what Caddy does: the API sets `Cache-Control: no-store` on `/api/`, and Caddy sets `Referrer-Policy: no-referrer` on `/reset-password` and `/verify-email` (section 5.11). |
| OtherTongue-uei.39 | [configuration.md](../configuration.md) | Add `OT_TRUSTED_PROXY` and the start warning of section 6.1, rule 1. |
| OtherTongue-uei.56 | [configuration.md](../configuration.md), [deploy.md](../deploy.md) | The fixed Caddy address and the `/api` block (section 6.1, rule 5). |
| OtherTongue-uei.59 | [deploy.md](../deploy.md) | The invite command in the numbered deployment steps (section 10). |

**Test cases that the beads must add** (besides their acceptance criteria):

| Case | Expected | Bead |
|---|---|---|
| `Straße`, then `STRASSE` | `409 username_taken` | uei.35 |
| A look-alike of `admin` in another script | `422 invalid_username` | uei.36 |
| `adm1n`, `r00t`, `adrnin`, `he1p` | `422 invalid_username` (section 3.1, rule 8) | uei.36 |
| `రవి` (Telugu only) | `201` | uei.36 |
| `రవిkumar` (Telugu and Latin) | `422 invalid_username` | uei.36 |
| A 1,025-byte password | `422 weak_password`, no hash | uei.36 |
| A breached password in uppercase | `422 weak_password` | uei.36 |
| Sign-up with a taken username and a valid invite | `409`; the invite stays unused | uei.36 |
| A session after 30 days idle, and after 90 days | `401 unauthenticated`; the row is gone | uei.37 |
| Login with an old session cookie | The old row is deleted | uei.37 |
| A wrong-format invite code, recovery code or token | Same answer as a wrong value | uei.36, uei.40, uei.41 |
| Recover with a weak new password | `422`; the code still works | uei.40 |
| Recover with a wrong code | `400 invalid_recovery`; no hash | uei.40 |
| Reset confirm with a weak new password | `422`; the token still works | uei.41 |
| A reset token after an address change | `400 invalid_token` | uei.41 |
| A verification token from before a password reset | `400 invalid_token`; `pending_email` is null | uei.41 |
| Two accounts verify the same address | The second gets `400 invalid_token` | uei.41 |
| `reset/request` with both fields | `422 invalid_body` | uei.41 |
| A known-device cookie of another user at the cap | Refused | uei.39 |

## 12. Differences from ADR-0004 and answered questions

Differences from ADR-0004:

1. A `401` has the code `unauthenticated` (login keeps `invalid_credentials`).
2. Login, recover and reset confirm return `200` with `SessionInfo`. ADR-0004 gives `204` for recover and reset confirm. Then the app gets `user_id` with no second request. Sign-up returns `{"session", "recovery_codes"}`.
3. New: `422 invalid_email`; `503 busy` on reset confirm (it hashes); `413` from the 16 KiB body limit; `429 rate_limited` on email verify.
4. New column `users.last_sign_in_at`, for ADR-0004 D8.
5. Logout takes the body `{}`, so that each `POST` has a JSON body (ADR-0004 section 5, layer 2).
6. Each route that starts a session sets a known-device cookie, not only login. ADR-0004 section 6 says "each successful sign-in". Sign-up, recover and reset confirm also start a session.
7. The sign-in delay of ADR-0004 section 6 is a refusal with `429 rate_limited` and `Retry-After`. The API does not hold the request open (section 6.2).
8. `sessions` has no `reauth_at` and no `user_agent_summary` (ADR-0004 section 4). See section 4.2 and question S3.
9. `POST /api/v1/auth/password` and `POST /api/v1/auth/logout-all` are not in Alpha 1 (question S1).
10. A reserved name also blocks its look-alikes with digits (section 3.1, rule 8, check 2). ADR-0004 section 1 names the skeleton check only.
11. A fourth role, `reviewer`, for the native speaker review portal (epic OtherTongue-fx8t). ADR-0004 section 7 lists three roles. It is in the enum from the start, because a later value needs a new API prefix (ADR-0015 section 2, rule 2).
12. An addition to ADR-0004 section 3, row "Reset confirm": a reset confirm also deletes all open verification and reset tokens of the user. It also sets `pending_email` to null (section 5.10, step 6). Recover does the same (section 5.6, step 6), because it is also a password reset. Without this, a person with the old password could use an open verification link to change the address.

Questions for the human. On 2026-12-10, the human answered all three with the default (bead OtherTongue-uei.74): "I agree with the recommendations for S1, S2, and S3 and accept the auth spec".

| # | Question | Default (recommended) | Answer |
|---|---|---|---|
| S1 | Do password change and "sign out on all devices" ship in Alpha 1? No bead builds them. | No. Recover and reset confirm already end all sessions and set a new password. File one bead for both before the open beta. | Default, 2026-12-10. The bead is OtherTongue-m6ky. |
| S2 | Which breached-password list goes into the image? The licence must allow it. | A public list of the most common passwords (about 100,000 entries) with a permissive licence. Bead uei.36 records the source and licence. `legal-privacy` checks it before the merge. | Default, 2026-12-10 |
| S3 | Does `sessions` store `user_agent_summary` (ADR-0004 section 4)? | No, not in Alpha 1. No route shows it, and `legal-privacy` has not reviewed it. Add it with a device list later. | Default, 2026-12-10 |

## Links

- [ADR-0004](../adr/0004-authentication-and-sessions.md): sign-in, sessions, roles
- [ADR-0015](../adr/0015-api-versioning.md): `/api/v1` and `update_required`
- [ADR-0002](../adr/0002-offline-storage-and-sync.md): `currentUserId`, sign-out, sync on `401`
- [ADR-0005](../adr/0005-hosting-deployment-and-tls.md) and [ADR-0013](../adr/0013-tls-at-the-front-reverse-proxy.md): client IP, headers
- [configuration.md](../configuration.md): `OT_PUBLIC_ORIGIN`, mail settings; [building.md, Mail limits and operations](../building.md#mail-limits-and-operations)
- [specs/progress.md](progress.md) section 10: no learner event without a current user
