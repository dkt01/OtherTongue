---
name: build-bead
description: Deliver one bead from claim to a PR that is ready for the human. Makes a worktree, sends the work to the correct builder agent, runs quality gates, opens the PR, runs the review panel, fixes findings, and writes the Review Packet. Use when asked to build, implement or deliver a bead by id. Argument is the bead id.
---

# /build-bead <bead-id>

Follow `docs/factory.md`. Do the steps in sequence. Stop and report if a step fails two times.

## 1. Check the bead
1. Run `bd show <id>`. The bead must have a description and acceptance criteria. If not, stop. Ask `pm` to complete it.
2. If the bead has label `human`, or depends on an open bead, stop and report the blocker.
3. If the bead changes UI and no selected design exists in `design/<id>/`, stop. Run `ux-designer` first. Then run `accessibility` on its options and add its notes to `design/<id>/README.md`. Then make a bead with label `human` that asks the human to select an option, and wait.
4. Run `bd update <id> --claim`.

## 2. Make a worktree
1. Choose the base branch: `main`, unless the bead notes name a different base (for a stacked PR).
2. Make a short slug from the title (lowercase, hyphens, 4 words or fewer).
3. Run:
   ```sh
   git fetch origin
   git worktree add ../OtherTongue-wt/<id> -b bead/<id>-<slug> origin/<base>
   ```
4. Do all work for this bead in that worktree directory.

## 3. Build
Choose the builder from the files the bead changes:

| Area | Agent |
|---|---|
| `apps/api/`, migrations, Rust | `builder-rust` |
| `apps/web/`, `apps/site/`, `packages/` | `builder-web` |
| `content/` | `linguist` (or `corpus-collector` for new drafts) |
| Docs only | do it yourself, then `docs-proofreader` reviews |
| Tests only | `qa` |

Send the agent: the bead id, the worktree path, and the base branch. Do not paste what it can read for itself. If the bead needs two areas, split it into two beads with `pm` first.

## 4. Quality gates
In the worktree, run every gate that applies. All must pass before the PR opens.
- Rust and web: every command in the "Check and test" table of `docs/building.md`, the same commands that CI runs (including `npm run build` and the bundle budget).
- End-to-end tests: `npm run test:e2e`, when that script exists.
- Content: the content schema validator (when it exists)
- `pre-commit run --all-files` (when it exists)

## 5. Docs
Check hard rule 9 in `docs/factory.md`. If the bead changes setup, build, configuration, deployment or operations, update the matching document in the same branch. Add any new document to `docs/README.md`. Say which docs changed in the Review Packet ("What changed").

## 6. Open the PR
1. Commit with a Conventional Commit message that ends with `Refs: <id>`.
2. `git push -u origin bead/<id>-<slug>`
3. `gh pr create --draft --label "agent: working" --base <base> --title "<plain-English title> (<short id>)" --body "<draft packet>"`. The PR stays a draft until step 8. Write the title as `docs/factory.md` section 5 says: plain English, no Conventional Commit prefix. Use the `/review-packet` skill to make the body. If the PR asks the native speaker a question, add the `Native speaker` row (`/review-packet` section 2b). If the PR must not merge until the native speaker answers, also add `--label "needs native speaker"` to this command.

## 7. Review panel and fix loop
1. Run `/review-panel <pr-number>`.
2. If the verdict is CHANGES REQUESTED, send the BLOCKER and MAJOR findings to the same builder agent. Also send the MINOR findings that are cheap to fix. Re-run the gates. Push.
3. Run the panel again. In round 2, run only the `skeptic` and the reviewers who reported a BLOCKER or MAJOR in round 1. Do a maximum of 2 fix rounds. If blockers remain after round 2, add label `human` to the bead with a note. Stop.

## 8. Hand off
1. Run `/review-packet <pr-number>` again so the packet shows the final panel results.
2. Check that CI passes on the latest commit (`gh pr checks <pr-number>`). Then mark the PR ready, as `docs/factory.md` section 5 says: `gh pr ready <pr-number>`, swap the label `agent: working` for `ready for human`, and set the packet Status row to `Ready for human review`.
3. Do not merge. Do not close the bead until the acceptance criteria are met.
4. Report: PR URL, risk tier, panel verdict, and the "Human, look at these" list.
5. After the human merges: `git worktree remove ../OtherTongue-wt/<id>` and `bd close <id>`. On Windows, `node_modules` paths can be too long for `git worktree remove`. If the folder stays, delete it with PowerShell `Remove-Item -Recurse -Force`, then run `git worktree prune`.
6. Delete heavy files that the bead made outside the repo: Python venvs, model downloads, caches. Check free disk space (`Get-PSDrive C`).

## 9. Working with agents
1. A subagent runs to the end and then reports. It cannot pause to wait for the orchestrator, and it cannot start reviewer agents. Give it the full task. Run the review panel yourself.
2. A message to an agent that is running arrives at its next step, or after it finishes. After you send a late instruction, check that its next report covers it. Check the branch too (`git log origin/<branch>`).
3. Run reviewers in the background. Work on other beads while they run.
