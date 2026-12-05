# ADR-0005: Hosting, deployment and TLS

- **Status:** Proposed
- **Date:** 2026-12-05
- **Deciders:** Project owner (human approver); architect-backend
- **Bead:** OtherTongue-iq3.24

## Context

Other Tongue runs first on a home NAS that has Docker and Portainer. Later it must move to a cloud host with little work ([ADR-0001](0001-technology-stack.md), [plan.md section 1](../plan.md#1-architecture-recommended-each-item-gets-an-adr-in-phase-0), row "Deploy"). One person operates it.

These are the forces:

- **Security comes first.** The order of priority is security, correctness, data integrity, simple operation on one NAS, performance, scale.
- **The PWA needs HTTPS.** Service workers and `crypto.subtle` work only in a secure context. Over plain HTTP on a LAN address or a DuckDNS name, the app has no offline mode and no install ([spike 0004 section 8](../spikes/0004-offline-sync.md#8-findings-and-risks)).
- **Passkeys need the final domain.** A passkey is bound to its RP ID for ever ([spike 0005 section 5](../spikes/0005-passkeys.md#5-rp-id-and-origin-rules)). [ADR-0004](0004-authentication-and-sessions.md) adds passkeys only on `othertongue.net`.
- **A home network.** The public IP address can change. The NAS can use ports 80 and 443 for its own web interface. The router decides what the internet can reach.
- **User data must survive.** PostgreSQL holds accounts and learning events. A lost disk must not lose them.

### Decisions already taken

This ADR records these decisions. It does not make them again.

| # | Decision | Source |
|---|---|---|
| D1 | Docker Compose with three services: `api`, `postgres`, `caddy`. Deploy it as a Portainer stack on the NAS. Caddy serves the static web app and site, sends `/api` to the API, and gets Let's Encrypt certificates. | [ADR-0001](0001-technology-stack.md), [plan.md section 1](../plan.md#1-architecture-recommended-each-item-gets-an-adr-in-phase-0) |
| D2 | Use TLS from the first build that users touch. Start with self-signed certificates from a local CA, so DNS is not needed yet. Tell users to install the app, so the browser keeps its data. | Human, bead OtherTongue-sup (2026-12-05); `bd memories tls` |
| D3 | Caddy's internal CA (`tls internal`) issues the first certificates for a LAN host name. Each test device trusts the root CA. Switching to Let's Encrypt is one configuration change. | Bead OtherTongue-uei.5, from D2 |
| D4 | `othertongue.net` is owned. Passkeys start only when the app runs there, with RP ID `othertongue.net`. | Human, bead OtherTongue-bsw (2026-12-05) |
| D5 | DuckDNS for the NAS address. Caddy gets Let's Encrypt certificates when TLS is switched on. | [plan.md section 1](../plan.md#1-architecture-recommended-each-item-gets-an-adr-in-phase-0) |
| D6 | The API reads its settings from environment variables. `docs/building.md` lists them until `docs/configuration.md` exists. | [docs/building.md](../building.md), [factory.md hard rule 9](../factory.md#3-hard-rules) |
| D7 | Postgres backup script in Phase 2. Restore drill before public launch (G6). | [plan.md Phase 2 and Phase 6](../plan.md#4-phases-and-gates) |

**Note:** D2 replaces "HTTP first, TLS switch documented" in plan.md Phase 2. The plan text is not updated yet (open question Q7).

## Decision

Run one Docker Compose stack (`api`, `postgres`, `caddy`) as a Portainer stack on the NAS. Only Caddy publishes ports. TLS starts with Caddy's internal CA on a LAN host name, then moves to Let's Encrypt on an `othertongue.net` host. The same stack later runs on a cloud host.

The "Source" column in each table gives the origin of each item. "Proposed" means that this ADR proposes it. The human accepts or changes it with this ADR.

### 1. Services and images

| Item | Value | Source |
|---|---|---|
| Compose file | `infra/compose.yaml`. Secret values come from Portainer stack variables, or from an `.env` file that is not in Git. `infra/.env.example` shows every variable with a placeholder. | D1; Proposed (paths) |
| `api` image | Multi-stage build. The runtime stage is a small base image (distroless or Debian slim) with the API binary only. | Proposed |
| `caddy` image | The official Caddy image plus the built `apps/web/dist` and `apps/site/dist`. One image tag is one release of the static files. | Proposed |
| `postgres` image | The official `postgres` image, major version 16 or later (ADR-0001). Pin the major version. | ADR-0001; Proposed (pin) |
| Image tags | Pin each image by version tag and digest. Do not use `latest`. | Proposed |
| Image build | CI builds the `api` and `caddy` images and pushes them to a registry. The NAS pulls them. | Proposed. Open question Q5. |
| CPU architecture | Build for the NAS architecture. If it is not known, build `linux/amd64` and `linux/arm64`. | Open question Q1 |
| Deploy and update | Redeploy the Portainer stack with new image tags. No automatic updater. `docs/operations.md` (OtherTongue-tqm.1) gives the steps. | Proposed |
| Log size | Set the Docker log driver to rotate files (for example 10 MB, 5 files), so logs cannot fill the NAS disk. The API logs JSON (`OT_LOG_FORMAT=json`). | Proposed |

### 2. Network and ports

| Item | Value | Source |
|---|---|---|
| Published ports | Only `caddy` publishes ports: HTTP and HTTPS. | Proposed |
| PostgreSQL | No `ports:` entry. The port is not exposed on the host or on the LAN. | Proposed |
| API | No `ports:` entry. It listens on `0.0.0.0:8080` inside the Compose network (`OT_API_ADDR`). | D6; Proposed |
| Networks | `backend` network (`internal: true`) for `api` and `postgres`. `edge` network for `caddy` and `api`. `postgres` is not on `edge`. | Proposed |
| Host ports | If the NAS uses 80 and 443, Caddy publishes other host ports (for example 8080 and 8443). The router forwards public 80 and 443 to them. | Proposed. Open question Q1. |
| Client IP | Caddy sets `X-Forwarded-For`. The API trusts this header only from the Caddy container. ADR-0004 uses the client IP for rate limits. | Proposed |
| Caddy admin API | Off, or bound to `localhost` inside the container. | Proposed |

### 3. TLS in three stages

| Stage | When | Host name | Certificate | Passkeys | Source |
|---|---|---|---|---|---|
| A. Local CA | First user-facing build, before DNS | A LAN host name (open question Q2) | Caddy `tls internal`. Each test device trusts the Caddy root CA. | Off | D2, D3 |
| B. Public, NAS | When `othertongue.net` DNS points at the NAS | An `othertongue.net` subdomain, for example `app.othertongue.net`, as a CNAME to the DuckDNS host | Let's Encrypt through Caddy (automatic ACME, HTTP-01 or TLS-ALPN-01) | On, RP ID `othertongue.net` | D4, D5; spike 0005 section 5.3 option A |
| C. Cloud | When the app moves to a cloud host | The same host name | Let's Encrypt on the cloud host | On, the same passkeys work | D4; spike 0005 section 5.2 |

Rules for all stages:

1. The Caddyfile selects the stage with one setting (for example `OT_TLS_MODE=internal` or `acme`). The exact syntax is work for bead OtherTongue-uei.5. (D3)
2. In stage B, test the change against the Let's Encrypt staging endpoint first. This avoids the production rate limits. (Proposed)
3. The `caddy_data` volume is persistent. It holds the internal CA keys and the ACME account and certificates. If it is lost in stage A, every test device must trust a new root. (Proposed)
4. Send `Strict-Transport-Security` only in stage B and later. Start with a short `max-age` (1 day). Increase it after a stable month. Do not ask for HSTS preload until the hosting is final. (Proposed)
5. Stage B with a CNAME to DuckDNS and Let's Encrypt on the NAS is **unverified** (spike 0005 section 5.3). Bead OtherTongue-uei.8 must test it.

**Warning:** the Caddy root CA has no name constraints. A device that trusts it accepts any certificate signed by its key, for any domain. Use stage A only on test devices. Keep the `caddy_data` volume private, and encrypt every copy of it. After stage B, remove the root from each test device. `docs/deploy.md` (OtherTongue-uei.8) gives the steps.

Device trust is **unverified** for Android. Chrome on newer Android versions can refuse user CAs for an installed PWA (bead OtherTongue-uei.5). The service worker fails on a certificate that the device does not trust. Bead OtherTongue-uei.5 must test 1 iPhone, 1 Android phone and 1 desktop.

### 4. DNS

| Item | Value | Source |
|---|---|---|
| Dynamic address | DuckDNS keeps a name pointed at the home IP address. | D5 |
| Update client | The router or the NAS DDNS client updates DuckDNS. If neither can, add a small fourth service that updates it. | Proposed. Open question Q4. |
| App host | An `othertongue.net` subdomain (CNAME to the DuckDNS name). A CNAME cannot be at the domain apex. | Spike 0005 section 5.3 option A. Name is open question Q3. |
| Same origin | The app and the API use the same host. Caddy sends `/api` to the API. Then the API needs no CORS (ADR-0004 section 5). | D1; Proposed |
| Landing site | Not decided. It can use the apex `othertongue.net` on the NAS, or a static host. | Open question Q3 |
| Subdomains | Do not give any `othertongue.net` subdomain to another party. Every subdomain can ask for passkeys with this RP ID. | Spike 0005 section 5.2 |

### 5. PostgreSQL data and backups

| Item | Value | Source |
|---|---|---|
| Data | A named volume on the NAS disk. | Proposed |
| Database user | The API connects as an application role that owns the application database. It is not the PostgreSQL superuser. | Proposed |
| Migrations | The API runs SQLx migrations at start. Each migration has a down step. Before a destructive migration, the runbook makes a backup first. | Proposed (architect rule) |
| Backup method | `pg_dump --format=custom` of the application database, once each day. A script in `infra/` runs it with `docker exec` from the NAS task scheduler. No extra service. | D7; Proposed (method) |
| Retention | 7 daily, 4 weekly and 6 monthly dumps. | Proposed |
| Second copy | Copy each dump off the NAS. Encrypt the copy, because it holds personal data and password hashes. | Proposed. Open question Q6. |
| Restore test | Restore the newest dump into a scratch database once before G2. Do the full drill at G6 (OtherTongue-tqm.1). | D7; Proposed (G2 test) |
| `caddy_data` | Back it up too. Encrypt the copy, because it holds private keys. | Proposed |

### 6. Container users and hardening

| Service | User | Hardening | Source |
|---|---|---|---|
| `api` | A fixed non-root UID (for example 10001). | Read-only root file system. `cap_drop: [ALL]`. `no-new-privileges`. No shell in the runtime image if distroless. | Proposed |
| `caddy` | A non-root user. Inside the container, Caddy listens on high ports. The host maps 80 and 443 to them. | `cap_drop: [ALL]`. `no-new-privileges`. | Proposed |
| `postgres` | The official entrypoint starts as root, fixes volume ownership, and then runs the server as the `postgres` user. | `no-new-privileges`. No published port. | Proposed. The server process is non-root. The entrypoint is not. |

### 7. Configuration

All settings come from environment variables (D6). The API refuses to start if a required value is missing or wrong. Secrets never go in Git, in the Compose file, in logs or in bead text.

The settings that exist now are in [docs/building.md](../building.md): `OT_API_ADDR`, `OT_LOG_FORMAT`, `RUST_LOG`. This ADR and ADR-0004 need more settings. The names below are proposals. `docs/configuration.md` (bead OtherTongue-uei.7) gives the final names.

| Proposed setting | Secret | Meaning |
|---|---|---|
| `OT_DATABASE_URL` | Yes | PostgreSQL connection for the application role |
| `POSTGRES_PASSWORD` | Yes | Superuser password for the `postgres` container (first start only) |
| `OT_PUBLIC_ORIGIN` | No | Public origin of the app, for example `https://app.othertongue.net`. Used for the `Origin` check, email links and passkeys. |
| `OT_APP_HOST` | No | Host name that Caddy serves |
| `OT_TLS_MODE` | No | `internal` (stage A) or `acme` (stages B and C) |
| `OT_ACME_EMAIL` | No | Contact address for Let's Encrypt |
| `OT_TRUSTED_PROXY` | No | Address range of Caddy, for `X-Forwarded-For` |
| SMTP settings | Password: yes | See ADR-0004 section 3 |
| `OT_WEBAUTHN_RP_ID` | No | `othertongue.net`. Passkeys stay off when it is not set (ADR-0004 section 8). |

### 8. Move to a cloud host

The same Compose file runs on a cloud VM. The move has these steps:

1. Deploy the stack on the VM with the same image tags.
2. Restore the newest PostgreSQL dump.
3. Point the `othertongue.net` app host at the VM.
4. Caddy gets a new certificate. The RP ID does not change, so passkeys keep working.

The cloud provider is not decided. This ADR does not choose one.

## Options considered

### Where and how to run

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Docker Compose as a Portainer stack on the NAS (chosen, D1)** | No hosting cost. The owner already runs Docker and Portainer. The same file runs on a laptop or a cloud VM. | Home internet, power and disk are single points of failure. The home IP address is public. |
| B. Small Kubernetes (k3s) on the NAS | Rolling updates. Standard manifests. | Much more to learn and run for one person. No gain with one API process. |
| C. Cloud VM from the start | Better uptime. Static IP address. | Monthly cost. More public attack surface to manage from the first day. |

### TLS before DNS

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Caddy internal CA (chosen, D2 and D3)** | No DNS and no third party. Built into Caddy. One setting to switch to Let's Encrypt. | Each device must trust the root by hand. The root has no name constraints. Android PWA trust is unverified. |
| B. mkcert root plus Caddy | Same as A, with a separate tool. | One more tool. Same trust and name-constraint problems. |
| C. Plain HTTP until DNS | No setup. | No service worker, so no offline mode and no install (spike 0004). The human rejected this (OtherTongue-sup). |
| D. HTTPS tunnel (Cloudflare or Tailscale) | Valid certificate in one command. | A third party sees or routes the traffic. The host name changes or depends on the tunnel. |

### Public certificates

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Caddy automatic ACME with HTTP-01 or TLS-ALPN-01 (proposed)** | Standard Caddy image. No API tokens on the NAS. | The router must forward public port 80 or 443 to Caddy. |
| B. ACME DNS-01 with a DNS provider plugin | No inbound port for the challenge. Wildcard certificates. | Custom Caddy build. A DNS API token on the NAS can change all DNS records. |

### Backups

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Daily `pg_dump` from the NAS task scheduler (proposed)** | Simple. A dump restores on any PostgreSQL version of the same or a later major version. No extra service. | Up to one day of data loss. Depends on the NAS scheduler. |
| B. Backup sidecar container with cron | Part of the stack, so it moves with it. | A fourth service. It needs access to the database password. |
| C. WAL archiving (for example pgBackRest) | Point-in-time recovery. Minutes of data loss at most. | Much more to set up and test for one person. |

## Consequences

- **Good:**
  - The PWA installs and works offline from the first user-facing build.
  - PostgreSQL and the API are not reachable from the LAN or the internet. Only Caddy is.
  - Passkeys arrive once, on their final RP ID. A move to the cloud keeps them.
  - The same stack runs on the NAS, a laptop and a cloud VM.
- **Bad:**
  - Each test device needs a manual trust step in stage A. A trusted root without name constraints is a risk on those devices.
  - Home internet, power and disk failures stop the app. Daily dumps can lose up to one day of data.
  - CI must build and push images, possibly for two CPU architectures.
  - The `postgres` entrypoint starts as root.
- **Follow-up:**
  - OtherTongue-uei.5: local TLS with the Caddy internal CA, and trust steps for each OS.
  - OtherTongue-uei.8: `docs/deploy.md` (Compose, Portainer, Caddy, local-CA TLS, DNS, backups).
  - OtherTongue-tqm.1: `docs/operations.md` (upgrades, migrations, restore drill, certificates, incidents).
  - OtherTongue-uei.7: `docs/configuration.md` with the final setting names.
  - `pm` makes beads for the Compose file and images, the backup script, and the image build in CI.
  - `security` reviews this ADR (exposed ports, CA trust, secrets).

## Open questions for the human

| # | Question | When | Recommendation |
|---|---|---|---|
| Q1 | Which NAS model and CPU architecture do we use? Are ports 80 and 443 free on it? Can the router forward ports? | Before the Compose bead starts | Tell us the model. If the NAS uses 80 and 443, publish Caddy on 8080 and 8443 and forward public 80 and 443 to them. |
| Q2 | Which LAN host name do we use in stage A, and how do phones resolve it? | Before OtherTongue-uei.5 | A local DNS record on the router. Phones cannot edit a hosts file. |
| Q3 | Which `othertongue.net` host names do we use for the app and for the landing site? Where does the landing site run? | Before stage B | `app.othertongue.net` for the app and API. The landing site at `othertongue.net` on a static host, so it does not depend on the home network. |
| Q4 | Do we need the DuckDNS name, or can the router update DNS for `othertongue.net` directly? Which device runs the update client? | Before stage B | Keep DuckDNS as the dynamic name and point a CNAME at it (D5, spike option A). Use the router DDNS client if it supports DuckDNS. |
| Q5 | Which image registry do we use? | Before the image build bead | GitHub Container Registry, because the code and CI are on GitHub already. |
| Q6 | Where does the off-NAS backup copy go? Who keeps the encryption key? | Before G2 | An encrypted copy (for example with `age`) to a second disk or a cloud bucket. The owner keeps the key outside the NAS. |
| Q7 | Do you accept the plan changes from D2 and D4? Plan Phase 2 says "HTTP first". Plan Phase 6 puts `othertongue.net` at launch. G2 needs passkeys, so `othertongue.net` must run before G2. | At acceptance of this ADR | Accept. Update plan.md Phase 2, G2 and Phase 6 in a separate PR. |

## Revisit when

- Home uptime or bandwidth is not enough for the users at a gate, or the app moves to a cloud host.
- One day of possible data loss is too much. Move to WAL archiving.
- The API runs as more than one process. Look again at rate limits (ADR-0004) and at a load balancer.
- Android or iOS stops trusting user-installed CAs for PWAs, before stage B starts.
