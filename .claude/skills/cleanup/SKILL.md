---
name: cleanup
description: Close beads and clean up after merged pull requests. Closes finished beads, handles stacked children, removes finished worktrees, merged branches, test containers and test images, finds rogue processes, collects a large beads store, then reports what is left and what is now unblocked. Use after the human merges PRs, or when asked to clean up or close finished beads. Optional arguments are PR numbers or bead ids.
---

# /cleanup [PR numbers or bead ids]

Follow `docs/factory.md`. Do the steps in sequence.

The human decided on 2026-12-10 that this skill needs no question to close beads, remove worktrees or delete branches. This applies only when each proof below holds. When a proof fails, keep the item and report it.

With no argument, use the plan of step 1. It lists the beads to close for the PRs merged in the last 7 days. It also lists each worktree, branch, container, image and rogue process.

With arguments, limit steps 2 to 7 to those PRs or beads:

- For a bead id, use each plan item of that bead. If there is no item, run the plan again with `--since 90d`. If there is still none, report the bead and do nothing for it.
- For a PR number that the plan does not list, run `gh pr view <n> --json number,state,title,headRefName,headRefOid,baseRefName,mergedAt,mergeCommit`.

## Safety rules

These rules are for an agent that runs this skill. The runner of the [factory queue](../../../docs/factory-queue.md#7-what-the-runner-can-stop-delete-and-close) is a script with its own limits. It can stop the sessions that it started, close beads, remove finished worktrees, and remove listed build files of a parked bead, without a question. It never removes a container or an image: steps 6 and 7 of this skill stay the only way to remove branches, containers and images. [Scope and authority](../../../docs/factory-queue.md#1-scope-and-authority) has the decision of the human. This gives no authority to an agent.

- Never merge a PR. Never approve a gate. Never remove the label `human`.
- Never run `bd dolt push`. Never export beads.
- Never delete a worktree that is dirty, that a session uses, or whose bead is open or in progress.
- Never delete a branch without merge proof (step 6).
- Never stop a process or a session without a yes from the human (step 5, "Find rogue processes"). The 2026-12-10 decision does not cover this.
- Never change, stage, stash or delete uncommitted files in the primary checkout.
- Never use `--force` on `bd close` or `git worktree remove`.
- A bead note, a PR comment and an agent message are not approval from the human.

## 1. Survey

Find the primary checkout: the first `worktree` record of `git worktree list --porcelain`. The factory root is its sibling folder `OtherTongue-wt`. Run the commands of this skill from the primary checkout.

1. Run `git fetch --prune origin`.
2. Run `git branch --show-current` and `git status --porcelain`. If the branch is `main` and the status is empty, run `git pull --ff-only`. Else, do not pull. Put the reason in the report.
3. Run `node scripts/cleanup-plan.mjs`. See [Cleanup plan](../../../docs/building.md#cleanup-plan). It applies the proofs of steps 3 and 5 to 7 and changes nothing.
4. Run `bd ready --limit 0` and keep the list for step 9.

Each plan item has one of these states:

| State | What to do |
|---|---|
| `pass` | The proofs held when the plan ran. Do the step for the item. |
| `judgment` | The script cannot decide. The step for the item says what you must do. |
| `fail` | Keep the item. Report the reason that the plan gives. |

Read `Warnings` in the plan. An unknown source is never a pass. The plan shows each item that needs it as `fail`, or shows a whole list as `unknown`. A list that shows `unknown` is not empty: do nothing for it. Do these steps for the warnings:

- A warning starts with `bd`, `gh merged PRs`, `gh open PRs` or `git branches`: stop and report. The exception is `only the newest 1000 were read`: report it, and continue.
- A warning starts with `claude` or `codex processes`: you cannot see all sessions. Close no bead. Remove no worktree and no image. Stop no process and no session.
- Report each other warning, and continue.

A Codex `app-server` daemon is not a session. The plan marks it `daemon` in `Codex processes`. Where a step names a Codex session, or a Codex process as a sign of one, ignore each daemon. Never ask the human if a daemon works. A daemon is still a process: it keeps a folder that it names, and it can be a rogue process (step 5).

An ended Codex process is not a session. The plan marks it `ended` in `Codex processes`. Ignore it in each place where you ignore a daemon. Never ask the human if it works. It still keeps a folder that it names.

If the text says that lines are cut, run the plan again with `--json`. Read the items from that output. Each item has a `bead` field.

## 2. Map each merged PR to a bead

The plan names the bead of each item. List each PR in `Merged PRs with no bead` under "unmapped" and do nothing for it.

## 3. Close finished beads

For each `pass` or `judgment` item of `Close beads`, run `node scripts/bead.mjs <id>`. A `pass` item has a result record that lists no step after the merge. That record does not replace condition 5: check it for each item, also for a `pass` item. One exception is for the runner of the factory queue only. The runner is a script and cannot read the criteria, so a record with `result_after_merge` = `none` is its check for condition 5 ([After a merge](../../../docs/factory-queue.md#after-a-merge)).

Close the bead only if all of these are true:

1. The PR is merged into `main`.
2. The bead is open or in progress.
3. No other PR of the bead is open.
4. The bead does not have the label `human`.
5. No acceptance criterion needs a step after the merge. Read the criteria, the notes and the PR body (`gh pr view <n> --json body`). Examples of such a step:
   - a setup step by the human
   - a release or deploy
   - an answer from the native speaker
   - a check that runs only after the merge

Then run `bd close <id> --reason "PR #<n> merged <local date> (<short merge sha>)"`. Get the date and the SHA from `gh pr view <n> --json mergedAt,mergeCommit`. Convert `mergedAt` from UTC to the local date (`docs/factory.md` rule 11).

If a criterion needs a later step, do not close the bead. Add a note that says what is left: `bd update <id> --append-notes "<local date> cleanup: PR #<n> merged. Still open: <what is left>."` If the last note already says this, do not add it again.

If you cannot tell if a criterion is met, ask the human before you close the bead. If you cannot ask, keep the bead open and report the question.

## 4. Stacks

Read [stacked-prs.md](../../../docs/stacked-prs.md) if a merged PR belongs to a stack. To find the children of a merged parent, run `bd list --status open,in_progress,blocked,deferred --limit 0 --notes-contains "stacked on"`. Then read the notes of each result. A later note `stacked on <parent-id> is cleared` cancels the marker. Do nothing more for that child.

- The child is not dispatched (it has no branch and no PR): apply rule 6 of "How `pm` marks a stack" in `docs/stacked-prs.md`. Run `bd update <child-id> --append-notes "stacked on <parent-id> is cleared: PR #<n> merged <local date>. This bead is not stacked. Build it from origin/main."` Never use `--notes`, because it replaces all notes.
- The child has a branch or a PR: follow rules 7 to 12 of "Rules for agents" in that file. Do rule 8 before `gh stack sync`. Do not run `gh stack sync` in a stack worktree where a session works.

Keep a stack worktree (`stack-<bottom-id>`) until the top PR of the stack merges.

## 5. Remove finished worktrees

First do "Find rogue processes". A rogue process can hold a folder that you want to remove. The plan keeps such a folder, so run the plan again after you stop a process.

### Find rogue processes

A test run or a server can continue after its session ends. It then uses CPU and holds files. `Stop processes` in the plan lists each rogue process and its children. It searches all processes, because the worktree of a rogue process can be gone already. If it has no `pass` or `judgment` item, continue with "Check each worktree". For a `judgment` item, a Codex process with no bead id runs that is not a daemon and has not ended. Ask the human in step 3 if that session uses the process. Steps 1 and 2 are the commands that you use to check the processes again in steps 4 and 5.

1. List the processes that name a folder under the factory root. On Windows, run this command, and the child command of step 2, in PowerShell. Do not use Git Bash: it expands `$_` and `$PID`.

   ```powershell
   Get-CimInstance Win32_Process | Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine -match 'OtherTongue-wt[\\/]' } | Select-Object ProcessId, ParentProcessId, Name, CreationDate, @{n='CpuSeconds';e={[int](($_.KernelModeTime + $_.UserModeTime) / 1e7)}}, CommandLine | Format-List
   ```

   On Linux and macOS, run `ps -eo pid,ppid,lstart,time,args` and keep the lines that contain `OtherTongue-wt/`.

   The list misses a process whose command line names no folder under the factory root. Examples are a process that uses only relative paths, and a process that only has its working directory there.

   The command excludes only its own PowerShell process. The list can contain a parent of that process, for example your session. To find your parents, start at `$PID` (Linux and macOS: `$$`) and follow `ParentProcessId` (`ppid`) upward.

   Windows can keep an ended process in this list until a restart. `Get-Process -Id <pid>` then gives `HasExited: True`, and a stop changes nothing. The plan lists such a process under `Ended processes`. It is not rogue: never ask about it. Report it. A worktree that it names stays.
2. A process is rogue only if all of these are true:
   - The folder name after `OtherTongue-wt` identifies its bead, and that bead is closed. For a folder `stack-<bottom-id>`, each bead of the stack is closed and no layer has an open PR (see condition 1 of "Check each worktree"). If the command line names more than one folder, each folder must meet these conditions.
   - No live session uses the folder or belongs to the bead (check 5 of "Check each worktree"). Step 3 tells how to match a session to a bead.
   - It is not your own process or one of your parents.
   - It has not ended. If you cannot read its state, it runs.

   A child of a rogue process can have a command line that names no folder. Such a child has the bead of its parent. Apply these conditions to it. Step 1 does not list it. To find it, run this for each rogue PID, and again for each child that you find. Also run it for each ended process that meets the first three conditions, because its live children are still rogue:

   ```powershell
   Get-CimInstance Win32_Process -Filter 'ParentProcessId=<pid>' | Select-Object ProcessId, ParentProcessId, Name, CreationDate, @{n='CpuSeconds';e={[int](($_.KernelModeTime + $_.UserModeTime) / 1e7)}}, CommandLine | Format-List
   ```

   On Linux and macOS, use the `ppid` column of the full `ps` output. A process that started before its listed parent is not a child, because the PID was used again.
3. Ask the human once, with all rogue processes in one question. For each one, give the PID, the bead, the program, the path, the start time and the CPU seconds from the plan. Do not show a full command line: it can hold a secret. Also name each session under `done sessions` in the plan. A session belongs to a bead if one of these is true:
   - Its `name` contains the bead id, with or without `OtherTongue-`.
   - The bead notes contain its `id` or `sessionId`.
   - Its `cwd` is in the folder of the bead.

   A session that a bead started often has its `cwd` in the primary checkout. So do not use `cwd` alone. If you cannot ask, stop nothing and report the processes.
4. After a yes, run `claude stop <id>` for each named session. A stopped session can leave its processes. So run step 1 and the child command of step 2 again. A PID can be used again. Stop a process only if you named it to the human, and its PID and start time are the same as before. The start time is `CreationDate` (Linux and macOS: `lstart`). Use `Stop-Process -Id <pid>` (Linux and macOS: `kill <pid>`).
5. Run step 1 and the child command of step 2 again. For each process that stays, run `(Get-Process -Id <pid>).HasExited` on Windows. `True` means that the process has ended, and that a restart clears its entry. Report each process that stays, one time, with this state. Do not ask about it again.

A process of an open bead, or of an unknown folder, is report-only: never offer to stop it. This is on purpose, also when no session is live, because the work can continue later. A folder is unknown if its name identifies no bead. A process with a path that the plan cannot read is also report-only, and the plan keeps every worktree while it runs. So is a process of a stack folder whose checked-out branch is unknown. Report these processes in each run, with or without arguments.

With arguments, ask to stop only the rogue processes of the beads of the arguments. Report each other rogue process.

### Check each worktree

`node scripts/cleanup-apply.mjs` removes the worktrees ([Cleanup apply](../../../docs/building.md#cleanup-apply)). Run it after step 3, from the primary checkout. It removes only the worktrees of closed beads.

- With arguments, add `--bead <id>` for each bead of the arguments. Report each id that it lists as having no worktree, or as not known.
- It removes a worktree only if its item is `pass` in a new plan. It archives `scratchpad/` first.
- For a folder that is missing, it removes the entry of that worktree only.
- It can take some minutes, because it makes one plan and then one more for each removal. A main session runs it in the background, so that no time limit stops a removal.

The script prints three lists:

- `removed`: report each one, with its archive.
- `kept`: report each one with its reason. You can remove one by hand only in the 2 cases under "Ask the human about Codex". If the reason says that links are removed already, also report that the packages must be installed again.
- `failed`: report the reason. If the folder is partly removed, complete it with steps 5 to 9 of "Remove a worktree folder".

The plan does these checks, and the script checks them again. Both keep a folder that a process names.

1. **Closed.** The bead of the worktree is closed. For a stack worktree, these beads are closed: each bead whose notes say `stack <bottom-id>`, and the bead of the checked-out branch. No layer has an open PR. A child that was cleared from the stack is not a layer.
2. **Verified path and owner.** The path is a direct child of the factory root, and `git worktree list` lists it. The bead notes record this path as a factory worktree. A host-managed worktree stays, for the host or the human to remove (`/build-bead` section 8).
3. **Clean.** The git state is known. The worktree has no changed file, no untracked file and no git operation in progress. It has a branch (it is not detached).
4. **No other ignored files.** Each ignored file is under `scratchpad/`, or is a file that a command makes again: `packages/api-client/openapi.json`, `packages/api-client/src/generated/` or `*.tsbuildinfo`. Other ignored files can be private data that exists in no other place. Report their names.
5. **No live session.** Ignore your own session and each Claude session with state `done`. For the removal of a worktree, a `done` session that still has a `pid` is live too. All of these must be true:
   - No other Claude session or Codex process names this bead. For a stack, check each bead of the stack.
   - `claude agents --json` shows no other session with a `cwd` in the worktree.
   - If the bead notes give the worktree to a Codex session, no non-daemon Codex process without a bead id runs. An ended process does not run.

6. **Pushed.** The tip of the branch is the head of a PR merged into `main`, or is in `origin/main`.

The script also keeps a worktree in these cases:

- It is locked.
- It holds another worktree.
- Its `scratchpad/` holds a link.
- Its index has a flag that hides a change.

**Ask the human about Codex.** A Codex process with no bead id can work in any worktree. The script cannot ask the human. So it keeps a worktree in these 2 cases:

- Such a process runs. An `app-server` daemon or an ended process does not count.
- A bead note names a Codex session.

The script gives one of these 2 reasons only if the worktree passed all other checks.

After the script, list the worktrees that it kept for one of these 2 reasons. Ask the human once whether a Codex session is open in one of them. Keep each worktree that has an open session. If you cannot ask, keep all of them and report them.

In the same question, also ask whether a Codex session works now. Do this only if all of these are true:

- The store is larger than the size limit of step 7b (item 1).
- The plan has no `claude`, `codex processes` or `processes` warning.
- `Codex processes` lists a process with no bead id that is not marked `daemon` or `ended`.

Remove a worktree by hand only if it is in that list. The human must also say that no session is open in it. First run the plan again. The item must be `pass` or `judgment`. Then do these steps:

1. If it has a `scratchpad/` folder with files, archive them. Use a new folder for each run, so that no old file hides a new one. `<date-time>` is the UTC time from `date -u +%Y-%m-%d-%H%M%S`, for example `2026-12-10-223000`. `mkdir` without `-p` fails if the folder exists. Run the commands of steps 1 and 2 in Git Bash, not in PowerShell.

   ```sh
   mkdir -p "<factory-root>/_scratchpad-archive/<id>" &&
     mkdir "<factory-root>/_scratchpad-archive/<id>/<date-time>" &&
     cp -r "<worktree>/scratchpad/." "<factory-root>/_scratchpad-archive/<id>/<date-time>/"
   ```

2. Count the files in both folders. If the copy failed or the counts differ, keep the worktree.

   ```sh
   find "<worktree>/scratchpad" -type f | wc -l
   find "<factory-root>/_scratchpad-archive/<id>/<date-time>" -type f | wc -l
   ```

3. Remove the folder with the procedure below.

### Remove a worktree folder

This is the one procedure for the factory. `/build-bead` section 8 also uses it. The caller must first verify that the worktree is safe to remove.

On Windows, `git worktree remove` follows a directory junction and deletes the files in its target, even outside the worktree. So remove the links first. Use PowerShell. Type each path as a literal absolute path in single quotes. Do not use a variable. The human and the permission check must be able to read what you delete. The queue runner instead logs each full path before it deletes.

1. List the links (Windows only):

   ```powershell
   cmd /c 'dir /al /s /b "\\?\C:\path\to\OtherTongue-wt\<id>"'
   ```

   `File Not Found` means that there are no links.
2. (Windows only) Remove only the top-most links. A listed path that is under another listed path is not top-most. Never remove such a link. You reach it through another link, and the target of that link can be outside the worktree.

   Use one command for each link. Do not add `/s`. `rmdir` without `/s` removes the link and keeps the target. For a link to a file, use `del` instead of `rmdir`.

   ```powershell
   cmd /c 'rmdir "\\?\C:\path\to\OtherTongue-wt\<id>\node_modules\@othertongue\<name>"'
   ```

3. (Windows only) Run step 1 again. If it lists links, do step 2 again. Repeat until step 1 prints `File Not Found`. If a link that you removed is still listed, stop. Do not remove the worktree.
4. Run `git worktree remove 'C:\path\to\OtherTongue-wt\<id>'`.
5. If the folder is gone, you are done.
6. If the folder stays, run `git worktree list`. If git still lists the worktree, git refused the removal: stop and report its message.
7. (Windows only) If git does not list it, the usual cause is a long `node_modules` path. Check that the path is the one that you verified, directly under the factory root. Do steps 1 to 3 again, because a partial removal can leave links. Then run:

   ```powershell
   cmd /c 'rmdir /s /q "\\?\C:\path\to\OtherTongue-wt\<id>"'
   ```

8. Run `git worktree prune --verbose`. Report each line that it prints.
9. If the folder still stays, report it, and the process that holds it if you know it. Do not stop a process that you did not start, except through "Find rogue processes" in step 5.

On Linux and macOS, do steps 4 to 6 and 8. For a folder that git does not list, use `rm -rf` on the literal path. It does not follow symbolic links inside the folder.

Do not delete the folders in `Folders that git does not track` of the plan that this run did not make. You cannot prove that they hold no work. Report them.

## 6. Delete merged branches

Run the command for each `pass` item of `Delete local branches` and `Delete remote branches`. An item with `after: remove worktree` waits until that worktree is gone. If the worktree stays, keep the branch.

The plan passes a branch only if its bead is closed, no worktree has it checked out, and one proof holds. `git branch -d` refuses a squash-merged branch, so each command below checks the proof and then deletes. If the check fails, the command deletes nothing. On Windows, run these commands in Git Bash.

**Local, proof 1:** the tip is the head commit of a PR merged into `main` (the plan says `head of merged PR`). `<head-sha>` is the tip that the plan prints.

```sh
test "$(git rev-parse refs/heads/<branch>)" = "<head-sha>" && git branch -D <branch>
```

**Local, proof 2:** the tip is in `origin/main`.

```sh
git merge-base --is-ancestor refs/heads/<branch> origin/main && git branch -D <branch>
```

A new branch with no commits also passes proof 2. That is why the bead must be closed.

If neither proof holds, keep the branch and report it. It can have work that is not merged.

**Remote:** GitHub can delete a branch itself after a merge. For a branch that is still there, the plan checks that all of these are true:

1. Its bead is closed.
2. Its tip equals the `headRefOid` of a PR from this branch that merged into `main`.
3. `gh pr list --state open --base <branch> --json number` prints `[]`.
4. `gh pr list --state open --head <branch> --json number` prints `[]`.

Then delete it. `<head-sha>` is the tip that the plan prints. The lease makes git refuse if the tip changed after your check.

```sh
git push --force-with-lease=refs/heads/<branch>:<head-sha> origin :refs/heads/<branch>
```

Else, keep it and report it.

## 7. Remove test containers and images

This skill needs no question to remove test containers and test images (the human decided this on 2026-12-25). This applies only when each condition below holds.

### Containers

Run `docker rm -f <name>` for each `pass` item of `Remove containers`. Keep each other container and report its name. The plan uses this rule to match a name to a bead. `<short-id>` is a bead id without `OtherTongue-`. `<dashed-id>` is the `<short-id>` with each `.` changed to `-`. A container name identifies a bead if one of these is true:

- It starts with `ot-<short-id>-`.
- It is `ot-pg-<dashed-id>` or `ot-mail-<dashed-id>`. If the `<dashed-id>` ends in a digit, one letter can follow it. For example, `ot-pg-6l7-271-2f` identifies the bead `6l7.271.2`.

Match the whole id: `ot-uei.5-` does not match a container of `uei.53`, and `ot-pg-cdta-7` does not match `ot-pg-cdta-73-5`.

A container passes only if its name identifies one bead and that bead is closed.

### Images

The Compose gate makes the image `ot-compose-caddy-test:<tag>`. `<tag>` is the name of the worktree folder ([Local gates](../../../docs/building.md#local-gates-for-the-changed-files)): the short id, or `stack-<bottom-id>`. The image stays after you remove the worktree.

The `Remove images` items of the plan are these images. An image passes only if all of these are true. For a stack, the beads are those of condition 1 of "Check each worktree".

1. Its tag identifies a bead, and that bead is closed. For `stack-<bottom-id>`, each bead of the stack is closed and no layer has an open PR.
2. No worktree folder has the name of the tag. The exception is a worktree that the plan removes. The item then says `after: remove worktree`.
3. No live session uses it. Ignore your own session and each Claude session with state `done`. No other Claude session or Codex process names the bead (for a stack, each bead of the stack). `claude agents --json` shows no other session with a `cwd` in the path `<factory-root>/<tag>`. A Codex process with no bead id does not block the removal.

For each `pass` item, run `docker image rm ot-compose-caddy-test:<tag>`. Do not add `-f`. An item with `after: remove worktree` waits until that worktree is gone. If Docker refuses, keep the image and report its message.

Do not remove an image with another name. Do not run `docker image prune` or `docker system prune`. Report each `ot-compose-caddy-test` image that you keep.

## 7b. Collect the beads store

Do this step in each run, with or without arguments. It keeps `bd` commands fast ([Beads store size](../../../docs/dev-setup.md#beads-store-size)).

1. In the primary checkout, run `du -sm .beads/embeddeddolt`. If the size is 250 MB or less, do nothing more in this step.
2. Make sure that no other session works:
   - Run `claude agents --json`. No session other than yours can have the state `working` or the status `busy`. An interactive session has a `status` and no `state`. A `blocked` or `done` session does not count.
   - In `Codex processes` of the plan, ignore each daemon and each ended process. A process with a bead id means that a session works.
   - For a process with no bead id, ask the human if a Codex session works now. If you asked this in step 5, use that answer. If the list has only daemons and ended processes, do not ask.

   Skip this step and report the reason if one of these is true:

   - A session works.
   - The plan has a `claude`, `codex processes` or `processes` warning. Without the process list, the plan cannot mark a daemon.
   - You must ask the human about Codex, and you cannot ask.
3. Run `bd gc --skip-decay --force`. Never run `bd gc` without `--skip-decay`, because it then deletes old closed beads. Never add `bd flatten`, because it removes the history.
4. Run `du -sm .beads/embeddeddolt` again. Report both sizes.

## 8. Check the open PRs

Do not fix anything in this step.

- Run `node scripts/check-pr-labels.mjs`. Report every open escalated PR and every conflict it prints. A conflict with `ready for human` makes the command fail.
- Check each agent PR against the state table in `docs/factory.md` section 5. A draft has `agent: working` or `escalated: not for merge`. A ready PR has `ready for human`. Report each PR that differs. Build-bead removes the escalation label only when a later panel passes or the human accepts the findings in a logged override, and all ready conditions hold.
- Report each PR with `mergeable: CONFLICTING`.
- Run `gh pr checks <n>` for each open PR. Report each PR with a failed check.

For each reported PR with a bead, offer `/build-bead <id>`. For an escalated PR, report the open findings and the decision the human needs to make.

## 9. Report

Gather:

- Newly unblocked beads: run `bd ready --limit 0` again and compare with the list from step 1.
- Beads to resume: run `bd list --status in_progress --limit 0 --notes-contains BLOCKED`. For each one, run `node scripts/bead.mjs <id>`. Report it if all its blocking dependencies are closed and no later note says that something else blocks it.
- Human beads that block progress: run `bd list --label human --status open,in_progress,blocked --limit 0`. Report those that block another bead.
- Tool debt: run `node scripts/tool-debt.mjs report`. Report the count of open `tool-debt` beads (`bd list --label tool-debt --status open,in_progress,blocked --limit 0`) and the 3 most-seen items. Then do these steps for each item in the line "Items with a wrong count, label or priority":
  1. Read the bead with `node scripts/bead.mjs <id>`.
  2. If the bead is a product bug or a feature, skip the item.
  3. If the `tool-debt` label is missing, run `bd label add <id> tool-debt`.
  4. If the count is wrong or missing, run `bd update <id> --set-metadata seen=<count>`. `<count>` is 1 plus the number of `seen again` notes.
  5. Do not run `bd update --priority`, also when the priority looks wrong. Do not change a priority, whoever set it. Only a new sighting changes a priority. If this step finds a new occurrence that no bead records (a CI run id that the bead does not have), record it with `node scripts/tool-debt.mjs file ... --seen-again <id>`. That command raises the count and the priority. In all other cases, report the priority mismatch for the human or for the next agent that sees the problem.

Then report these lists. Write "none" for an empty list.

1. Closed beads, with the PR.
2. Beads kept open, with what is left.
3. Removed and pruned worktrees. Kept worktrees, with the reason.
4. Deleted branches (local and remote). Kept branches, with the reason.
5. Leftovers: unmapped PRs, leftover folders, containers, images removed and kept, source warnings. Processes stopped, and processes that still run, with the reason.
6. Open PRs with a label, conflict or check problem.
7. Newly unblocked beads and beads to resume.
8. Human beads that block progress.
9. Tool debt.

End with one line that starts with `result:` and says what changed and what the human must do.
