---
name: review-panel
description: Run the factory review panel on a pull request or branch. Chooses reviewer agents from the changed files, runs them in parallel, merges and ranks their findings, and posts one summary comment on the PR. Use when asked to review a PR, run the panel, or before handing a PR to the human. Argument is a PR number or branch name.
---

# review-panel

Read `.claude/skills/review-panel/SKILL.md` in the repository root and follow it.
The text after the skill name in the request is the skill argument.
For tool names that Codex does not have, use the table in `docs/codex.md`.
