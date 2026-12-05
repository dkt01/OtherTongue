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
- **Passkeys need the final domain.** A passkey is bound to its RP ID forever ([spike 0005 section 5](../spikes/0005-passkeys.md#5-rp-id-and-origin-rules)). [ADR-0004](0004-authentication-and-sessions.md) adds passkeys only on `othertongue.net`.
- **An origin change loses local data.** The browser keeps IndexedDB, the installed app and the service worker for each origin. A new host name starts empty ([ADR-0002](0002-offline-storage-and-sync.md)).
- **A home network.** The public IP address can change. The NAS can use ports 80 and 443 for its own web interface. The router decides what the internet can reach.
- **User data must survive.** PostgreSQL holds accounts and learning events. A lost disk must not lose them.

### Decisions already taken

This ADR records these decisions. It does not make them again.

| # | Decision | Source |
|---|---|---|
| D1 | Docker Compose with three services: `api`, `postgres`, `caddy`. Deploy it as a Portainer stack on the NAS. Caddy serves the static web app and site, sends `/api` to the API, and gets Let's Encrypt certificates. | [ADR-0001](0001-technology-stack.md), [plan.md section 1](../plan.md#1-architecture-recommended-each-item-gets-an-adr-in-phase-0) |
| D2 | Use TLS from the first build that users touch. Do not wait for DNS. Tell users to install the app, so the browser keeps its data. | Human, bead OtherTongue-sup (2026-12-05); `bd memories tls` |
| D3 | `othertongue.net` is owned. Passkeys start only when the app runs there, with RP ID `othertongue.net`. | Human, bead OtherTongue-bsw (2026-12-05) |
| D4 | DuckDNS for the NAS address. Caddy gets Let's Encrypt certificates when TLS is switched on. | [plan.md section 1](../plan.md#1-architecture-recommended-each-item-gets-an-adr-in-phase-0) |
| D5 | The API reads its settings from environment variables. `docs/building.md` lists them until `docs/configuration.md` exists. | [docs/building.md](../building.md), [factory.md hard rule 9](../factory.md#3-hard-rules) |
| D6 | Postgres backup script in Phase 2. Restore drill before public launch (G6). | [plan.md Phase 2 and Phase 6](../plan.md#4-phases-and-gates) |

**Note:** the human decision in OtherTongue-sup said "self-signed / local-CA certificates" first. The security and skeptic reviews found risks in a local CA. Human decision bead OtherTongue-uei.13 asks the human to choose again (section 3, open question Q8). D2 records only the part that is not in question.

**Note:** D2 replaces "HTTP first, TLS switch documented" in plan.md Phase 2. The plan text is not updated yet (open question Q7).

## Decision

Run one Docker Compose stack (`api`, `postgres`, `caddy`) as a Portainer stack on the NAS. Only Caddy publishes ports. Alpha users start on an `othertongue.net` host with a Let's Encrypt certificate. Before that, only the human's own test devices use a LAN test host (method open in bead OtherTongue-uei.13). The same stack later runs on a cloud host.

The "Source" column in each table gives the origin of each item. "Proposed" means that this ADR proposes it. The human accepts or changes it with this ADR. "Open" means that it is not decided.

### 1. Services and images

| Item | Value | Source |
|---|---|---|
| Compose file | `infra/compose.yaml`. `infra/.env.example` shows every variable with a placeholder. | D1; Proposed (paths) |
| `api` image | Multi-stage build. The runtime stage is a small base image (distroless or Debian slim) with the API binary only. | Proposed |
| `caddy` image | The official Caddy image plus the built `apps/web/dist` and `apps/site/dist`. One image tag is one release of the static files. If option (b) of Q8 is chosen, the image also has the DNS provider plugin. | Proposed |
| `postgres` image | The official `postgres` image, major version 16 or later (ADR-0001). Pin the major version. | ADR-0001; Proposed (pin) |
| Image tags | Pin each image by version tag and digest. Do not use `latest`. | Proposed |
| Image build | CI builds the `api` and `caddy` images and pushes them to a registry. The NAS pulls them. | Proposed. Open question Q5. |
| CPU architecture | Build for the NAS architecture. If it is not known, build `linux/amd64` and `linux/arm64`. | Open question Q1 |
| Deploy and update | Redeploy the Portainer stack with new image tags. No automatic updater. `docs/operations.md` (OtherTongue-tqm.1) gives the steps. | Proposed |
| Log size | Set the Docker log driver to rotate files (for example 10 MB, 5 files), so logs cannot fill the NAS disk. The API logs JSON (`OT_LOG_FORMAT=json`). | Proposed |

### 2. Network, ports and headers

| Item | Value | Source |
|---|---|---|
| Published ports | Only `caddy` publishes ports: HTTP and HTTPS. | Proposed |
| PostgreSQL | No `ports:` entry. The port is not exposed on the host or on the LAN. | Proposed |
| API | No `ports:` entry. The Compose file sets `OT_API_ADDR=0.0.0.0:8080`, so the API listens inside the Compose network. The default `127.0.0.1:8080` in [docs/building.md](../building.md) is for local development. | D5; Proposed |
| Networks | `backend` network (`internal: true`) for `api` and `postgres`. `edge` network for `caddy` and `api`. `postgres` is not on `edge`. | Proposed |
| Host ports | If the NAS uses 80 and 443, Caddy publishes other host ports (for example 8080 and 8443). The router forwards public 80 and 443 to them. | Proposed. Open question Q1. |
| Client IP | Caddy adds the client IP as the rightmost `X-Forwarded-For` value. The API reads only that rightmost value. The API trusts the header only from the address of the Caddy container. Do not configure a broad trusted range. Bead OtherTongue-uei.8 checks that the API logs real client IPs. ADR-0004 uses the client IP for rate limits. | Proposed |
| Security headers | Caddy adds the headers in [ADR-0004](0004-authentication-and-sessions.md) section 5 to every response. HSTS follows section 3. | Proposed |
| Caddy admin API | Off, or bound to `localhost` inside the container. | Proposed |

### 3. TLS stages

| Stage | Who uses it | Host name | Certificate | Passkeys | Source |
|---|---|---|---|---|---|
| A. LAN test host | The human's own test devices only, before G2. No alpha users. | A LAN-only name (open question Q2) | Not decided: option (a) or (b) below, bead OtherTongue-uei.13 | Off | D2; Open |
| B. Public, NAS | Alpha users and later all users | An `othertongue.net` subdomain, for example `app.othertongue.net` (open question Q3) | Let's Encrypt through Caddy (automatic ACME) | On, RP ID `othertongue.net` | D3, D4 |
| C. Cloud | All users, after the move | The same host name | Let's Encrypt on the cloud host | On, the same passkeys work | D3; spike 0005 section 5.2 |

Alpha users start on stage B. No real user moves from stage A to stage B, so there is no origin migration for real users. This matches [ADR-0002](0002-offline-storage-and-sync.md).

**Stage A options (bead OtherTongue-uei.13, open question Q8):**

| Option | How it works | Advantages | Disadvantages |
|---|---|---|---|
| (a) Local CA on dedicated test devices | Make an offline root CA with `nameConstraints` for the LAN name. The root signs an intermediate. Caddy uses only the intermediate. No router port forward in stage A. Remove the root from each device after stage B starts. | No DNS work. No third party. | Each device must trust the root by hand. Android trust of user CAs for an installed PWA is **unverified** (OtherTongue-uei.5). More steps than Caddy `tls internal`. |
| (b) Let's Encrypt DNS-01 for a LAN name such as `lan.othertongue.net` | Caddy proves control of the name through the DNS provider API. The name resolves to the NAS LAN address. | No device trusts anything new. The same certificate tooling as stage B. | Needs DNS control of `othertongue.net` now. Needs a DNS API token on the NAS, scoped as tightly as the provider allows. The name appears in public CT logs. A router with DNS rebinding protection can block DNS answers with private addresses. |

**Warning:** do not use Caddy `tls internal` with its default root on any device. That root has no name constraints. A device that trusts it accepts a certificate for any domain that the key signs.

Rules for all stages:

1. The Caddyfile selects the certificate method with one setting (for example `OT_TLS_MODE`). The exact syntax is work for bead OtherTongue-uei.5. (Proposed)
2. Before stage B, test the setup against the Let's Encrypt staging endpoint. This avoids the production rate limits. (Proposed)
3. The `caddy_data` volume is persistent. It holds the ACME account key, the certificates and, with option (a), the intermediate key. (Proposed)
4. Send `Strict-Transport-Security` only in stage B and later. Start with a short `max-age` (1 day). Increase it after a stable month. Do not ask for HSTS preload until the hosting is final. (Proposed)

**If a test device used stage A with data that matters,** do these steps before it changes to stage B:

1. Sync the device. Make sure that the outbox is empty.
2. Open the stage B host and install the app again.
3. The stage A host shows only a "moved" page with a link to the stage B host.

### 4. DNS for the passkey origin

The app host is the passkey origin for every user. Whoever controls its DNS can send users to another server. These rules limit that risk.

| Item | Value | Source |
|---|---|---|
| Dynamic address | Not decided: (1) the DNS provider of `othertongue.net` updates the app host record directly, or (2) the app host is a CNAME to a DuckDNS name. | D4 names DuckDNS. Open question Q4. |
| Update token | The token that updates DNS is a secret. Scope it to the one record if the provider allows it. The DuckDNS token is also a secret. | Proposed |
| CAA | A CAA record allows only Let's Encrypt and only our ACME account (`accounturi`, RFC 8657). A party that controls the DNS record then cannot get a certificate from another account. Bead OtherTongue-uei.16. | Proposed |
| CT monitoring | A Certificate Transparency monitor alerts the owner about each new certificate for `othertongue.net` and its subdomains. Bead OtherTongue-uei.16. | Proposed |
| CNAME check | Stage B with a CNAME to DuckDNS and Let's Encrypt on the NAS is **unverified** (spike 0005 section 5.3). Bead OtherTongue-uei.8 tests it if option (2) is chosen. | Spike 0005 |
| Same origin | The app and the API use the same host. Caddy sends `/api` to the API. Then the API needs no CORS (ADR-0004 section 5). | D1; Proposed |
| Landing site | Our own Caddy serves the landing site at the apex `othertongue.net`. | D1; Proposed. Open question Q3. |
| Subdomains | Do not give any `othertongue.net` subdomain to another party. Every subdomain can ask for passkeys with this RP ID. | Spike 0005 section 5.2 |

If the human puts the landing site on a third-party static host, these conditions apply:

1. Put it only on the apex or on a subdomain that has no other use.
2. The site loads no third-party JavaScript.
3. The CAA record also covers it.
4. Before we leave that host, delete the DNS record first.

### 5. PostgreSQL data and backups

| Item | Value | Source |
|---|---|---|
| Data | A named volume on the NAS disk. | Proposed |
| Database user | The API connects as an application role that owns the application database. It is not the PostgreSQL superuser. Separate roles for migrations and runtime come before public launch: bead OtherTongue-tqm.2. | Proposed |
| Migrations | The API runs SQLx migrations at start. Each migration has a down step. Before a destructive migration, the runbook makes a backup first. | Proposed |
| Backup method | `pg_dump --format=custom` of the application database, once each day. A script in `infra/` runs it with `docker exec` from the NAS task scheduler. No extra service. | D6; Proposed (method) |
| Encryption | The script encrypts each dump with `age` before it writes the file. The encryption key is not on the NAS; only the public recipient key is. | Proposed |
| Location | A NAS folder that is not shared on the network. | Proposed |
| Retention | 7 daily, 4 weekly and 6 monthly dumps. A deleted account therefore stays in backups for up to 6 months. `legal-privacy` reviews this before G2. | Proposed |
| Second copy | Copy each encrypted dump off the NAS. | Proposed. Open question Q6. |
| Failure report | If the script fails, it exits with an error, and the NAS scheduler sends a notice to the owner. | Proposed |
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

The settings that exist now are in [docs/building.md](../building.md): `OT_API_ADDR`, `OT_LOG_FORMAT`, `RUST_LOG`. This ADR and ADR-0004 need more settings. The names below are proposals. `docs/configuration.md` (bead OtherTongue-uei.7) gives the final names.

| Proposed setting | Secret | Meaning |
|---|---|---|
| `OT_DATABASE_URL_FILE` | Yes | File with the PostgreSQL connection for the application role |
| `POSTGRES_PASSWORD_FILE` | Yes | File with the superuser password for the `postgres` container (first start only) |
| `OT_PUBLIC_ORIGIN` | No | Public origin of the app, for example `https://app.othertongue.net`. Used for the `Origin` check, email links and passkeys. |
| `OT_APP_HOST` | No | Host name that Caddy serves |
| `OT_TLS_MODE` | No | Certificate method (section 3) |
| `OT_ACME_EMAIL` | No | Contact address for Let's Encrypt |
| `OT_TRUSTED_PROXY` | No | Address of the Caddy container, for `X-Forwarded-For` |
| DNS update token file | Yes | Only if DNS is updated from the stack (section 4) |
| SMTP settings | Password: yes | See ADR-0004 section 3 |
| `OT_WEBAUTHN_RP_ID` | No | `othertongue.net`. Passkeys stay off when it is not set (ADR-0004 section 8). |

### 8. Move to a cloud host

The same Compose file runs on a cloud VM. The move has these steps:

1. Deploy the stack on the VM with the same image tags.
2. Stop the NAS stack. Make a final dump. Restore it on the VM.
3. Point the `othertongue.net` app host at the VM with a direct record.
4. If the app host was a CNAME to DuckDNS, delete the CNAME. Then delete the DuckDNS name.
5. Caddy gets a new certificate. The RP ID does not change, so passkeys keep working.

The cloud provider is not decided. This ADR does not choose one.

## Options considered

### Where and how to run

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Docker Compose as a Portainer stack on the NAS (chosen, D1)** | No hosting cost. The owner already runs Docker and Portainer. The same file runs on a laptop or a cloud VM. | Home internet, power and disk are single points of failure. The home IP address is public. |
| B. Small Kubernetes (k3s) on the NAS | Rolling updates. Standard manifests. | Much more to learn and run for one person. No gain with one API process. |
| C. Cloud VM from the start | Better uptime. Static IP address. | Monthly cost. More public attack surface to manage from the first day. |

### TLS before `othertongue.net` (stage A)

| Option | Advantages | Disadvantages |
|---|---|---|
| (a) Local CA with name constraints on dedicated test devices | No DNS work. No third party. | Manual trust on each device. Android PWA trust is unverified. |
| (b) Let's Encrypt DNS-01 for `lan.othertongue.net` | No device trust. Same tooling as stage B. | Needs DNS control now and a DNS API token on the NAS. |
| Caddy `tls internal` with its default root | Built into Caddy. One line. | The root has no name constraints. Rejected by the security review. |
| Plain HTTP until DNS | No setup. | No service worker, so no offline mode and no install (spike 0004). The human rejected this (OtherTongue-sup). |
| HTTPS tunnel (Cloudflare or Tailscale) | Valid certificate in one command. | A third party routes or terminates the traffic. The host name depends on the tunnel. |

### Public certificates

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Caddy automatic ACME with HTTP-01 or TLS-ALPN-01 (proposed for stage B)** | Standard Caddy image. No API token on the NAS. | The router must forward public port 80 or 443 to Caddy. |
| B. ACME DNS-01 with a DNS provider plugin | No inbound port for the challenge. Works for LAN-only names. | Custom Caddy build. A DNS API token on the NAS. A badly scoped token can change all DNS records. |

### Backups

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Daily `pg_dump` from the NAS task scheduler (proposed)** | Simple. A dump restores on the same or a later PostgreSQL major version. No extra service. | Up to one day of data loss. Depends on the NAS scheduler. |
| B. Backup sidecar container with cron | Part of the stack, so it moves with it. | A fourth service. It needs access to the database password. |
| C. WAL archiving (for example pgBackRest) | Point-in-time recovery. Minutes of data loss at most. | Much more to set up and test for one person. |

## Consequences

- **Good:**
  - The PWA installs and works offline from the first user-facing build.
  - PostgreSQL and the API are not reachable from the LAN or the internet. Only Caddy is.
  - Alpha users start on their final origin. Passkeys arrive once, and a move to the cloud keeps them.
  - CAA and CT monitoring limit the harm if a DNS account is compromised.
  - The same stack runs on the NAS, a laptop and a cloud VM.
- **Bad:**
  - `othertongue.net` must run on the NAS before the first alpha user, which is earlier than plan.md says.
  - Home internet, power and disk failures stop the app. Daily dumps can lose up to one day of data.
  - CI must build and push images. If the NAS architecture is not known, CI builds for two.
  - The `postgres` entrypoint starts as root.
- **Follow-up:**
  - OtherTongue-uei.13: human decision on stage A (Q8).
  - OtherTongue-uei.5: stage A setup and device steps, after uei.13.
  - OtherTongue-uei.8: `docs/deploy.md` (Compose, Portainer, Caddy, TLS, DNS, backups) and the client IP check.
  - OtherTongue-uei.16: CAA with `accounturi` and CT monitoring.
  - OtherTongue-tqm.1: `docs/operations.md` (upgrades, migrations, restore drill, certificates, incidents).
  - OtherTongue-tqm.2: separate PostgreSQL roles for migrations and runtime.
  - OtherTongue-uei.7: `docs/configuration.md` with the final setting names.
  - `pm` makes beads for the Compose file and images, the backup script, and the image build in CI.
  - Update plan.md Phase 2 ("HTTP first"), G2 and Phase 6 in a separate PR (Q7).

## Open questions for the human

| # | Question | When | Recommendation |
|---|---|---|---|
| Q1 | Which NAS model and CPU architecture do we use? Are ports 80 and 443 free on it? Can the router forward ports? Is the home connection behind CGNAT, or does the ISP block inbound ports 80 and 443? | Before the Compose bead starts | Tell us the model and the ISP. If the NAS uses 80 and 443, publish Caddy on 8080 and 8443 and forward public 80 and 443 to them. If CGNAT or the ISP blocks inbound ports, move to a small cloud VM early. A tunnel puts a third party in the passkey origin path. |
| Q2 | Which LAN-only name does stage A use, and how do phones resolve it? | Before OtherTongue-uei.5 | `lan.othertongue.net` with a local DNS record on the router. Phones cannot edit a hosts file. |
| Q3 | Which `othertongue.net` host names do we use for the app and for the landing site? | Before stage B | `app.othertongue.net` for the app and API. The landing site at `othertongue.net` from our own Caddy (section 4). |
| Q4 | How does the app host follow the home IP address: (1) direct updates at the `othertongue.net` DNS provider with a token scoped to one record, or (2) a CNAME to DuckDNS (plan D4)? | Before stage B | (1) if the provider supports scoped tokens. DuckDNS then has no control of the passkey origin. Otherwise (2), with CAA and CT monitoring (OtherTongue-uei.16). |
| Q5 | Which image registry do we use? | Before the image build bead | GitHub Container Registry, because the code and CI are on GitHub already. |
| Q6 | Where does the off-NAS backup copy go? Who keeps the `age` key? | Before G2 | A second disk or a cloud bucket. The owner keeps the key outside the NAS, with a second copy in a safe place. |
| Q7 | Do you accept the plan changes from D2 and D3? Plan Phase 2 says "HTTP first". Plan Phase 6 puts `othertongue.net` at launch. G2 needs passkeys and alpha users start on `othertongue.net`, so it must run before G2. | At acceptance of this ADR | Accept. Update plan.md Phase 2, G2 and Phase 6 in a separate PR. |
| Q8 | Stage A certificate method (bead OtherTongue-uei.13): (a) local CA with name constraints on dedicated test devices, or (b) Let's Encrypt DNS-01 for `lan.othertongue.net`. | Before OtherTongue-uei.5 | (b) if you control `othertongue.net` DNS now. No device then trusts a new root. |

## Revisit when

- Home uptime or bandwidth is not enough for the users at a gate, or the app moves to a cloud host.
- One day of possible data loss is too much. Move to WAL archiving.
- The API runs as more than one process. Look again at rate limits (ADR-0004) and at a load balancer.
- The ISP changes to CGNAT or blocks inbound ports.
