# Building and testing

This page lists every build and test command, and tells you what CI runs. Set up your machine first: [dev-setup.md](dev-setup.md).

Run all commands from the repository root. On Windows Git Bash, if `cargo` is not found, run `export PATH="$HOME/.cargo/bin:$PATH"`.

## Install

| Command | What it does |
|---|---|
| `npm install` | Installs the JavaScript dependencies for the workspaces (npm workspaces: `apps/web`, `apps/site`, `packages/content-tools`). CI uses `npm ci`, which installs the exact versions in `package-lock.json`. |
| `pre-commit install` | Installs the Git hook that runs the fast checks before each commit. |
| `npm run doctor` | Checks that the required tools and versions are installed. |
| `gh extension install github/gh-stack` | Optional. Needed only for stacked PRs. Then run `git config rerere.enabled true` and `git config remote.pushDefault origin`. See [dev-setup.md](dev-setup.md). |

Cargo downloads Rust dependencies on the first build. `rust-toolchain.toml` selects the Rust version.

## Run the apps

| Command | What it does |
|---|---|
| `cargo run -p othertongue-api` | Starts the API on `127.0.0.1:8080`. Health check: <http://127.0.0.1:8080/api/health>. |
| `npm run dev:web` | Starts the PWA dev server (Vite) on <http://localhost:5173>. Requests to `/api` go to the API on `127.0.0.1:8080`. |
| `npm run dev:site` | Starts the landing site dev server (Astro). |

API settings come from environment variables (this is the only list until `docs/configuration.md` exists): `OT_API_ADDR` (listen address, default `127.0.0.1:8080`), `OT_LOG_FORMAT` (`text` or `json`, default `text`; use `json` in containers) and `RUST_LOG` (log filter, default `info`, for example `othertongue_api=debug`).

## Check and test

| Command | What it does |
|---|---|
| `cargo fmt --all -- --check` | Checks Rust formatting. Run `cargo fmt --all` to fix. |
| `cargo clippy --all-targets --locked -- -D warnings` | Rust lints. Any warning fails. |
| `cargo test --locked` | Rust tests. |
| `npm run format:check` | Checks formatting of JS, TS, Svelte, Astro, JSON, YAML, CSS and HTML (Prettier). Run `npm run format` to fix. Markdown is not formatted. |
| `npm run lint` | ESLint. |
| `npm run check` | Type checks: `svelte-check` (web), `astro check` (site) and `tsc` (content tools). |
| `npm test` | Vitest (web), the content tool tests (`node --test`) and the Claude Code hook tests. |
| `npm run content:validate` | Checks every content file under `content/` against the JSON Schema files in `content/schema/v1/`. It checks required fields, enum values, file name and folder, no `\u` escapes and one schema version. Each error prints the file, the item ID, the field and the problem, and the exit code is 1. Cross-entry and Telugu text checks come in a later bead. CI runs it as `Content (schema, validate)` and pre-commit as `content-validate`. See [ADR-0008](adr/0008-content-schema.md) section 14. |
| `npm run review:email -- <batch file> [--max-minutes 30] [--out <folder>] [--force]` | Makes plain-text emails (and an HTML copy of each) and a map file (number to row ID) from the open rows of a review batch. Output goes to the git-ignored folder `review-email-out/`. Not part of CI. See [review-email.md](review-email.md). |
| `npm run review:parse -- <batch file> <reply.txt> [--map <map.json>] [--patch] [--write] [--force]` | Reads a pasted reply with the map and prints the proposed answers. It changes the batch file only with `--write`. Only the human runs it with `--write` (it refuses when `CLAUDECODE` is set). Not part of CI. See [review-email.md](review-email.md). |
| `npm run build` | Production builds: `apps/web/dist/` and `apps/site/dist/`. |
| `node scripts/check-bundle-size.mjs` | Checks the gzip size of the initial JS and CSS of the web app against the budget. Run after `npm run build`. |
| `npm audit --omit=dev --audit-level=moderate` | Checks shipped npm packages for advisories, as CI does. See [dependencies.md](dependencies.md). |
| `pre-commit run --all-files` | Runs the fast checks on all files (see below). |

## What runs where

pre-commit runs the fast checks. CI runs the full checks for code and dependencies. File hygiene checks run only in pre-commit. A pass in pre-commit does not mean CI will pass.

| Check | pre-commit | CI job |
|---|---|---|
| File hygiene (YAML, TOML, line endings, large files, merge markers) | Yes | — |
| Secret scan (gitleaks) | Yes (staged changes only, also with `--all-files`) | `Secret scan (gitleaks)` (full history) |
| `cargo fmt`, `cargo clippy` | Yes (when `.rs` files change) | `Rust (fmt, clippy, test)` |
| `cargo test` | No | `Rust (fmt, clippy, test)` |
| Rust dependency licences and advisories (`cargo-deny`) | No | `Rust dependencies (cargo-deny)` |
| Prettier, ESLint | Yes (staged files on commit; all files with `--all-files`) | `Web (format, lint, check, test, build)` |
| Type checks, Vitest, hook tests, builds, bundle budget | Hook tests only | `Web (format, lint, check, test, build)` |
| Content schema and validator (`npm run content:validate`) | Yes (when files under `content/` change, except `content/seed/` and `content/plans/`; whole tree) | `Content (schema, validate)` |
| npm advisories in shipped packages (`npm audit --omit=dev --audit-level=moderate`) | No | `Web (format, lint, check, test, build)` |

The four CI job names other than `Content (schema, validate)` are required checks on `main`. `Content (schema, validate)` is not required yet. [ADR-0008](adr/0008-content-schema.md) section 14 (CI job, rule 7) names three conditions for it:

- The branch ruleset requires up-to-date branches and applies to administrators too (question H9).
- Batch 1 and batch 2 have their `**Batch:**` and `**Reviewer:**` header lines (bead i3w.4, or i3w.12 if i3w.4 has not merged).
- The validator is green on `main`.

When all three hold, a human adds the job to the branch ruleset.

On a pull request the job works out the base as the first parent of the merge commit. On a push to `main` the base is the commit before the push. The job fails if that commit is missing or is not an ancestor of `HEAD`.

The validator has no `--base` option yet. The change rule comes with bead i3w.12. Until then the job sets `CONTENT_BASE`, but the validator does not read it. No local recovery command exists for a failed push run until i3w.12 adds `--base`.

Each push to `main` has its own concurrency group, so a later push does not cancel or replace an earlier run. On a pull request, a new run cancels the older run for the same ref.

The pre-commit hook `content-validate` checks the whole tree, but it skips `content/seed/` and `content/plans/`.

Do not rename a job unless you also change the branch ruleset.

## Reproduce a CI failure on your machine

1. Find the failed job and step in the PR's **Checks** tab.
2. Run the same command from the tables above. CI ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)) uses Linux, Node from `.nvmrc` and the Rust version in `rust-toolchain.toml`.
3. For `cargo-deny`: run `cargo install cargo-deny --locked`, then `cargo deny check advisories licenses bans sources`.
4. For a full-history secret scan, install gitleaks (the version in `ci.yml`). Run `gitleaks git --redact --verbose --exit-code 1 .`, as CI does. The pre-commit hook scans staged changes only.
5. If the failure happens only in CI, compare your versions first. Run `node --version` and `cargo --version`. Use `npm ci`, not `npm install`.
