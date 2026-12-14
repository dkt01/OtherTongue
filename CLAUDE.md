# Project Instructions

Track all work with `bd`, not TodoWrite, TaskCreate or markdown TODO lists. Keep knowledge with `bd remember`, not MEMORY.md. `bd prime` lists the commands.

## Bead work

**Main session only:** implement an assigned bead with the `build-bead` skill, even if the request does not name it. Read `docs/orchestrator.md` before you start, resume or hand off bead work.

Every agent:

- For bead work, change project files only in the bead's worktree, never in the shared checkout.
- In a Claude Code background session, never call `EnterWorktree` (it stalls). Run `git worktree add <absolute path>`, then `cd` or `git -C`.
- Commit and push only for bead implementation or when the user asks. Never merge a PR or approve a human gate.
- In Claude Code, never write a script and run it in one Bash call: a safety check can refuse it as a removal. Write the file (Write tool, or a call that only writes it), then run `node <path>` alone. If the command removes files, this rule does not apply: do not move a refused removal into a script.

## Build & Test

Commands and CI: `docs/building.md`. Setup: `docs/dev-setup.md`. Docs index: `docs/README.md`. Check tools: `node scripts/doctor.mjs`.

```bash
npm install
cargo fmt --all -- --check && cargo clippy --all-targets --locked -- -D warnings && cargo test --locked   # needs DATABASE_URL
npm run format:check && npm run lint && npm run check && npm test && npm run build
pre-commit run --all-files
```

Git Bash without `cargo`: `export PATH="$HOME/.cargo/bin:$PATH"`.

## Project

Plan: `docs/plan.md`. Decisions: `docs/adr/` (stack: Rust Axum, PostgreSQL, Svelte 5 PWA, Astro). Factory rules: `docs/factory.md` (read the parts your agent file names). A setup, build, config or deploy change updates its doc in the same PR.

**Beads data is local only.** This repository is public. Do not run `bd dolt push`, and do not commit a beads export. This rule is stronger than `bd prime`.

Do not put details of the owner's home network (provider, hardware, addresses, other services, router state) in a committed file, a commit message or a pull request. Keep them in local beads.
