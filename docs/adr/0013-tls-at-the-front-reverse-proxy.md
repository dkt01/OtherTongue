# ADR-0013: TLS at the front reverse proxy for the app host

- **Status:** Proposed. **The rule text is provisional.** The decision record (bead `--design` field) is not accepted yet. The skeptic answer and the human answers (Q1 to Q7) are pending. If an answer changes the record, this text changes too.
- **Date:** 2026-12-07
- **Deciders:** Project owner (human approver); architect-backend
- **Bead:** OtherTongue-ii2
- **Decision record:** in the `--design` field of the bead. Not accepted yet.
- **Spec:** none. This ADR is short. [docs/deploy.md](../deploy.md) has the steps.
- **Relation to other ADRs:** When it is accepted, this ADR supersedes the parts of [ADR-0005](0005-hosting-deployment-and-tls.md) that section 6 lists. All other parts of ADR-0005 stay in force.

## Context

ADR-0005 says that Caddy ends TLS for `app.othertongue.net`, gets its certificate through ACME DNS-01, and publishes host ports for 80 and 443. The human changed this:

| # | Decision | Source |
|---|---|---|
| F1 | A front reverse proxy owns public ports 80 and 443. | Human, 2026-12-06 ([docs/deploy.md](../deploy.md), "Router and home network") |
| F2 | The front reverse proxy ends TLS for the app host. It sends plain HTTP to Caddy on port 8081. Caddy has no certificate, no DNS plugin and no token. | Human, 2026-12-06 ("Let's do option 1"); [docs/deploy.md](../deploy.md), "Caddy behind the front proxy" |

The owner gave the current certificate settings of the proxy on 2026-12-07. The details stay in local beads. From these settings and the documentation of the proxy:

| # | Finding | Status |
|---|---|---|
| U1 | The proxy manages only one certificate itself. A second certificate is possible only if something else gets it: the proxy then reads the files from a path in its site config. | Found in the proxy documentation and its maintainers' answers |
| U2 | The current validation method of the proxy cannot prove `app.othertongue.net` without a third party in the path of the passkey origin. ADR-0005 section 4 keeps third parties out of that path. | Found in the proxy and plugin documentation |
| U3 | To add the app host to the certificate of the proxy, the owner must change the proxy's method. This replaces the existing certificate with a shared certificate. | Found in the proxy documentation |
| U4 | Does a file watch in the proxy see changed certificate files on the host file system? | Not confirmed. Section 1 has a fallback. |

The forces are the same as in ADR-0005: security first, then correctness, data integrity and simple operation on one host. The app host is the passkey origin for every user (ADR-0005 section 4). The PWA needs a valid certificate from the first user-facing build (ADR-0005 D2). Two more forces: do not change the owner's existing proxy setup more than necessary, and do not link `othertongue.net` with other names in certificate logs.

This ADR covers v1 only: the app host on the home host, for Alpha 0 and Alpha 1. The move to a cloud host (ADR-0005 section 8) is out of scope.

## Decision

The front reverse proxy ends TLS for the app host. A small ACME client service in our stack gets a separate Let's Encrypt certificate for `app.othertongue.net` only. The proxy reads that certificate in the site config of the app host and reloads it after each renewal. The proxy sends plain HTTP to Caddy over a Docker network that only the proxy and Caddy join. Caddy publishes no port.

### 1. Certificate

| Item | Value | Source |
|---|---|---|
| Who gets it | An ACME client service in our Compose stack. Use a pinned, widely used client image. Bead OtherTongue-6ym adds it. Caddy holds no certificate and runs no ACME client. | Proposed. Q2. |
| Who serves it | The front reverse proxy. The site config of the app host names the certificate and key files. The proxy's own certificate and its other site configs do not change. | F2; Proposed |
| Names | `app.othertongue.net` only. A separate certificate keeps the app host out of the CT log entries of other names. | Proposed |
| Issuer | Let's Encrypt only, because CAA allows only Let's Encrypt (section 4). | ADR-0005 section 3 |
| Files | The client writes the full chain and the key into one folder that the proxy reads. Only the user of the proxy and the client can read the key. The folder is not in this repository and not shared on the network. | Proposed |
| Staging test | Before the first production certificate, get a certificate from the Let's Encrypt staging endpoint. This avoids the production rate limits. | ADR-0005 section 3 |
| Reload | After each renewal, the proxy must load the new files. Use the file watch of the proxy if it sees the changed files (U4). Otherwise the host task scheduler reloads the proxy once each day. | Proposed |
| Renewal check | The CT monitor of bead OtherTongue-uei.16 shows each new certificate. After the first renewal, check from outside that the proxy serves the new expiry date. | Proposed |

The other choices, if the human rejects the ACME client service (Q2):

- **TLS passthrough by host name to Caddy.** The proxy sends the encrypted connection for the app host to Caddy without decrypting it. Caddy ends TLS as in ADR-0005. The proxy never sees plain traffic. But the proxy must then route all of port 443 by host name first. Every existing site moves behind that router, and each one loses the client address unless it gets the PROXY protocol. This reverses F2 and needs a new ADR.
- **A shared certificate.** The owner changes the method of the proxy and adds the app host to its certificate (U3). The certificate logs link `othertongue.net` to the other names for good. One renewal failure stops all the names.

### 2. Validation method of the ACME client

| Item | Value | Source |
|---|---|---|
| Recommended | DNS-01 at deSEC. The client reads a token from a secret file. The token can write only TXT records at `_acme-challenge.app` (ADR-0005 section 4). | ADR-0005 D2. Q3. |
| Alternative | HTTP-01 through the proxy. The proxy serves `/.well-known/acme-challenge/` for the app host on port 80 from a folder that the client writes. | Q3 |
| If DNS-01 fails | Bead OtherTongue-2gt tests DNS-01 with the scoped token and the chosen client against the staging endpoint. If the test fails, use HTTP-01. Do not make the token wider. Do not use a zone-wide token. Record the error (without the token) in bead OtherTongue-ii2. | Proposed |
| If HTTP-01 fails | Use the causes in [docs/deploy.md](../deploy.md), "What can go wrong". | Proposed |

Why DNS-01 for the client:

- It needs no change to how the proxy handles port 80. HTTP-01 needs a challenge location for the app host and a shared folder.
- The client can get the certificate before the proxy routes the app host. The first build does not wait for the proxy config.
- The token is in our stack, not in the proxy. It can write only one record set.

The cost of DNS-01: one more secret on the host. deSEC tokens can also read all record sets of the account ([docs/deploy.md](../deploy.md), "Tokens").

### 3. Trust boundary and the plain HTTP hop

The front reverse proxy ends TLS, so it sees every request and response in plain text. This includes passwords, session cookies and passkey messages. It can also read the private key of the app host. It is therefore part of the app's trusted base, like Caddy and the API. A fault in the proxy config can affect the app. The owner runs the proxy, so the rule "Third parties" in ADR-0005 section 4 still holds.

| Item | Value | Source |
|---|---|---|
| Network | One dedicated Docker network for the hop. Create it once by hand, with `internal` set and a small subnet. Both Compose files name it with `external: true`. Only the front reverse proxy and Caddy join it. The API, PostgreSQL and the ACME client are not on it. | Proposed. Q4. |
| Name | Caddy has a unique alias on that network, not the bare name `caddy`. The proxy sends requests to `http://<alias>:8081`. Bead OtherTongue-uei.53 sets the alias. | Proposed |
| Published port | Caddy publishes no host port. | Proposed. Supersedes ADR-0005 section 2. |
| Fallback | Only if the proxy uses the host network: publish 8081 on `127.0.0.1` only. In every other case, stop and ask the human. Never publish it on all addresses. Never forward it from the router. | Proposed |
| Headers | Caddy adds the security headers of ADR-0004 section 5 and HSTS. The front reverse proxy adds no security header for the app host and removes none. Check the response headers from outside after each proxy change ([docs/deploy.md](../deploy.md)). | [docs/deploy.md](../deploy.md) |
| TLS settings | For the app host, offer TLS 1.3, and TLS 1.2 only with ECDHE key exchange and AEAD ciphers. If the proxy sets these for the whole listener, do not change them for other names without the owner's decision. Record the gap in a bead. Check the result from outside with a TLS scanner. | Proposed |
| Access log | The proxy log for the app host holds no request body and no `Cookie`, `Authorization` or `Set-Cookie` header. The proxy keeps it for at most 14 days. | Proposed |
| Client IP (Alpha 1) | The front reverse proxy appends the client address to `X-Forwarded-For` and sets `X-Forwarded-Proto`. Caddy trusts these headers only from the proxy address (`trusted_proxies static <proxy address>` with `trusted_proxies_strict`). If the proxy has no fixed address, trust the subnet of the dedicated network. Only the two containers are in it, so it is not a broad range (ADR-0005 section 2). Caddy sends `X-Forwarded-For {client_ip}` to the API. The API trusts only Caddy (ADR-0005 section 2). | Proposed |
| Client IP in the fallback | With a port on `127.0.0.1`, every process on the host reaches Caddy from the same address. Caddy cannot tell the proxy from them. Ask the human before Alpha 1 turns on `/api` in that case. | Proposed |

Residual risks (accepted, not solved here):

- The owner keeps the host, Docker and the front reverse proxy patched. Their update state is outside this repository. A compromise of the host or the proxy exposes all app traffic and the key of the app host.
- The public A record points to a home connection. It shows the approximate location of the host.
- The proxy config is not in this repository.

### 4. CAA and the ACME account

| Item | Value | Source |
|---|---|---|
| CAA | Two CAA records at the apex `othertongue.net`: `issue "letsencrypt.org; accounturi=<client account URI>"` and `issuewild ";"` (no wildcard certificates). They also cover the landing site at the apex and each subdomain that has no CAA record of its own. A certificate for the landing site must come from the same account, or its account URI must be added. | ADR-0005 section 4; Proposed (`issuewild`). Q5. |
| Timing | Add CAA right after the first production certificate, when the account URI is known (ADR-0005 section 4, "CAA account URI"). Bead OtherTongue-uei.16. | Proposed (earlier than Alpha 1) |
| No `validationmethods` | Do not restrict the method in CAA. A restriction would block the fallback between DNS-01 and HTTP-01 until a CAA change. `accounturi` already limits issue to one account. | Proposed |
| Account | `accounturi` names the ACME account of our client service. It holds no certificate for other names. | Proposed |
| Account key | The account key is in a named volume of the client service, not in `caddy_data`. The ADR-0005 rules for `caddy_data` apply to this volume: back it up encrypted, and on a move or a loss, copy the key or add the new account URI to CAA first. | Supersedes ADR-0005 sections 4 and 5 (the `caddy_data` rows), for v1 |

### 5. Tokens

| Item | Value | Source |
|---|---|---|
| With DNS-01 | The ACME client uses the token. Rename it to `app-acme`: name a token for what it can change, not for its holder. Rename it in the deSEC panel (**Token management**). Change the name in `infra/dns/desec-setup.sh` and [docs/deploy.md](../deploy.md) in the same PR. Running the script does not rename a token. | Proposed. Q6. |
| With HTTP-01 | Delete the `caddy-acme` token in the deSEC panel. Remove it from `infra/dns/desec-setup.sh` and [docs/deploy.md](../deploy.md). | Proposed. Q6. |
| Follow-up | Bead OtherTongue-28d does one of the two rows after the human answers Q3 and Q6. | Proposed |
| DNS updater | Unchanged: the `home-ip-updater` token and the updater container (ADR-0005 section 4). | ADR-0005 D4 |

Note for ADR-0005 section 4: the updater is a short script, not a ready image. The script calls the deSEC API with the scoped token from a file, and our tests cover it ([docs/deploy.md](../deploy.md), "Image").

### 6. Parts of ADR-0005 that this ADR supersedes

| ADR-0005 part | New rule |
|---|---|
| D1: "Caddy ... gets Let's Encrypt certificates" | The ACME client service gets them. The front reverse proxy serves them (section 1). |
| D2: the DNS-01 token (used by Caddy) | The ACME client uses it (section 2, method per Q3). The rest of D2 stays: TLS from the first build, Let's Encrypt, the final host name, no local CA. |
| Decision: "Caddy gets a Let's Encrypt certificate ... through DNS-01" | Sections 1 and 2. |
| Section 1, `caddy` image: the deSEC DNS plugin | The official Caddy image with no plugin. The ACME client service is one more service. |
| Section 2, "Published ports" and "Host ports" | Caddy publishes no port (section 3). |
| Section 2, "Networks" | Extended: Caddy also joins the dedicated hop network (section 3). The `backend` and `edge` networks stay. |
| Section 2, "Client IP" | Extended by section 3, row "Client IP". The API rule stays. |
| Section 3, rows "Certificates", "DNS-01 token", "Issuer", "Staging test", "`caddy_data`" | Sections 1, 2 and 4: the client service, not Caddy. |
| Section 4, rows "Tokens" (DNS-01 part), "CAA", "CAA account URI", "ACME account on a new host" | Sections 4 and 5: the client account, not a Caddy account. |
| Section 5, row "`caddy_data`" backup | Section 4: back up the client's account volume. |
| Section 6, `caddy`: "The host maps 80 and 443 to them" | Caddy listens on 8081 in the container. No host port. |
| Section 7: `OT_ACME_CA`, `OT_ACME_EMAIL`, `OT_DNS_CHALLENGE_TOKEN_FILE` | Settings of the ACME client service, not of Caddy. Bead OtherTongue-6ym gives the final names. |
| Q1 recommendation: "publish Caddy on 8080 and 8443" | Superseded by F1 and section 3. |

If Q2 chooses TLS passthrough, a new ADR replaces sections 1 to 4 of this ADR.

ADR-0005 section 8 (move to a cloud host) assumes that Caddy ends TLS. It stays as written. Revisit it at the move.

## Options considered

### Certificate

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. ACME client service in our stack; the proxy reads the files (recommended)** | No change to the proxy's own certificate or method. No CT link to other names. Our stack owns the renewal and the account. | One more service. The proxy must reload after renewal (U4). The proxy can read the key. |
| B. TLS passthrough by host name to Caddy | The proxy never sees plain traffic. Caddy keeps ADR-0005 TLS. | Every existing site moves behind a host name router on 443 and needs the PROXY protocol for client addresses. Reverses F2. New ADR. |
| C. Change the proxy's method; shared certificate | No new service. | Changes the owner's setup and replaces the existing certificate (U3). CT logs link the names for good. One failure stops all names. |
| D. Current proxy method for the app host | No change to the method. | A third party in the path of the passkey origin (U2). Rejected. |

### Validation method of the client

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. DNS-01 with the scoped token (recommended)** | No change to port 80 handling in the proxy. Works before the proxy routes the app host. | One more secret on the host. Plugin risk (bead OtherTongue-2gt). |
| B. HTTP-01 through the proxy | No DNS token. | A challenge location in the proxy and a shared folder. Port 80 must reach the proxy. |
| C. DNS-01 with a zone-wide token | Works with any client. | The token can change the passkey origin record. Rejected. |

### The plain HTTP hop

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Dedicated external Docker network, no published port (chosen)** | Nothing outside the two containers reaches Caddy. | The proxy must join a network from outside its own stack. |
| B. Publish on `127.0.0.1` | Works if the proxy uses the host network. | Any process on the host reaches plain HTTP and can set the client IP. |
| C. Publish on all addresses | Simple. | The LAN reaches plain HTTP and can spoof forwarded headers. Rejected. |

## Consequences

- **Good:**
  - The owner's existing proxy certificate and method do not change.
  - No CT link between `othertongue.net` and other names.
  - Caddy and its image are simpler: no ACME, no plugin, no token, no private key in `caddy_data`.
  - The ACME account belongs to our stack, so CAA does not depend on the proxy.
- **Bad:**
  - The front reverse proxy sees all plain traffic and can read the key. Its config is outside this repository.
  - One more service, and a reload step after each renewal.
  - The cloud move plan (ADR-0005 section 8) no longer matches v1.
- **Follow-up:**
  - OtherTongue-6ym: the ACME client service.
  - OtherTongue-2gt: test DNS-01 with the scoped token and the chosen client (Q3).
  - OtherTongue-uei.5: the TLS steps, with the client service and the proxy site config.
  - OtherTongue-uei.53: the external hop network, the unique alias, no published port.
  - OtherTongue-uei.16: CAA with the client account and `issuewild`, right after the first production certificate.
  - OtherTongue-28d: rename or delete the `caddy-acme` token (section 5).

## Questions for the human

| # | Question | Recommendation | Human decision |
|---|---|---|---|
| Q1 | Scope: can v1 be simpler? | Yes. v1 has only `app.othertongue.net`. The landing site name and a LAN-only test name come later. | Pending |
| Q2 | How does the app host get its certificate? A: a small ACME client in our stack, and the proxy reads the files. B: TLS passthrough to Caddy (changes how the proxy handles all its sites; new ADR). C: change the proxy's method for a shared certificate (links the names in public logs). | A. It leaves your proxy's own certificate and method as they are. | Pending |
| Q3 | Validation method of the ACME client? | DNS-01 with the scoped token. If bead OtherTongue-2gt fails, use HTTP-01. | Pending |
| Q4 | Do you accept the trust boundary: the proxy sees plain traffic and reads the key, and the hop is a dedicated external Docker network with no published port? | Accept. | Pending |
| Q5 | Do you accept CAA with `accounturi` of the client account and `issuewild ";"`, added right after the first production certificate? | Accept. | Pending |
| Q6 | What happens to the `caddy-acme` token? | With DNS-01: rename it to `app-acme`. With HTTP-01: delete it. | Pending |
| Q7 | Do you accept this ADR as the amendment of ADR-0005 (section 6)? | Accept. | Pending |

## Revisit when

- The app moves to a cloud host, or the front reverse proxy goes away.
- The proxy can manage a second certificate with its own method.
- The reload after renewal fails, or certificate lifetimes get much shorter.
- A LAN-only test name becomes necessary.
