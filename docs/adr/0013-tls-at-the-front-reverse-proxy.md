# ADR-0013: TLS at the front reverse proxy for the app host

- **Status:** Proposed. **The rule text is provisional.** The decision record (bead `--design` field) is not accepted yet. The skeptic answer, the owner's facts (U1, U2) and the human answers (Q1 to Q7) are pending. If an answer changes the record, this text changes too.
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

These facts are **not confirmed**. The owner checks them in the current settings of the front reverse proxy. The answers stay in local beads, not in this repository.

| # | Unconfirmed fact | Why it matters |
|---|---|---|
| U1 | Can the front reverse proxy hold a certificate for the app host that is separate from all its other certificates? It may issue only one certificate, with one validation method, for all the names that it serves. | Q2 and Q3 follow from the answer. |
| U2 | Which validation method does the front reverse proxy use now, and (for DNS-01) with which DNS provider? | If U1 is "no", a shared certificate must use that method. |

The forces are the same as in ADR-0005: security first, then correctness, data integrity and simple operation on one host. The app host is the passkey origin for every user (ADR-0005 section 4). The PWA needs a valid certificate from the first user-facing build (ADR-0005 D2).

This ADR covers v1 only: the app host on the home host, for Alpha 0 and Alpha 1. The move to a cloud host (ADR-0005 section 8) is out of scope.

## Decision

The front reverse proxy ends TLS for the app host. It gets the certificate from Let's Encrypt. It sends plain HTTP to Caddy over a Docker network that only the proxy and Caddy join. Caddy publishes no port. The certificate shape (Q2) follows from U1. The validation method (Q3) follows from U1 and U2.

### 1. Certificate

| Item | Value | Source |
|---|---|---|
| Holder | The front reverse proxy. Caddy holds no certificate and runs no ACME client. | F2 |
| Issuer | Let's Encrypt only. Turn off any other CA for the app host, because CAA allows only Let's Encrypt (section 4). | ADR-0005 section 3; Proposed |
| Why a separate certificate | Each certificate goes into public Certificate Transparency (CT) logs with all its names. If a certificate holds the app host and any other name, the logs link `othertongue.net` to that name for good. A shared certificate also has one renewal: a failure for one name stops all of them. | Proposed |
| Staging test | Before the first production certificate, get a certificate from the Let's Encrypt staging endpoint. This avoids the production rate limits. | ADR-0005 section 3 |
| Renewal | The front reverse proxy renews the certificate. The CT monitor of bead OtherTongue-uei.16 shows each new certificate. Check the expiry date after the first renewal. | Proposed |

The choice of certificate depends on U1:

- **If a separate certificate is possible:** the app host gets its own certificate with only `app.othertongue.net`. The method follows section 2.
- **If it is not possible:** there are two choices. Both need the human (Q2).
  - **A shared certificate** with the method that the proxy uses now (U2). The public CT logs link `othertongue.net` to the other names for good. This works only if that method can prove the app host: HTTP-01, or DNS-01 with a deSEC plugin and the scoped token.
  - **TLS passthrough by host name to Caddy.** The proxy sends the encrypted connection for the app host to Caddy without decrypting it. Caddy ends TLS and gets its own certificate, as in ADR-0005. The proxy then never sees plain traffic. This reverses F2 and needs a new ADR. It can also need a change to how the proxy listens on port 443.
  - **Recommendation:** TLS passthrough, if the proxy can do it for one host name without a change for the other names that it serves. Otherwise ask the human again. Do not add the app host to a shared certificate without a human decision.

### 2. Validation method (only for a separate certificate)

| Item | Value | Source |
|---|---|---|
| Recommended | HTTP-01 on public port 80. The front reverse proxy answers the challenge at `/.well-known/acme-challenge/` and redirects all other HTTP requests to HTTPS. No DNS token is on the host. | Proposed. Q3. |
| Alternative | DNS-01 at deSEC. The token can write only TXT records at `_acme-challenge.app` (ADR-0005 section 4). The token is a file that only the proxy can read. | ADR-0005 D2. Q3. |
| Before HTTP-01 | HTTP-01 needs public port 80 to reach the proxy. Test it from outside before the staging request ([docs/deploy.md](../deploy.md), "Router steps"). | Proposed |
| If DNS-01 fails | Bead OtherTongue-2gt tests DNS-01 with the scoped token against the staging endpoint. If the test fails, use HTTP-01. Do not make the token wider. Do not use a zone-wide token. Record the error (without the token) in bead OtherTongue-ii2. | Proposed |
| If HTTP-01 fails | Use the causes in [docs/deploy.md](../deploy.md), "What can go wrong". If HTTP-01 still fails, use DNS-01 with the scoped token. | Proposed |

Why HTTP-01 for v1:

- ADR-0005 chose DNS-01 because Caddy did not own port 80, and DNS-01 needs no inbound port. With F1, the certificate holder owns port 80.
- A DNS token is one more secret on the host. deSEC tokens can also read all record sets of the account ([docs/deploy.md](../deploy.md), "Tokens").
- HTTP-01 uses no DNS plugin. A plugin for deSEC has had a reported write error with scoped tokens (bead OtherTongue-2gt).

The cost of HTTP-01: port 80 must stay open to the internet. A LAN-only test name cannot get a certificate. v1 does not need one (Q1).

### 3. Trust boundary and the plain HTTP hop

The front reverse proxy ends TLS, so it sees every request and response in plain text. This includes passwords, session cookies and passkey messages. It is therefore part of the app's trusted base, like Caddy and the API. A fault in the proxy config can affect the app. The owner runs the proxy, so the rule "Third parties" in ADR-0005 section 4 still holds.

| Item | Value | Source |
|---|---|---|
| Network | One dedicated Docker network for the hop. Create it once by hand, with `internal` set and a small subnet. Both Compose files name it with `external: true`. Only the front reverse proxy and Caddy join it. The API and PostgreSQL are not on it. | Proposed. Q4. |
| Name | Caddy has a unique alias on that network, not the bare name `caddy`. The proxy sends requests to `http://<alias>:8081`. Bead OtherTongue-uei.53 sets the alias. | Proposed |
| Published port | Caddy publishes no host port. | Proposed. Supersedes ADR-0005 section 2. |
| Fallback | Only if the proxy uses the host network: publish 8081 on `127.0.0.1` only. In every other case, stop and ask the human. Never publish it on all addresses. Never forward it from the router. | Proposed |
| Headers | Caddy adds the security headers of ADR-0004 section 5 and HSTS. The front reverse proxy adds no security header for the app host and removes none. Check the response headers from outside after each proxy change ([docs/deploy.md](../deploy.md)). | [docs/deploy.md](../deploy.md) |
| TLS settings | For the app host, offer TLS 1.3, and TLS 1.2 only with ECDHE key exchange and AEAD ciphers. If the proxy sets these for the whole listener, do not change them for other names without the owner's decision. Record the gap in a bead. Check the result from outside with a TLS scanner. | Proposed |
| Access log | The proxy log for the app host holds no request body and no `Cookie`, `Authorization` or `Set-Cookie` header. The proxy keeps it for at most 14 days. | Proposed |
| Client IP (Alpha 1) | The front reverse proxy appends the client address to `X-Forwarded-For` and sets `X-Forwarded-Proto`. Caddy trusts these headers only from the proxy address (`trusted_proxies static <proxy address>` with `trusted_proxies_strict`). If the proxy has no fixed address, trust the subnet of the dedicated network. Only the two containers are in it, so it is not a broad range (ADR-0005 section 2). Caddy sends `X-Forwarded-For {client_ip}` to the API. The API trusts only Caddy (ADR-0005 section 2). | Proposed |
| Client IP in the fallback | With a port on `127.0.0.1`, every process on the host reaches Caddy from the same address. Caddy cannot tell the proxy from them. Ask the human before Alpha 1 turns on `/api` in that case. | Proposed |

Residual risks (accepted, not solved here):

- The owner keeps the host, Docker and the front reverse proxy patched. Their update state is outside this repository. A compromise of the host or the proxy exposes all app traffic.
- The public A record points to a home connection. It shows the approximate location of the host.
- The proxy config is not in this repository.

### 4. CAA and the ACME account

| Item | Value | Source |
|---|---|---|
| CAA | Two CAA records at the apex `othertongue.net`: `issue "letsencrypt.org; accounturi=<proxy account URI>"` and `issuewild ";"` (no wildcard certificates). They also cover the landing site at the apex and each subdomain that has no CAA record of its own. A certificate for the landing site must come from the same account, or its account URI must be added. | ADR-0005 section 4; Proposed (`issuewild`). Q5. |
| Timing | Add CAA right after the first production certificate, when the account URI is known (ADR-0005 section 4, "CAA account URI"). Bead OtherTongue-uei.16. | Proposed (earlier than Alpha 1) |
| No `validationmethods` | Do not restrict the method in CAA. A restriction would block the fallback between HTTP-01 and DNS-01 until a CAA change. `accounturi` already limits issue to one account. | Proposed |
| Account | `accounturi` names the ACME account of the front reverse proxy. If that account also holds certificates for other names, CAA still allows `othertongue.net` certificates from that one account only. | Proposed |
| Account key | The account key is in the storage of the front reverse proxy, not in `caddy_data`. If the key is lost, or the proxy moves, add the new account URI to CAA before the next request. Then remove the old one. | Supersedes ADR-0005 section 4, row "ACME account on a new host" (for v1) |

### 5. Tokens

| Item | Value | Source |
|---|---|---|
| With HTTP-01 | Delete the `caddy-acme` token in the deSEC panel. Remove it from `infra/dns/desec-setup.sh` and [docs/deploy.md](../deploy.md). | Proposed. Q6. |
| With DNS-01 | Rename the token to `app-acme`: name a token for what it can change, not for its holder. Rename it in the deSEC panel (**Token management**). Change the name in `infra/dns/desec-setup.sh` and [docs/deploy.md](../deploy.md) in the same PR. Running the script does not rename a token. | Proposed. Q6. |
| Follow-up | Bead OtherTongue-28d does one of the two rows after the human answers Q3 and Q6. | Proposed |
| DNS updater | Unchanged: the `home-ip-updater` token and the updater container (ADR-0005 section 4). | ADR-0005 D4 |

Note for ADR-0005 section 4: the updater is a short script, not a ready image. The script calls the deSEC API with the scoped token from a file, and our tests cover it ([docs/deploy.md](../deploy.md), "Image").

### 6. Parts of ADR-0005 that this ADR supersedes

| ADR-0005 part | New rule |
|---|---|
| D1: "Caddy ... gets Let's Encrypt certificates" | The front reverse proxy gets them (section 1). |
| D2: "through ACME DNS-01" and the DNS-01 token | Section 2 (method per Q3). The rest of D2 stays: TLS from the first build, the final host name, no local CA. |
| Decision: "Caddy gets a Let's Encrypt certificate ... through DNS-01" | Sections 1 and 2. |
| Section 1, `caddy` image: the deSEC DNS plugin | The official Caddy image with no plugin. |
| Section 2, "Published ports" and "Host ports" | Caddy publishes no port (section 3). |
| Section 2, "Networks" | Extended: Caddy also joins the dedicated hop network (section 3). The `backend` and `edge` networks stay. |
| Section 2, "Client IP" | Extended by section 3, row "Client IP". The API rule stays. |
| Section 3, rows "Certificates", "DNS-01 token", "Issuer", "Staging test", "`caddy_data`" | Sections 1 and 2. `caddy_data` holds no ACME key or certificate. |
| Section 4, rows "Tokens" (DNS-01 part), "CAA", "CAA account URI", "ACME account on a new host" | Sections 4 and 5. |
| Section 5, row "`caddy_data`" backup | Not needed while Caddy holds no private key. |
| Section 6, `caddy`: "The host maps 80 and 443 to them" | Caddy listens on 8081 in the container. No host port. |
| Section 7: `OT_ACME_CA`, `OT_ACME_EMAIL`, `OT_DNS_CHALLENGE_TOKEN_FILE` | Not settings of our stack. The proxy holds the equivalents. |
| Q1 recommendation: "publish Caddy on 8080 and 8443" | Superseded by F1 and section 3. |

If Q2 chooses TLS passthrough, the new ADR replaces sections 1 to 4 of this ADR, and most of ADR-0005 TLS comes back.

ADR-0005 section 8 (move to a cloud host) assumes that Caddy ends TLS. It stays as written. Revisit it at the move.

## Options considered

### Certificate

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Separate certificate in the front reverse proxy (chosen if U1 is "yes")** | No CT link to other names. Own renewal. Own method. | Needs U1 "yes". More proxy config. |
| B. Shared certificate | One certificate to renew. | CT logs link the names for good. One method for all names. One failure stops all. |
| C. TLS passthrough by host name to Caddy (recommended if U1 is "no") | The proxy never sees plain traffic. Caddy keeps ADR-0005 TLS. No CT link. | Reverses F2. Needs a new ADR. Can change how the proxy listens on 443. |

### Validation method

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. HTTP-01 (recommended)** | No secret on the host. No DNS plugin. | Port 80 must stay open. No LAN-only names. |
| B. DNS-01 with the scoped token | No inbound port. LAN-only names work. The human chose it before F1 (ADR-0005 D2). | A token on the host that can read all records. Plugin risk (bead OtherTongue-2gt). |
| C. DNS-01 with a zone-wide token | Works with any plugin. | The token can change the passkey origin record. Rejected. |

### The plain HTTP hop

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Dedicated external Docker network, no published port (chosen)** | Nothing outside the two containers reaches Caddy. | The proxy must join a network from outside its own stack. |
| B. Publish on `127.0.0.1` | Works if the proxy uses the host network. | Any process on the host reaches plain HTTP and can set the client IP. |
| C. Publish on all addresses | Simple. | The LAN reaches plain HTTP and can spoof forwarded headers. Rejected. |

## Consequences

- **Good:**
  - Caddy and its image are simpler: no ACME, no plugin, no token, no private key in `caddy_data`.
  - With HTTP-01, the host holds one DNS token (the updater token), not two.
  - A separate certificate has no CT link to other names.
- **Bad:**
  - The front reverse proxy sees all plain traffic. Its config is outside this repository.
  - The ACME account key moves to the proxy. CAA follows the proxy account.
  - The cloud move plan (ADR-0005 section 8) no longer matches v1.
- **Follow-up:**
  - The owner answers U1 and U2 (local bead).
  - OtherTongue-2gt: run only if the human chooses DNS-01 (Q3).
  - OtherTongue-uei.5: the TLS steps happen in the proxy, with the chosen method.
  - OtherTongue-uei.53: the external hop network, the unique alias, no published port.
  - OtherTongue-uei.16: CAA with the proxy account and `issuewild`, right after the first production certificate.
  - OtherTongue-28d: delete or rename the `caddy-acme` token (section 5).

## Questions for the human

Q2 and Q3 follow from the owner's answers to U1 and U2.

| # | Question | Recommendation | Human decision |
|---|---|---|---|
| Q1 | Scope: can v1 be simpler? | Yes. v1 has only `app.othertongue.net` on the proxy. The landing site name and a LAN-only test name come later. If Q3 is HTTP-01, v1 also has no DNS-01 token, no DNS plugin and no bead OtherTongue-2gt. | Pending |
| Q2 | Certificate. If U1 is "yes": separate or shared? If U1 is "no": shared certificate (with the CT link) or TLS passthrough to Caddy (new ADR)? | "Yes": separate. "No": TLS passthrough, if the proxy can do it for one name only. Else decide again. | Pending |
| Q3 | Validation method for a separate certificate? | HTTP-01. If you choose DNS-01 and bead OtherTongue-2gt fails, use HTTP-01. | Pending |
| Q4 | Do you accept the trust boundary: the proxy sees plain traffic, and the hop is a dedicated external Docker network with no published port? | Accept. | Pending |
| Q5 | Do you accept CAA with `accounturi` of the proxy account and `issuewild ";"`, added right after the first production certificate? | Accept. | Pending |
| Q6 | What happens to the `caddy-acme` token? | With HTTP-01: delete it. With DNS-01: rename it to `app-acme`. | Pending |
| Q7 | Do you accept this ADR as the amendment of ADR-0005 (section 6)? | Accept. | Pending |

## Revisit when

- The app moves to a cloud host, or the front reverse proxy goes away.
- The owner's answer to U1 or U2 changes.
- Port 80 can no longer stay open (then DNS-01).
- A LAN-only test name becomes necessary (then DNS-01 for that name).
