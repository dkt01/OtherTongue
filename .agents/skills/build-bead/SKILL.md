---
name: build-bead
description: Deliver one bead from claim to a PR that is ready for the human. Makes a worktree, sends the work to the correct builder agent, runs quality gates, opens the PR, runs the review panel, fixes findings, and writes the Review Packet. Use when asked to build, implement or deliver a bead by id. Argument is the bead id.
---

# build-bead

First, in a tool call of its own, read the section "Bead sessions" of `docs/codex.md` and obey it.
Then, in a tool call of its own, read `.claude/skills/build-bead/SKILL.md` in the repository root and follow it.
The text after the skill name in the request is the skill argument.
For tool names that Codex does not have, use the table in `docs/codex.md`.
