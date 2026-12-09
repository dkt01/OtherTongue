# Project Instructions for AI Agents

This file provides instructions and context for AI coding agents working on this project.

## Bead implementation workflow

When the human assigns a bead for implementation, use the `build-bead`
skill. Do this even if the request says "begin implementation" or does
not name the skill. Read the bead and check blockers. Claim new work before
editing. Follow the skill's resume path for existing work. A
request that explicitly limits the work to a partial investigation or draft
keeps that limit.

Before changing project files, create a dedicated worktree for the bead as
the skill describes. A branch alone is not isolation. If the session already
has its own managed worktree for this bead, use it. Create or switch to the
expected bead branch there.
For a declared stack, use its dedicated stack worktree. Do not switch the
shared checkout to the bead branch or edit another bead's files. If sandbox
permissions prevent the worktree, request the required access or report the
exact blocker. Do not continue in the shared checkout.

In a Claude Code background session, never call `EnterWorktree`. It prompts for a path outside `.claude/worktrees/`, and the session stalls. Use `git worktree add` with an absolute path, then `cd` or `git -C`.

For bead implementation only, this repository opts in to the factory's
commit and push workflow. For these assignments, this opt-in takes precedence
over the generic conservative and minimal Beads session-close examples below.
An ordinary assignment authorizes the workflow through a reviewed PR ready
for the human. This includes necessary commits, branch pushes, and PR updates.
It does not authorize merging a PR, approving
a human gate, or Beads remote sync. Continue through the acceptance criteria,
validation, review, and fixes. Do not hand off a partial batch as completed.
Honor an explicit narrower request, a higher-priority constraint, or a real
blocker. State any unfinished work and its exact blocker in the bead and the
handoff.

<!-- BEGIN BEADS INTEGRATION v:1 profile:minimal hash:46cd31e7 -->
## Beads Issue Tracker

This project uses **bd (beads)** for issue tracking. Run `bd prime` to see full workflow context and commands.

### Quick Reference

```bash
bd ready              # Find available work
bd show <id>          # View issue details
bd update <id> --claim  # Claim work
bd close <id>         # Complete work
```

### Rules

- Use `bd` for ALL task tracking — do NOT use TodoWrite, TaskCreate, or markdown TODO lists
- Run `bd prime` for detailed command reference and session close protocol
- Use `bd remember` for persistent knowledge — do NOT use MEMORY.md files

**Architecture in one line:** issues live in a local Dolt DB; sync uses `refs/dolt/data` on your git remote; `.beads/issues.jsonl` is a passive export. See https://github.com/gastownhall/beads/blob/main/docs/core-concepts/sync-concepts.md for details and anti-patterns.

## Agent Context Profiles

The managed Beads block is task-tracking guidance, not permission to override repository, user, or orchestrator instructions.

- **Conservative (default)**: Use `bd` for task tracking. Do not run git commits, git pushes, or Dolt remote sync unless explicitly asked. At handoff, report changed files, validation, and suggested next commands.
- **Minimal**: Keep tool instruction files as pointers to `bd prime`; use the same conservative git policy unless active instructions say otherwise.
- **Team-maintainer**: Only when the repository explicitly opts in, agents may close beads, run quality gates, commit, and push as part of session close. A current "do not commit" or "do not push" instruction still wins.

## Session Completion

This protocol applies when ending a Beads implementation workflow. It is subordinate to explicit user, repository, and orchestrator instructions.

1. **File issues for remaining work** - Create beads for anything that needs follow-up
2. **Run quality gates** (if code changed) - Tests, linters, builds
3. **Update issue status** - Close finished work, update in-progress items
4. **Handle git/sync by active profile**:
   ```bash
   # Conservative/minimal/default: report status and proposed commands; wait for approval.
   git status

   # Team-maintainer opt-in only, unless current instructions forbid it:
   git pull --rebase
   bd dolt push
   git push
   git status
   ```
5. **Hand off** - Summarize changes, validation, issue status, and any blocked sync/commit/push step

**Critical rules:**
- Explicit user or orchestrator instructions override this Beads block.
- Do not commit or push without clear authority from the active profile or the current user request.
- If a required sync or push is blocked, stop and report the exact command and error.
<!-- END BEADS INTEGRATION -->


## Build & Test

Setup: `docs/dev-setup.md`. Every command and what CI runs: `docs/building.md`. Check tools: `node scripts/doctor.mjs`. Docs index: `docs/README.md`.

```bash
npm install                                   # JS deps (workspaces: apps/web, apps/site)
# `cargo test` needs DATABASE_URL (PostgreSQL): docs/building.md#database
cargo fmt --all -- --check && cargo clippy --all-targets --locked -- -D warnings && cargo test --locked
npm run format:check && npm run lint && npm run check && npm test && npm run build
pre-commit run --all-files                    # fast checks only; CI runs more (docs/building.md)
```

Windows Git Bash: Rust is in `~/.cargo/bin`; if `cargo` is not found, run `export PATH="$HOME/.cargo/bin:$PATH"`.

## Architecture Overview

See `docs/plan.md` (phases, gates) and `docs/adr/` (decisions). Stack (ADR-0001, accepted): Rust Axum + SQLx + PostgreSQL API, Svelte 5 PWA, Astro landing site, monorepo.

## Software Factory

Role agents live in `.claude/agents/`. All agents follow `docs/factory.md` (stations, hard rules, finding format, Review Packet). The human merges every PR and approves every gate bead (label `human`).

## Conventions & Patterns

Docs are part of done: a change to setup, build, config, deploy or operations updates the matching doc in the same PR (hard rule 9 in `docs/factory.md`).

**Beads data is local only.** This repository is public. Do not run `bd dolt push`, and do not commit a beads export. This rule is stronger than the Beads block above.

Do not put details of the owner's home network (provider, hardware, addresses, other services, router state) in a committed file, a commit message or a pull request. Keep them in local beads.
