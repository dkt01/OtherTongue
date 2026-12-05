# Dependencies and updates

This page tells you how dependency versions are kept current, and what a human must check.

## What updates what

| Item | Where it is pinned | Updated by |
|---|---|---|
| GitHub Actions | `.github/workflows/*.yml` (third-party actions by commit SHA) | Dependabot, weekly, one grouped PR |
| npm packages | `package.json` files, `package-lock.json` | Dependabot, weekly: one PR for minor and patch updates, one PR for each major update |
| Rust crates | `Cargo.toml` files, `Cargo.lock` | Dependabot, weekly: same grouping as npm |
| Rust toolchain | `rust-toolchain.toml` | The **Toolchain check** workflow opens an issue. Update it in a normal PR. |
| pre-commit hooks | `.pre-commit-config.yaml` | The **Toolchain check** workflow opens an issue. Run `pre-commit autoupdate` in a normal PR. |
| gitleaks in CI | `.github/workflows/ci.yml` (`GITLEAKS_VERSION`, `GITLEAKS_SHA256`) | By hand, when the pre-commit gitleaks hook moves. Copy the SHA-256 from the release's `checksums.txt`. |

Dependabot configuration: `.github/dependabot.yml`. Toolchain check: `.github/workflows/toolchain-check.yml` and `scripts/toolchain-check.mjs`. Run the check by hand from the Actions tab (**Run workflow**), or locally with `node scripts/toolchain-check.mjs` (needs network access and `pre-commit`).

## Reviewing an update PR

1. CI must pass. The required checks are the same as for any PR.
2. Major updates: read the release notes for breaking changes. An agent can do the migration in the same PR.
3. A new Rust toolchain can add clippy warnings. Fix them in the update PR.
4. `cargo-deny` runs on every PR. A new crate with a disallowed licence fails CI. Change `deny.toml` only after a human review.

## Known advisories

| Advisory | Package path | Impact | Status |
|---|---|---|---|
| `glob` ≤ 14.0.5 and `minimatch` 7.0.0–11.0.7 (moderate) | `vite-plugin-pwa` → `workbox-build` (build time only) | None at run time. The packages run only during `npm run build` on trusted input. `npm audit --omit=dev` reports 0 vulnerabilities. | Accepted. Dependabot updates `workbox-build` when a fixed version is released. `npm audit fix --force` would downgrade `vite-plugin-pwa`, so do not use it. |

Check again with `npm audit` (all) and `npm audit --omit=dev` (shipped code only).
