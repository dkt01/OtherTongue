# ADR-0005: Hosting, deployment and TLS

- **Status:** Accepted (2026-12-05)
- **Date:** 2026-12-05
- **Deciders:** Project owner (human approver); architect-backend
- **Bead:** OtherTongue-iq3.24
- **Superseded in part (2026-12-07):** [ADR-0013](0013-tls-at-the-front-reverse-proxy.md) moves TLS for the app host to a front reverse proxy. Its section 6 lists the affected parts. All other parts of this ADR stay in force.

## Context

Other Tongue runs first on a home NAS that has Docker and Portainer. Later it must move to a cloud host with little work ([ADR-0001](0001-technology-stack.md), [plan.md section 1](../plan.md#1-architecture-recommended-each-item-gets-an-adr-in-phase-0), row "Deploy"). One person operates it.

These are the forces:

- **Security comes first.** The order of priority is security, correctness, data integrity, simple operation on one NAS, performance, scale.
- **The PWA needs HTTPS.** Service workers and `crypto.subtle` work only in a secure context. Over plain HTTP on a LAN address, the app has no offline mode and no install ([spike 0004 section 8](../spikes/0004-offline-sync.md#8-findings-and-risks)).
- **Passkeys need the final domain.** A passkey is bound to its RP ID forever ([spike 0005 section 5](../spikes/0005-passkeys.md#5-rp-id-and-origin-rules)). [ADR-0004](0004-authentication-and-sessions.md) adds passkeys only on `othertongue.net`.
- **An origin change loses local data.** The browser keeps IndexedDB, the installed app and the service worker for each origin. A new host name starts empty ([ADR-0002](0002-offline-storage-and-sync.md)).
- **A home network.** The public IP address can change. The NAS can use ports 80 and 443 for its own web interface. The router decides what the internet can reach.
- **User data must survive.** PostgreSQL holds accounts and learning events. A lost disk must not lose them.

### Decisions already taken

This ADR records these decisions. It does not make them again.

| # | Decision | Source |
|---|---|---|
| D1 | Docker Compose with three services: `api`, `postgres`, `caddy`. Deploy it as a Portainer stack on the NAS. Caddy serves the static web app and site, sends `/api` to the API, and gets Let's Encrypt certificates. | [ADR-0001](0001-technology-stack.md), [plan.md section 1](../plan.md#1-architecture-recommended-each-item-gets-an-adr-in-phase-0) |
| D2 | Use TLS from the first build that users touch. Use real Let's Encrypt certificates through ACME DNS-01. The DNS token can change only `_acme-challenge` records, or only a delegated challenge zone. Do not use a local CA. Use the final host name under `othertongue.net` from the start, so no user changes origin. Tell users to install the app, so the browser keeps its data (iOS eviction). | Human: bead OtherTongue-sup (TLS from the first build, install prompt); bead OtherTongue-uei.13 (Let's Encrypt DNS-01, final host name, no local CA), 2026-12-05 |
| D3 | `othertongue.net` is owned, and the human controls its DNS. Passkeys start only when the app runs there, with RP ID `othertongue.net`. | Human: bead OtherTongue-bsw; bead OtherTongue-uei.13 (DNS control), 2026-12-05 |
| D4 | The app host has a direct DNS record at the `othertongue.net` DNS provider. An updater with a token scoped to that one record keeps it on the home IP address. DuckDNS is not used. | Human, open question Q7 (2026-12-05) |
| D4a | DNS for `othertongue.net` is hosted at deSEC. The registrar stays Namebright; its nameservers point to deSEC. deSEC tokens can be limited by domain, host name and record type, so each secret token changes only what it needs (see "Tokens"). | Human, 2026-12-05 (bead OtherTongue-uei.23). Token scoping: [deSEC token scoping](https://talk.desec.io/t/new-token-scoping-interface/782), not yet tested by us |
| D5 | The API reads its settings from environment variables. `docs/building.md` lists them until `docs/configuration.md` exists. | [docs/building.md](../building.md), [factory.md hard rule 9](../factory.md#3-hard-rules) |
| D6 | Postgres backup script in Phase 2. Restore drill before public launch (G6). | [plan.md Phase 2 and Phase 6](../plan.md#4-phases-and-gates) |

**Note:** bead OtherTongue-uei.13 replaces the "local CA first" part of bead OtherTongue-sup. D2 and D4 also change plan.md: Phase 2 says "HTTP first", section 1 names DuckDNS, and Phase 6 puts `othertongue.net` at launch. The plan text is not updated yet (open question Q6).

**Note:** the human decided the former open question Q8 (TLS before DNS) in bead OtherTongue-uei.13. It is now D2. D4 (the former Q4, dynamic address) is decided in Q7.

## Decision

Run one Docker Compose stack (`api`, `postgres`, `caddy`) as a Portainer stack on the NAS. Only Caddy publishes ports. From the first user-facing build, the app runs on its final `othertongue.net` host name. Caddy gets a Let's Encrypt certificate for it through DNS-01. The same stack later runs on a cloud host. Bead OtherTongue-uei.23 gives the DNS setup.

The "Source" column in each table gives the origin of each item. "Decided" means a human decision. "Proposed" means that this ADR proposes it. The human accepts or changes it with this ADR. "Open" means that it is not decided.

### 1. Services and images

| Item | Value | Source |
|---|---|---|
| Compose file | `infra/compose.yaml`. `infra/.env.example` shows every variable with a placeholder. | D1; Proposed (paths) |
| `api` image | Multi-stage build. The runtime stage is a small base image (distroless or Debian slim) with the API binary only. | Proposed |
| `caddy` image | The official Caddy image, plus the deSEC DNS plugin for the `othertongue.net` zone (not yet verified that a maintained plugin exists; if not, use acme-dns or write a small one), plus the built `apps/web/dist` and `apps/site/dist`. One image tag is one release of the static files. | D2; Proposed |
| `postgres` image | The official `postgres` image, major version 16 or later (ADR-0001). Pin the major version. | ADR-0001; Proposed (pin) |
| Image tags | Pin each image by version tag and digest. Do not use `latest`. | Proposed |
| Image build | CI builds the `api` and `caddy` images and pushes them to a registry. The NAS pulls them. [ADR-0014](0014-publish-only-from-a-github-release.md) sections 1 and 4: CI pushes the `api`, `caddy` and DNS updater images only from a published GitHub release, not from a push to `main`. | Proposed. Open question Q4. |
| CPU architecture | Build for the NAS architecture. If it is not known, build `linux/amd64` and `linux/arm64`. | Open question Q1 |
| Deploy and update | Redeploy the Portainer stack with new image tags. No automatic updater. `docs/operations.md` (OtherTongue-tqm.1) gives the steps. | Proposed |
| Log size | Set the Docker log driver to rotate files (for example 10 MB, 5 files), so logs cannot fill the NAS disk. The API logs JSON (`OT_LOG_FORMAT=json`). | Proposed |

### 2. Network, ports and headers

| Item | Value | Source |
|---|---|---|
| Published ports | Only `caddy` publishes ports: 443 for HTTPS, and 80 to redirect to HTTPS. DNS-01 needs no inbound port. | Proposed |
| PostgreSQL | No `ports:` entry. The port is not exposed on the host or on the LAN. | Proposed |
| API | No `ports:` entry. The Compose file sets `OT_API_ADDR=0.0.0.0:8080`, so the API listens inside the Compose network. The default `127.0.0.1:8080` in [docs/building.md](../building.md) is for local development. | D5; Proposed |
| Networks | `backend` network (`internal: true`) for `api` and `postgres`. `edge` network for `caddy` and `api`. `postgres` is not on `edge`. Update 2026-12-11 (bead OtherTongue-0kln): `api` is also on a `mail` network that is not internal, so that it can reach the SMTP relay. No other service is on it. | Proposed |
| Host ports | If the NAS uses 80 and 443, Caddy publishes other host ports (for example 8080 and 8443). The router forwards public 443 (and 80) to them. | Proposed. Open question Q1. |
| Client IP | Caddy adds the client IP as the rightmost `X-Forwarded-For` value. The API reads only that rightmost value. Give Caddy a fixed address on the `edge` network. The API trusts the header only from that address. Do not configure a broad trusted range. Bead OtherTongue-uei.8 checks that the API logs real client IPs. ADR-0004 uses the client IP for rate limits. | Proposed |
| Security headers | Caddy adds the headers in [ADR-0004](0004-authentication-and-sessions.md) section 5 to every response. HSTS follows section 3. | Proposed |
| Caddy admin API | Off, or bound to `localhost` inside the container. | Proposed |

### 3. TLS

| Item | Value | Source |
|---|---|---|
| Certificates | Let's Encrypt certificates through ACME DNS-01, from the first user-facing build. No local CA. | Decided: D2 |
| Host name | The final app host under `othertongue.net` from the first build (open question Q3). There is no separate test origin. No user changes origin. | Decided: D2 |
| DNS-01 token | The token can change only `_acme-challenge` records, or only a delegated challenge zone (for example acme-dns). It is a secret. | Decided: D2 |
| Issuer | Caddy uses only the Let's Encrypt issuer. Turn off the ZeroSSL fallback, because CAA allows only Let's Encrypt (section 4). | Proposed |
| Staging test | Before the first production certificate, test the setup against the Let's Encrypt staging endpoint. This avoids the production rate limits. The staging account has its own account URI. Add it to CAA for the test only. Then remove it. | Proposed |
| `caddy_data` | A persistent volume. It holds the ACME account key and the certificates. | Proposed |
| HSTS | Send `Strict-Transport-Security` from the first user-facing build. Start with a short `max-age` (1 day). Increase it after a stable month. Do not ask for HSTS preload until the hosting is final. | Proposed |
| LAN-only test name | Optional. A name such as `lan.othertongue.net` can get a certificate in the same way, for tests only. Real users never use it. Passkeys are off on it. | Decided: D2 (optional); Proposed (passkeys off) |
| Passkeys | On the app host only, with RP ID `othertongue.net` (ADR-0004 section 8). | D3 |

**Warning:** do not use Caddy `tls internal` on any device. Its root has no name constraints. A device that trusts it accepts a certificate for any domain that the key signs.

### 4. DNS for the passkey origin

The app host is the passkey origin for every user. Whoever controls its DNS can send users to another server. These rules limit that risk. Bead OtherTongue-uei.23 gives the exact records, the token scopes and the human steps.

| Item | Value | Source |
|---|---|---|
| App host record | A direct A record (and AAAA if used) at the `othertongue.net` DNS provider. | Decided: D4 |
| Updater | An updater keeps the record on the home IP address. Its token can change only that one record. Where it runs (router, NAS or a small extra container) is in bead OtherTongue-uei.23. | Decided: D4 (scoped token); Open (location) |
| Tokens | At deSEC: the DNS-01 token has one policy for TXT records at `_acme-challenge.app` (and `_acme-challenge` for the apex if the landing site needs a certificate). The updater token has policies for A and AAAA records at `app` (and at the apex, if the landing site is served there). deSEC needs both A and AAAA policies for a dynamic update. Test the scoping before G2: each token must fail on any other record. In general, two secret tokens: the DNS-01 token (challenge records only) and the updater token (app host record only). Neither token can change other records. If the provider cannot scope a token this way, delegate `_acme-challenge` to a separate zone for the DNS-01 token. For the updater token, delegate a sub-zone for the app host, or move DNS to a provider with scoped tokens. | Decided: D2; Proposed: D4, two tokens, fallbacks |
| DuckDNS | Not used. | Decided: D4 |
| CAA | A CAA record at the apex `othertongue.net` allows only Let's Encrypt and only our ACME account (`accounturi`, RFC 8657). It covers each subdomain that has no CAA record of its own. A party that controls the app host record still cannot get a certificate from another account. Bead OtherTongue-uei.16. | Proposed |
| CAA account URI | Create the production ACME account first, or get the first production certificate with a CAA record that has no `accounturi`. Then add `accounturi` with the production account URI. List only the production account URI. | Proposed; bead OtherTongue-uei.16 |
| ACME account on a new host | `accounturi` binds certificates to the one ACME account key in `caddy_data`. On a move to a new host, or if `caddy_data` is lost, do one of these before Caddy asks for a certificate: copy the account key to the new `caddy_data`, or add the new account URI to CAA and wait for the CAA TTL. After the move, remove the old account URI from CAA, deactivate the old account, and wipe the old `caddy_data`. | Proposed; bead OtherTongue-uei.16 |
| CT monitoring | A Certificate Transparency monitor alerts the owner about each new certificate for `othertongue.net` and its subdomains. Bead OtherTongue-uei.16. | Proposed |
| Same origin | The app and the API use the same host. Caddy sends `/api` to the API. Then the API needs no CORS (ADR-0004 section 5). | D1; Proposed |
| Landing site | Our own Caddy serves the landing site at the apex `othertongue.net`. | D1; Proposed |
| Third parties | Do not put the apex or any `othertongue.net` subdomain on a host that another party controls. Each host that serves an `othertongue.net` name can run passkey ceremonies for this RP ID. The apex host can also publish `/.well-known/webauthn`. | Spike 0005 section 5.2; Proposed (apex) |

### 5. PostgreSQL data and backups

| Item | Value | Source |
|---|---|---|
| Data | A named volume on the NAS disk. | Proposed |
| Database user | The API connects as an application role that owns the application database. It is not the PostgreSQL superuser. Separate roles for migrations and runtime come before public launch: bead OtherTongue-tqm.2. | Proposed |
| Migrations | The API runs SQLx migrations at start. Each migration has a down step. Before a destructive migration, the runbook makes a backup first. | Proposed |
| Backup method | `pg_dump --format=custom` of the application database, once each day. A script in `infra/` runs it with `docker exec` from the NAS task scheduler. No extra service. | D6; Proposed (method) |
| Encryption | The script encrypts each dump with `age` before it writes the file. The encryption key is not on the NAS. Only the public recipient key is. | Proposed |
| Location | A NAS folder that is not shared on the network. | Proposed |
| Retention | 7 daily, 4 weekly and 6 monthly dumps. A deleted account therefore stays in backups for up to 6 months. `legal-privacy` reviews this before G2. The API deletes inactive accounts after 18 months (ADR-0004 D8), so their data stays in backups for up to 6 more months. | Proposed; Decided (inactive accounts) |
| Second copy | Copy each encrypted dump off the NAS. For now, the copy goes to the owner's personal Dropbox account and stays 90 days ([deploy.md](../deploy.md#4-set-up-the-off-site-copy)). This account has no data processing agreement, and the copy may be outside the United States. | Temporary exception (human, 2026-12-22). Q5. |
| Failure report | If the script fails, it exits with an error. The NAS scheduler then sends a notice to the owner. | Proposed |
| Restore test | Before G2, restore the newest dump into a scratch database. Check that the newest dump is less than 26 hours old. Do the full drill at G6 (OtherTongue-tqm.1). | D6; Proposed (G2 test) |
| `caddy_data` | Back it up too, encrypted with `age`, because it holds private keys. | Proposed |

### 6. Container users and hardening

| Service | User | Hardening | Source |
|---|---|---|---|
| `api` | A fixed non-root UID (for example 10001). | Read-only root file system. `cap_drop: [ALL]`. `no-new-privileges`. No shell in the runtime image if distroless. | Proposed |
| `caddy` | A non-root user. Inside the container, Caddy listens on high ports. The host maps 80 and 443 to them. | `cap_drop: [ALL]`. `no-new-privileges`. | Proposed |
| `postgres` | The official entrypoint starts as root, fixes volume ownership, and then runs the server as the `postgres` user. | `no-new-privileges`. No published port. | Proposed. The server process is non-root. The entrypoint is not. |

### 7. Configuration and secrets

All settings come from environment variables (D5). The API refuses to start if a required value is missing or wrong.

| Rule | Source |
|---|---|
| Secrets never go in Git, in the Compose file, in logs or in bead text. | factory.md hard rule 2 |
| Secret values come from files through Compose `secrets:`. The variable for each secret ends in `_FILE` and holds the file path (for example `OT_DATABASE_URL_FILE`, `POSTGRES_PASSWORD_FILE`). | Proposed |
| The API never logs its configuration values. It logs only the names of settings that are missing or wrong. | Proposed |

The settings that exist now are in [docs/building.md](../building.md): `OT_DATABASE_URL_FILE` (it is also in the table below), `OT_API_ADDR`, `OT_LOG_FORMAT`, `RUST_LOG`. This ADR and ADR-0004 need more settings. The names below are proposals. `docs/configuration.md` (bead OtherTongue-uei.7) gives the final names.

| Proposed setting | Secret | Meaning |
|---|---|---|
| `OT_DATABASE_URL_FILE` | Yes | File with the PostgreSQL connection for the application role |
| `POSTGRES_PASSWORD_FILE` | Yes | File with the superuser password for the `postgres` container (first start only) |
| `OT_PUBLIC_ORIGIN` | No | Public origin of the app, for example `https://app.othertongue.net`. Used for the `Origin` check, email links and passkeys. |
| `OT_APP_HOST` | No | Host name that Caddy serves |
| `OT_ACME_CA` | No | `production` or `staging` (section 3) |
| `OT_ACME_EMAIL` | No | Contact address for Let's Encrypt |
| `OT_DNS_CHALLENGE_TOKEN_FILE` | Yes | File with the DNS-01 token (section 4) |
| `OT_TRUSTED_PROXY` | No | Address of the Caddy container, for `X-Forwarded-For` |
| Updater token | Yes | Only if the updater runs in the stack (section 4) |
| SMTP settings | Password: yes | See ADR-0004 section 3 |
| `OT_WEBAUTHN_RP_ID` | No | `othertongue.net`. Passkeys stay off when it is not set (ADR-0004 section 8). |

### 8. Move to a cloud host

The same Compose file runs on a cloud VM. The move has these steps:

1. Deploy the stack on the VM with the same image tags.
2. Copy the ACME account key from the NAS `caddy_data` to the VM. If you cannot copy the key, add the VM account URI to CAA and wait for the CAA TTL (section 4).
3. Let Caddy on the VM get its certificate. DNS-01 does not need the app host to point at the VM.
4. Stop the updater on the NAS, so it cannot change the record back.
5. Stop the NAS stack. Make a final dump. Restore it on the VM.
6. Point the app host record at the VM in one change.
7. Remove the old account URI from CAA if it changed. Deactivate the old ACME account. Revoke the NAS DNS-01 token and updater token at the DNS provider. The VM uses new tokens. Wipe the NAS `caddy_data`.

The RP ID does not change, so passkeys keep working. The cloud provider is not decided. This ADR does not choose one.

## Options considered

### Where and how to run

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Docker Compose as a Portainer stack on the NAS (chosen, D1)** | No hosting cost. Docker and Portainer run the stack. The same file runs on a laptop or a cloud VM. | Home internet, power and disk are single points of failure. The home IP address is public. |
| B. Small Kubernetes (k3s) on the NAS | Rolling updates. Standard manifests. | Much more to learn and run for one person. No gain with one API process. |
| C. Cloud VM from the start | Better uptime. Static IP address. | Monthly cost. More public attack surface to manage from the first day. |

### Certificates from the first build

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Let's Encrypt DNS-01 on the final host name (chosen, D2)** | No device trusts anything new. No origin change later. No inbound port for the challenge. Works for LAN-only names. | Custom Caddy build with a DNS plugin. A DNS token on the NAS. Host names appear in public CT logs. |
| B. Let's Encrypt HTTP-01 or TLS-ALPN-01 | Standard Caddy image. No DNS token. | The router must forward port 80 or 443 before the first certificate. Does not work for LAN-only names. |
| C. Local CA with name constraints on test devices | No DNS work. No third party. | Manual trust on each device. Android PWA trust is unverified. An origin change later. The human chose A (bead OtherTongue-uei.13). |
| D. Caddy `tls internal` with its default root | Built into Caddy. One line. | The root has no name constraints. |
| E. Plain HTTP until DNS | No setup. | No service worker, so no offline mode and no install (spike 0004). The human rejected this (OtherTongue-sup). |

### Dynamic address

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Direct record with a scoped updater token (chosen, D4)** | Only our DNS provider controls the passkey origin. CAA protects it. | Needs a provider that can scope a token to one record. deSEC does (D4a). |
| B. CNAME to a DuckDNS name | Free. Many routers support DuckDNS. | The CAA lookup follows the CNAME, so the DuckDNS operator can override our CAA. DuckDNS then controls where the passkey origin points. |

### Backups

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Daily `pg_dump` from the NAS task scheduler (proposed)** | Simple. A dump restores on the same or a later PostgreSQL major version. No extra service. | Up to one day of data loss. Depends on the NAS scheduler. |
| B. Backup sidecar container with cron | Part of the stack, so it moves with it. | A fourth service. It needs access to the database password. |
| C. WAL archiving (for example pgBackRest) | Point-in-time recovery. Minutes of data loss at most. | Much more to set up and test for one person. |

## Consequences

- **Good:**
  - The PWA installs and works offline from the first user-facing build.
  - No user changes origin, so no learner loses local data to a host name change.
  - PostgreSQL and the API are not reachable from the LAN or the internet. Only Caddy is.
  - Passkeys arrive once, on their final origin, and a move to the cloud keeps them.
  - CAA and CT monitoring limit the harm if a DNS account is compromised.
  - The same stack runs on the NAS, a laptop and a cloud VM.
- **Bad:**
  - `othertongue.net` DNS must work before the first user-facing build. This is earlier than plan.md Phase 6 says.
  - The NAS holds two DNS tokens. A badly scoped token can change other records.
  - Host names appear in public CT logs.
  - Home internet, power and disk failures stop the app. Daily dumps can lose up to one day of data.
  - CI must build and push images. If the NAS architecture is not known, CI builds for two.
  - The `postgres` entrypoint starts as root.
- **Follow-up:**
  - OtherTongue-uei.23: DNS setup for DNS-01 and the app host.
  - OtherTongue-uei.5: TLS setup that follows uei.13 and uei.23.
  - OtherTongue-uei.8: `docs/deploy.md` (Compose, Portainer, Caddy, TLS, DNS, backups) and the client IP check.
  - OtherTongue-uei.16: CAA with `accounturi` and CT monitoring.
  - OtherTongue-tqm.1: `docs/operations.md` (upgrades, migrations, restore drill, certificates, incidents).
  - OtherTongue-tqm.2: separate PostgreSQL roles for migrations and runtime.
  - OtherTongue-uei.7: `docs/configuration.md` with the final setting names.
  - `pm` makes beads for the Compose file and images, the backup script, and the image build in CI.
  - Update plan.md section 1, Phase 2, G2 and Phase 6 in a separate PR (Q6).

## Questions and decisions

| # | Question | When | Recommendation | Human decision (2026-12-05) |
|---|---|---|---|---|
| Q1 | Which NAS model and CPU architecture do we use? Are ports 80 and 443 free on it? Can the router forward port 443? Is the home connection behind CGNAT? Does the ISP block inbound port 443? | Before the Compose bead starts | Check the NAS and the home connection. If the NAS uses 80 and 443, publish Caddy on 8080 and 8443. Then forward public 443 and 80 to them. If CGNAT or the ISP blocks inbound ports, move to a small cloud VM early. A tunnel puts a third party in the passkey origin path. | **The human can forward ports.** To check before the Compose bead: the CPU architecture (build for it); whether ports 80 and 443 are free; whether the router's WAN address is public (an address in 100.64.0.0/10 means CGNAT); and whether inbound port 80 reaches the NAS (Let's Encrypt DNS-01 does not need it). The home address changes, so D4's updater is needed. Details of the home network are not recorded in this repository. |
| Q2 | How do devices on the home LAN reach the app host? | Before the first user-facing build | A local DNS record on the router that gives the NAS LAN address for the app host. Use NAT loopback on the router only if it has no local DNS. | Agreed. |
| Q3 | Which `othertongue.net` host names do we use for the app and for the landing site? | Before the first user-facing build (bead OtherTongue-uei.23) | `app.othertongue.net` for the app and API. The landing site at `othertongue.net`. Our own Caddy serves both (section 4). | Agreed: `app.othertongue.net` for the app and API, `othertongue.net` for the landing site. |
| Q4 | Which image registry do we use? | Before the image build bead | GitHub Container Registry, because the code and CI are on GitHub already. | Agreed: GitHub Container Registry. |
| Q5 | Where does the off-NAS backup copy go? Who keeps the `age` key? | Before G2 | A second disk or a cloud bucket. The owner keeps the key outside the NAS, with a second copy in a safe place. | Agreed. On 2026-12-22 the human chose, for now, the owner's personal Dropbox account (section 5, "Second copy"). |
| Q6 | Do you accept the plan changes from D2, D3 and D4? Plan section 1 names DuckDNS. Phase 2 says "HTTP first". Phase 6 puts `othertongue.net` at launch. | At acceptance of this ADR | Accept. Update plan.md section 1, Phase 2, G2 and Phase 6 in a separate PR. | **Accepted.** A separate PR updates plan.md section 1, Phase 2, G2 and Phase 6 (bead created). |
| Q7 | How does the app host record follow the home IP address? | Before the first user-facing build (bead OtherTongue-uei.23) | D4: a direct A record with an updater whose token can change only that record. Drop DuckDNS. If the provider has only zone-wide tokens, delegate a sub-zone for the app host, or move DNS. | **Agreed.** D4 is decided. DNS is hosted at deSEC (D4a). Still open: move the nameservers (bead OtherTongue-uei.23), check the Caddy plugin, test the token scoping. |

## Revisit when

- Home uptime or bandwidth is not enough for the users at a gate, or the app moves to a cloud host.
- One day of possible data loss is too much. Move to WAL archiving.
- The API runs as more than one process. Look again at rate limits (ADR-0004) and at a load balancer.
- The ISP changes to CGNAT or blocks inbound ports.
- The DNS provider can no longer scope tokens to one record or to challenge records.
