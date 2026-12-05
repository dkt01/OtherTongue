# Spike 0005: Passkeys across devices, with password fallback

- **Bead:** OtherTongue-iq3.11
- **Status:** Part 1 (prototype, desk research, automated checks) done. Part 2 (real-device tests by the human) is still to do. See [Device test protocol](#device-test-protocol).
- **Date:** 2026-12-05
- **Prototype:** [spikes/passkey/](../../spikes/passkey/README.md) (throwaway, in-memory)
- **Feeds:** the auth and sessions ADR, and the hosting and TLS ADR.

Claims marked **(unverified)** come from memory or from one source. A device test or a second source must confirm them before the ADR depends on them.

## 1. Summary

1. webauthn-rs 0.6.2 works for passkey registration, login with a username, and usernameless login (discoverable credentials, including autofill). A Chrome virtual authenticator passed 13 of 13 end-to-end checks.
2. **Gotcha:** the webauthn-rs passkey API asks for `residentKey: "discouraged"`. Usernameless login needs a discoverable credential. The ADR must decide how to request one (section 4.3).
3. **Domain:** a passkey is bound to its RP ID for ever. Recommendation: use RP ID `othertongue.net` from the first real user. Point a subdomain of `othertongue.net` at the NAS. Do not use a DuckDNS RP ID for real users (section 5).
4. Recovery when a user loses all passkeys: verified email reset or one-time recovery codes. Each account must have at least one of these (section 8).
5. Real-device results on iOS, Android, Windows and macOS are still needed. Phones cannot open `localhost` on the PC. Use an HTTPS tunnel or wait for the NAS deployment (section 10).

## 2. What the prototype does

| Feature | Status | Evidence |
|---|---|---|
| Create account with a passkey | Works | Virtual authenticator check |
| Add a second passkey to an account (same authenticator is excluded) | Works | Virtual authenticator check (`InvalidStateError` for the excluded one) |
| Log in with username + passkey | Works | Virtual authenticator check, also with a different letter case |
| Log in with no username (discoverable credential, modal dialog) | Works | Virtual authenticator check |
| Log in with passkey autofill (conditional UI) | Works | Virtual authenticator check. A real browser shows the passkey in the autofill list first. |
| Usernameless login with a non-discoverable credential | Fails, as expected | Virtual authenticator check |
| Password signup, password login, set password while logged in | Works | Virtual authenticator check and `curl` |
| Lost passkey: passkey login fails, password login still works | Works | Virtual authenticator check |
| Username rules (case folding, NFKC, confusables) | Works | 11 unit tests, `curl` |
| argon2id hash and verify | Works | 8 unit tests |
| Single-use, expiring ceremony state | Works | 7 unit tests |
| RP ID and cookie rules | Works | 5 unit tests |
| Origin header check on every POST | Works | `curl` (no Origin or a wrong Origin gives `403 bad_origin`) |
| Real phones and desktops | **Not tested** | Section 10 |

Automated results on 2026-12-05 (Windows 11, rustc 1.100.1, Chrome stable, headless):

- `cargo test`: `test result: ok. 31 passed; 0 failed`
- `node e2e/virtual-authenticator.mjs`: `13/13 checks passed`

Not in the prototype: email reset, recovery codes, rate limits, persistent storage, step-up re-authentication, account deletion. These are production work.

## 3. webauthn-rs: version, licence, maintenance

| Item | Value | Source |
|---|---|---|
| Crate | `webauthn-rs` 0.6.2, released 2026-10-31 | [crates.io API](https://crates.io/api/v1/crates/webauthn-rs) |
| Earlier line | 0.5.5 (2026-04-30) still gets fixes | crates.io API |
| Licence | MPL-2.0 | [GitHub repository](https://github.com/kanidm/webauthn-rs), `cargo info` |
| Maintainer | The Kanidm project | GitHub repository |
| Activity | Commits on 2026-12-03, 2026-12-04 and 2026-12-05 | [commit list](https://github.com/kanidm/webauthn-rs/commits/master) |
| Downloads | About 10.7 million in total | crates.io API |
| Audit | README states a security audit by SUSE product security. Date and scope not checked **(unverified)**. | GitHub README |
| Crypto | RustCrypto since 0.6.0. No OpenSSL on Windows: the spike built with MSVC and no extra system libraries. | README, local build |
| MSRV | Rust 1.89 | `cargo info` |

**Licence note for `legal-privacy`:** MPL-2.0 is file-level copyleft. We use the crate without changes, so our BSD-3-Clause code is not affected. If we patch webauthn-rs files, we must publish those patched files under MPL-2.0. This is a low risk.

**Crate features used:** `conditional-ui` (needed for the discoverable login functions). The default feature `attestation` stays on but we do not use it.

## 4. Library behaviour that the ADR must know

### 4.1 Passkey defaults (from the 0.6.2 source)

`start_passkey_registration()` sends these options. The JSON below is from the running spike.

```json
"authenticatorSelection": { "residentKey": "discouraged", "requireResidentKey": false, "userVerification": "required" },
"attestation": "none",
"extensions": { "credentialProtectionPolicy": "userVerificationRequired", "credProps": true, "uvm": true }
```

- Algorithms offered: ES256 (-7), ES384 (-35), RS256 (-257).
- Login (`start_passkey_authentication`) requires user verification.
- webauthn-rs rejects a login if the signature counter goes backwards (possible cloned authenticator). Synced passkeys use counter 0, and the library accepts that.
- After each login, call `Passkey::update_credential()` and store the result. It updates the counter and the backup flags.

### 4.2 Discoverable (usernameless) login

- `start_discoverable_authentication()` exists behind the `conditional-ui` feature. It sends an empty `allowCredentials` list.
- It **always** sets `mediation: "conditional"` in the options. For a "Sign in with a passkey" button (modal dialog), the client must remove `mediation`. For autofill, the client keeps it. The spike does both from one endpoint.
- `identify_discoverable_authentication()` returns the user handle (our user UUID) and the credential ID. Then `finish_discoverable_authentication_v2()` checks the signature against that one stored passkey. The spike also checks that the credential ID belongs to that user.

### 4.3 Gotcha: `residentKey: "discouraged"`

A credential must be discoverable for usernameless login and autofill. With `"discouraged"`:

- A security key without free resident-key slots makes a non-discoverable credential. The spike confirmed that usernameless login then fails and username login works.
- Platform password managers (iCloud Keychain, Google Password Manager, Windows Hello) often make discoverable credentials anyway **(unverified, device test T11)**. Android behaviour with `"discouraged"` is the main unknown **(unverified)**.

The spike page has a checkbox. When it is on, the client changes `residentKey` to `"preferred"` before it calls `navigator.credentials.create()`. webauthn-rs does not check this field when it finishes registration, so this works. It is a spike shortcut: the server cannot enforce it.

Options for production:

| Option | Advantages | Disadvantages |
|---|---|---|
| A. Username first. Autofill is an extra. Keep the library default. | No library change. Works with every credential. | Usernameless login fails for some credentials. The username step reveals which usernames have passkeys (enumeration). |
| B. Build registration options with `webauthn-rs-core` (`WebauthnCore::new_challenge_register_builder(...).require_resident_key(...)`) | Server controls the value. | `WebauthnCore::new_unsafe_experts_only` is an "experts only" API. More code to review. |
| C. Ask upstream for a `residentKey` option on the passkey API, and use B until it ships. | Clean long-term result. | Depends on upstream timing. |
| D. Client changes the value (spike method) | No server code. | Server cannot enforce it. A reviewer can miss it. |

**Recommendation:** option A for the login flow (username field with `autocomplete="username webauthn"`, plus a "Sign in with a passkey" button). Add option B or C to request `"preferred"`. Decide after the device tests show what Android does with `"discouraged"`.

### 4.4 Ceremony state storage

- `PasskeyRegistration`, `PasskeyAuthentication` and `DiscoverableAuthentication` are **not** serialisable by default. The feature `danger-allow-state-serialisation` turns serialisation on.
- The "danger" is client-side storage (for example a cookie), which allows replay. Server-side storage in PostgreSQL is safe if each row is single-use and expires.
- One API process on the NAS can keep ceremony state in memory (as the spike does). A restart then cancels only the ceremonies in progress.
- **Recommendation:** use a PostgreSQL table with `expires_at`. Delete the row with `DELETE ... RETURNING` to make it single-use. This survives restarts and works with more than one API process later.
- `Passkey` is serialisable without any feature. Store it as JSONB, plus the credential ID in its own unique column.

## 5. RP ID and origin rules

### 5.1 Rules

1. The RP ID is a domain name. It cannot be an IP address. It cannot include a scheme or a port.
2. The RP ID must be equal to the page host, or a registrable parent of it. For example, RP ID `othertongue.net` works for `https://app.othertongue.net`.
3. The RP ID cannot be a public suffix. The browser uses the [Public Suffix List](https://publicsuffix.org/list/public_suffix_list.dat) (PSL).
4. The page must be a secure context: HTTPS with a valid certificate, or `http://localhost`.
5. webauthn-rs also checks the exact origin (scheme, host, port) against its allowed list. `allow_subdomains` is off by default. Keep it off.
6. A passkey works only for the RP ID that made it. A new RP ID needs a new passkey. The password and the account data are not affected.

The spike unit tests check rules 1, 2 and 5 in webauthn-rs.

### 5.2 The three environments

| Environment | Origin | RP ID | Notes |
|---|---|---|---|
| Local development | `http://localhost:8080` | `localhost` | Secure context without TLS. `127.0.0.1` fails (rule 1). Phones on the LAN cannot use it. Test passkeys stay in the developer's password manager: delete them after tests. |
| NAS with DuckDNS | `https://<name>.duckdns.org` | `<name>.duckdns.org` (the full host) | `duckdns.org` is on the PSL (line checked 2026-12-05). The RP ID must be the full host. A passkey made here never works on `othertongue.net` without Related Origin Requests. |
| Final domain | `https://app.othertongue.net` (example) | `othertongue.net` | Works for every subdomain we control, so the app can move between subdomains or hosts and keep its passkeys. Do not give a subdomain to anyone else, because every subdomain can ask for logins with this RP ID. |

### 5.3 What happens when the domain changes

Passkeys made with RP ID `<name>.duckdns.org` do not work for RP ID `othertongue.net`. After a move, each user must log in another way (password or email recovery) and make a new passkey. The old passkey stays in the user's password manager as an orphan.

**Related Origin Requests (ROR)** can bridge this. The new site calls WebAuthn with the old RP ID. The browser fetches `https://<old RP ID>/.well-known/webauthn` (JSON, `{"origins": [...]}`, `Content-Type: application/json`). If the new origin is in the list, the browser allows the call. Sources: [passkeys.dev](https://passkeys.dev/docs/advanced/related-origins/), [web.dev](https://web.dev/articles/webauthn-related-origin-requests).

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. One RP ID (`othertongue.net`) from the first real user.** The NAS answers on a subdomain, for example `app.othertongue.net` as a CNAME to `<name>.duckdns.org`. Caddy gets the certificate for that name. | No migration. Passkeys survive a move from the NAS to the cloud. Simple code: one RP ID. | We must own the domain and set DNS before gate G2. CNAME plus Let's Encrypt on the NAS must be checked in the hosting ADR **(unverified)**. |
| B. DuckDNS RP ID now, ROR after the move | Users keep their old passkeys. | The DuckDNS host must serve `/.well-known/webauthn` for ever. If we lose the DuckDNS name, the new owner controls our old RP ID and can phish those passkeys. Firefox support is unclear: web.dev says "still considering" (January 2026), one vendor blog says Firefox 152 **(unverified)**. Server must store the RP ID of each passkey and choose it at login (username first). Clients without ROR need a fallback anyway. |
| C. DuckDNS RP ID for testers only. Delete all passkeys at the move. | No extra work now. | Every tester must re-enrol. Each tester must have a password or verified email first. |

**Recommendation:** option A. If the domain is not ready before the first real users, use option C and allow only testers. Do not use option B. The human must confirm that we own `othertongue.net` and can add DNS records (decision bead `OtherTongue-bsw`).

## 6. Attestation

| Option | Advantages | Disadvantages |
|---|---|---|
| **`none` (webauthn-rs passkey default)** | No device data is sent, so it is better for privacy. Synced passkeys (Apple, Google) send no useful attestation anyway. No vendor list to maintain. | We cannot limit login to certified devices. |
| `direct` / `enterprise` with an allow-list (`start_attested_passkey_registration`) | Can limit login to known hardware. | Blocks most synced passkeys. Privacy cost. A CA list to maintain. Not needed for a language app. |

**Recommendation:** `none` for all users. Look at this again only if a staff role (content admin) later needs hardware keys.

## 7. User verification policy

- webauthn-rs passkeys require user verification (`userVerification: "required"`) at registration and at login. The device asks for a biometric, a device PIN or a security-key PIN.
- A passkey with user verification is two factors in one step (device + biometric or PIN). Do not ask for a second factor after a passkey login.
- A security key that has no PIN set fails. The browser then asks the user to set a PIN **(unverified, device test T6)**.
- **Recommendation:** keep `required`. Do not enable the `danger-user-presence-only-security-keys` feature.

## 8. Account recovery when a user loses all passkeys

Synced passkeys (iCloud Keychain, Google Password Manager, other password managers) make total loss less common. A user who has only one device-bound passkey can still lose it.

| Path | How it works | Threats | Mitigations |
|---|---|---|---|
| **Verified email reset** (in plan.md) | User asks for a reset. Server emails a single-use link. Link opens a recovery session. | Account security becomes email security. Phishing of the link. Username or email enumeration. Mail provider can read the link. | Token: 256-bit random, store only its SHA-256, single use, expires in 30 min. Same response for known and unknown addresses. Rate limit per IP and per account. Email a notice after recovery. |
| **Recovery codes** | Show 10 one-time codes at signup (each about 60 bits, base32). Store only hashes. | Users lose them. A stolen code skips all other factors. | Hash each code. Each code works once. User can make a new set (old set stops working). Rate limit. |
| **Password** (optional fallback) | User logs in with the password, then adds a new passkey. | Phishing. Password reuse. Credential stuffing. | argon2id, length 15 or more if it is the only factor (NIST SP 800-63B rev. 4) **(unverified)**, check against breached-password lists, rate limits. |
| **Second passkey** | User registers a passkey on a second device or a security key. | None new. | Prompt the user to add a second passkey after signup. |
| Manual recovery by the operator | Operator checks identity by hand. | Social engineering. One maintainer, no process. | **Do not offer** at launch. |

**Recommendation:**

1. At signup, each account must have at least one recovery path: a verified email or a saved set of recovery codes. Email is optional for privacy, so recovery codes are the path for users who give no email.
2. A recovery (email link or recovery code) gives a **restricted recovery session**. It can only add a passkey or set a password. It cannot change the email or delete the account.
3. After recovery: revoke all other sessions. Send a notice to the account email (if any).
4. Tell users that whoever controls their email can recover their account.
5. `legal-privacy` must review email storage (personal data) and the minimum-age question before G2.

## 9. Session design notes (input to the ADR)

| Item | Recommendation |
|---|---|
| Token | 256 bits from the OS CSPRNG. The cookie holds the token. The database stores only SHA-256(token). A database leak then does not give live sessions. |
| Table | `sessions(id_hash bytea primary key, user_id, created_at, last_seen_at, expires_at, auth_method, user_agent_summary)`. |
| Cookie | `__Host-ot_session`; `Secure`; `HttpOnly`; `SameSite=Lax`; `Path=/`; no `Domain`. The `__Host-` prefix needs HTTPS. Local development over `http://localhost` needs a different cookie name, or Caddy with a local certificate. The spike uses `ot_session` without `Secure` on HTTP. |
| Lifetime | Idle timeout 30 days. Absolute limit 90 days. Update `last_seen_at` at most once each hour, so reads do not become writes. A learning PWA on a phone needs long sessions. |
| Rotation | New token at each login and at each recovery. This stops session fixation. The spike does this. |
| Step-up | Ask for a fresh passkey or password check (within 10 minutes) before: add or remove a passkey, set a password, change email, make recovery codes, delete the account. The spike does not do this (`/api/password/set`). |
| Revocation | "Sign out on all devices" deletes all sessions of the user. Password change and recovery do this too. |
| CSRF | Three layers: `SameSite=Lax`; JSON request bodies only (a cross-site JSON POST needs a CORS preflight, which the API refuses); and an `Origin` header check on each non-GET request. The spike does all three. |
| Offline PWA | Queued events keep their client event IDs. If sync gets `401`, the app asks the user to log in. Then it sends the queue again. The server ignores duplicates. |
| Rate limits | Per IP and per account on: login start, password login, reset request, recovery-code use. |
| argon2 load | One hash uses 19 MiB and about 0.1 s or more of CPU. Limit parallel hashes with a semaphore (for example 2 on the NAS). Run hashes in `spawn_blocking`. Benchmark the parameters on the NAS CPU. |
| Enumeration | Signup must say "username taken", so some enumeration is unavoidable. Password login uses a dummy hash for unknown users so the timing is similar (the spike does this). Username-first passkey login reveals which usernames have passkeys. Rate limits reduce the harm. |
| Logs | Log user IDs, not usernames, passwords, tokens or credential IDs. |

### Username rules (tested in the spike)

1. Trim, NFKC, Unicode default case folding, NFKC again (close to `toNFKC_Casefold`). Example: `Straße`, `STRASSE` and full-width `ＳＴＲＡＳＳＥ` give the same name.
2. Length 3 to 32 code points after normalization.
3. Each character must be "Allowed" in the UTS #39 General Security Profile, or one of `_ - .`. This rejects spaces, emoji, symbols, ZWJ and ZWNJ.
4. A separator cannot be first or last.
5. One script only (UTS #39). Digits and separators are "Common", so `రవి_99` passes. `r` + Cyrillic `а` + `vi` fails. Latin mixed with Telugu fails.
6. Store a UTS #39 confusable skeleton in a unique column. `paypal`, `paypa1` and all-Cyrillic `раура1` then cannot all exist.
7. Show the name as the user typed it (trimmed). Use the canonical form only for lookups.

**Telugu note:** some Telugu text uses ZWNJ to choose a glyph form. Rule 3 rejects it. The `te-reviewer` agent and the native speaker must confirm that this is acceptable for usernames **(unverified)**.

**Production crates:** `icu_casemap` (ICU4X, maintained) for case folding, `unicode-normalization`, `unicode-security`. PostgreSQL must store the canonical name and the skeleton in `text` columns with unique indexes. Do not depend on database collation for this.

## 10. Device test protocol

### 10.1 Before you start

1. Read all steps for one device before you start.
2. Use test usernames only, for example `spike-ios-1`. Do not use a real password.
3. The server keeps data in memory. If you restart it, all accounts are lost.
4. After the tests, delete the test passkeys from each password manager (section 10.6).

### 10.2 Choose how the phone reaches the server

**Note:** a phone cannot open `http://localhost:8080` on the PC. `localhost` on the phone is the phone itself. A LAN IP such as `http://192.168.1.20:8080` also fails: it is not a secure context, and an IP is not a valid RP ID.

| Option | What you need | Advantages | Disadvantages |
|---|---|---|---|
| **1. Cloudflare quick tunnel (recommended for phones)** | `cloudflared` on the PC | Public HTTPS with a valid certificate in one command. No account. | Traffic goes through Cloudflare (test data only). The host name changes at each start, so passkeys from an earlier run become orphans. |
| 2. Tailscale Serve | Tailscale on the PC and on the phone. HTTPS certificates enabled for the tailnet. | Private (only your devices). Host name is stable. | Setup takes longer. Exact CLI flags change between versions **(unverified)**. |
| 3. LAN certificate (mkcert + Caddy) | Local CA installed and trusted on each phone, a LAN host name, Caddy in front of the spike | No third party. | iOS needs a profile and a manual trust step. Android Chrome trust of user CAs for WebAuthn is not confirmed **(unverified)**. Most work. Not recommended. |
| 4. Wait for the NAS deployment | DuckDNS name, Caddy with TLS | The real setup. | Waits for gate G2 work. RP ID is the DuckDNS host (see section 5). |

**Option 1 steps (Windows):**

1. Install cloudflared: `winget install --id Cloudflare.cloudflared`.
2. In a terminal, start the tunnel: `cloudflared tunnel --url http://localhost:8080`.
3. Copy the `https://<words>.trycloudflare.com` address from the output.
4. In a second terminal, go to `spikes/passkey`.
5. Start the spike with that host. Replace `HOST` with the host only (no `https://`):

   ```bash
   OT_RP_ID=HOST OT_RP_ORIGIN=https://HOST cargo run
   ```

   In PowerShell: `$env:OT_RP_ID="HOST"; $env:OT_RP_ORIGIN="https://HOST"; cargo run`.
6. Open `https://HOST` on the phone and on the desktop. Both now use the same RP ID, so sync tests (T8) work.

**Option 2 steps:** run `tailscale serve 8080` on the PC (check `tailscale serve --help` for your version). Use the `https://<machine>.<tailnet>.ts.net` address as `HOST` in step 5 above.

**Desktop only:** for desktop browsers on the same PC, `cargo run` with no variables and `http://localhost:8080` is enough. Test T7 (phone as authenticator through a QR code) also works this way.

### 10.3 Record the device

For each device, write one row:

| Device | OS version | Browser and version | Password manager | Hosting option | Tester | Date |
|---|---|---|---|---|---|---|
| iPhone | | Safari | | | | |
| Android phone | | Chrome | | | | |
| Windows PC | | Chrome or Edge | | | | |
| Mac | | Safari | | | | |
| Mac | | Chrome | | | | |
| (optional) any | | Firefox | | | | |

### 10.4 Tests

On each page there is a **Log** and a **Device capabilities** box. After each test, write the result in the table. If a test fails, tap **Copy capabilities and log**. Paste the text into the bead as a comment (`bd comments add OtherTongue-iq3.11 "..."`).

| ID | Steps | Expected result |
|---|---|---|
| T1 | Open the page. Read **Device capabilities**. | `secureContext: true`, `webauthn: true`. Record `platformAuthenticator`, `conditionalMediation` and `clientCapabilities`. |
| T2 | In **2. Create an account**, type `spike-<device>-1`. Keep the checkbox on. Tap **Create account with passkey**. Complete the device prompt. | Status shows "signed in". Log shows `credProps_rk`. Record where the passkey was saved (iCloud Keychain, Google Password Manager, Windows Hello, security key, other). |
| T3 | Tap **Sign out**. Tap **Sign in with passkey (no username)**. Choose the passkey. | Status shows "signed in". |
| T4 | Tap **Sign out**. Reload the page. Tap the **Username** field in section 1. | The passkey shows in the autofill list or keyboard bar. Choosing it signs you in. Record "no autofill" if nothing shows. |
| T5 | Tap **Sign out**. Type the username in capitals. Tap **Sign in with passkey (username above)**. | Status shows "signed in". |
| T6 | While signed in, tap **Add another passkey to this account**. Use a different authenticator (a security key, or "use a phone" with a QR code). | Status shows `passkeys: 2`. If you use the same authenticator again, the browser refuses. That is correct. |
| T7 | Desktop only. Sign out. Tap **Sign in with passkey (no username)**. Choose "use a phone or tablet". Scan the QR code with a phone that has a passkey for this RP ID. | Status shows "signed in". Bluetooth must be on, on both devices. |
| T8 | Sync. Make a passkey on device A (T2). On device B with the same Apple or Google account, open the same `HOST`. Do T3. | Device B signs in with the synced passkey. Needs option 1, 2 or 4 (same host on both). |
| T9 | While signed in, type a password (12 characters or more) in **Set or replace password**. Tap **Save password**. Sign out. Type the username and the password in section 1. Tap **Sign in with password**. | Status shows "signed in". The browser offers to save the password. Record if the browser mixes up the passkey and the password in autofill. |
| T10 | Sign out. Start T3. Cancel the device prompt. Then do T3 again. | Log shows `NotAllowedError`. The page still works. The second try signs in. |
| T11 | Make a new account `spike-<device>-2` with the checkbox **off** (library default `"discouraged"`). Sign out. Do T3 and then T5. | Record `credProps_rk`, where it was saved, and whether T3 (no username) works. This decides section 4.3. |
| T12 | Lost passkey. Delete the passkey of `spike-<device>-1` in the password manager (section 10.6). Do T3. Then do the password login from T9. | T3 fails or shows no passkey. The password login works. |
| T13 | Safari only (iOS and macOS). Note any message about a "user gesture" or any `NotAllowedError` in T2 or T3 that appears at once, before a prompt shows. | No such error. If it appears, Safari needs the WebAuthn call closer to the tap **(unverified risk)**. |

### 10.5 Results

Write **P** (pass), **F** (fail, add a note), **N/A**, or the value asked for.

| ID | iOS Safari | Android Chrome | Windows Chrome/Edge | macOS Safari | macOS Chrome | Firefox (optional) |
|---|---|---|---|---|---|---|
| T1 platformAuthenticator / conditionalMediation | | | | | | |
| T2 register (where saved, `credProps_rk`) | | | | | | |
| T3 usernameless login | | | | | | |
| T4 autofill | | | | | | |
| T5 username login (capitals) | | | | | | |
| T6 second passkey | | | | | | |
| T7 phone via QR (desktop only) | N/A | N/A | | | | |
| T8 sync to second device | | | | | | |
| T9 password fallback | | | | | | |
| T10 cancel and retry | | | | | | |
| T11 `"discouraged"`: `credProps_rk` / usernameless works | | | | | | |
| T12 lost passkey, then password | | | | | | |
| T13 Safari gesture issue | | N/A | N/A | | N/A | N/A |

Notes and gotchas found on devices:

| Device | Test | What happened | Log pasted in bead (yes/no) |
|---|---|---|---|
| | | | |

### 10.6 Clean up test passkeys

| Platform | Where to delete |
|---|---|
| iOS | Settings > Passwords (or the Passwords app). Search for the host. Delete the entry. |
| macOS | System Settings > Passwords (or the Passwords app). |
| Android | Google Password Manager (Settings > Google > Autofill > Google Password Manager, or passwords.google.com). |
| Windows | Settings > Accounts > Passkeys. |
| Chrome desktop | `chrome://password-manager/passwords`. |
| Security key | The vendor tool, or Chrome `chrome://settings/securityKeys`. |

The exact menu names change between OS versions **(unverified)**.

## 11. Gotchas found so far

1. webauthn-rs passkey registration sends `residentKey: "discouraged"` (section 4.3).
2. `start_discoverable_authentication()` forces `mediation: "conditional"`. Remove it on the client for a button flow.
3. Ceremony state needs the `danger-allow-state-serialisation` feature to go into PostgreSQL (section 4.4).
4. `http://127.0.0.1` fails. Use `http://localhost`.
5. `duckdns.org`, `trycloudflare.com`, `ts.net`, `ngrok.app` and `ngrok-free.app` are all on the PSL. The RP ID must be the full host for each.
6. The webauthn-rs JSON uses base64url strings. The spike converts them by hand in JavaScript. `PublicKeyCredential.parseCreationOptionsFromJSON()` would remove this code, but older Safari versions do not have it **(unverified)**.
7. Test passkeys stay in the testers' password managers. Clean them up.
8. In a headless browser, a virtual authenticator answers a pending autofill request at once. The e2e script turns autofill off (`?noautofill`) for the button tests.

## 12. Next steps

1. The human runs section 10 and fills section 10.5.
2. The human decides the domain question (section 5.3). See bead `OtherTongue-bsw`.
3. `architect-backend` writes the auth and sessions ADR from sections 4 to 9 and the device results.
4. `security` reviews the ADR (threat model for recovery and sessions).
5. `legal-privacy` reviews email storage for recovery, and the MPL-2.0 note.

## Sources

- webauthn-rs: [GitHub](https://github.com/kanidm/webauthn-rs) · [commits](https://github.com/kanidm/webauthn-rs/commits/master) · [crates.io API](https://crates.io/api/v1/crates/webauthn-rs) · [docs.rs 0.6.2](https://docs.rs/webauthn-rs/0.6.2) · source of `webauthn-rs` 0.6.2 and `webauthn-rs-core` 0.6.2 (read locally)
- Related Origin Requests: [passkeys.dev](https://passkeys.dev/docs/advanced/related-origins/) · [web.dev](https://web.dev/articles/webauthn-related-origin-requests) · [Chrome 129 blog (hints, ROR, JSON)](https://developer.chrome.com/blog/passkeys-updates-chrome-129?hl=en) · [MojoAuth blog (Firefox claim, unverified)](https://mojoauth.com/blog/related-origin-requests-passkeys-across-cctlds)
- [Public Suffix List](https://publicsuffix.org/list/public_suffix_list.dat) (checked 2026-12-05)
- [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) (argon2id m=19456, t=2, p=1)
- [UTS #39 Unicode Security Mechanisms](https://www.unicode.org/reports/tr39/) · [RFC 8265 PRECIS usernames](https://www.rfc-editor.org/rfc/rfc8265)
- [NIST SP 800-63B](https://pages.nist.gov/800-63-4/sp800-63b.html)
