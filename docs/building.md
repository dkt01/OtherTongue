# Building and testing

This page lists every build and test command, and tells you what CI runs. Set up your machine first: [dev-setup.md](dev-setup.md).

Run all commands from the repository root. On Windows Git Bash, if `cargo` is not found, run `export PATH="$HOME/.cargo/bin:$PATH"`.

## Install

| Command | What it does |
|---|---|
| `npm install` | Installs the JavaScript dependencies for the workspaces (npm workspaces: `apps/web`, `apps/site`, `packages/content-tools`). CI uses `npm ci`, which installs the exact versions in `package-lock.json`. |
| `pre-commit install` | Installs the Git hook that runs the fast checks before each commit. |
| `npm run doctor` | Checks that the required tools and versions are installed. |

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
| `npm run content:validate` | Checks all content under `content/` (ADR-0008 section 14). Option: `--root <folder>` (default `content/`). The schema checks: required fields, enum values, file name and folder, no symbolic links (not followed), no escaped non-ASCII, one schema version. The cross-entry checks: item IDs (pattern, prefixes, unique, forms included); references (examples, synonyms both ways, kin terms, sources, tags, reviewer roles, `superseded_by`); Telugu and romanization text (NFC; U+200B, U+FEFF, U+200E, U+200F and U+00AD are errors; ZWJ and ZWNJ are warnings; allowed characters; `tts_text` letters); kin path grammar and the kin rule rules; verification, evidence and the review batch files in `content/review/`; no `quote` key; source and region rules. Each error prints the file, the item ID, the field and the problem (control characters are escaped). A warning starts with `warning:` and does not fail the run. It then prints the summary the G1 report uses: `Entries`, `By state`, `By type`, `By tag`, then the counts of errors and warnings. Exit code: 0 no error, 1 errors, 2 a bad argument or a missing folder. Not done yet: the change rule against a base (`--base`, ADR-0008 check 9, bead i3w.53), the ISO 15919 check (bead i3w.14) and the audio checks (check 13, the ADR-0009 beads). |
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
| npm advisories in shipped packages (`npm audit --omit=dev --audit-level=moderate`) | No | `Web (format, lint, check, test, build)` |

The four CI job names are required checks on `main`. Do not rename a job unless you also change the branch ruleset.

## Reproduce a CI failure on your machine

1. Find the failed job and step in the PR's **Checks** tab.
2. Run the same command from the tables above. CI ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)) uses Linux, Node from `.nvmrc` and the Rust version in `rust-toolchain.toml`.
3. For `cargo-deny`: run `cargo install cargo-deny --locked`, then `cargo deny check advisories licenses bans sources`.
4. For a full-history secret scan, install gitleaks (the version in `ci.yml`). Run `gitleaks git --redact --verbose --exit-code 1 .`, as CI does. The pre-commit hook scans staged changes only.
5. If the failure happens only in CI, compare your versions first. Run `node --version` and `cargo --version`. Use `npm ci`, not `npm install`.
