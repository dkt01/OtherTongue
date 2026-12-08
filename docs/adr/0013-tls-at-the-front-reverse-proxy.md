# ADR-0013: TLS at the front reverse proxy for the app host

- **Status:** Proposed
- **Date:** 2026-12-07
- **Deciders:** Project owner (human approver); architect-backend
- **Bead:** OtherTongue-ii2
- **Decision record:** in the `--design` field of the bead. Not accepted yet. The skeptic answer and the human answers to Q1 to Q6 are pending.
- **Spec:** none. This ADR is short. [docs/deploy.md](../deploy.md) has the steps.
- **Relation to other ADRs:** This ADR supersedes the parts of [ADR-0005](0005-hosting-deployment-and-tls.md) that section 6 lists. All other parts of ADR-0005 stay in force.

## Context

ADR-0005 says that Caddy ends TLS for `app.othertongue.net`, gets its certificate through ACME DNS-01, and publishes host ports for 80 and 443. These facts changed:

| # | Decision or fact | Source |
|---|---|---|
| F1 | A front reverse proxy already runs on the host. It owns public ports 80 and 443. The router cannot split traffic by host name, so the proxy must stay the one owner of both ports. | Human, 2026-12-06 ([docs/deploy.md](../deploy.md), "Router and home network") |
| F2 | The front reverse proxy ends TLS for the app host. It sends plain HTTP to Caddy on port 8081. Caddy has no certificate, no DNS plugin and no token. | Human, 2026-12-06 ("Let's do option 1"); [docs/deploy.md](../deploy.md), "Caddy behind the front proxy" |
| F3 | The front reverse proxy serves another site too. It has one validation method for each certificate. It can already hold a certificate for another name. | Review of PR #74 and PR #76 |
| F4 | Public port 80 already reaches the front reverse proxy. It redirects HTTP to HTTPS. | [docs/deploy.md](../deploy.md), "Router steps" |

The forces are the same as in ADR-0005: security first, then correctness, data integrity and simple operation on one host. The app host is the passkey origin for every user (ADR-0005 section 4). The PWA needs a valid certificate from the first user-facing build (ADR-0005 D2).

This ADR covers v1 only: the app host on the home host, for Alpha 0 and Alpha 1. The move to a cloud host (ADR-0005 section 8) is out of scope.

## Decision

The front reverse proxy ends TLS for the app host with its own certificate. It gets the certificate from Let's Encrypt. It sends plain HTTP to Caddy over a Docker network that only the proxy and Caddy join. Caddy publishes no port. The validation method is a human choice (Q1). This ADR recommends HTTP-01.

### 1. Certificate

| Item | Value | Source |
|---|---|---|
| Holder | The front reverse proxy. Caddy holds no certificate and runs no ACME client. | F2 |
| Issuer | Let's Encrypt only. Turn off any other CA in the proxy, because CAA allows only Let's Encrypt (section 4). | ADR-0005 section 3; Proposed |
| Separate certificate | The app host has its own certificate. The certificate has only `app.othertongue.net` (and later names of `othertongue.net`). It does not share a certificate with a name of another site. | Proposed. Q2. |
| Why separate | Each certificate goes into public Certificate Transparency (CT) logs with all its names. A shared certificate links `othertongue.net` to the other name for good. A shared certificate also has one renewal: a failure for one name stops both. | Proposed |
| Staging test | Before the first production certificate, get a certificate from the Let's Encrypt staging endpoint. This avoids the production rate limits. | ADR-0005 section 3 |
| Renewal | The front reverse proxy renews the certificate. The CT monitor of bead OtherTongue-uei.16 shows each new certificate. Check the expiry date after the first renewal. | Proposed |
| Other names | `othertongue.net` (landing site) and an optional LAN-only test name follow the same rules when they are added. A LAN-only name needs DNS-01, because Let's Encrypt cannot reach it over HTTP. | ADR-0005 sections 3 and 4 |

If the front reverse proxy cannot hold a separate certificate for the app host, stop. Do not add the app host to the other certificate. Tell the human. The human chooses one of these: a shared certificate (with the CT link), or TLS passthrough by host name to Caddy (Caddy then gets the certificate as in ADR-0005). The second needs a new ADR.

### 2. Validation method

| Item | Value | Source |
|---|---|---|
| Recommended | HTTP-01 on public port 80. The front reverse proxy answers the challenge at `/.well-known/acme-challenge/` and redirects all other HTTP requests to HTTPS. No DNS token is on the host. | Proposed. Q1. |
| Alternative | DNS-01 at deSEC. The token can write only TXT records at `_acme-challenge.app` (ADR-0005 section 4). The token is a file that only the proxy can read. | ADR-0005 D2. Q1. |
| If DNS-01 fails | Bead OtherTongue-2gt tests DNS-01 with the scoped token against the staging endpoint. If the test fails, use HTTP-01. Do not make the token wider. Do not use a zone-wide token. Record the error (without the token) in bead OtherTongue-ii2. | Proposed |
| If HTTP-01 fails | Check that public port 80 reaches the proxy from outside, and that no AAAA record exists without inbound IPv6 ([docs/deploy.md](../deploy.md), "IPv6"). Let's Encrypt prefers IPv6 when an AAAA record exists. If HTTP-01 still fails, use DNS-01 with the scoped token. | Proposed |

Why HTTP-01 for v1:

- ADR-0005 chose DNS-01 because Caddy did not own port 80, and DNS-01 needs no inbound port. With F1 and F4, port 80 reaches the certificate holder already.
- The front reverse proxy is shared with another site (F3). A DNS token there is one more secret on a shared host. deSEC tokens can also read all record sets of the account ([docs/deploy.md](../deploy.md), "Tokens").
- HTTP-01 uses no DNS plugin. A plugin for deSEC has had a reported write error with scoped tokens (bead OtherTongue-2gt).

The cost of HTTP-01: port 80 must stay open to the internet. A LAN-only test name cannot get a certificate. v1 does not need one.

### 3. Trust boundary and the plain HTTP hop

The front reverse proxy ends TLS, so it sees every request and response in plain text. This includes passwords, session cookies and passkey messages. It is therefore part of the app's trusted base, like Caddy and the API. The proxy also serves another site, so a fault in that site or in the proxy config can affect the app. The owner runs the proxy, so the rule "Third parties" in ADR-0005 section 4 still holds.

| Item | Value | Source |
|---|---|---|
| Network | Make a dedicated Docker network for the hop. Only the front reverse proxy and Caddy join it. The API, PostgreSQL and the other site are not on it. | Proposed. Q3. |
| Name | Caddy has a unique alias on that network, not the bare name `caddy`. The proxy sends requests to `http://<alias>:8081`. Bead OtherTongue-uei.53 sets the alias. | Proposed |
| Published port | Caddy publishes no host port. | Proposed. Supersedes ADR-0005 section 2. |
| Fallback | If the proxy cannot join the network, publish 8081 only on the one host address that the proxy uses (for example `127.0.0.1` if the proxy uses the host network). Never publish it on all addresses. Never forward it from the router. | Proposed |
| Headers | Caddy adds the security headers of ADR-0004 section 5 and HSTS. The front reverse proxy adds no security header for the app host and removes none. | [docs/deploy.md](../deploy.md) |
| TLS settings | The proxy offers TLS 1.2 and 1.3 only for the app host. | Proposed |
| Client IP (Alpha 1) | The front reverse proxy appends the client address to `X-Forwarded-For` and sets `X-Forwarded-Proto`. Caddy trusts these headers only from the proxy address (`trusted_proxies static <proxy address>` with `trusted_proxies_strict`). If the proxy has no fixed address, trust only the subnet of the dedicated network. Caddy sends `X-Forwarded-For {client_ip}` to the API. The API trusts only Caddy (ADR-0005 section 2). | Proposed. Supersedes the open point in [docs/deploy.md](../deploy.md). |

Residual risks (accepted, not solved here):

- The host runs software that this project does not maintain. Its update state is outside this project. A compromise of the host or the front reverse proxy exposes all app traffic.
- The public A record points to a home connection. It shows the approximate location of the host.
- The proxy and its config are not in this repository. The owner keeps them current.

### 4. CAA and the ACME account

| Item | Value | Source |
|---|---|---|
| CAA | One CAA record at the apex `othertongue.net`: `issue "letsencrypt.org; accounturi=<proxy account URI>; validationmethods=<method>"`. `<method>` is `http-01` or `dns-01` (Q1). Bead OtherTongue-uei.16 adds it in Alpha 1. | ADR-0005 section 4; Proposed (`validationmethods`, RFC 8657). Q4. |
| Account | `accounturi` names the ACME account of the front reverse proxy. That account can also hold certificates for the other site. CAA still allows `othertongue.net` certificates from that one account only. | Proposed |
| Account key | The account key is in the storage of the front reverse proxy, not in `caddy_data`. If the key is lost, or the proxy moves, add the new account URI to CAA before the next request. Then remove the old one. | Supersedes ADR-0005 section 4, row "ACME account on a new host" (for v1) |

### 5. Tokens and the DNS updater

| Item | Value | Source |
|---|---|---|
| With HTTP-01 | Delete the `caddy-acme` token at deSEC. Remove it from `infra/dns/desec-setup.sh` and [docs/deploy.md](../deploy.md) in a follow-up bead. | Proposed. Q5. |
| With DNS-01 | Rename the token to `app-acme`. Name a token for what it can change, not for its holder: the holder can change again. Rename it at the next run of `infra/dns/desec-setup.sh`, and update the script and [docs/deploy.md](../deploy.md) in the same PR. | Proposed. Q5. |
| DNS updater | Unchanged: the `home-ip-updater` token and the updater container (ADR-0005 section 4). | ADR-0005 D4 |
| Updater form | The updater is a short script, not a ready image. The script calls the deSEC API with the scoped token from a file, and our tests cover it. We did not find that a ready image supports deSEC token policies and a token file. | [docs/deploy.md](../deploy.md), "Image" |

### 6. Parts of ADR-0005 that this ADR supersedes

| ADR-0005 part | New rule |
|---|---|
| D1: "Caddy ... gets Let's Encrypt certificates" | The front reverse proxy gets them (section 1). |
| D2: "through ACME DNS-01" and the DNS-01 token | Section 2 (method per Q1). The rest of D2 stays: TLS from the first build, the final host name, no local CA. |
| Decision: "Caddy gets a Let's Encrypt certificate ... through DNS-01" | Sections 1 and 2. |
| Section 1, `caddy` image: the deSEC DNS plugin | The official Caddy image with no plugin. |
| Section 2, "Published ports" and "Host ports" | Caddy publishes no port (section 3). |
| Section 2, "Client IP" | Extended by section 3, row "Client IP". The API rule stays. |
| Section 3, rows "Certificates", "DNS-01 token", "Issuer", "Staging test", "`caddy_data`" | Sections 1 and 2. `caddy_data` holds no ACME key or certificate. |
| Section 4, rows "Tokens" (DNS-01 part), "CAA", "CAA account URI", "ACME account on a new host" | Sections 4 and 5. |
| Section 5, row "`caddy_data`" backup | Not needed while Caddy holds no private key. |
| Section 6, `caddy`: "The host maps 80 and 443 to them" | Caddy listens on 8081 in the container. No host port. |
| Section 7: `OT_ACME_CA`, `OT_ACME_EMAIL`, `OT_DNS_CHALLENGE_TOKEN_FILE` | Not settings of our stack. The proxy holds the equivalents. |
| Q1 recommendation: "publish Caddy on 8080 and 8443" | Superseded by F1 and section 3. |

ADR-0005 section 8 (move to a cloud host) assumes that Caddy ends TLS. It stays as written. Revisit it at the move.

## Options considered

### Certificate

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Separate certificate in the front reverse proxy (chosen)** | No CT link to the other site. Own renewal. Own method. | The proxy must support a second certificate. More proxy config. |
| B. Shared certificate | One certificate to renew. Standard path of many proxies. | CT logs link the names for good. One method for both names. One failure stops both. |
| C. TLS passthrough by host name to Caddy | Caddy keeps ADR-0005 TLS. The proxy never sees plain traffic. | Stream config in the proxy. Against the human choice F2. Kept as a fallback only. |

### Validation method

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. HTTP-01 (recommended)** | No secret on the shared host. No DNS plugin. Port 80 already reaches the proxy. | Port 80 must stay open. No LAN-only names. |
| B. DNS-01 with the scoped token | No inbound port. LAN-only names work. The human chose it before F1 (ADR-0005 D2). | A token on a shared host that can read all records. Plugin risk (bead OtherTongue-2gt). |
| C. DNS-01 with a zone-wide token | Works with any plugin. | The token can change the passkey origin record. Rejected. |

### The plain HTTP hop

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Dedicated Docker network, no published port (chosen)** | Nothing outside the two containers reaches Caddy. | The proxy must join a network of our stack. |
| B. Publish on one host address | Works if the proxy cannot join the network. | Any process on that address can reach plain HTTP. |
| C. Publish on all addresses | Simple. | The LAN reaches plain HTTP and can spoof forwarded headers. Rejected. |

## Consequences

- **Good:**
  - Caddy and its image are simpler: no ACME, no plugin, no token, no private key in `caddy_data`.
  - With HTTP-01, the host holds one DNS token (the updater token), not two.
  - No CT link between `othertongue.net` and the other site.
- **Bad:**
  - The front reverse proxy sees all plain traffic. Its config is outside this repository.
  - The ACME account key moves to the proxy. CAA follows the proxy account.
  - The cloud move plan (ADR-0005 section 8) no longer matches v1.
- **Follow-up:**
  - OtherTongue-2gt: run only if the human keeps DNS-01 (Q1).
  - OtherTongue-uei.5: the TLS steps happen in the proxy, with the chosen method.
  - OtherTongue-uei.53: the dedicated network, the unique alias, no published port.
  - OtherTongue-uei.16: CAA with the proxy account and `validationmethods`.
  - With HTTP-01: a bead to delete `caddy-acme` and remove it from the setup script and the docs. With DNS-01: a bead to rename it to `app-acme`.

## Questions for the human

| # | Question | Recommendation | Human decision |
|---|---|---|---|
| Q1 | Scope: can v1 be simpler? Which validation method does the app host use? | HTTP-01. It cuts the DNS token from the shared host, the plugin risk and bead OtherTongue-2gt. If you keep DNS-01 and bead 2gt fails, use HTTP-01. | Pending |
| Q2 | Separate or shared certificate? | Separate. If the proxy cannot do it, stop and decide again (section 1). | Pending |
| Q3 | Do you accept the trust boundary: the proxy sees plain traffic, and the hop is a dedicated Docker network with no published port? | Accept. | Pending |
| Q4 | Do you accept CAA with `accounturi` of the proxy account and `validationmethods`, still in Alpha 1 (bead OtherTongue-uei.16)? | Accept. | Pending |
| Q5 | What happens to the `caddy-acme` token? | With HTTP-01: delete it. With DNS-01: rename it to `app-acme`. | Pending |
| Q6 | Do you accept this ADR as the amendment of ADR-0005 (section 6)? | Accept. | Pending |

## Revisit when

- The app moves to a cloud host, or the front reverse proxy goes away.
- The front reverse proxy cannot hold a separate certificate.
- Port 80 can no longer stay open (then DNS-01).
- A LAN-only test name becomes necessary (then DNS-01 for that name).
