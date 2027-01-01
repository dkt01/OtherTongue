# Dependencies and updates

This page tells you how dependency versions are kept current, and what a human must check.

## What updates what

| Item | Where it is pinned | Updated by |
|---|---|---|
| GitHub Actions | `.github/workflows/*.yml` and `.github/actions/*/action.yml`. `ci.yml` and the local actions pin every action by commit SHA ([ADR-0014](adr/0014-publish-only-from-a-github-release.md) section 5, rule 7). The other workflows pin third-party actions by commit SHA. A new local action folder needs an entry in `.github/dependabot.yml`. | Dependabot, weekly, one grouped PR |
| npm packages (direct) | `package.json` files, `package-lock.json` | Dependabot, weekly: one PR for minor and patch updates, one PR for each major update (except `@types/node`, see below) |
| Node.js | `.nvmrc`, `@types/node` in `packages/content-tools`, `packages/lang-te` and `packages/design-tokens`, and the image in `infra/audio-mirror/compose.yaml` | By hand, in one PR |
| Rust crates (direct) | `Cargo.toml` files, `Cargo.lock` | Dependabot, weekly: same grouping as npm |
| Svelte, held at 5.61 (`svelte`) | `apps/web/package.json` (`~5.61.0`), `package-lock.json` | By hand. Svelte 5.62.0 and later deprecate the `class:` directive and `{@const}` ([Svelte 5.62.0 changelog](https://github.com/sveltejs/svelte/blob/svelte%405.62.0/packages/svelte/CHANGELOG.md)). The check of `apps/web` fails on warnings. `.github/dependabot.yml` tells Dependabot not to propose a new minor version. If a newer version fixes a security advisory, do not wait. Change the markup first, and tell the human. The npm audit in CI omits development dependencies, so it does not report a Svelte advisory. The PR that changes the markup removes the ignore rule, the `~` range and this row. |
| `unicode-security` crate | `apps/api/Cargo.toml` (exact version) | Dependabot proposes it with the other crates. Do not merge the change before you check it: the database stores the username skeletons that this crate makes ([sign-in spec](specs/auth.md) section 3.1). If the new version changes the skeleton of any name, the same PR must compute `users.username_skeleton` again. |
| Breached-password list | `apps/api/data/breached-passwords.txt`, with the source, version and licence in `apps/api/data/README.md` | By hand. Dependabot does not update it. To change it, follow the rebuild steps in `apps/api/data/README.md`. Then ask `legal-privacy` to check the licence ([sign-in spec](specs/auth.md) section 3.5). |
| `sqlx-cli` | `.github/workflows/ci.yml` and [building.md](building.md#migrations-and-query-data) | By hand, in the same PR as an update of the `sqlx` crate. Then run `cargo sqlx prepare` again. |
| PostgreSQL image | `infra/compose.yaml` and `.github/workflows/ci.yml` (tag and digest, in the services of the `Rust tests`, `Rust checks (fmt, clippy, API)` and `End-to-end real API` jobs, and in the `api-image` job), and the tag in [building.md](building.md#database) | By hand. Dependabot does not update it. Change every place in one PR. A new major version cannot read the data of the old one: it needs a dump and a restore on the deployed database. |
| Mailpit image for the mail tests | `.github/workflows/ci.yml` (tag and digest, in the services of the `Rust tests` and `End-to-end real API` jobs), and the tag in [building.md](building.md#mail-tests) | By hand. Dependabot does not update a service image. |
| API client generator (`@hey-api/openapi-ts`) | `packages/api-client/package.json` (exact version, below 1.0) | Dependabot, in its own group `hey-api`. Read the release notes: the generated code can change. CI fails until someone runs `npm run generate -w packages/api-client` on the branch and commits the result ([building.md](building.md#api-client)). |
| Fixed versions of `js-yaml` and `cross-spawn` for the API client generator (npm `overrides`) | root `package.json` | By hand. The generator pins versions with advisories, so the overrides select fixed ones. Remove an override when the generator no longer needs it. Dependabot does not update it. |
| Fixed version of `plist` for Guidepup (npm `overrides`) | root `package.json` | By hand. `plist` below 5.0.1 has an advisory. Only the macOS code of Guidepup loads it. Remove the override when `@guidepup/guidepup` asks for a fixed version. |
| Portable NVDA for the [screen reader tests](building.md#screen-reader-tests) | The manifest inside `@guidepup/guidepup` (version and SHA-256) | It changes with an update of that package. The file is a repackage of NVDA by Guidepup, with a changed configuration (GPL-2.0-or-later). The tests download it, and the repository does not hold it. `apps/web/screenreader/nvda/paths.ts` reads the manifest. In the PR of the update, check the folder layout and the configuration, and see that the firewall step of `screen-reader.yml` passes. |
| Rust toolchain | `rust-toolchain.toml`, `rust-version` in `Cargo.toml`, and the `rust:` tag and digest in `apps/api/Dockerfile` | The **Toolchain check** workflow opens an issue. Change all three in one PR. |
| API image base images | `apps/api/Dockerfile` (tag and digest of `rust` and `distroless`) | By hand. See [deploy.md](deploy.md#api-image). Dependabot does not update them. |
| BuildKit image of the [API image build cache](building.md#api-image-build-cache) | `.github/actions/api-build-cache/action.yml` (tag and digest of `moby/buildkit`) | By hand. Dependabot does not update it. Wait 7 days after a release. |
| Caddy image base | `infra/caddy/Dockerfile` (tag and digest of `caddy`). The same pin is in the validate command in [building.md](building.md), in the `Caddyfile (validate, format)` job in `.github/workflows/ci.yml`, in `scripts/local-gates.mjs`, and in the validate and format commands in [deploy.md](deploy.md#caddy-image) | By hand. Dependabot does not update it. Change every place in one PR. |
| ACME client image (`goacme/lego`) | `infra/acme/compose.yaml` (tag and digest) | By hand. Dependabot does not update it. Wait 7 days after a release. Run `sh infra/acme/test.sh`, then [copy the file to the host](deploy.md#update-the-job). |
| Test images of the certificate job (Pebble, `pebble-challtestsrv`, Node) | `infra/acme/test.sh` (tag and digest) | By hand. |
| Node image of the audio mirror | `infra/audio-mirror/compose.yaml` (tag and digest). The major version is the one in `.nvmrc`. | By hand. Dependabot does not update it. Wait 7 days after a release. Run `sh infra/audio-mirror/test.sh`, then [copy the file to the host](operations.md#update-the-mirror-job). |
| `age` for the database backup, and its Go build image | `infra/backup/Dockerfile` (the `golang` tag and digest, and the `age` version) | By hand. Dependabot does not update it. Wait 7 days after a release. Run `sh infra/backup/test.sh`, then [build the image on the host again](operations.md#update-the-backup-job). |
| rclone image for the off-site backup copy (`rclone/rclone`) | `infra/backup/offsite.sh` (tag and digest) | By hand. Dependabot does not update it. Wait 7 days after a release. Run `sh infra/backup/test.sh`, then [update the job on the host](operations.md#update-the-backup-job). |
| pre-commit hooks | `.pre-commit-config.yaml` | The **Toolchain check** workflow opens an issue. Run `pre-commit autoupdate` in a normal PR. |
| gitleaks in CI | `.github/workflows/ci.yml` (`GITLEAKS_VERSION`, `GITLEAKS_SHA256`) | By hand, when the pre-commit gitleaks hook changes. Copy the SHA-256 from the release file `gitleaks_<version>_checksums.txt`. |
| oasdiff in CI ([API contract check](building.md#api-contract-check)) | `.github/workflows/ci.yml` (`OASDIFF_VERSION`, `OASDIFF_SHA256`) and `scripts/oasdiff.mjs` (`VERSION`, `ARCHIVES`) | By hand. Wait 7 days after a release. Set the new version in `.github/workflows/ci.yml` (`OASDIFF_VERSION`) and in `scripts/oasdiff.mjs` (`VERSION`). Copy the SHA-256 of `oasdiff_<version>_linux_amd64.tar.gz` from the release file `checksums.txt` to `ci.yml`. Copy the SHA-256 of each archive in `ARCHIVES` from the same file to `scripts/oasdiff.mjs`. `npm test` fails if the two files differ in the version or the Linux SHA-256. Then CI runs the fixture tests with the new version. |
| Font subset tools (fonttools, brotli, uharfbuzz), with hashes | `scripts/fonts/requirements.txt` | By hand. Then rebuild the subset ([building.md](building.md#telugu-font-subset)). |
| Audio render image: Python packages with hashes, and the Python base image | `tools/tts/requirements.in`, `requirements.lock`, `nodeps.lock`, `Dockerfile` and `profiles/*.json` (`recipe.runtime`) | By hand. Dependabot does not update them. These are the pins of ADR-0006 D1: a change needs a new native rating. See [`tools/tts/README.md`](../tools/tts/README.md#change-a-version). |
| Noto Sans Telugu source font | `scripts/fonts/noto-sans-telugu.source.json` | By hand ([building.md](building.md#telugu-font-subset)). |

Dependabot does not update projects under `spikes/`. They are frozen prototypes.

Dependabot does not propose a new major version of `@types/node`. The types must match the Node major version in `.nvmrc`. When you move to a new Node major version, change `.nvmrc`, every `@types/node` entry and the image in `infra/audio-mirror/compose.yaml` (tag and digest) in the same PR. In that PR, also update the Node.js row in [dev-setup.md](dev-setup.md) and check `engines` in `package.json`.

Dependabot waits 7 days after a release before it proposes it (`cooldown`). A compromised release is usually removed in that time. Security updates do not wait.

## Toolchain check

The workflow `.github/workflows/toolchain-check.yml` runs every Monday. It runs `scripts/toolchain-check.mjs`, which reports:

- the pinned Rust version and the latest stable version;
- newer pre-commit hook revisions (upgrades only);
- npm advisories (all packages, including build-time packages) that are not in `scripts/npm-audit-accepted.json`, and accepted advisories that are no longer reported.

If something is out of date or an npm advisory changed, the workflow opens one issue, or updates the open issue. When everything is current, it closes the issue. If `npm audit` fails (for example, the registry is down), the workflow fails and does not change the issue.

To run the check now, open the Actions tab, select **Toolchain check**, then select **Run workflow**. To run it on your computer, use `node scripts/toolchain-check.mjs`. You need network access and `pre-commit`.

GitHub stops scheduled workflows after 60 days with no repository activity. If the issue does not change for a long time, check the Actions tab.

## Advisory checks

| Check | Where | Fails on |
|---|---|---|
| `npm audit --omit=dev --audit-level=moderate` | CI, every PR | Moderate or higher advisories in packages that ship to users |
| `cargo deny check advisories` | CI, every PR | Any advisory or unmaintained crate (see `deny.toml`) |
| `npm audit` (all packages) | Toolchain check, weekly | Does not fail. Opens the issue when an advisory is not in `scripts/npm-audit-accepted.json`. |

Dependabot alerts are a repository setting. A maintainer turns them on in **Settings → Code security**.

## Reviewing an update PR

1. CI must pass. The required checks are the same as for any PR.
2. For a major update, read the release notes for breaking changes. An agent can do the migration in the same PR.
3. For a crate or package below version 1.0, a minor update (for example `0.8` to `0.9`) can contain breaking changes. Dependabot puts it in the grouped minor-and-patch PR. Read its release notes.
4. A new Rust toolchain can add clippy warnings. Fix them in the update PR.
5. `cargo-deny` runs on every PR. A new crate with a licence that is not allowed fails CI. Change `deny.toml` only after a human review.

## Allowed licences

`deny.toml` holds the full list of licences that a Rust crate can have. CI fails on any other licence. This table records why a licence was added, for each addition from 2026-12-14 on.

| Licence | Why it was added |
|---|---|
| MIT-0 | The `borrow-or-share` crate, which the `jsonschema` crate of the API needs. A human allowed it on 2026-12-14 (bead OtherTongue-3l15). |

## Known advisories

To accept a new advisory: review it with a human, add its ID to `scripts/npm-audit-accepted.json`, and add a row to this table.

| Advisory | Package path | Impact | Status |
|---|---|---|---|
| `glob` ≤ 14.0.5 and `minimatch` 7.0.0–11.0.7 (moderate): GHSA-3g3m-2fjr-6pw4, GHSA-c6wh-w8c3-cv3g, GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4 | `vite-plugin-pwa` → `workbox-build` → `glob` → `minimatch` (build time only) | None at run time. The packages run only during `npm run build`, on patterns from our own config. `npm audit --omit=dev` reports 0 advisories. | Accepted (2026-12-05). A fixed `glob` (15.x) exists, but `workbox-build` 7.4.1 requires `glob` 11. Resolved when `workbox-build` moves to a fixed `glob` and `vite-plugin-pwa` takes that version. The advisory IDs are in `scripts/npm-audit-accepted.json`. The weekly toolchain check opens the issue when they are no longer reported. Do not use `npm audit fix --force`: it downgrades `vite-plugin-pwa` to 1.1.0. |
