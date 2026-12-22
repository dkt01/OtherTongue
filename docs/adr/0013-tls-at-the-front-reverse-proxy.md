# ADR-0013: TLS at the front reverse proxy for the app host

- **Status:** Accepted (2026-12-07). The human accepted all recommendations (Q1 to Q7) and this ADR in chat ("Accept all recommendations and accept ADR-0013"). Amended 2026-12-21 (proposed): section 3, rows "Fallback" (changed) and "Client IP in the fallback" (removed). The human has not approved this amendment yet. A merge of PR #441 approves it.
- **Date:** 2026-12-07
- **Deciders:** Project owner (human approver); architect-backend
- **Bead:** OtherTongue-ii2
- **Decision record:** in the `--design` field of the bead. Accepted by the human (2026-12-07).
- **Spec:** none. This ADR is short. [docs/deploy.md](../deploy.md) has the steps.
- **Relation to other ADRs:** This ADR supersedes the parts of [ADR-0005](0005-hosting-deployment-and-tls.md) that section 6 lists. All other parts of ADR-0005 stay in force.

## Context

ADR-0005 says that Caddy ends TLS for `app.othertongue.net`, gets its certificate through ACME DNS-01, and publishes host ports for 80 and 443. The human changed this:

| # | Decision | Source |
|---|---|---|
| F1 | A front reverse proxy owns public ports 80 and 443. | Human, 2026-12-06 ([docs/deploy.md](../deploy.md), "Router and home network") |
| F2 | The front reverse proxy ends TLS for the app host. It sends plain HTTP to Caddy on port 8081. Caddy has no certificate, no DNS plugin and no token. | Human, 2026-12-06 ("Let's do option 1"); [docs/deploy.md](../deploy.md), "Caddy behind the front proxy" |

The proxy cannot issue a separate certificate for the app host without a change to its current setup. Details are in local beads.

The forces are the same as in ADR-0005: security first, then correctness, data integrity and simple operation on one host. The app host is the passkey origin for every user (ADR-0005 section 4). The PWA needs a valid certificate from the first user-facing build (ADR-0005 D2). Two more forces: do not change the existing proxy setup more than necessary, and keep `app.othertongue.net` on a certificate of its own in the public certificate logs.

This ADR covers v1 only: the app host on the home host, for Alpha 0 and Alpha 1. The move to a cloud host (ADR-0005 section 8) is out of scope.

## Decision

The front reverse proxy ends TLS for the app host. A small ACME client service in our stack gets a separate Let's Encrypt certificate for `app.othertongue.net` only. The proxy reads that certificate in the site config of the app host and reloads once each day. The proxy sends plain HTTP to Caddy over a Docker network that only the proxy and Caddy join. Caddy publishes no port.

### 1. Certificate

| Item | Value | Source |
|---|---|---|
| Who gets it | An ACME client service in our Compose stack. Bead OtherTongue-6ym adds it. Caddy holds no certificate and runs no ACME client. | Accepted. Q2. |
| How it runs | From a scheduler, not all the time. One daily job of the host task scheduler runs the client once. The client renews when 30 days or fewer are left, then exits. | Accepted |
| Who serves it | The front reverse proxy. The site config of the app host names the certificate and key files. The proxy's other site configs do not change. | F2; Accepted |
| Names | `app.othertongue.net` only. A separate certificate keeps the app host off the certificate log entries of other names. | Accepted |
| Issuer | Let's Encrypt only, because CAA allows only Let's Encrypt (section 4). | ADR-0005 section 3 |
| Staging test | Before the first production certificate, get a certificate from the Let's Encrypt staging endpoint. This avoids the production rate limits. | ADR-0005 section 3 |
| Reload | The same daily job reloads the proxy after the client run, whether or not the client renewed. No file watch. A renewed certificate is live after that run. If one run fails, about 30 days are left for the next runs. | Accepted |
| Expiry check | A monitor outside the home network checks the certificate that the proxy serves once each day. It alerts the owner when 14 days or fewer are left. Bead OtherTongue-uei.16 adds it, with the CT monitor. | Accepted |

**Certificate folder and restart safety.** The proxy site config names files that our stack writes. If they are missing when the proxy starts, the proxy can fail to start, and its other sites go down with it.

| Item | Value |
|---|---|
| Folder | A host folder, made once by hand. It is a bind mount, not a named volume of our stack. Removing the stack, or `docker compose down -v`, does not delete it. It is not in this repository and not shared on the network. |
| Contents | Only the full chain and the certificate key. Never the ACME account key or other account data, and never the DNS token. |
| Owner and mode | Folder `0750`, key file `0640`. The owner is the fixed non-root UID of the client. The group is a dedicated group. Only the client and the proxy are in it. Bead OtherTongue-6ym gives the numbers. |
| Proxy mount | Read-only. |
| Writes | The client replaces each file in one step (write a new file, then rename it), so the proxy never reads half a file. |
| Add the site | Add the app site config to the proxy only after both files exist in the folder (the staging files are enough). Then run the proxy's config test. Then restart the proxy (a full restart, not only a reload) and check that all its sites answer. |
| Remove the app | First remove the app site config and reload the proxy. Then stop or remove our stack. Delete the folder last, or keep it. Never delete the files while a site config names them. |

**Key and account rules.**

| Item | Value |
|---|---|
| Certificate key | Not backed up. On loss, or on a move, get a new certificate. Do not restore an old key. |
| Suspected leak | Revoke the certificate, and get a new one with a new key. Then check the CT monitor. |
| Client hardening | Image pinned by digest. Fixed non-root UID. Read-only root filesystem. All capabilities dropped. `no-new-privileges`. Its own Docker network, not `backend`, `edge` or the hop network. No published port. Never mount the Docker socket into the client. The host scheduler, not the client, reloads the proxy. |

The other choices, if the human rejects the ACME client service (Q2):

- **TLS passthrough by host name to Caddy.** The proxy sends the encrypted connection for the app host to Caddy without decrypting it. Caddy ends TLS as in ADR-0005. The proxy never sees plain traffic. But the proxy must then route all of port 443 by host name first. Every other site of the proxy moves behind that router, and each one loses the client address unless it gets the PROXY protocol. This reverses F2 and needs a new ADR.
- **The proxy's own certificate covers the app host.** This needs a change to the proxy's current setup. A shared certificate links all its names in the public certificate logs for good. One renewal failure stops all the names.

### 2. Validation method of the ACME client

| Item | Value | Source |
|---|---|---|
| Recommended | DNS-01 at deSEC. The client reads a token from a secret file. The token can write only TXT records at `_acme-challenge.app` (ADR-0005 section 4). | ADR-0005 D2. Q3. |
| Fallback | HTTP-01 through the proxy, only if DNS-01 fails. The proxy serves `/.well-known/acme-challenge/` for the app host on port 80 from a webroot folder. The webroot is a separate folder from the certificate folder. The client writes it; the proxy mounts it read-only. | Q3 |
| If DNS-01 fails | Bead OtherTongue-2gt tests DNS-01 with the scoped token and the chosen client against the staging endpoint. If the test fails, use HTTP-01. Do not make the token wider. Do not use a zone-wide token. Record the error (without the token) in bead OtherTongue-ii2. | Accepted |
| If HTTP-01 fails | Use the causes in [docs/deploy.md](../deploy.md), "What can go wrong". | Accepted |

Why DNS-01 for the client:

- It needs no change to how the proxy handles port 80. HTTP-01 needs a challenge location for the app host and a webroot folder.
- The client can get the certificate before the proxy routes the app host. The first build does not wait for the proxy config.
- The token is in our stack, not in the proxy. It can write only one record set.

The cost of DNS-01: one more secret on the host. deSEC tokens can also read all record sets of the account ([docs/deploy.md](../deploy.md), "Tokens").

### 3. Trust boundary and the plain HTTP hop

The front reverse proxy ends TLS, so it sees every request and response in plain text. This includes passwords, session cookies and passkey messages. It can also read the private key of the app host. It is therefore part of the app's trusted base, like Caddy and the API. A fault in the proxy config can affect the app. The owner runs the proxy, so the rule "Third parties" in ADR-0005 section 4 still holds.

| Item | Value | Source |
|---|---|---|
| Network | One dedicated Docker network for the hop. Create it once by hand, with `internal` set and a small subnet. Both Compose files name it with `external: true`. Only the front reverse proxy and Caddy join it. The API, PostgreSQL and the ACME client are not on it. | Accepted. Q4. |
| Name | Caddy has a unique alias on that network, not the bare name `caddy`. The proxy sends requests to `http://<alias>:8081`. Bead OtherTongue-uei.53 sets the alias. | Accepted |
| Published port | Caddy publishes no host port. | Accepted. Supersedes ADR-0005 section 2. |
| Fallback | None with the current Compose file. If the front reverse proxy cannot join the hop network (for example, it uses the host network), stop and ask the human. A port published on `127.0.0.1` does not work: Caddy has internal networks only, and Docker publishes no port for such a container (tested 2026-12-21, Docker 29.8.0, bead OtherTongue-uei.59). Never publish 8081 on all addresses. Never forward it from the router. | Proposed 2026-12-21, not approved yet (see Status). Before: publish 8081 on `127.0.0.1` for a host-network proxy. |
| Headers | Caddy adds the security headers of ADR-0004 section 5 and HSTS. The front reverse proxy adds no security header for the app host and removes none. Check the response headers from outside after each proxy change ([docs/deploy.md](../deploy.md)). | [docs/deploy.md](../deploy.md) |
| TLS settings | For the app host, offer TLS 1.3, and TLS 1.2 only with ECDHE key exchange and AEAD ciphers. If the proxy sets these for the whole listener, do not change them for other names without the owner's decision. Record the gap in a bead. Check the result from outside with a TLS scanner. | Accepted |
| Access log | The proxy log for the app host holds no request body and no `Cookie`, `Authorization` or `Set-Cookie` header. The proxy keeps it for at most 14 days. Check the retention after each proxy change ([docs/deploy.md](../deploy.md)). | Accepted |
| Client IP (Alpha 1) | The front reverse proxy appends the client address to `X-Forwarded-For` and sets `X-Forwarded-Proto`. Caddy trusts these headers only from the proxy address (`trusted_proxies static <proxy address>` with `trusted_proxies_strict`). If the proxy has no fixed address, trust the subnet of the dedicated network. Only the two containers are in it, so it is not a broad range (ADR-0005 section 2). Caddy sends `X-Forwarded-For {client_ip}` to the API. The API trusts only Caddy (ADR-0005 section 2). | Accepted |

Residual risks (not solved here; the human accepted them in Q4):

- The owner keeps the host, Docker and the front reverse proxy patched. Their update state is outside this repository. A compromise of the host or the proxy exposes all app traffic and the key of the app host.
- The public A record points to a home connection. It shows the approximate location of the host.
- The proxy config is not in this repository.

### 4. CAA and the ACME account

| Item | Value | Source |
|---|---|---|
| CAA | Two CAA records at the apex `othertongue.net`: `issue "letsencrypt.org; accounturi=<client account URI>"` and `issuewild ";"` (no wildcard certificates). They also cover the apex and each subdomain that has no CAA record of its own. | ADR-0005 section 4; Accepted (`issuewild`). Q5. |
| Landing site | Who gets the certificate for the landing site at the apex is decided later, when the landing site is served there (not in v1, Q1). That decision adds its account URI to CAA, or uses the same account. | Accepted |
| Timing | Add CAA right after the first production certificate, when the account URI is known (ADR-0005 section 4, "CAA account URI"). Bead OtherTongue-uei.16. | Accepted (earlier than Alpha 1) |
| No `validationmethods` | Do not restrict the method in CAA. A restriction would block the fallback between DNS-01 and HTTP-01 until a CAA change. `accounturi` already limits issue to one account. | Accepted |
| Account | `accounturi` names the ACME account of our client service. It holds no certificate for other names. | Accepted |
| Account key | In a named volume of the client service, not in `caddy_data` and not in the certificate folder. Not backed up. On a loss or a move, make a new account. Add its account URI to CAA first, wait for the CAA TTL, then request the certificate. Then remove the old account URI from CAA (as in ADR-0005 section 4). | Supersedes ADR-0005 sections 4 and 5 (the `caddy_data` rows), for v1 |

### 5. Tokens

| Item | Value | Source |
|---|---|---|
| With DNS-01 | The ACME client uses the token. Keep its current name `caddy-acme` in v1. The name no longer fits its holder, but a rename touches the panel, `infra/dns/desec-setup.sh` and [docs/deploy.md](../deploy.md) for no security gain. Rename it later, in one PR, if the token is made again. | Accepted. Q6. |
| With HTTP-01 | Delete the `caddy-acme` token in the deSEC panel. Remove it from `infra/dns/desec-setup.sh` and [docs/deploy.md](../deploy.md). | Accepted. Q6. |
| Follow-up | Bead OtherTongue-28d deletes the token only if HTTP-01 replaces DNS-01 (Q3). With DNS-01 it has no work in v1. | Accepted |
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
| Section 5, row "`caddy_data`" backup | Section 4: no backup of the account key; a new account on loss. Section 1: no backup of the certificate key. |
| Section 6, `caddy`: "The host maps 80 and 443 to them" | Caddy listens on 8081 in the container. No host port. |
| Section 7: `OT_ACME_CA`, `OT_ACME_EMAIL`, `OT_DNS_CHALLENGE_TOKEN_FILE` | Settings of the ACME client service, not of Caddy. Bead OtherTongue-6ym gives the final names. |
| Q1 recommendation: "publish Caddy on 8080 and 8443" | Superseded by F1 and section 3. |

A change to TLS passthrough needs a new ADR that replaces sections 1 to 4 of this ADR.

ADR-0005 section 8 (move to a cloud host) assumes that Caddy ends TLS. It stays as written. Revisit it at the move.

## Options considered

### Certificate

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. ACME client service in our stack; the proxy reads the files (recommended)** | No change to the proxy's current certificate setup. The app host has a certificate of its own. Our stack owns the renewal and the account. | One more service and a daily job. The proxy can read the key. The proxy depends on files from our stack (section 1, restart safety). |
| B. TLS passthrough by host name to Caddy | The proxy never sees plain traffic. Caddy keeps ADR-0005 TLS. | Every other site of the proxy moves behind a host name router on 443 and needs the PROXY protocol for client addresses. Reverses F2. New ADR. |
| C. The proxy's own certificate covers the app host | No new service. | Needs a change to the proxy's current setup. A shared certificate links the names in the public logs for good. One failure stops all names. |

### Validation method of the client

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. DNS-01 with the scoped token (recommended)** | No change to port 80 handling in the proxy. Works before the proxy routes the app host. | One more secret on the host. Plugin risk (bead OtherTongue-2gt). |
| B. HTTP-01 through the proxy (fallback) | No DNS token. | A challenge location in the proxy and a webroot folder. Port 80 must reach the proxy. |
| C. DNS-01 with a zone-wide token | Works with any client. | The token can change the passkey origin record. Rejected. |

### The plain HTTP hop

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Dedicated external Docker network, no published port (chosen)** | Nothing outside the two containers reaches Caddy. | The proxy must join a network from outside its own stack. |
| B. Publish on `127.0.0.1` | Would serve a host-network proxy. It does not work with the current Compose file (section 3, row "Fallback"). | Any process on the host reaches plain HTTP and can set the client IP. |
| C. Publish on all addresses | Simple. | The LAN reaches plain HTTP and can spoof forwarded headers. Rejected. |

## Consequences

- **Good:**
  - The proxy's current certificate setup does not change.
  - The app host has a certificate of its own in the public logs.
  - Caddy and its image are simpler: no ACME, no plugin, no token, no private key in `caddy_data`.
  - The ACME account belongs to our stack, so CAA does not depend on the proxy.
- **Bad:**
  - The front reverse proxy sees all plain traffic and can read the key. Its config is outside this repository.
  - One more service and a daily job. The proxy depends on our certificate folder, so the add and remove steps must keep their order.
  - The cloud move plan (ADR-0005 section 8) no longer matches v1.
- **Follow-up:**
  - OtherTongue-6ym: the ACME client service, the certificate folder and the daily job.
  - OtherTongue-2gt: test DNS-01 with the scoped token and the chosen client (Q3).
  - OtherTongue-uei.5: the TLS steps, with the client service and the proxy site config.
  - OtherTongue-uei.53: the external hop network, the unique alias, no published port.
  - OtherTongue-uei.16: CAA with the client account and `issuewild`, right after the first production certificate; the outside expiry check.
  - OtherTongue-28d: delete the `caddy-acme` token, only with HTTP-01 (section 5).

## Questions and answers

| # | Question | Recommendation | Human decision |
|---|---|---|---|
| Q1 | Scope: can v1 be simpler? | Yes. v1 has only `app.othertongue.net`. The landing site name and a LAN-only test name come later. | Accepted as recommended, 2026-12-07 |
| Q2 | How does the app host get its certificate? A: a small ACME client in our stack, and the proxy reads the files. B: TLS passthrough to Caddy (changes how the proxy handles all its sites; new ADR). C: change the proxy's setup so that its own certificate covers the app host (links the names in public logs). | A. It needs no change to the proxy's current certificate setup. | Accepted as recommended, 2026-12-07 |
| Q3 | Validation method of the ACME client? | DNS-01 with the scoped token. If bead OtherTongue-2gt fails, use HTTP-01. | Accepted as recommended, 2026-12-07 |
| Q4 | Do you accept the trust boundary and the residual risks in section 3: the proxy sees plain traffic and reads the key, and the hop is a dedicated external Docker network with no published port? | Accept. | Accepted as recommended, 2026-12-07 |
| Q5 | Do you accept CAA with `accounturi` of the client account and `issuewild ";"`, added right after the first production certificate? | Accept. | Accepted as recommended, 2026-12-07 |
| Q6 | What happens to the `caddy-acme` token? | With DNS-01: keep the name in v1. With HTTP-01: delete it. | Accepted as recommended, 2026-12-07 |
| Q7 | Do you accept this ADR as the amendment of ADR-0005 (section 6)? | Accept. | Accepted as recommended, 2026-12-07 |

## Revisit when

- The app moves to a cloud host, or the front reverse proxy goes away.
- The front proxy's certificate setup changes.
- The daily reload misses a renewal, or certificate lifetimes get much shorter.
- A LAN-only test name becomes necessary.
