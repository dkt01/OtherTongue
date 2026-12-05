# ADR-0001: Technology stack and repository layout

- **Status:** Accepted (2026-12-05)
- **Date:** 2026-12-05
- **Deciders:** Project owner (human approver); architect-backend, architect-frontend
- **Bead:** OtherTongue-iq3.1

## Context

Other Tongue is a progressive web app (PWA) that teaches conversational Telugu, plus a landing page. See [docs/plan.md](../plan.md). The stack must meet these requirements:

- The app must run well on low-power phones. It must not use much memory.
- Most features must work offline. User data must sync when the device connects again.
- The back end must be stable, secure and fast. It must run on a home NAS (Docker, Portainer) and must be easy to move to a cloud host.
- Development must work on Windows, macOS and Linux.
- The data model must scale to more users, more lessons and more languages (Hindi, Tamil, Japanese, Spanish).
- AI agents write most of the code. The human approver reviews every merge. Strict compilers and strong types help find agent errors before review.
- The project owner chose Rust for the back end.

## Decision

Use one monorepo with a Rust API, a Svelte web app and an Astro landing site.

### Repository layout

```
apps/api/      Rust back end (Axum)
apps/web/      PWA (Svelte 5 + Vite)
apps/site/     Landing page (Astro, static)
content/       Language corpus and lessons as versioned data files
packages/      Shared TypeScript code (generated API client, UI parts)
infra/         Docker Compose, Caddy, backup scripts
docs/          Plan, ADRs, guides
```

### Back end

| Concern | Choice |
|---|---|
| Language | Rust (stable toolchain, pinned in `rust-toolchain.toml`) |
| HTTP | Axum on Tokio |
| Database | PostgreSQL 16+ |
| Data access | SQLx with compile-time-checked queries and SQL migration files |
| API description | OpenAPI 3.1 generated from code by utoipa |
| Auth | webauthn-rs (passkeys) first; argon2id password fallback; server-side sessions in HttpOnly, Secure, SameSite cookies (details in a later auth ADR) |
| Observability | `tracing` crate; structured JSON logs |

### Front end (PWA)

| Concern | Choice |
|---|---|
| Framework | Svelte 5 (runes), Vite, single-page app |
| Offline shell | vite-plugin-pwa (Workbox) |
| Local storage | Dexie on IndexedDB |
| API client | TypeScript client generated from the OpenAPI file in CI; no hand-written API types |
| Language | TypeScript, `strict` mode |
| Tests | Vitest (unit), Playwright (end-to-end, offline mode, axe accessibility) |

### Landing page

Astro, static output, no client JavaScript by default.

### Sync model (summary; details in a later offline ADR)

- Content (words, lessons, audio) ships as versioned, read-only content packs. The client downloads a pack and keeps it in IndexedDB.
- User data (progress, review results, reports) is an append-only event log. The client sends new events when it is online. Each event has a client-generated ID, so the server ignores duplicates.

### Deployment (summary; details in a later hosting ADR)

Docker Compose with three services: `api`, `postgres`, `caddy`. Caddy serves the static web app and site, sends `/api` to the API, and gets Let's Encrypt certificates when TLS is enabled.

## Options considered

### Front end

| Option | Advantages | Disadvantages |
|---|---|---|
| **Svelte 5 (chosen)** | Small bundles; compiled reactivity; low memory; simple components that are easy to review | Smaller ecosystem than React |
| React | Largest ecosystem; agents know it well | Larger runtime; more memory on low-end phones |
| SolidJS | Very fast; small | Smaller ecosystem; fewer agent examples |
| Leptos (Rust WASM) | One language end to end | Larger first download; weak IndexedDB and PWA tools; slower builds |

### Back end framework

| Option | Advantages | Disadvantages |
|---|---|---|
| **Axum (chosen)** | Tokio team; tower middleware; large community | Some boilerplate for extractors |
| Actix Web | Very fast; mature | Own actor runtime; less tower reuse |
| Loco | Rails-like; fast start | Opinionated; young; more magic for reviewers |

### Data access

| Option | Advantages | Disadvantages |
|---|---|---|
| **SQLx (chosen)** | Plain SQL; queries checked at compile time; simple migrations | Needs a database or offline query data to compile |
| SeaORM | Full ORM; less SQL | Hides SQL from reviewers; more runtime magic |
| Diesel | Strong type checks | Sync-first; complex macros |

### Database

| Option | Advantages | Disadvantages |
|---|---|---|
| **PostgreSQL (chosen)** | Mature; full-text search; JSONB; good Unicode collation; scales | One more container to run |
| SQLite | Zero setup | Limits on concurrent writes; harder to scale out |

## Consequences

- **Good:**
  - The Rust and TypeScript compilers find many agent errors before a human sees the code.
  - The app is small and fast on low-end phones.
  - The generated API client keeps the front end and back end in step.
  - The same Compose file runs on the NAS, a laptop or a cloud VM.
- **Bad:**
  - Two languages (Rust and TypeScript) in one repo. Contributors need both toolchains.
  - Rust builds are slow. CI must cache build output.
  - SQLx needs a database or prepared query data (`cargo sqlx prepare`) to compile. CI must provide one of these.
- **Follow-up ADRs:** authentication and sessions; offline content packs and event sync; text-to-speech; hosting and TLS; content schema and kinship model; telemetry.

## Revisit when

- Profiling on a low-end phone shows Svelte is not the bottleneck we expected, or a new requirement needs a library that only React has.
- PostgreSQL operation on the NAS becomes a burden for a single maintainer.
- Rust build times block agent throughput even with caching.
