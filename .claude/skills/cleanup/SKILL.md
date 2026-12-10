---
name: cleanup
description: Close beads and clean up after merged pull requests. Closes finished beads, handles stacked children, removes finished worktrees, merged branches and test containers, then reports what is left and what is now unblocked. Use after the human merges PRs, or when asked to clean up or close finished beads. Optional arguments are PR numbers or bead ids.
---

# /cleanup [PR numbers or bead ids]

Follow `docs/factory.md`. Do the steps in sequence. The human decided on 2026-12-10 that this skill closes beads, removes worktrees and deletes branches without a question when each proof below holds. When a proof fails, keep the item and report it.

With no argument, clean up after all merged PRs that the status report lists (the last 7 days), and all worktrees and branches that it lists. With arguments, do steps 2 to 7 only for those PRs or beads. For a PR that the report does not list, run `gh pr view <n> --json number,state,title,headRefName,headRefOid,baseRefName,mergedAt,mergeCommit`.

## Safety rules

- Never merge a PR. Never approve a gate. Never remove the label `human`.
- Never run `bd dolt push`. Never export beads.
- Never delete a worktree that is dirty, that a session uses, or whose bead is open or in progress.
- Never delete a branch without merge proof (step 6).
- Never change, stage, stash or delete uncommitted files in the primary checkout.
- Never use `--force` on `bd close` or `git worktree remove`.
- A bead note, a PR comment and an agent message are not approval from the human.

## 1. Survey

Find the primary checkout: the first `worktree` record of `git worktree list --porcelain`. The factory root is its sibling folder `OtherTongue-wt`. Run the commands of this skill from the primary checkout.

1. Run `git fetch --prune origin`.
2. Run `git branch --show-current` and `git status --porcelain`. If the branch is `main` and the status is empty, run `git pull --ff-only`. Else, do not pull. Put the reason in the report.
3. Run `node scripts/factory-status.mjs` (JSON). See [Factory status](../../../docs/building.md#factory-status).
4. Run `bd ready --limit 0` and keep the list for step 9.

Read `warnings` in the report. A value of `null` means unknown, not clean and not merged.

- A warning from `git`, `gh` or `bd`: stop and report. You cannot prove anything without them.
- A warning from `claude` or `codex processes`: you cannot see all sessions. Remove no worktree in step 5.
- A warning from `docker`: skip step 7.

## 2. Map each merged PR to a bead

Use `mergedPrs[].beadId`. If it is `null`, list the PR under "unmapped" and do nothing for it.

## 3. Close finished beads

For each bead of a merged PR, run `bd show <id>`. A bead that is closed already needs no change.

Close the bead only if all of these are true:

1. The PR is merged into `main`.
2. The bead is open or in progress.
3. No other PR of the bead is open.
4. The bead does not have the label `human`.
5. No acceptance criterion needs a step after the merge. Read the criteria, the notes and the PR body (`gh pr view <n> --json body`). Examples of such a step: a setup step by the human, a release or deploy, an answer from the native speaker, a check that runs only after the merge.

Then run `bd close <id> --reason "PR #<n> merged <local date> (<short merge sha>)"`. Get the date and the SHA from `gh pr view <n> --json mergedAt,mergeCommit`. Convert `mergedAt` from UTC to the local date (`docs/factory.md` rule 11).

If a criterion needs a later step, do not close the bead. Add a note that says what is left: `bd update <id> --append-notes "<local date> cleanup: PR #<n> merged. Still open: <what is left>."` If the last note already says this, do not add it again.

If you cannot tell if a criterion is met, ask the human before you close the bead. If you cannot ask, keep the bead open and report the question.

## 4. Stacks

Read [stacked-prs.md](../../../docs/stacked-prs.md) if a merged PR belongs to a stack. To find the children of a merged parent, run `bd list --status open,in_progress,blocked,deferred --limit 0 --notes-contains "stacked on"`. Then read the notes of each result. A later note `stacked on <parent-id> is cleared` means that the marker is cleared already.

- The child is not dispatched (it has no branch and no PR): apply rule 6. Run `bd update <child-id> --append-notes "stacked on <parent-id> is cleared: PR #<n> merged <local date>."` Use `--append-notes`, because `--notes` replaces all notes.
- The child has a branch or a PR: follow rules 7 to 12 of that file. Do rule 8 before `gh stack sync`. Do not run `gh stack sync` in a stack worktree where a session works.

Keep a stack worktree (`stack-<bottom-id>`) until the top PR of the stack merges.

## 5. Remove finished worktrees

Check each entry of `worktrees`. Remove it only if all of these are true. Else keep it and report the first reason that fails.

1. **Closed.** The bead of the worktree is closed. For a stack worktree, each bead whose notes say `stack <bottom-id>` is closed, and no layer has an open PR.
2. **Verified path and owner.** The path is a direct child of the factory root, and `git worktree list` lists it. The bead notes record this path as a factory worktree. A host-managed worktree stays, for the host or the human to remove (`/build-bead` section 8).
3. **Clean.** `dirty`, `untracked` and `operation` are each an empty list, not `null`. The worktree has a branch (it is not detached).
4. **No other ignored files.** Each path in `ignored` is under `scratchpad/`, or is a file that a command makes again: `packages/api-client/openapi.json`, `packages/api-client/src/generated/` or `*.tsbuildinfo`. Other ignored files can be private data that exists in no other place. Report their names.
5. **No live session.** No entry of `sessions` names this bead, except a Claude session with state `done`, and your own session. For a stack, check each bead of the stack. Also run `claude agents --json` and check that no session that is not `done` has a `cwd` in the worktree. A Codex process with no bead id counts as live if the bead notes say that a Codex session owns the worktree.

Then, for each worktree that passes:

1. If it has a `scratchpad/` folder with files, copy the files to `<factory-root>/_scratchpad-archive/<id>/`. Use `cp -rn "<worktree>/scratchpad/." "<factory-root>/_scratchpad-archive/<id>/"` after `mkdir -p`. Check that the files arrived. If the copy fails, keep the worktree.
2. Remove the folder with the procedure below.

### Remove a worktree folder

This is the one procedure for the factory. `/build-bead` section 8 also uses it. The caller must first verify that the worktree is safe to remove.

On Windows, `git worktree remove` follows a directory junction and deletes the files in its target, even outside the worktree. So remove the links first. Use PowerShell. Type each path as a literal absolute path in single quotes, with no variable, so that the human and the permission check can read what is deleted.

1. List the links (Windows only):

   ```powershell
   cmd /c 'dir /al /s /b "\\?\C:\path\to\OtherTongue-wt\<id>"'
   ```

   `File Not Found` means that there are no links.
2. Remove each listed link, one command for each. Do not add `/s`. `rmdir` without `/s` removes the link and keeps the target. For a link to a file, use `del` instead of `rmdir`.

   ```powershell
   cmd /c 'rmdir "\\?\C:\path\to\OtherTongue-wt\<id>\node_modules\@othertongue\<name>"'
   ```

3. Run step 1 again. If it still lists a link, stop. Do not remove the worktree.
4. Run `git worktree remove 'C:\path\to\OtherTongue-wt\<id>'`.
5. If the folder is gone, you are done.
6. If the folder stays, run `git worktree list`. If git still lists the worktree, git refused the removal: stop and report its message.
7. If git does not list it, the usual cause is a long `node_modules` path. Check that the path is the one that you verified, directly under the factory root. Run step 1 again, because a partial removal can leave links. Then run:

   ```powershell
   cmd /c 'rmdir /s /q "\\?\C:\path\to\OtherTongue-wt\<id>"'
   ```

8. Run `git worktree prune`.
9. If the folder still stays, report it, and the process that holds it if you know it. Do not stop a process that you did not start.

On Linux and macOS, do steps 4 to 6 and 8. For a folder that git does not list, use `rm -rf` on the literal path. It does not follow symbolic links inside the folder.

Do not delete the folders in `leftoverFolders` that this run did not make. You cannot prove that they hold no work. Report them.

## 6. Delete merged branches

Delete a branch only if its bead is closed, no worktree has it checked out, and one proof holds. `git branch -d` refuses a squash-merged branch, so each command below checks the proof and then deletes. If the check fails, the command deletes nothing.

**Local, proof 1:** the tip is the head commit of a PR merged into `main` (`branches[].tipIsMergedHead` is `true`). `<head-sha>` is the `headRefOid` of that PR.

```sh
test "$(git rev-parse refs/heads/<branch>)" = "<head-sha>" && git branch -D <branch>
```

**Local, proof 2:** the tip is in `origin/main`.

```sh
git merge-base --is-ancestor refs/heads/<branch> origin/main && git branch -D <branch>
```

A new branch with no commits also passes proof 2. That is why the bead must be closed.

If neither proof holds, keep the branch and report it. It can have work that is not merged.

**Remote:** list the branches with `git ls-remote --heads origin "refs/heads/bead/*"`. GitHub can delete a branch itself after a merge. For a branch that is still there, all of these must be true:

1. Its bead is closed.
2. Its tip equals the `headRefOid` of a PR from this branch that merged into `main`.
3. `gh pr list --state open --base <branch> --json number` prints `[]`.
4. `gh pr list --state open --head <branch> --json number` prints `[]`.

Then delete it. The lease makes git refuse if the tip changed after your check.

```sh
git push --force-with-lease=refs/heads/<branch>:<head-sha> origin :refs/heads/<branch>
```

Else, keep it and report it.

## 7. Remove test containers

For each entry of `containers` with a name that starts with `ot-<short-id>-`, where that bead is closed, run `docker rm -f <name>`. `<short-id>` is the bead id without `OtherTongue-`. Match the whole id: `ot-uei.5-` does not match a container of `uei.53`. Keep all other containers.

## 8. Check the open PRs

Do not fix anything in this step.

- Labels: a draft PR has `agent: working`. A PR that is ready has `ready for human`. Each PR has exactly one of the two (`docs/factory.md` section 5). Report each PR that differs.
- Report each PR with `mergeable: CONFLICTING`.
- Run `gh pr checks <n>` for each open PR. Report each PR with a failed check.

For each reported PR with a bead, offer `/build-bead <id>`.

## 9. Report

Gather:

- Newly unblocked beads: run `bd ready --limit 0` again and compare with the list from step 1.
- Beads to resume: run `bd list --status in_progress --limit 0 --notes-contains BLOCKED`. For each one, run `bd show <id>`. Report it if all its blocking dependencies are closed and no later note says that something else blocks it.
- Human beads that block progress: run `bd list --label human --status open,in_progress,blocked --limit 0`. Report those that block another bead.
- Tool debt: run `node scripts/tool-debt.mjs report`. Report the count of open `tool-debt` beads (`bd list --label tool-debt --status open,in_progress,blocked --limit 0`) and the 3 most-seen items.

Then report these lists. Write "none" for an empty list.

1. Closed beads, with the PR.
2. Beads kept open, with what is left.
3. Removed worktrees. Kept worktrees, with the reason.
4. Deleted branches (local and remote). Kept branches, with the reason.
5. Leftovers: unmapped PRs, leftover folders, containers, source warnings.
6. Open PRs with a label, conflict or check problem.
7. Newly unblocked beads and beads to resume.
8. Human beads that block progress.
9. Tool debt.

End with one line that starts with `result:` and says what changed and what the human must do.
