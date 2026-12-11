---
name: dispatch
description: Pick high-value ready beads and start one background session for each. Ranks the beads, checks for file and ADR number collisions, applies the session cap, then launches Claude Code or Codex sessions and records each session in its bead. Also reports the running sessions. Use when asked for the next beads to work on, to start or launch beads in the background, or for the status of bead sessions. Arguments are a count, an optional split such as claude=3 codex=2, optional bead ids, --plan, or status.
---

# dispatch

Read `.claude/skills/dispatch/SKILL.md` in the repository root and follow it.
The text after the skill name in the request is the skill argument.
Use `--plan` unless this session has no sandbox and the human's recorded grant covers it.
For tool names that Codex does not have, use the table in `docs/codex.md`.
