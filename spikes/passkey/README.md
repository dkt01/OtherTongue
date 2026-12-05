# Passkey spike (OtherTongue-iq3.11)

Throwaway prototype. **Not production auth.** All data is in memory and is lost when the server stops. Do not use a real password.

Report and device test protocol: [docs/spikes/0005-passkeys.md](../../docs/spikes/0005-passkeys.md).

## Run on this computer

```bash
cd spikes/passkey
cargo run
```

Open <http://localhost:8080>. Use `localhost`, not `127.0.0.1`. WebAuthn does not accept an IP address as the relying party ID.

## Configuration

| Variable | Default | Use |
|---|---|---|
| `OT_RP_ID` | `localhost` | Relying party ID (a domain, no scheme, no port) |
| `OT_RP_ORIGIN` | `http://localhost:8080` | Exact origin that the browser shows |
| `OT_EXTRA_ORIGINS` | (none) | Extra allowed origins, comma-separated |
| `OT_BIND` | `127.0.0.1:8080` | Listen address |

Example for an HTTPS tunnel host `abc.trycloudflare.com`:

```bash
OT_RP_ID=abc.trycloudflare.com OT_RP_ORIGIN=https://abc.trycloudflare.com cargo run
```

## Checks

```bash
cargo fmt --check
cargo clippy -- -D warnings
cargo test
```

Optional browser check with a Chrome virtual authenticator (needs Chrome and Node): see the header of `e2e/virtual-authenticator.mjs`.

## What is in it

| File | Content |
|---|---|
| `src/app.rs` | Axum routes, in-memory users, passkey and password handlers, session cookie, Origin check |
| `src/username.rs` | NFKC + case folding, UTS #39 allowed characters, mixed-script check, confusable skeleton |
| `src/password.rs` | argon2id hash and verify (PHC strings), dummy hash for unknown users |
| `src/store.rs` | Single-use, expiring store for ceremony state and sessions |
| `static/` | Test page and plain JavaScript for the WebAuthn calls |
| `e2e/` | Playwright script that uses a Chrome DevTools virtual authenticator |
