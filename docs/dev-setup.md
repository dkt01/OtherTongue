# Development setup

This guide works on Windows, macOS and Linux.

## 1. Install the tools

| Tool | Version | Install |
|---|---|---|
| Git | any recent. Clone with the full history: the web app does not build in a shallow clone ([building.md, "Build number"](building.md#build-number)). | <https://git-scm.com/downloads> |
| Node.js | 22.23.4+ or 24+ (`engines` in `package.json`; `.nvmrc` = 24, used by CI) | <https://nodejs.org/> or a version manager (fnm, nvm) |
| Rust (rustup) | `rust-toolchain.toml` pins the version | Windows: `winget install Rustlang.Rustup`. macOS/Linux: <https://rustup.rs/> |
| Python 3 + pre-commit | any recent (required) | `pip install pre-commit` |
| `sh`, `curl`, `openssl`, `timeout` and `tar` | any recent. Needed by `npm test` (tests of the DNS updater, the certificate job, the certificate monitor, the database backup, the upgrade script and the browser install script). Git Bash on Windows has all of them. On macOS and Linux, `node scripts/doctor.mjs` shows if one is missing. | Windows: install Git for Windows. Run `npm test` in Git Bash, or put the Git `bin` and `usr\bin` folders on `PATH`. macOS: `timeout` comes from GNU coreutils. Run `brew install coreutils`, and put its `gnubin` folder on `PATH`. |
| Docker | any recent. Needed for the PostgreSQL database of the API and its tests, unless you have PostgreSQL 16 or later. Also needed by the backup and restore test (`sh infra/backup/test.sh`, [building.md](building.md)) and the [audio render](building.md#audio-render). | Docker Desktop (Windows, macOS) or Docker Engine (Linux). |
| `sqlx-cli` | the version of the `sqlx` crate. Needed only to change queries or migrations. | [building.md, "Migrations and query data"](building.md#migrations-and-query-data) |
| GitHub CLI (`gh`) | optional; needed for the [audio render](building.md#audio-render) and the [audio import](building.md#audio-import) | <https://cli.github.com/> |
| `gh stack` extension | optional; needed for stacked PRs (`docs/stacked-prs.md`) | `gh extension install github/gh-stack` |
| `cargo-deny` | optional; needed to run the Rust dependency check on your machine | `cargo install cargo-deny --locked` ([building.md](building.md)) |
| oasdiff | optional; needed to run the [API contract check](building.md#api-contract-check) on your machine | `node scripts/oasdiff.mjs`, in step 3 ([building.md, "API contract check"](building.md#api-contract-check)) |
| `adb` (Android platform tools) | optional; needed for the [TalkBack tests](building.md#talkback) | <https://developer.android.com/tools/releases/platform-tools> |
| `asd-ste100` skill | optional. Claude Code preloads it when the `docs-proofreader` agent runs as a subagent. The agent always reads [writing-guide.md](writing-guide.md). | `git clone https://github.com/danyuchn/asd-ste100-skill "$HOME/.claude/skills/asd-ste100"`. Then check out the tested commit: `git -C "$HOME/.claude/skills/asd-ste100" checkout b390edb3521d5bc53f9cba0d4f2abfd7311464c7` |
| beads (`bd`) | optional; needed for the [factory queue commands](building.md#factory-queue-commands) | <https://github.com/gastownhall/beads> |

The project already has the bd hooks for Claude Code and Codex. Do not run `bd setup claude` or `bd setup codex` to add them: see [the beads context hook](../.claude/hooks/README.md#the-beads-context-hook).

For stacked PRs, run these two commands once in each clone:

```sh
git config rerere.enabled true
git config remote.pushDefault origin
```

**Windows note:** Rust needs the Microsoft C++ build tools. The rustup installer offers to install them. If `cargo build` reports a missing `link.exe`, install "Desktop development with C++" from the Visual Studio Installer.

The first `cargo` command in the repo installs the pinned Rust version automatically.

To work with an AI coding agent, use Claude Code or Codex. Codex needs a few more steps, which include trust of the project hooks. See [codex.md](codex.md).

A rebuild of the Telugu font subset is rare. It needs Python 3.11 or later and three Python packages in a virtual environment. See [building.md, "Telugu font subset"](building.md#telugu-font-subset).

## 2. Check the tools

```sh
node scripts/doctor.mjs
```

Each line shows `OK`, `WARN` (optional tool missing) or `FAIL` (required tool missing). Some optional tools are necessary for a [local gate](building.md#local-gates-for-the-changed-files). The `WARN` line of such a tool names the gate. `gitleaks` is not in the list, because pre-commit installs it.

If you have a Claude Code settings folder, the last line is `Dispatch`. It compares your default model and effort with the [dispatch pin](factory.md#6-model-tiers). On this line, `OK` shows that they are the same. `WARN` shows a difference, a variable that overrides the pinned effort, or a settings file that the script cannot read. This line never causes a failure.

## 3. Install dependencies and hooks

```sh
npm install
pre-commit install
node scripts/oasdiff.mjs
```

The last command installs the pinned [oasdiff](building.md#api-contract-check). It is optional. Run it again after a change of the pinned version.

## 4. Build, run and test

Every command and what CI runs are in [building.md](building.md). Every setting is in [configuration.md](configuration.md).

Quick start:

- Start a database first ([building.md, "Database"](building.md#database)). The API and `cargo test` need it.
- Set `OT_DATABASE_URL_FILE` and `OT_PUBLIC_ORIGIN=http://localhost:5173` ([building.md, "Database"](building.md#database)). The API does not start without them.
- `cargo run -p othertongue-api` starts the API on <http://127.0.0.1:8080>.
- `npm run dev:web` starts the web app on <http://localhost:5173>. It sends `/api` to the API. Open it at that address, not at `127.0.0.1`: the API refuses a change from another origin than `OT_PUBLIC_ORIGIN` (`403 bad_origin`).
- `node scripts/gate.mjs pre-commit run --all-files` runs the fast checks. It also takes a [heavy gate slot](building.md#heavy-gate-slots). CI runs more checks.

Never commit real setting values. Git ignores `.env` and `.env.*` files. The example files are `.env.example` and `infra/.env.example`. They hold placeholder values only ([configuration.md](configuration.md#example-files)).

### End-to-end tests

To run the end-to-end tests, also download the Chromium and Firefox builds for Playwright once. Do it again after a Playwright update.

```sh
npx playwright install chromium firefox webkit
```

On Linux, add `--with-deps` to install the system libraries too.

All checkouts share these browsers. An install that stops before its end can leave a half-finished folder. The tests cannot use the browser in that folder. The next `npx playwright install` can then stop with `EEXIST`, because a browser process from an earlier test run holds files in the folder. To repair it, run:

```sh
node scripts/playwright-browsers.mjs --repair
```

The script moves the files of the half-finished folder into a `.broken-` folder. Then it installs that browser again. It stops no process. A file that a process holds stays in the `.broken-` folder. A later `--repair` removes it.

- Without `--repair`, the script only reports.
- If an install runs, or stopped less than a minute ago, the script does not repair. Wait, then run it again.
- If no install is half-finished but a browser has no folder, the script shows the `npx playwright install` command to run.
- The script does not check browsers inside `node_modules` (`PLAYWRIGHT_BROWSERS_PATH=0`).
- The script applies `revisionOverrides` of Playwright as Playwright does. For example, on macOS 14 it checks the older WebKit revision.

Only `npm run doctor` and `npm run test:e2e:select` also check for a half-finished install and a test browser that is not installed. The other test commands do not. `npm run doctor` warns. `npm run test:e2e:select` stops before its tests, or only warns if you give Playwright options ([building.md](building.md#selected-end-to-end-tests)). Neither one repairs or installs. To show only these warnings, run:

```sh
node scripts/playwright-browsers.mjs --check
```

A plain `npx playwright install` removes browsers that no linked checkout uses. While a process holds files, this removal can leave a folder half-finished. When other checkouts share the folder, set `PLAYWRIGHT_SKIP_BROWSER_GC=1` for that command.

`npm run test:e2e:api` also needs PostgreSQL, Mailpit and Rust ([building.md, "Tests against the real API"](building.md#tests-against-the-real-api)).

### Design checks

A design check renders a page from a script, and a new worktree has no `node_modules`. A checkout with old packages can also need a browser that is not on the computer. To find a checkout that can render, run:

```sh
node scripts/playwright-browsers.mjs --checkout
```

It prints a checkout of this repository that has these packages and browsers:

- `@playwright/test`, `@axe-core/playwright` and `playwright-core`.
- The Chromium build and the Chromium headless shell build that these packages need.

Your own checkout comes first. Add `firefox` or `webkit` to check for that browser instead of Chromium. The command downloads nothing.

If it finds no checkout, use a checkout that you made. Run `npm ci` in it. Then set `PLAYWRIGHT_SKIP_BROWSER_GC=1`, and run `npx playwright install chromium` (or `firefox`, or `webkit`).

## 5. Optional: Playwright browser for research agents

The `corpus-collector` and `linguist` agents can read web pages in a browser when a plain fetch is blocked. See `.claude/skills/fetch-source/SKILL.md`. The browser comes from the Playwright MCP server. It is not in the repo. Add it to your own Claude Code config:

```bash
claude mcp add --scope local playwright -- npx -y @playwright/mcp@0.0.86 --isolated "--blocked-origins=http://localhost:*;http://127.0.0.1:*;http://[::1]:*"
```

- Keep the version pinned. Change it only on purpose.
- `--isolated` keeps the browser profile in memory, so no cookies stay on disk.
- `--blocked-origins` stops the browser from opening your local servers. It does not cover private network addresses such as your router. The agents are told never to open them.
- Without this server, the agents stop after the curl step and list the pages they could not read.

## 6. Bead session start context

[`/dispatch`](../.claude/skills/dispatch/SKILL.md) starts each Claude Code bead session with `--no-chrome` and `--settings .claude/bead-session.settings.json`. An interactive session does not use them. In a dispatched session, these are off:

- the claude.ai connectors and the artifact tools
- Claude in Chrome (Playwright stays)
- the bundled Claude Code skills, and the user and synced skills that the factory does not use
- the `EnterWorktree` tool, which `CLAUDE.md` forbids in a background session

The project skills, the `gh-stack` and `asd-ste100` skills, and all project hooks stay. If you install a new user skill, bead sessions list it until you add it to `skillOverrides` in `.claude/bead-session.settings.json`.

To give bead sessions an item again:

- Claude in Chrome: remove the `--no-chrome` flag from the launch flags in [`scripts/claude-launch.mjs`](../scripts/claude-launch.mjs) and from the flag check in `scripts/doctor.test.mjs`.
- The bundled skills: remove `disableBundledSkills` from the settings file. They come back only as one group.
- A different item: remove or change its key in the settings file.

### Beads context

At each start, the [beads context hook](../.claude/hooks/README.md#the-beads-context-hook) adds the output of `bd prime --hook-json` to the session. Claude Code [limits the text of a hook](https://code.claude.com/docs/en/hooks) to 10,000 characters. Above the limit, the session gets only a preview of 2,000 characters, so it does not see most memories.

The limit applies to the context text in that output. The text has two parts:

- The content of `.beads/PRIME.md`. This file replaces the default command reference of `bd`. It is in git, and it holds the project rules and the commands that the factory uses.
- The memories of the local beads database. You add them with `bd remember`.

So keep the memories short. Do not keep a memory for a fact that a doc or an ADR records. To measure the context text, run this command. Keep the count below 10,000 characters. Above 9,000, the hook adds a warning line at the start of the text.

```bash
bd prime | wc -m
```

ADR-0002, ADR-0003, ADR-0004, ADR-0006 and ADR-0012 name a project memory, or a `bd memories` search, as a source. If that memory no longer exists, the ADR is the record. The exact old texts are in the notes of bead `OtherTongue-bh9j.16` on the owner's machine. Do not run `bd gc` without `--skip-decay`. Without that flag, it deletes old closed beads, and these notes with them. In a new ADR, give a bead id or a doc as a source, not a memory.

### Beads store size

The local beads database is in `.beads/embeddeddolt` of the primary checkout. It does not collect its garbage automatically. As the store grows, each `bd` command uses more time and memory.

[`/cleanup`](../.claude/skills/cleanup/SKILL.md#7b-collect-the-beads-store) runs `bd gc --skip-decay --force` when the store is larger than 250 MB and no other session works. You can also run that command yourself when no session works. It keeps all beads, and it does not push or export data.

The collection does not remove history, so the store continues to grow. It can stay larger than 250 MB after a collection. Then each cleanup collects it again, which is quick (0.8 s for a 364 MB store on 2026-12-25).
