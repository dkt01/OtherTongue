---
name: cleanup
description: Close beads and clean up after merged pull requests. Closes finished beads, handles stacked children, removes finished worktrees, merged branches and test containers, finds rogue processes, then reports what is left and what is now unblocked. Use after the human merges PRs, or when asked to clean up or close finished beads. Optional arguments are PR numbers or bead ids.
---

# cleanup

Read `.claude/skills/cleanup/SKILL.md` in the repository root and follow it.
The text after the skill name in the request is the skill argument.
For tool names that Codex does not have, use the table in `docs/codex.md`.
