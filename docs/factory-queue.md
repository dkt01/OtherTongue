# Factory queue

One request puts many beads in a queue. A Node script, the **runner**, starts a bead session for each entry, up to a maximum. It cleans up, parks sessions that have a question, and starts work that a merge unblocks.

**Status: specified, not built.** Epic OtherTongue-cce6 builds it. Names of commands and fields here are the contract for its child beads.

## 1. Scope and authority

The human selected these answers on 2026-12-29 and 2026-12-30:

| Question | Selected answer |
|---|---|
| Scope of v1 | "Claude sessions only, no stacked beads, you see pending questions with a command. Codex sessions you start by hand still count toward the maximum." |
| What the script does without a question | "Stop only sessions the queue started, remove finished worktrees that pass every safety proof, and remove build files of parked beads. Every path is logged. Other processes are only reported." |
| How it runs | "/dispatch starts it": "A dispatch session launches it. It may hit permission checks, and the monitor could end with that session." |

The runner never does these things:

- It never merges a PR, approves a gate, removes the label `human`, runs `bd dolt push` or exports beads.
- It never answers a question, and never decides that a criterion is met.
- It never stops a process that is not a queue session.
- It never removes a container or an image. `/cleanup` does that when the bead is closed.

The permission checks and hooks of Claude Code do not see the commands of the runner. So the runner has its own allowlist of commands and arguments. It refuses every other command (section 7).

## 2. When a model runs

| Work | Model |
|---|---|
| `/dispatch` fills the queue: it turns criteria into bead ids, and names the areas that each bead changes | yes |
| A bead session | yes |
| A pass of the runner, and each `queue.mjs` command | **never** |

## 3. Files

The folder is `<factory-root>/_queue/`. The factory root is the folder `OtherTongue-wt` next to the primary checkout. It is outside the repository, and the rule is the same on Windows, Linux and macOS. `/cleanup` reports the folder as a leftover and never deletes it.

| File | Content |
|---|---|
| `queue.json` | The settings and the entries. Array order is queue order. |
| `queue.lock` | Held for the time of one write |
| `runner.lock` | Process id and process start time of the runner |
| `queue.log` | One JSON line for each action: UTC time, bead, action, full path or session id, the signal or proof, result |
| `questions/<short-id>.txt` | The end of a session log, only for a question with no record. It can hold private text. Do not copy it to a bead or a PR. |

**Write.** Take `queue.lock` (create the file, fail if it exists). Read `queue.json` again. Apply the change. Write a temporary file in the same folder, flush it, and rename it over `queue.json`. On Windows, try the rename again for a short time if another program holds the file. Release the lock.

**Locks.** Each lock file holds a process id and the start time of that process. Another process takes over a lock only if no process has that id and that start time. If the process list is unknown, it does not take over. A runner holds `queue.lock` while it takes `runner.lock`.

**Damaged file.** If `queue.json` is not valid, each command and the runner stop with an error. They do not write it.

### Settings

`queue.mjs set <name> <value>` changes a setting. The numbers are start values, not decisions of the human.

| Setting | Start value | Meaning |
|---|---|---|
| `max` | 6 | Most live bead sessions, as in `/dispatch`. A number in the request of the human wins. |
| `limit5h` | 80 | Start nothing at or above this percentage of the 5-hour window |
| `limitWeek` | 90 | The same for the weekly window |
| `paused` | `false` | `true`: start nothing. All other work of the runner continues. |

### Entry fields

| Field | Content |
|---|---|
| `bead` | Full bead id |
| `areas` | Paths or folder prefixes that the bead changes. A bead that writes a new ADR has the area `new-adr`. |
| `state`, `reason` | Section 5. `reason` says why the entry waits or failed. |
| `session` | `id`, `sessionId`, `name` of the last session that the queue started |
| `tries` | Sessions that ended with no result record, and lost sessions |
| `resume` | `true` after the first session. The runner then expects the claim, the branch and the PR of the bead. |
| `pr` | PR number |
| `answer` | Exact words and local date of an answer that no session has yet |

The times of section 6 are only in the memory of the runner. After a restart they begin at 0, so the runner acts later, not earlier.

## 4. Commands

`node scripts/queue.mjs <command>`:

| Command | Effect |
|---|---|
| `add <ids or filters> --areas <id>=<paths> [--count N] [--dry-run]` | Adds entries |
| `list` | Bead, state, position, session, PR, reason. Also shows the process id of the runner, or the start command if none works. |
| `remove <id>`, `move <id> <position>` | `remove` does not stop a session. The runner then has no authority over that session. To end a bead, use `remove` before you stop its session. Else the runner starts a new try. |
| `pause`, `resume`, `set` | Section 3 |
| `questions` | Open questions, oldest first: bead, question, options, recommendation, PR, and what the answer unblocks |
| `answer <id> --file <path>` | Section 8 |
| `retry <id>` | `failed` to `queued`, with `tries` 0, at the front |
| `start`, `stop` | Section 9 |
| `run` | The runner in the foreground of a terminal |

**Selection.** Ids keep the order in which you give them. Filters (count, priority, label, parent epic, type) sort by priority, then by age. New entries go to the end.

`add` refuses these beads and gives the reason:

- a bead that is closed, an epic or a milestone
- a bead with the label `human` or with no acceptance criteria
- a bead that is in the queue already
- a stacked bead (its notes say `stacked on`, not cleared, or `stack bottom`)

`add` accepts a bead with an open blocker. It warns if the blocker is not in the queue and has no open PR. An entry with no `areas` stays in the queue and never starts. To give it areas, remove it and add it again.

## 5. States

| State | Meaning | Next state |
|---|---|---|
| `blocked` | A blocking bead is open. | `queued` when the last blocker closes |
| `queued` | It can start. `reason` says what it waits for. | `starting` |
| `starting` | The start is saved, but the session is not confirmed. | `running`; `queued` (new try) or `failed` if the session is lost |
| `running` | The session works. | `review`, `waiting`, `queued` (new try or usage limit), `failed` |
| `waiting` | The session has a question and is open. | `parked`; `running` if the human answers in the session |
| `parked` | The question is saved and the session has no process. | `queued` at the front, after an answer |
| `review` | The PR is ready for the human. | `done`; `failed` if the human closes the PR or requests changes |
| `failed` | It needs the human. All work stays. | `queued` with `retry` |
| `done` | The bead is closed. | none. The entry leaves the file at the next `add`. |

An entry in any state goes to `done` when its bead is closed. Every other change is an error.

For requested changes, the human starts `/build-bead <id>` with the request, because a PR comment is not a request of the human. The runner has no authority over that session.

### Live sessions

A session is **live** if it has a `pid`. The state does not matter: a `done` session can still work. This is stricter than `/dispatch`, which ignores `done`. A Codex process is live while it runs. Codex `app-server` daemons are not sessions.

A live session belongs to a bead if its name contains the short id as a whole id, its `cwd` is in the worktree of the bead, or its id is in the entry or in the last `dispatched` note of the bead.

### Start checks

The runner takes the first `queued` entry that passes all checks. An entry that fails keeps its place and gets a `reason`. Then the runner tries the next one. It checks again immediately before each start:

1. Live sessions with a bead, plus `starting` entries, are fewer than `max`. Sessions from outside the queue count.
2. The usage permits a start (section 6, "Usage").
3. The bead has **no live session**. This has no exception, also not for `resume`, `retry` or an `answer`.
4. The bead has no open blocker and is not stacked (as for `add`). It is not `in_progress`, and has no open PR and no `dispatched` note. For an entry with `resume`, the claim, the PR and the note do not count, because they are its own.
5. The bead does not have the label `human`. Exception: the entry has an `answer`. The new session logs it and removes the label (`/build-bead` section 1b).
6. No area is equal to, or inside, an area of a `starting`, `running` or `waiting` entry, or a file of another open PR. The reverse also fails: such an area or file is inside an area of this entry. An open PR that adds an ADR has the area `new-adr`.

The runner cannot see the areas of a session from outside the queue that has no PR. `list` names such sessions.

### Start of a session

1. Save `starting`, with a session name that no other session has: `<short-id> <words> q<number>`.
2. Run the launch command of `/dispatch` step 7 from the primary checkout. The flags come from one shared source. Pass the prompt as one argument, with no shell.
3. The command prints the short id of the session (documented in `claude --help`). Save it. If the runner cannot read it, find the session by its exact name.
4. Confirm that the id and the name are in `claude agents --json --all`. Save the other ids and `running`. Then add the `dispatched` note.

The prompt has `/build-bead <id>`, the safety line, the line "The factory queue started this session. Do not open a question dialog.", the areas of the running entries, and the `answer` if there is one.

If the runner stops between steps 1 and 4, the next runner continues at step 4 with the id, or with the name if no id is saved.

**Lost session.** A session is lost if the launch command fails, or if 2 passes do not find it in `claude agents --json --all`. A lost session is a new try (section 6). So a launch that always fails cannot repeat without a limit.

## 6. Signals

A pass runs every 2 minutes. It reads all sources first. If a source fails, times out or is unknown, the pass changes nothing that needs that source. No start is possible without the session list, the PR list and `bd`.

### Result record

`build-bead` writes the record at each end point (bead OtherTongue-cce6.4). It is bead metadata:

| Key | Value |
|---|---|
| `result` | `ready`, `question` or `stopped` |
| `result_pr` | PR number, or `none` |
| `result_session` | Full session id |
| `result_at` | UTC time |
| `result_after_merge` | `none`, or `steps` |

Long text is in a bead note that starts with `result <result_at>`: the question with 2 to 4 options and the recommendation, the reason of a stop, or the steps after the merge. An escalated PR is a `question`. A new record replaces all keys.

The runner uses a record only if all of these are true:

- `result_session` is the session of the entry.
- The session is quiet (below).
- For `ready`: the PR has the label `ready for human`.
- For `question` and `stopped`: the record is not out of date. It is out of date if, after `result_at`, the runner saw the session not `busy` and then `busy` again. A new turn started, for example because the human answered.

A turn that only continues after `result_at`, such as the last report, does not make the record out of date. A `ready` record has no such rule, because the label is the proof.

### Quiet

A session is **quiet** if for 10 minutes it had no `pid`, or its `status` was not `busy` in any pass and its `state` and `status` did not change. These signals are documented. The runner stops a session with a `pid` only if it is quiet or stalled. So it does not cut off a report or a session that the human just answered.

Two limits: the runner does not see a turn that is shorter than the time between two passes, and it does not see text that the human types but has not sent. In both cases the conversation is kept, and `claude attach <id>` opens it again.

### Classification

Use the first row that applies. "Record" is a record that the runner can use.

| Result | Signal | Action |
|---|---|---|
| **Usage limit** | No record, the session is quiet, the state is not `working` or `blocked`, and a window is at 100% (the last real reading, until its reset time) | Stop the session. `queued` at the front with `resume`. No try is counted. |
| **Finished** | Record `ready` | Stop the session. `review`. |
| **Waiting** | Record `question`; or state `blocked` and not `busy` in 2 passes | `waiting`. `reason` has `waitingFor`, for example `permission prompt`. Section 8 says when it stops. |
| **Stopped with a reason** | Record `stopped` | Stop the session. `failed`. No new try, because the session found a blocker. |
| **Failed** | No record, and the session is lost; or it is quiet and one of these: no `pid` and not `blocked`, state `failed` or `stopped`, or state `done` with 0 background tasks | New try |
| **Stalled** | No record, not `blocked`, and no change for 180 minutes | New try |
| **Running** | None of these | none |

A `waiting` entry goes back to `running` when a pass sees its session `busy`.

**Stop.** Each stop is `claude stop <id>` with the proof of section 7. Then the runner reads the list again. If the session still has a `pid`, the entry keeps its state, `reason` says that the session does not end, and the next pass tries again. Until then the runner starts nothing and deletes nothing for that bead.

**New try.** Stop the old session first, also if it has no `pid`, because Claude Code can start an ended session again. A lost session cannot be stopped. If it works after all, start check 3 blocks the next start. When the old session has no `pid`, add 1 to `tries`. If `tries` is 1, the entry goes to `queued` at the front with `resume`. If it is 2, the entry goes to `failed`. The worktree stays in both cases. A listed session that has no `pid` in the first pass of a runner (a reboot) uses no try and does not count for "Broken tool".

**Broken tool.** If the sessions of 3 different beads in a row are lost, or end or wait with no record, set `paused` and give the reason. A usage limit does not count. A record from any session sets this count to 0.

**Stall limit.** A change is a new value of one of these: the `state` or `status` of the session, the bead, the tip of the bead branch, the PR or its checks. The limit is long because a subagent, a gate or a CI wait can show no change. Each pass adds at most 5 minutes, so sleep of the computer does not count. The same applies to the 10 minutes of "Quiet".

### Documented and undocumented signals

| Signal | Status | Without it |
|---|---|---|
| `state`, `status`, `pid`, `waitingFor`, `id`, `sessionId`, `name`, `cwd` of `claude agents --json` | Documented. `done` means only that the last turn finished. | No start, no stop and no removal |
| Short id in the output of `claude --bg` | Documented | Find the session by its name |
| `inFlight.tasks` in `~/.claude/jobs/<id>/state.json`: the number of background tasks | Undocumented. The docs say that the file is not a stable interface. | A `done` session with a `pid` is not "Failed". It gets the stall limit. |

A session at a usage limit has no documented signal of its own. If it shows `blocked`, it is `waiting`. If the reader does not show 100%, its end counts as a try.

### Usage

The runner calls the script of bead OtherTongue-cce6.2. For Claude, it uses the percentage and the reset time of the 5-hour and the weekly window. The percentage is `unknown` if there is no reading, if the reading is old, or after the reset time of the window. A new reading comes only from a session that works.

| Reading | Start |
|---|---|
| A window is at or above its limit | Nothing. This stays true until the reset time, also when the reading becomes old. |
| Both windows are below their limits | Permitted |
| A window is `unknown`, and no other window is at its limit | One session as a **probe**, only if no Claude session is `busy` and no entry is `starting`. While a session is `busy`, start more only after a real reading of both windows. |

The probe rule uses `busy`, not "live": an idle terminal of the human gives no reading, and must not hold the queue. Running sessions continue at a limit.

**Prerequisite.** The human adds the `record` command of the usage script to the statusline command in the user settings. Bead OtherTongue-cce6.2 documents the step in `docs/building.md`. An agent does not do it. Without it, each reading is `unknown`, and the queue starts at most one session at a time while a session works. `start` and `list` show a warning.

## 7. What the runner can stop, delete and close

It checks each proof again immediately before the action. If a proof fails or is unknown, it keeps the item and logs the reason.

| Action | Proof |
|---|---|
| **Stop a session** with `claude stop <id>` | `id` and `sessionId` in `claude agents --json --all` are equal to those of the entry, and section 6 or 8 requires the stop. The session is quiet, stalled or has no `pid`. |
| **Close a bead** | Conditions 1 to 4 of `/cleanup` step 3 hold, `result_after_merge` is `none`, and the bead has no stack marker. With `steps` or no record, the bead stays open for `/cleanup`. |
| **Remove a worktree** with the apply mode of the cleanup script | All of these: checks 1 to 5 of `/cleanup` "Check each worktree", with the Codex rule below in place of its question; the branch tip is the head of the merged PR or is in `origin/main`; the bead has no live session (section 5), and no process names the folder. Archive `scratchpad/` first. |
| **Remove build files** of a parked bead | Section 8 |
| **Update the primary checkout** | It is on `main` and clean. Only `git fetch` and `git pull --ff-only`. |

- **Never deleted:** uncommitted or unpushed work, an unknown ignored file, `scratchpad/` with no archive, and any path outside a verified worktree.
- A stopped session can leave background commands. A process that names the folder blocks the removal. The runner reports it and does not stop it.
- **Codex.** The script cannot ask if a Codex session works in a folder. So it keeps a worktree if the bead notes name a Codex session, or if a Codex process with no bead id runs that is not an `app-server` daemon.
- The runner does not delete branches, containers or images. `/cleanup` does.
- The log has each full path before the deletion. This replaces the literal paths that a human reads in `/cleanup`.

**Allowlist.** Only the commands that this document names, with fixed argument shapes: `claude` (`agents`, `logs`, `stop`, and `--bg` with the shared flags), `bd` (reads, `update --append-notes`, `close` with no `--force`), `gh` (`pr list`, `pr view`, `pr checks`), `git` (reads, `fetch`, `pull --ff-only`), process lists, and the doctor, factory status, usage and cleanup scripts. Only the cleanup script holds the deletion commands. No part of the runner holds a `docker` command.

### After a merge

The runner looks at the merged PRs of queue beads and of beads that block an entry. For each one it updates the primary checkout, closes the bead, and runs the cleanup script for it. A failed cleanup does not stop the queue.

**Stack marker.** If the notes of the bead have `stacked on`, `stack bottom` or `stack <bottom-id>`, also a cleared one, the runner does nothing after the merge. `list` says "use `/cleanup`". The runner does not look for children: [stacked-prs.md](stacked-prs.md) puts a marker on each layer.

## 8. Park, answer and resume

The runner parks a `waiting` entry in these cases:

- **The session has no `pid`:** at once. Nobody can answer in it without a restart. This occurs after a reboot, and Claude Code can end the process of a session that waits for about an hour.
- **The session is quiet, and other work can start in its place:** another `queued` entry passes all start checks if you ignore the areas of this entry and its place in `max`.

Else the session stays open, and the human can answer with `claude attach <id>`.

**Park:**

1. Save the question. With no record, save the end of `claude logs` in `questions/` and mark the question "not structured".
2. Stop the session (section 6, "Stop"). Continue only when it has no `pid`.
3. Remove the build files below. If the bead has a live session or a process names the worktree, delete nothing and log the reason. If the proof of a path fails, keep that path.
4. Set `parked`. All other files stay, also uncommitted ones.

**Build files.** Only these paths, relative to the root of the worktree:

- `node_modules`
- `apps/web/node_modules`, `apps/site/node_modules`
- `packages/api-client/node_modules`, `packages/content-tools/node_modules`, `packages/design-tokens/node_modules`, `packages/lang-te/node_modules`
- `target`
- `apps/web/dist`, `apps/web/dist-e2e`, `apps/site/dist`

The script holds this list as full names. It never searches for a folder by its name, and it never enters `scratchpad/` or another ignored folder. A folder that is not in the list stays. A new workspace needs a change of the list.

The proof for each path:

1. The worktree passes check 2 of `/cleanup` "Check each worktree" (path and owner).
2. No folder between the root of the worktree and the path is a link.
3. Git ignores the path, and `git ls-files` shows no tracked file in it.

Then use the link-first procedure of [Remove a worktree folder](../.claude/skills/cleanup/SKILL.md#remove-a-worktree-folder) for that path only. On Windows, do its steps 1 to 3 on the path, then the long-path `rmdir` of its step 7. If a link stays, do not delete the path. If the path itself is a link, remove only the link. On Linux and macOS, use `rm -rf` on the full path. Do not run `git worktree remove`.

**Answer.** `answer` writes the exact words and the local date to the bead, saves them in the entry, and moves the entry to the front as `queued`. An agent runs it only for an answer that the human gave in that chat. An entry that is not `parked` gives an error. A second answer also gives an error. For a `waiting` entry, the error gives the `claude attach` command.

**Resume.** The runner starts a **new** session with the answer quoted in the prompt. The prompt says that the build files were removed, so the session runs `npm ci` first. Start check 3 applies: if the human opened the old session again, the start waits. The session continues in the kept worktree. Do not send the answer to the old session: a running session refuses a relayed answer.

## 9. Start, stop and restart

**Start.** At the request of the human, `/dispatch` runs `node scripts/queue.mjs start` from the primary checkout. The human can run the same command in a terminal. `start` does these steps:

1. Run `node scripts/doctor.mjs --dispatch`. If the effort pin is overridden, stop.
2. Start `run` as a detached process with no console window. Remove the environment variables that belong to the session that calls it.
3. Wait until the new process holds `runner.lock`. Print its process id and the path of the log. If it does not hold the lock in 30 seconds, print an error.

**Risk 1: a permission check refuses the start.** `/dispatch` stops and gives the human the command for a terminal. It adds no permission rule and tries no other way. There is only one check, because the runner starts the sessions itself.

**Risk 2: the runner ends with the dispatch session.** A detached start is made to prevent this, but no test shows it yet. If the runner ends, no work is lost: Claude Code runs the bead sessions in its own service, and the state is in `queue.json`. `list` and `/dispatch status` show that no runner works and print the start command. The human then starts it from a terminal. Bead OtherTongue-cce6.6 tests this on Windows: it ends the dispatch session and looks for the next pass.

**One runner.** A new runner starts only if it gets `runner.lock` (section 3, "Locks"). No time limit takes the lock from a process that lives. Each child command has a time limit, so that a pass ends. If the runner still hangs, the human ends the process that `list` shows.

**Stop.** `stop` asks the runner to end. It ends within one pass. The bead sessions continue.

**After a reboot.** Nothing starts by itself. Run `start` again. Sessions from before the reboot can show as `failed`, `stopped` or `blocked`. Before its first start, the runner compares each entry with the real sessions, branches and PRs, and applies section 6. It starts no second session for a bead that has a live one. A `waiting` entry has no process then, so it goes to `parked` at once.

**Watch.** Use `list`, `questions` and `queue.log`.

### Systems

| | Windows | Linux and macOS |
|---|---|---|
| Child commands | Hide each console window | Nothing special |
| Process list and start time | PowerShell `Get-CimInstance` (`CreationDate`), also when the caller is Git Bash | `ps` (`lstart`) |
| Folder removal | Links first, then long-path removal | Do not follow symbolic links |
| Sleep | Sessions and the runner continue after it | The same |
