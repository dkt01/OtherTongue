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
| `runner.lock` | Process id, random token and last time of life of the runner. It writes the time at each pass and before each action. |
| `queue.log` | One JSON line for each action: UTC time, bead, action, full path or session id, the signal or proof, result |
| `questions/<short-id>.txt` | The end of a session log, only for a question with no record. It can hold private text. Do not copy it to a bead or a PR. |

**Write.** Take `queue.lock` (create the file, fail if it exists). Read `queue.json` again. Apply the change. Write a temporary file in the same folder, flush it, and rename it over `queue.json`. On Windows, try the rename again for a short time if another program holds the file. Release the lock. A lock whose process is gone does not count.

**Damaged file.** If `queue.json` is not valid, each command and the runner stop with an error. They do not write it.

### Settings

`queue.mjs set <name> <value>` changes a setting. The numbers are start values, not decisions of the human.

| Setting | Start value | Meaning |
|---|---|---|
| `max` | 6 | Most live bead sessions, as in `/dispatch`. A number in the request of the human wins. |
| `limit5h` | 80 | Start nothing at or above this percentage of the 5-hour window |
| `limitWeek` | 90 | The same for the weekly window |
| `onUnknownUsage` | `wait` | `wait`: start nothing when the usage is unknown. `start`: ignore an unknown window. |
| `paused` | `false` | `true`: start nothing. All other work of the runner continues. |

### Entry fields

| Field | Content |
|---|---|
| `bead` | Full bead id |
| `areas` | Paths or folder prefixes that the bead changes. A bead that writes a new ADR has the area `new-adr`. |
| `state`, `reason` | Section 5. `reason` says why the entry waits or failed. |
| `session` | `id`, `sessionId`, `name`, `startedAt` of the last session that the queue started |
| `tries` | Sessions that ended with no result record |
| `resume` | `true` after the first session. The runner then expects the claim, the branch and the PR of the bead. |
| `idleMinutes` | Minutes with no activity (section 6) |
| `pr` | PR number |
| `answer` | Exact words and local date of an answer that no session has yet |

## 4. Commands

`node scripts/queue.mjs <command>`:

| Command | Effect |
|---|---|
| `add <ids or filters> --areas <id>=<paths> [--count N] [--dry-run]` | Adds entries |
| `list` | Bead, state, position, session, PR, reason. Also shows if the runner works, and the start command if it does not. |
| `remove <id>`, `move <id> <position>` | `remove` does not stop a session. The runner then has no authority over that session. |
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
| `starting` | The start is saved, but no session id is known. | `running`; or `queued` if no session exists |
| `running` | The session works. | `review`, `waiting`, `queued` (new try or usage limit), `failed` |
| `waiting` | The session has a question and is open. | `parked`; `running` if the human answers in the session |
| `parked` | The question is saved and the session is stopped. | `queued` at the front, after an answer |
| `review` | The PR is ready for the human. | `done`; `failed` if the human closes the PR or requests changes |
| `failed` | It needs the human. All work stays. | `queued` with `retry` |
| `done` | The bead is closed. | none. The entry leaves the file at the next `add`. |

An entry in any state goes to `done` when its bead is closed. Every other change is an error.

For requested changes, the human starts `/build-bead <id>` with the request, because a PR comment is not a request of the human. The runner has no authority over that session.

### Start checks

The runner takes the first `queued` entry that passes all checks. An entry that fails keeps its place and gets a `reason`. Then the runner tries the next one. It checks again immediately before each start:

1. Live bead sessions are fewer than `max`. Count as `/dispatch` step 6 does: Claude sessions with a bead (also `blocked` ones), and Codex processes with a bead. Sessions from outside the queue count. A `starting` entry counts too. Codex `app-server` daemons do not count.
2. The usage is below both limits (section 6).
3. The bead has no open blocker and is not taken (`/dispatch` step 2, items 1 to 7). For an entry with `resume`, its own claim, branch, PR and `dispatched` note do not count.
4. The bead does not have the label `human`. Exception: the entry has an `answer`. The new session logs it and removes the label (`/build-bead` section 1b).
5. No area is equal to, or inside, an area of a `starting`, `running` or `waiting` entry, or a file of another open PR. An open PR that adds an ADR has the area `new-adr`.

The runner cannot see the areas of a session from outside the queue that has no PR. `list` names such sessions.

### Start of a session

1. Save `starting`, with a session name that no other session has: `<short-id> <words> q<number>`.
2. Run the launch command of `/dispatch` step 7 from the primary checkout. The flags come from one shared source. Pass the prompt as one argument, with no shell.
3. Find the session by its exact name. Save its ids and `running`. Then add the `dispatched` note.

The prompt has `/build-bead <id>`, the safety line, the line "The factory queue started this session. Do not open a question dialog.", the areas of the running entries, and the `answer` if there is one.

If the runner stops between steps 1 and 3, the next runner looks for the name in `claude agents --json --all`. If it finds the session, it does step 3. If it finds none in 2 passes, the entry goes back to `queued` and no try is counted.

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

Long text is in a bead note that starts with `result <result_at>`: the question with 2 to 4 options and the recommendation, the reason of a stop, or the steps after the merge. An escalated PR is a `question`. A new record replaces all keys. The runner uses a record only if `result_session` is the session of the entry. The session must also not be `working`, or must have had no activity for 10 minutes. So the runner does not cut off the last report, or a session in which the human just answered. A `ready` record without the label `ready for human` on the PR counts as no record.

### Classification

Use the first row that applies:

| Result | Signal | Action |
|---|---|---|
| **Usage limit** | No record, the state is not `working`, and one of these: the usage reader shows a window at 100%, or the end of `claude logs` has the usage-limit message | Stop the session. `queued` at the front with `resume`. No try is counted. |
| **Finished** | Record `ready`, and the PR has the label `ready for human` | `review`. Stop the session if it is alive. |
| **Waiting** | Record `question`; or state `blocked` in 2 passes | `waiting`. `reason` has `waitingFor`, for example `permission prompt`. |
| **Stopped with a reason** | Record `stopped` | `failed`. No new try, because the session found a blocker. |
| **Failed** | No record, and state `failed`, `stopped`, or `done` for 10 minutes with no background task | New try |
| **Stalled** | No record, and no activity for the time limit | Stop the session. New try. |
| **Running** | None of these | none |

**New try.** Add 1 to `tries`. If `tries` is 1, the entry goes to `queued` at the front with `resume`. If it is 2, the entry goes to `failed`. The worktree stays in both cases. A session that ended while no runner worked (a reboot) uses no try.

**Broken tool.** If the sessions of 3 different beads in a row end or wait with no record, set `paused` and give the reason. A record from any session sets this count to 0.

### Activity and time limits

Activity is a change in one of these: the state or `status` of the session, the bead, the bead branch, the PR or its checks, or the undocumented hints below. Each pass with no change adds the time since the last pass to `idleMinutes`, but never more than 5 minutes. So sleep of the computer does not count.

| Case | Limit |
|---|---|
| `inFlight.tasks` is 0 | 60 minutes |
| A background task runs, a CI check of the PR is pending, or the hints are missing | 180 minutes |

### Documented and undocumented signals

| Signal | Status | Without it |
|---|---|---|
| `state`, `status`, `pid`, `waitingFor` of `claude agents --json` | Documented. `done` means only that the last turn finished. | No start, no stop and no removal |
| `updatedAt`, `inFlight.tasks` and the question text in `~/.claude/jobs/<id>/state.json` | Not a stable interface, and field names change | Use the limit of 180 minutes. Take the question from `claude logs`. |
| Usage-limit text in `claude logs` | Undocumented | Use the usage reader. If that is also unknown, the end counts as a try. |

### Usage reader

The runner calls the script of bead OtherTongue-cce6.2 and uses only this: for Claude, for the 5-hour and the weekly window, the used percentage or `unknown`, the reset time, and the age of the reading. The script decides when a reading is too old. The runner starts again when the reader shows a value below the limit. Running sessions continue at a limit.

## 7. What the runner can stop, delete and close

It checks each proof again immediately before the action. If a proof fails or is unknown, it keeps the item and logs the reason.

| Action | Proof |
|---|---|
| **Stop a session** with `claude stop <id>` | `id`, `sessionId` and `startedAt` in `claude agents --json --all` are equal to those of the entry, and section 6 or 8 requires the stop |
| **Close a bead** | Conditions 1 to 4 of `/cleanup` step 3 hold, and `result_after_merge` is `none`. With `steps` or no record, the bead stays open for `/cleanup`. |
| **Remove a worktree** with the apply mode of the cleanup script | All of these: checks 1 to 5 of `/cleanup` "Check each worktree", with the Codex rule below in place of its question; the branch tip is the head of the merged PR or is in `origin/main`; no process names the folder. Archive `scratchpad/` first. |
| **Remove test containers and images** of a closed bead | The conditions of `/cleanup` step 7 |
| **Remove build files** of a parked bead | Section 8 |
| **Update the primary checkout** | It is on `main` and clean. Only `git fetch` and `git pull --ff-only`. |

- **Never deleted:** uncommitted or unpushed work, an unknown ignored file, `scratchpad/` with no archive, and any path outside a verified worktree.
- A stopped session can leave background commands. A process that names the folder blocks the removal. The runner reports it and does not stop it.
- **Codex.** The script cannot ask if a Codex session works in a folder. So it keeps a worktree if the bead notes name a Codex session, or if a Codex process with no bead id runs that is not an `app-server` daemon.
- The runner does not delete branches. `/cleanup` does.
- The log has each full path before the deletion. This replaces the literal paths that a human reads in `/cleanup`.

**Allowlist.** Only the commands that this document names, with fixed argument shapes: `claude` (`agents`, `logs`, `stop`, and `--bg` with the shared flags), `bd` (reads, `update --append-notes`, `close` with no `--force`), `gh` (`pr list`, `pr view`, `pr checks`), `git` (reads, `fetch`, `pull --ff-only`), process lists, and the usage and cleanup scripts. Only the cleanup script holds the `docker` and deletion commands.

### After a merge

The runner looks at the merged PRs of queue beads and of beads that block an entry. For each one it updates the primary checkout, closes the bead, and runs the cleanup script for it. A failed cleanup does not stop the queue. If a merged PR has a stacked child, the runner does not clean up. It lists the child for the steps of [stacked-prs.md](stacked-prs.md).

## 8. Park, answer and resume

The runner parks a `waiting` entry only if another entry fails no start check except `max`. Else the session stays open, and the human can answer with `claude attach <id>`.

**Park:**

1. Save the question. With no record, save the end of `claude logs` in `questions/` and mark the question "not structured".
2. Stop the session. Continue only when `claude agents --json --all` shows no `pid` for it and no process names the worktree. Else delete nothing, report it, and set `parked`.
3. Remove build files: each folder `node_modules`, `target`, `dist` or `dist-e2e` that git ignores and that has no tracked file. The worktree must pass check 2 of `/cleanup` "Check each worktree" (path and owner). Remove links first, as in [Remove a worktree folder](../.claude/skills/cleanup/SKILL.md#remove-a-worktree-folder).
4. Remove the test containers and the Compose test image that `/cleanup` step 7 identifies for this bead. The bead is open, so its "closed" condition does not apply here. The request of the human (epic OtherTongue-cce6) covers this: "have reproducible artifacts cleaned out".
5. Set `parked`. All other files stay, also uncommitted ones.

**Answer.** `answer` writes the exact words and the local date to the bead, saves them in the entry, and moves the entry to the front as `queued`. An agent runs it only for an answer that the human gave in that chat. An entry that is not `parked` gives an error. For a `waiting` entry, the error gives the `claude attach` command.

**Resume.** The runner starts a **new** session with the answer quoted in the prompt. The prompt says that the build files were removed, so the session runs `npm ci` first. The session continues in the kept worktree. Do not send the answer to the old session: a running session refuses a relayed answer.

## 9. Start, stop and restart

**Start.** At the request of the human, `/dispatch` runs `node scripts/queue.mjs start` from the primary checkout. The human can run the same command in a terminal. `start` does these steps:

1. Run `node scripts/doctor.mjs --dispatch`. If the effort pin is overridden, stop.
2. Start `run` as a detached process with no console window. Remove the environment variables that belong to the session that calls it.
3. Wait until the new process holds `runner.lock`. Print its process id and the path of the log. If it does not hold the lock in 30 seconds, print an error.

**Risk 1: a permission check refuses the start.** `/dispatch` stops and gives the human the command for a terminal. It adds no permission rule and tries no other way. There is only one check, because the runner starts the sessions itself.

**Risk 2: the runner ends with the dispatch session.** A detached start is made to prevent this, but no test shows it yet. If the runner ends, no work is lost: Claude Code runs the bead sessions in its own service, and the state is in `queue.json`. `list` and `/dispatch status` show that no runner works and print the start command. The human then starts it from a terminal. Bead OtherTongue-cce6.6 tests this on Windows: it ends the dispatch session and looks for the next pass.

**One runner.** A new runner takes `runner.lock` only if its process is gone or its last time of life is more than 10 minutes old. The runner reads its token in the lock before each action. If the token is not its own, it ends.

**Stop.** `stop` asks the runner to end. It ends within one pass. The bead sessions continue.

**After a reboot.** Nothing starts by itself. Run `start` again. Sessions from before the reboot can show as `failed`, `stopped` or `blocked`. Before its first start, the runner compares each entry with the real sessions, branches and PRs, and applies section 6. It starts no second session for a bead that has a live one.

**Watch.** Use `list`, `questions` and `queue.log`.

### Systems

| | Windows | Linux and macOS |
|---|---|---|
| Child commands | Hide each console window | Nothing special |
| Process list | PowerShell `Get-CimInstance`, also when the caller is Git Bash | `ps` |
| Folder removal | Links first, then long-path removal | Do not follow symbolic links |
| Sleep | Sessions and the runner continue after it | The same |
