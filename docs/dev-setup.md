# Development setup

This guide works on Windows, macOS and Linux.

## 1. Install the tools

| Tool | Version | Install |
|---|---|---|
| Git | any recent | <https://git-scm.com/downloads> |
| Node.js | 22.23.4+ or 24+ (`engines` in `package.json`; `.nvmrc` = 24, used by CI) | <https://nodejs.org/> or a version manager (fnm, nvm) |
| Rust (rustup) | `rust-toolchain.toml` pins the version | Windows: `winget install Rustlang.Rustup`. macOS/Linux: <https://rustup.rs/> |
| Python 3 + pre-commit | any recent (required) | `pip install pre-commit` |
| Docker | any recent | Docker Desktop (Windows, macOS) or Docker Engine (Linux). Not needed until Phase 2. |
| GitHub CLI (`gh`) | optional | <https://cli.github.com/> |
| beads (`bd`) | optional | <https://github.com/gastownhall/beads> |

**Windows note:** Rust needs the Microsoft C++ build tools. The rustup installer offers to install them. If `cargo build` reports a missing `link.exe`, install "Desktop development with C++" from the Visual Studio Installer.

The first `cargo` command in the repo installs the pinned Rust version automatically.

## 2. Check the tools

```sh
node scripts/doctor.mjs
```

Each line shows `OK`, `WARN` (optional tool missing) or `FAIL` (required tool missing).

## 3. Install dependencies and hooks

```sh
npm install
pre-commit install
```

## 4. Common commands

| Task | Command |
|---|---|
| Run the API (http://127.0.0.1:8080) | `cargo run -p othertongue-api` |
| Run the web app (http://localhost:5173) | `npm run dev:web` (it sends `/api` to the API) |
| Run the landing site | `npm run dev:site` |
| Rust format, lint, test | `cargo fmt --all`, `cargo clippy --all-targets -- -D warnings`, `cargo test` |
| Web format, lint, type check, test | `npm run format`, `npm run lint`, `npm run check`, `npm test` |
| Build everything (web) | `npm run build` |
| All pre-commit checks | `pre-commit run --all-files` |

## 5. Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `OT_API_ADDR` | `127.0.0.1:8080` | API listen address |
| `OT_LOG_FORMAT` | text | Set to `json` for structured logs (containers) |
| `RUST_LOG` | `info` | Log filter, for example `othertongue_api=debug` |

Never commit real values. Put examples in `.env.example`.

## 6. Continuous integration

GitHub Actions runs the same checks on every pull request: see [.github/workflows/ci.yml](../.github/workflows/ci.yml). The jobs are `Rust (fmt, clippy, test)`, `Rust dependencies (cargo-deny)`, `Web (format, lint, check, test, build)` and `Secret scan (gitleaks)`.
