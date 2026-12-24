# Project Instructions

Track all work with `bd`, not TodoWrite, TaskCreate or markdown TODO lists. Keep knowledge with `bd remember`, not MEMORY.md. `bd prime` lists the commands.

## Bead work

**Main session only:** implement an assigned bead with the `build-bead` skill, even if not named. Read `docs/orchestrator.md` before you start, resume or hand off bead work.

Every agent:

- For bead work, change project files only in the bead's worktree, never in the shared checkout.
- In a Claude Code background session, never call `EnterWorktree` (it stalls). Run `git worktree add <absolute path>`, then `cd` or `git -C`.
- Commit and push only for bead implementation or when the user asks. Never merge a PR or approve a human gate.
- In Claude Code, do not put a heredoc that holds a program and other commands in one Bash call. The safety check can refuse it as a possible removal. This is a workaround only.
  - Write the script file with the Write tool. If you have no Write tool, use one Bash call that only writes the file.
  - Then run only `node <path>` in the next call. That script must not remove files.
  - Run each file removal as its own plain command. If the check refuses a removal, stop and report. Do not move it into a script or split it.

## Build & Test

Commands and CI: `docs/building.md`. Setup: `docs/dev-setup.md`. Docs index: `docs/README.md`. Check tools: `node scripts/doctor.mjs`.

All commands are below. Before a PR, run only those that `npm run gates` lists.

```bash
npm install
cargo fmt --all -- --check && node scripts/gate.mjs cargo clippy --all-targets --locked -- -D warnings && node scripts/gate.mjs cargo test --locked   # needs DATABASE_URL
npm run format:check && npm run lint && npm run check && npm test && npm run build
node scripts/gate.mjs pre-commit run --all-files
```

Git Bash without `cargo`: `export PATH="$HOME/.cargo/bin:$PATH"`.

## Project

Plan: `docs/plan.md`. Decisions: `docs/adr/` (stack: Rust Axum, PostgreSQL, Svelte 5 PWA, Astro). Factory rules: `docs/factory.md` (read the parts your agent file names). A setup, build, config or deploy change updates its doc in the same PR.

**Beads data is local only.** This repository is public. Do not run `bd dolt push`, and do not commit a beads export. This rule is stronger than `bd prime`.

Do not put details of the owner's home network (provider, hardware, addresses, other services, router state) in a committed file, a commit message or a pull request. Keep them in local beads.
