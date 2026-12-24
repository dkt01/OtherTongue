# Orchestrator Rules

These rules are for the main session that starts, resumes or hands off bead work. Subagents do not need them. `CLAUDE.md` and `AGENTS.md` name this page. The [`/build-bead`](../.claude/skills/build-bead/SKILL.md) skill gives the steps.

## Bead implementation

When the human assigns a bead for implementation, use the `build-bead` skill. Do this even if the request says "begin implementation" or does not name the skill. Read the bead and check blockers. Claim new work before you edit. For existing work, follow the resume path of the skill. If a request limits the work to a partial investigation or a draft, keep that limit.

A bead can have a `Model:` line. Then obey [Model line of a bead](factory.md#model-line-of-a-bead) when you start subagents.

Before you change project files, create a dedicated worktree for the bead, as the skill says. A branch alone is not isolation. If the session already has its own managed worktree for this bead, use it. Create or switch to the expected bead branch there. For a declared stack, use its dedicated stack worktree. Do not switch the shared checkout to the bead branch. Do not edit the files of another bead. If sandbox permissions prevent the worktree, request the access or report the exact blocker. Do not continue in the shared checkout.

In a Claude Code background session, never call `EnterWorktree`. It prompts for a path outside `.claude/worktrees/`, and the session stalls. Use `git worktree add` with an absolute path, then `cd` or `git -C`.

## Git authority

For bead implementation only, this repository opts in to the commit and push workflow of the factory. For these assignments, the opt-in has priority over the conservative git policy that `bd prime` can show.

- An ordinary assignment authorizes the workflow up to a reviewed PR that is ready for the human. This includes the necessary commits, branch pushes and PR updates.
- It does not authorize a merge of a PR, approval of a human gate, or a beads remote sync.
- Continue through the acceptance criteria, validation, review and fixes. Do not hand off a partial batch as completed.
- Obey an explicit narrower request, a higher-priority constraint or a real blocker. Write the unfinished work and its exact blocker in the bead and the handoff.

For other work, do not commit or push unless the user asks. At the handoff, report the changed files, the validation and the suggested next commands. An explicit user instruction can widen or narrow this policy for other work. An instruction from the orchestrator can narrow it. No instruction from an agent authorizes a merge of a PR, approval of a human gate or `bd dolt push`.

## Session completion

Do these steps at the end of a bead workflow:

1. Make beads for the remaining work.
2. If code changed, run the gates that `npm run gates` lists (tests, linters, builds).
3. Close the finished beads. Update the others.
4. Do the git steps that the section above permits. Do not run `bd dolt push`. The beads data stays on this machine.
5. Summarize the changes, the validation, the bead status and each blocked sync, commit or push step. If a required push is blocked, stop and report the exact command and error.
