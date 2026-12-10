# Stacked PRs

This file is part of the factory rules ([factory.md](factory.md) section 9). Read it only when your bead is stacked, or when you mark a stack.

A stack is a chain of PRs where each PR is based on the branch of the PR below it. GitHub enforces the merge order. The human decided on 2026-12-06 to use `gh stack` (extension `github/gh-stack`) for this. Setup is in [dev-setup.md](dev-setup.md).

## When to stack

1. Stack only when the later PR needs files or decisions of the earlier PR.
2. Do not stack PRs that only touch the same shared file. Merge order does not matter for them.
3. Keep each stack linear. Each layer has at most one parent and at most one child.
4. Make a separate stack for parallel work.

## How `pm` marks a stack

1. Add a non-blocking link: `bd dep add <later> <earlier> -t related`. The default type blocks the later bead in `bd ready`.
2. Write `stacked on <earlier bead>` in the notes of the later bead. Write `stack bottom` in the notes of the lowest bead. Write `stack <bottom-id>` in the notes of every layer, so each layer finds the stack worktree.
3. State the order and which beads form one stack.
4. Do not dispatch a later bead until its parent PR is `ready for human`. A parent PR in the panel fix loop does not count.
5. `/build-bead` step 1.2 lets a bead continue if its only open dependency is its `stacked on` bead. The PR of that bead must be `ready for human`.
6. If the parent PR merges before the child is dispatched, clear the `stacked on` marker of the child. The child then builds from `origin/main` as a bead that is not stacked. To clear the marker, append a note with this command. Never use `--notes`, because it replaces all notes.

   ```sh
   bd update <child-id> --append-notes "stacked on <parent-id> is cleared: PR #<n> merged <local date>. This bead is not stacked. Build it from origin/main."
   ```

   A later note `stacked on <parent-id> is cleared` cancels the earlier marker. When you find `stacked on` in notes, read the later notes before you act on it. `scripts/factory-status.mjs` does this. [`/build-bead`](../.claude/skills/build-bead/SKILL.md) sections 1 and 2 do not say this yet (bead OtherTongue-g2y6).

## Rules for agents

A bead is stacked when its notes say `stacked on <bead>` or `stack bottom`. Do not count a `stacked on` marker that a later note cleared (rule 6 of [How `pm` marks a stack](#how-pm-marks-a-stack)).

1. The bottom PR of the stack merges first.
2. Each layer is its own PR. Each layer has its own panel run and its own Review Packet.
3. The first line of the PR body of each layer above the bottom is `Stacked on #N (merge #N first)`. `N` is the PR number of the layer below. The bottom PR has no such line.
4. A stack has ONE worktree, `stack-<bottom-id>` under the factory worktree root. Resolve the root from the primary checkout, as in `/build-bead` section 2. Only one agent at a time works in the worktree. Remove it only after the top PR merges.
5. Join a stack with the command that fits the case:
   - The parent is a plain branch with an open PR, and not in a stack. Find the checkout holding the parent branch with `git worktree list`. Check its path and ownership in the parent bead.
     - If a checkout holds it, check that `git status` shows it clean and that the branch is pushed.
     - Remove only the verified factory-owned checkout. If it is host-managed or ownership is unknown, stop and report that its owner must release the branch.
     - If no checkout holds the parent branch, fetch the remote and verify that the local parent ref matches its pushed ref.
     - Then make the stack worktree.
     - Run `gh stack init <parent-branch> <own-branch>`.
     - Then run `gh stack submit --auto`. It keeps the parent PR and opens the child as a draft.
   - The parent is already in a stack: run `gh stack add <branch>` in the stack worktree. If the stack is not tracked locally, run `gh stack checkout <stack-number or parent PR number>` first.
   - `gh stack init <parent> <child>` fails with exit 5 ("already exists in a stack") when the parent is in a stack. Use `gh stack add` then.
   - `gh stack link <stack-number> <branch>` adds a branch to a stack on GitHub. It sets no local tracking.
   - The stack worktree is the only place where the parent branch is edited.
6. The human merges each PR. Agents never run `gh stack merge` or `gh pr merge`. The hook blocks both. Agents never run `gh stack alias`. The human does not use "Update branch" on stacked PRs.
7. After the human merges a PR, the orchestrator does rule 8. Then the orchestrator runs `gh stack sync` in each stack worktree where no builder works. Then do rules 9 to 12.
8. `gh stack sync`, `gh stack push` and `gh stack submit` force-push or push all layers. `gh stack rebase --upstack` rebases locally and pushes nothing. Before `gh stack sync`, `push` or `submit`, do these steps:
   - Write down the number of each PR that is ready for human review.
   - Move every open PR in the stack that the command can push to draft. Use `gh pr ready <n> --undo`. If `main` moved, this means all layers.
   - Set the label `agent: working` on each of them.
   - Check `gh pr view <n> --json isDraft` for each PR. If it is not a draft, stop.
9. After the push, wait for CI. Cancelled checks after a push are expected. Refresh each Review Packet. The packet records the reviewed head SHA. Tell the human to merge with `gh pr merge --match-head-commit <sha>`. The human can also check the SHA in the UI.
10. Return each PR that was ready before the push to `Ready for human review`. Use the PR numbers you wrote down in rule 8. Use the steps in [factory.md section 5](factory.md#5-pr-titles-and-the-review-packet): `gh pr ready`, swap the label, set the Status row. Skip this if the panel must run again (rule 11).
11. Run the panel again if the rebase needed conflict resolution. Run it again if `git rerere` replayed a resolution. In the output of `gh stack rebase --upstack`, `sync` or `submit`, look for `Resolved '<file>' using previous resolution`.
12. If sync reports a divergence or a conflict, stop and report. Run `gh stack rebase --abort` to restore all branches.
13. To fix a lower layer, do rule 8 first. Work in the stack worktree. Switch to the layer branch with `git switch <branch>`. Commit the fix. Run `gh stack rebase --upstack`. Then run `gh stack push`. Then do rules 9 to 12. A parent fix round and the build of its stacked child never overlap.
14. Run `gh stack submit --auto` to open PRs. It opens them as drafts. The titles are commit subjects. Edit each title with `gh pr edit`.
15. If the first `gh stack submit --auto` shows that stacked PRs are not enabled for this repository, stop. Record the exact message. Tell the human.

## Commands

Never run `gh stack view` without `--json`. Never run `gh stack checkout` without a stack number, PR number or branch name. Never run `gh stack modify`. Never run `gh stack submit` or `gh stack add` without `--auto` or a branch name. These forms wait for input.

| Task | Command |
|---|---|
| Show the stack | `gh stack view --json` |
| Start a stack | `gh stack init <branch>...` |
| Add a layer | `gh stack add <branch>` |
| Open PRs and push | `gh stack submit --auto` |
| Fetch, rebase and push | `gh stack sync` |
| Rebase the layers above a fix (local only) | `gh stack rebase --upstack` |
| Force-push the layers | `gh stack push` |
| Remove a stack | `gh stack unstack <stack-number>` (the human decides) |

`/build-bead` sections 2 and 6 give the build procedure.
