# Factory queue

One request puts many beads in a queue. A Node script, the **runner**, starts a bead session for each entry, up to a maximum. It cleans up, parks sessions that have a question, and starts work that a merge unblocks.

**Status: built, not tried.** The result record, the queue commands and the runner are built. The runner starts, classifies (section 6), parks (section 8) and stops sessions. It also does the steps after a merge (section 7). The trial with real sessions (cce6.11) is not done. Epic OtherTongue-cce6 builds the queue. Names of commands and fields here are the contract for its child beads.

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
| `runner.stop` | Written by `stop`. It holds the process id of the runner that must end. |
| `runner.out.log` | The terminal output of a runner that `start` started |
| `queue.log` | One JSON line for each action: UTC time, bead, action, full path or session id, the signal or proof, result |
| `questions/<short-id>.txt` | The end of a session log, at most 20,000 characters, only for a question with no record. It can hold private text. Do not copy it to a bead or a PR. |

**Write.** Take `queue.lock`. Read `queue.json` again. Apply the change. Write a temporary file in the same folder and flush it. Rename it over `queue.json`. If another program holds the file (Windows), try the rename again for up to 5 seconds. If it still fails, give an error and keep the old file. In each case, remove the lock at the end.

**Locks.** Each lock file holds a process id and the start time of that process. Write these to a temporary file first. Then make the lock as a hard link to that file. The link command fails if the lock exists. A lock is never empty. A runner holds `queue.lock` while it takes `runner.lock`.

A lock is old if no process has its process id and start time. To replace an old lock:

1. Create `<lock>.takeover`. If it exists, stop: another process replaces the lock.
2. Read the lock again. If it is not the same old lock, remove `<lock>.takeover` and stop.
3. Rename your own temporary file over the lock. If another program holds the lock (Windows), try the rename again for up to 5 seconds.
4. Remove `<lock>.takeover`. Do this also if the rename failed.
5. If another program still holds the lock after those 5 seconds, wait 2 seconds. Then start again from step 1.

If the process list is unknown or the lock is not readable, do not replace the lock. If a lock or a `.takeover` file blocks a command for 30 seconds (5 seconds for `runner.lock`), the command gives an error with its path. Thus `runner.lock` gets no second attempt after a rename that fails for 5 seconds. The human deletes the file in the error if no `queue.mjs` process runs.

**Damaged file.** If `queue.json` is not valid, each command and the runner stop with an error. They do not write it.

### Settings

`queue.mjs set <name> <value>` changes a setting. The numbers are start values, not decisions of the human.

| Setting | Start value | Meaning |
|---|---|---|
| `max` | 6 | Most live bead sessions, as in `/dispatch`. A number in the request of the human wins. |
| `limit5h` | 80 | Start nothing at or above this percentage of the 5-hour window |
| `limitWeek` | 90 | The same for the weekly window |
| `paused` | `false` | `true`: start nothing. All other work of the runner continues. When the runner sets it, `pausedReason` says why, and `resume` removes both. |

### Entry fields

| Field | Content |
|---|---|
| `bead` | Full bead id |
| `areas` | Paths or folder prefixes that the bead changes. A bead that writes a new ADR has the area `new-adr`. |
| `added` | UTC time of `add` |
| `state`, `reason` | Section 5. `reason` says why the entry waits or failed. |
| `session` | `id`, `sessionId`, `name` of the last session that the queue started |
| `session.changed` | The new `sessionId` of that session, if Claude Code changed it (section 6, "Changed session id") |
| `tries` | Sessions that ended with no result record, and lost sessions |
| `resume` | `true` after the first session. The bead can then have its own claim, branch and PR. |
| `pr` | The newest PR from the branch of the bead that was not closed before `added` |
| `answer` | The last answer: exact words, local date, UTC time, and if a session got it. Each new session of the entry gets it. After a newer `question` record, the entry does not keep it (section 8). The runner clears it when it uses a record of a session that got it. |
| `record` | `result_at` of the last `question` or `stopped` record, and one of `new`, `idle` or `old` (section 6, "Result record") |
| `question` | The question that park saved (section 8). A new session and `answer` clear it. |
| `waitingAt` | UTC time when the entry last became `waiting`. It gives the age of a question with no record. |
| `buildFilesRemoved` | `true` after park removed build files. The next launch prompt says so. |
| `marked` | The closed PR or the request for changes that already made the entry `failed` (section 7) |

These values are only in the memory of the runner: the 10 minutes, the stall time, each count of 2 passes, and the count for "Broken tool" (section 6). After a restart they begin at 0, so the runner acts later, not earlier. The memory also has the state of the primary checkout, and the beads that the runner cleaned up or reported. A new runner fetches `origin` before its first start. It can run the cleanup script for a bead again, and it logs each kept bead again. All other facts that it needs are in the entry or in `bd`.

## 4. Commands

`node scripts/queue.mjs <command>`:

| Command | Effect |
|---|---|
| `add <ids or filters> --areas <id>=<paths> [--count N] [--dry-run]` | Adds entries |
| `list` | Bead, state, position, session, PR, reason. Also shows the process id of the runner, or the start command if none works, the usage warning and the live bead sessions from outside the queue. |
| `remove <id>`, `move <id> <position>` | `remove` does not stop a session. After it, the runner has no authority over that session. To end a bead, use `remove` before you stop its session. Else the runner starts a new try. |
| `pause`, `resume`, `set` | Section 3 |
| `questions` | Open questions of `waiting`, `parked` and `failed` entries, oldest first: bead, question, options, recommendation, PR, and what the answer unblocks. A question with no record shows as "not structured", with the path of its saved log. A `failed` entry shows only if it has a question. It changes nothing. |
| `answer <id> --file <path>` | Section 8 |
| `retry <id>` | `failed` to `queued`, with `tries` 0, at the front. For a `queued` entry it also sets `resume`, so that an old claim, PR or `dispatched` note does not block the start. An agent runs it only when the human names the bead. |
| `start`, `stop` | Section 9 |
| `run` | The runner in the foreground of a terminal |

**Selection.** Ids keep the order in which you give them. Filters (count, priority, label, parent epic, type) sort by priority, then by age. New entries go to the end.

`add` refuses these beads and gives the reason:

- a bead that is closed, an epic or a milestone
- a bead with the label `human` or with no acceptance criteria
- a bead that is in the queue already
- a stacked bead (its notes say `stacked on`, not cleared, or `stack bottom`)

`add` accepts a bead with an open blocker. It warns if the blocker is not in the queue and has no open PR. An entry with no `areas` never starts. To give it areas, remove the entry and add it again.

## 5. States

| State | Meaning | Next state |
|---|---|---|
| `blocked` | A blocking bead is open. | `queued` when the last blocker closes, or after an answer |
| `queued` | It can start. `reason` says what it waits for, for example a new blocker. | `starting` |
| `starting` | The start is saved, but the session is not confirmed. | `running`. If the session is lost: `queued` (new try) or `failed`. |
| `running` | The session works. | `review`, `waiting`, `queued` (new try or usage limit), `failed` |
| `waiting` | The session has a question and is open. | `parked`. `running` if the human answers in the session, or if a `ready` record is not usable yet (section 6). `queued` (new try, or an `answer` that the session did not get). `review`, `failed`. |
| `parked` | The question is saved and the session has no process. | `queued` at the front, after an answer |
| `review` | The PR is ready for the human, or it is merged and the bead is still open. | `done`. `failed` if the human closes the PR or requests changes (section 7, "A PR for the human"). |
| `failed` | The entry needs the human. The worktree and the branch stay. | `queued`, after `retry` or an answer |
| `done` | The bead is closed, its session has no `pid`, and the cleanup step ended. | None. The next `add` first removes the entry from the file. |

**Rules for every state.** The runner applies these rules first in each pass. They give each entry a way out. A `starting` entry is first confirmed or lost. A `done` entry does not change.

1. **The bead is closed or `pr` is merged:** the first row of the table in section 6 applies. The entry leaves only when its session has no `pid`, so the runner keeps the authority to stop that session.
2. **The session of the entry has a `pid` again** (same `id` and `sessionId`, or the exact name if no id is saved), for example because the human opened it: a `queued`, `parked`, `review` or `failed` entry goes to `running`. The table in section 6 then applies.
3. **The runner cannot or must not stop a session that blocks the entry:** `reason` tells the human to run `claude stop <id>`. The entry continues when that session has no `pid`.
4. **The bead has the label `human`:** this blocks only a start. `reason` names the two ways out: the command `answer`, or the human removes the label.
5. **The PR of the entry is closed with no merge, or has requested changes:** section 7, "A PR for the human".

Every change that is not in the table or in these rules is an error.

For requested changes, the human starts `/build-bead <id>` with the request, because a PR comment is not a request of the human. The runner has no authority over that session.

### Live sessions

A session is **live** if it has a `pid`. The state does not matter: a `done` session can still work. This is stricter than `/dispatch`, which ignores `done`. A Codex process is live while it runs. Codex `app-server` daemons are not sessions. On Linux and macOS, a Codex session that runs through `node` can count as 2 sessions.

A live session belongs to a bead if its name contains the short id as a whole id, its `cwd` is in the worktree of the bead, or its id is in the entry or in the last `dispatched` note of the bead. A name counts only if the session has no `cwd`, or its `cwd` is in the primary checkout or the factory root.

### Start checks

The runner takes the first `queued` entry that passes all checks. An entry that fails keeps its place and gets a `reason`. Then the runner tries the next one. It checks again immediately before each start:

1. Live sessions with a bead, plus `starting` entries, are fewer than `max`. Sessions from outside the queue count. Each Codex process with no bead id counts as one session.
2. The usage permits a start (section 6, "Usage").
3. The bead has **no live session**. This has no exception, also not for `resume`, `retry` or an `answer`.
4. The bead is not closed or deferred, has no open blocker, is not stacked, is not an epic or a milestone and has acceptance criteria (as for `add`). It is not `in_progress`, and has no open PR and no `dispatched` note. For an entry with `resume`, the claim, the PR and the note do not count, because they are its own.
5. The bead does not have the label `human`. Exception: the entry has an `answer`, and no `question` record is newer than it. The new session logs it. The queue prompt lets it remove the label only if the answer resolves the question that is open now. `/build-bead` section 1b gives the removal step.
6. No area is equal to, or inside, an area of another entry that is `starting`, `running` or `waiting` or has a live session, or a file of another open PR. The reverse also fails: such an area or file is inside an area of this entry. An open PR that adds an ADR has the area `new-adr`. `gh pr list` gives at most 100 files, so for a larger PR the runner reads `gh pr diff --name-only`. If that fails, nothing starts, and `reason` names the PR. The runner ignores each PR from a fork.

The runner cannot see the areas of a session from outside the queue that has no PR. `list` names such sessions.

### Start of a session

1. Save `starting`, with a session name that no other session has: `<short-id> <words> q<number>`.
2. Run the launch command of `/dispatch` step 7 from the primary checkout. The runner and `/dispatch` read the flags from [`scripts/claude-launch.mjs`](../scripts/claude-launch.mjs). Start the program directly, not through a shell, with the prompt as one argument. So `claude` must be a program file, not a `.cmd` wrapper. After a command that failed, the pass starts nothing more.
3. The command prints the short id of the session (documented in `claude --help`). Save this id. If the output has no id, or the command fails or times out, continue with the exact name.
4. Find the id or the exact name in `claude agents --json --all`. Save all fields of `session`, and set `running`. Then add the `dispatched` note to the bead.

The prompt has these parts:

- `/build-bead <id>` and the safety line of `/dispatch`. With an `answer`, the line permits the removal of the label `human` from this bead. The queue prompt permits it only if the answer resolves the question that is open now. If the bead notes hold a newer question or escalation with no answer, the session stops.
- the line "The factory queue started this session. Do not open a question dialog."
- the areas of the running entries
- the `answer`, if there is one and no `question` record is newer than it
- with `resume`, the note that an earlier session worked on the bead, and that `npm ci` must run first. After park removed build files, it says that they are gone.

If the runner stops between steps 1 and 4, the next runner continues at step 4. It uses the name if no id is saved.

**Lost session.** This is for `starting` and `running` entries. A `running` entry whose session has a result record waits until the session is quiet, and then section 6 applies to the record. A session is lost only if 2 passes do not find its id or its exact name in `claude agents --json --all`. This is also the rule for a launch that failed or timed out, because the session can exist. A lost session is a new try (section 6). So a launch that always fails cannot repeat without a limit.

## 6. Signals

A pass runs every 2 minutes. It reads all sources first. If a source fails, times out or is unknown, the pass changes nothing, and the next pass tries again. A queue with only `done` entries reads nothing. Each step of a pass is a module (`STEPS` in `scripts/queue-runner.mjs`).

### Result record

`build-bead` writes the record at each end, with this command ([Result record](../.claude/skills/build-bead/SKILL.md#result-record) of the skill):

```sh
node scripts/bead-result.mjs <bead-id> <record.json> [--session <id>]
```

`--help` lists the fields of the JSON file. The command refuses an invalid record and then writes nothing. The record is bead metadata:

| Key | Value |
|---|---|
| `result` | `ready`, `question` or `stopped` |
| `result_pr` | PR number, or `none` |
| `result_session` | Full session id |
| `result_at` | UTC time |
| `result_after_merge` | `none`, or `steps` |

`bd` stores a numeric `result_pr` as a JSON number. A reader must not compare it strictly with a string.

Long text is in a bead note. The command adds it in the same `bd update` call as the keys. A record with no long text has no note. The first line of the note is `result <result_at>`. Each next line is one field, with one of these prefixes, in this order:

```text
result 2026-12-30T12:00:00.000Z
Question: <question>
Option 1: <answer>
Option 2: <answer>
Recommendation: <text>
Reason: <why the session stopped>
Not saved: <what is not committed or pushed>
After merge: <step>
end result
```

A `question` has `Question:`, 2 to 4 `Option <n>:` lines and `Recommendation:`. A `stopped` record has `Reason:`. Both can have `Not saved:` lines. Each result can have `After merge:` lines. There are no blank lines, and each line break inside a text becomes a space. The last line is always `end result`. The note ends at the first `end result` line, so a note that is appended later is not part of the record. To read a record, use the note whose first line has the `result_at` of the metadata.

An escalated PR is a `question`. A new record replaces all keys. Old notes stay.

The runner uses a record only if all of these are true:

- `result_session` is the session of the entry.
- The session is quiet (below). A `ready` or `stopped` record can also be used when the session is stalled, so a session that stays `busy` with no change ends.
- For `ready`: `result_pr` is a PR from the branch of the bead, and that PR has the label `ready for human`.
- For `question` and `stopped`: the entry field `record` is not `old`.

The runner saves `record` in the entry in the same pass, so a restart keeps it. A record with another `result_at` starts as `new`. When a pass sees the session not `busy`, `new` becomes `idle`. When a pass then sees it `busy`, `idle` becomes `old`: a new turn started, for example because the human answered.

A turn that only continues after `result_at`, such as the last report, does not make the record `old`. A `ready` record has no such rule, because the label is the proof.

### Quiet

A session is **quiet** if for 10 minutes it had no `pid`, or its `status` was not `busy` in any pass and its `state` and `status` did not change. These signals are documented. The runner stops a session with a `pid` only if it is quiet or stalled. So it does not stop a session that writes its report, or a session that the human just answered.

Two limits: the runner does not see a turn that is shorter than the time between two passes, and it does not see text that the human types but has not sent. In both cases the conversation is kept, and `claude attach <id>` opens it again.

### Classification

Use the first row that applies. The first row is for an entry in any state (section 5, rule 1). The other rows are for `running` and `waiting` entries. "Record" is a record that the runner can use.

| Result | Signal | Action |
|---|---|---|
| **Closed or merged** | The bead is closed, or `pr` is merged into `main`. | When the session is quiet or stalled, stop it. When it has no `pid`, do the steps of "After a merge" (section 7). |
| **Changed session id** | The list has the `id` of the entry with another `sessionId`. | Do not stop the session. `failed`. `reason` tells the human to run `claude stop <id>`, and then `retry`, or `answer` if a question is open. |
| **Closed PR** | The session wrote a `ready` record, and its `result_pr` is closed without a merge. | When the session is quiet or stalled, or has no `pid`, stop it. `failed`. |
| **Finished** | Record `ready` | Stop the session. `review`. |
| **Stopped with a reason** | Record `stopped` | Stop the session. `failed`. No new try, because the session found a blocker. |
| **Waiting** | Record `question`. Or state `blocked` and not `busy` in 2 passes. Or the entry is `waiting` and its session has no `pid` or is lost. | `waiting`. `reason` has `waitingFor`, for example `permission prompt`. Section 8 says when it stops. |
| **Usage limit** | No record, the session is quiet or lost, the state is not `working` or `blocked`, and a window is at 100% (the last real reading, until its reset time) | Stop the session. `queued` at the front with `resume`. No try is counted. |
| **Failed** | No record, and the session is lost. Or no record, and the session is quiet with one of these: no `pid` and not `blocked`, state `failed` or `stopped`, or state `done` with 0 background tasks. | New try |
| **Stalled** | No record, not `blocked`, and no change for the stall limit (180 or 360 minutes, "Stall limit" below) | New try |
| **Running** | None of these | none |

A `waiting` entry goes back to `running` when a pass sees its session `busy`.

**Ready record that is not usable yet.** The session wrote a `ready` record, and its `result_pr` meets the `ready` condition of "Result record". But the session is not quiet or stalled. Then the **Waiting** row and the rows below it do not apply, also when the state is `blocked`. A `running` entry stays `running`. A `waiting` entry goes to `running`. So `questions` does not show a finished session as an open question.

**Changed session id.** Claude Code can give a session a new `sessionId` with the same `id` (seen one time). The runner then cannot prove that the session is its own, so the human decides. This is true in each state. The entry remembers the new id, and the runner does not act on that session. After `claude stop` and `retry`, a new session can start. Beads OtherTongue-cce6.6 and OtherTongue-cce6.7 must test this case: no stop, no deletion and no second session.

**Stop.** Each stop is `claude stop <id>` with the proof of section 7. Then the runner reads the list again. If one of these two reads does not show the session, the entry keeps its state, and the rule "Lost session" (section 5) decides. If the session still has a `pid`, the entry keeps its state, `reason` says that the session does not end (section 5, rule 3), and the next pass tries again. Until then the runner starts nothing and deletes nothing for that bead. A lost session counts as a session with no `pid`. A `waiting` session is lost if 2 passes do not find it.

**New try.** Stop the old session first, also if it has no `pid`, because Claude Code can start an ended session again. A lost session cannot be stopped. If it works after all, rule 2 of section 5 applies. When the old session has no `pid`, add 1 to `tries`. If `tries` is 1, the entry goes to `queued` at the front with `resume`. If it is 2 or more, the entry goes to `failed`. The worktree stays in both cases. A reboot leaves listed sessions with no `pid`. If a session has no `pid` in the first pass of a runner, it uses no try. It also does not count for "Broken tool", in any state.

**Broken tool.** If the sessions of 3 different beads in a row are lost, or end or wait with no record, set `paused` and give the reason. A usage limit does not count. A record from any session, and the command `resume`, set this count to 0.

**Stall limit.** The limit is 180 minutes with no change. It is 360 minutes while `inFlight.kinds` in `state.json` has `local_bash`, which shows a background command. Each of these is a change:

- a new `state` or `status` of the session
- an update of the bead
- a new tip of the bead branch (the `HEAD` of its worktree in `git worktree list`)
- a change of the checks of the PR
- a write to the transcript of the session or of one of its subagents

A comment or another edit of the PR is not a change. The runner expects that a subagent that works writes its transcript. Claude Code does not document this.

The limits are long because a long command, a CI wait or a wait for a gate slot can show no change. A background command has an upper limit too, because it can hang. Also, the list of tasks can be old. A session that loops and writes its transcript is never stalled. The human must stop it with `claude stop <id>`.

Each pass adds at most 5 minutes to the stall time and to the 10 minutes of "Quiet". So the time when the computer sleeps does not count.

### Documented and undocumented signals

| Signal | Status | Without it |
|---|---|---|
| `state`, `status`, `pid`, `waitingFor`, `id`, `sessionId`, `name`, `cwd` of `claude agents --json`. `--all` adds the completed background sessions. | Documented (`claude agents --help`, 2.1.358, has both options). `done` means only that the last turn finished. | No start, no stop and no removal |
| Short id in the output of `claude --bg` | Documented | Find the session by its name |
| `inFlight.tasks` in `jobs/<id>/state.json` of the Claude folder (`CLAUDE_CONFIG_DIR`, else `~/.claude`): the number of background tasks | Undocumented. The docs say that the file is not a stable interface. | A `done` session with a `pid` is not "Failed". It gets the stall limit. |
| `linkScanPath` in the same file: the path of the transcript. The runner reads the write time of that file. It also reads those of the `.jsonl` files in `<transcript path without .jsonl>/subagents`, also in its subfolders. It does not read their text. | Undocumented | The work of a subagent is not a change, so a long build can be stalled. |
| `inFlight.kinds` in the same file: the kinds of the background tasks. `local_bash` is a background command. | Undocumented | The stall limit is 180 minutes, also with a background command. |

A session at a usage limit has no documented signal of its own. If it shows `blocked`, it is `waiting`. If the reader does not show 100%, its end counts as a try.

### Usage

The runner calls the script of bead OtherTongue-cce6.2. For Claude, it uses the percentage and the reset time of the 5-hour and the weekly window. The script gives the percentage as `unknown` in 3 cases: there is no reading, the script says that the reading is old, or the reset time of the window is past. A new reading of the script comes only from a session that works.

**On demand.** A reading is current if it has a percentage and is at most 30 minutes old. If a window has no current reading, the runner runs `claude -p /usage --output-format json --no-session-persistence --safe-mode --tools ""`. This command makes no model call, and the human does nothing. The runner takes the percentage and the reset time from the lines `Current session` and `Current week (all models)` of the result text. It keeps each answer for 5 minutes. A failed answer is kept too. A saved reading of the script that is newer than the answer counts in its place. `start` and `list` run the command too.

The format of this text is not documented. A window has no reading from this command if its line does not fit. Then the reading of the script stays, and the table below applies to it. If the output shows a model call, that process does not run the command again.

| Reading | Start |
|---|---|
| A window is at or above its limit | Nothing. This stays true until the reset time, also when the reading becomes old. |
| Both windows are below their limits | Permitted |
| A window is `unknown`, and no other window is at its limit | One session as a **probe**, only if no Claude session is `busy` and no entry is `starting`. While a session is `busy`, start more only after a real reading of both windows. |

The probe rule uses `busy`, not "live": an idle terminal of the human gives no statusline reading, and must not hold the queue. Running sessions continue at a limit.

**Statusline step (optional for the queue).** The human can add the `record` command of the usage script to the statusline command in the user settings. [Usage limits](building.md#usage-limits) documents the step. An agent does not do it. With it, a working session gives a reading, and the runner runs `claude -p /usage` less often. With no reading from either source, the queue starts at most one session at a time while a session works. Then `start` and `list` show a warning.

## 7. What the runner can stop, delete and close

It checks each proof again immediately before the action. If a proof fails or is unknown, it keeps the item and logs the reason. `list` shows the reason.

| Action | Proof |
|---|---|
| **Stop a session** with `claude stop <id>` | `id` and `sessionId` in `claude agents --json --all` are equal to those of the entry, and section 6 or 8 requires the stop. The session is quiet, stalled or has no `pid`. |
| **Close a bead** | Conditions 1 to 4 of `/cleanup` step 3 hold. The result record is the check of the runner for condition 5: `result` = `ready`, `result_pr` = the merged PR and `result_after_merge` = `none`. The bead has no stack marker and was not closed before. Else the bead stays open for `/cleanup`. |
| **Remove a worktree** with the apply mode of the cleanup script | All items of "Proof for a worktree" below |
| **Remove build files** of a parked bead | Section 8 |
| **Update the primary checkout** | It is on `main` and clean. Only `git fetch` and `git pull --ff-only`. |

**Proof for a worktree.** All of these are true:

1. Checks 1 to 5 of [Check each worktree](../.claude/skills/cleanup/SKILL.md#check-each-worktree) hold. The Codex rule below replaces its question.
2. The branch tip is the head of the merged PR, or is in `origin/main`.
3. The bead has no live session (section 5).
4. No process names the folder.
5. If `scratchpad/` has files, the script archived them in a new archive folder, and the file counts are equal. These are steps 1 and 2 below the checks in [Check each worktree](../.claude/skills/cleanup/SKILL.md#check-each-worktree).

Limits and rules:

- **Never deleted:** uncommitted or unpushed work, an unknown ignored file, `scratchpad/` with no archive, and any path outside a verified worktree.
- A stopped session can leave background commands. If a process names the folder, the runner deletes nothing in it. It reports the process and does not stop it. The process list does not show a process that uses only relative paths or only has its working directory in the folder. If the system refuses to remove a folder because of such a process, the folder stays.
- **Partial removal.** A process can hold a file, and the removal then ends before all files are gone. The script stops, reports the path, and does not try again. For a worktree, `/cleanup` completes the removal. For build files, the entry still goes to `parked`, because a resumed session runs `npm ci`.
- **Codex.** The script cannot ask if a Codex session works in a folder. So it keeps the worktree in 2 cases: the bead notes name a Codex session, or a Codex process with no bead id runs. An `app-server` daemon does not count.
- **One remover.** The runner and `/cleanup` can run the script at the same time. The script takes a lock for each worktree ([Cleanup apply](building.md#cleanup-apply)).
- The runner does not delete branches, containers or images. `/cleanup` does.
- The runner writes each full path to the log before it deletes the path. In `/cleanup`, the human reads literal paths instead.

**Allowlist.** The runner can run only these commands, with fixed arguments:

| Program | Permitted |
|---|---|
| `claude` | `agents --json [--all]`, `logs <id>`, `stop <id>`, `--bg` with the shared flags, and the `-p /usage` command of "Usage" (section 6) |
| `bd` | `show`, `list`, `ready`, `history --events`, `update --append-notes`, and `close` with a reason and no `--force` |
| `gh` | `pr list`, `pr view`, `pr checks` |
| `git` | `status`, `branch --show-current`, `rev-parse`, `for-each-ref`, `merge-base`, `ls-files`, `check-ignore`, `worktree list`, `fetch`, `pull --ff-only` |
| `node` | `scripts/doctor.mjs`, `scripts/factory-status.mjs`, the usage script (OtherTongue-cce6.2) and the cleanup script (OtherTongue-cce6.3) |
| Process list | The commands in "Systems" (section 9). Each pass reads the Codex processes. Before park removes build files, it reads each process and its command line. |

It refuses each other command. [`scripts/queue-exec.mjs`](../scripts/queue-exec.mjs) lists only the commands that the runner uses now, with `gh pr diff --name-only`. A later bead adds its rows with a test. The `git` reads for build files take only a folder of the list in section 8. Bead OtherTongue-cce6.6 tests that it refuses `bd export`, `bd dolt`, `gh pr merge` and `git push`. Only two files have deletion commands: the cleanup script and its shared helper [`scripts/remove-folder.mjs`](../scripts/remove-folder.mjs). The runner has no `docker` command.

### After a merge

The step is [`scripts/queue-merge.mjs`](../scripts/queue-merge.mjs). To see a merge, the runner reads each PR of an entry that is not in the open list with `gh pr view`. If `gh` cannot resolve a number, the runner logs it and takes that PR as not merged. Each other failure of `gh` is a failed source (section 6). For the blockers with no entry, it reads the merged PRs with `gh pr list`.

The runner does these steps for each entry of the row "Closed or merged" (section 6). It also does them for each bead that blocks an entry and has a merged PR.

1. If the bead has an entry, wait until its session has no `pid`. Section 6 stops the session.
2. Fetch `origin`. If the primary checkout is a clean `main`, pull. Else report why. While this step fails, each pass tries it again. Until a fetch succeeds, start nothing. A new runner also does this step in its first pass, also when there is no merge.
3. If the bead is open, close it with the proof of the table above. The runner closes a bead only one time, also after a restart. Keep the bead open in these cases:
   - A note says "Still open".
   - The bead was closed before. Immediately before a close, the runner reads `bd history <id> --events`. A `closed` or `reopened` event keeps the bead open, also if no pass saw the close. A history that cannot be read also keeps it open.
   - The bead has no entry, and its PR merged before the blocked entry was added.
4. If the bead is closed and has a worktree, run the cleanup script for it. If the script fails or keeps the worktree, the queue continues, and `reason` of the entry says why. A bead with no entry has no `reason`. Then only `queue.log` says why, and `/cleanup` lists the worktree.
5. If the bead is closed, its entry goes to `done`. Else its entry goes to `review`, and `reason` says what is left and "use `/cleanup`". Each later pass checks the bead again. The entry goes to `done` when `/cleanup`, the human or the runner closes the bead. For an open bead with no entry, each entry that it blocks gets the reason.

In the same pass, each `blocked` entry with no open blocker goes to `queued`.

**A PR for the human.** This rule is for a `blocked`, `queued`, `parked`, `review` or `failed` entry. The entry goes to `failed` in these cases:

- Its PR is closed without a merge, and the bead has no open PR.
- The owner, a member or a collaborator of the repository requested changes on its PR.

The runner does this one time for each closed PR or request (`marked`). So `retry` and `answer` hold. It closes nothing and starts nothing.

GitHub does not let the author of a PR request changes on it. The owner is the author of the agent PRs of the owner. So for these PRs, a request for changes does not occur.

**Stack marker.** The markers are `stacked on`, `stack bottom` and `stack <bottom-id>` in the bead notes. A cleared marker also counts. If the bead has a marker, the runner omits steps 3 and 4, and `reason` says "use `/cleanup`". Step 2 still runs, so a stacked merge also updates the primary checkout. The runner does not look for children: [stacked-prs.md](stacked-prs.md) puts a marker on each layer.

## 8. Park, answer and resume

The park step is [`scripts/queue-park.mjs`](../scripts/queue-park.mjs). It does not park an entry of a closed bead or a merged PR, or a session that is `busy`.

A `waiting` entry can have an `answer` that its session did not get. The runner does not park it. When the session is quiet or has no `pid`, the runner stops it, and the entry goes to `queued` at the front.

An answer is only for a question that is older than it. A `question` record can be newer, for example because the human continued the old session. Then the runner clears the answer and uses the park rules below. The words stay in the bead notes.

A newer question with no record has no time, so the runner cannot see it. For this case, the queue prompt tells the new session to stop if the notes hold a newer question.

The runner parks each other `waiting` entry in these cases:

- **The session has no `pid`:** the runner parks it at once. Nobody can answer in the session without a restart. This occurs after a reboot. Claude Code can also end the process of a session that waited for about an hour.
- **The session is quiet, and it holds back other work:** a `queued` entry fails the start checks now. It passes all of them without the areas and the place of the waiting entry.

An entry that can start now causes no park. A `queued` entry can need two `waiting` entries out of the way before it can start, for example because its areas overlap with both. Then the runner parks neither, because it tests each `waiting` entry alone. A paused queue starts nothing, so it parks no session with a `pid`. In one pass, one `queued` entry causes at most one park.

Else the session stays open, and the human can answer with `claude attach <id>`.

**Park:**

1. Save the question in the entry. With no record, save the end of `claude logs` in `questions/` and mark the question "not structured". If there is no log, save only this mark.
2. Stop the session (section 6, "Stop"). Do this also if it has no `pid`, but not if it is lost. If the runner cannot stop the session, the entry stays `waiting`, and `reason` says why. For example, the process does not end, or a check of "Stop" refuses the command.
3. Remove the build files below. Before each worktree and each folder, check these points. If one is true, delete no more and log the reason:
   - The bead has a live session.
   - A process names the worktree. A process also counts if the runner cannot read its path under the factory root.
   - The runner is about to stop, for example after `queue.mjs stop`.
   - The entry changed, for example because of `remove`.

   If the proof of a path fails, keep that path.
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

The runner has no deletion command of its own. Only the shared remove helper of the cleanup script deletes the path, with these steps:

1. Check the proof again. Refuse a path that is not in the list.
2. If the path itself is a link, remove only the link and stop.
3. On Windows, remove the links in the path first, as in steps 1 to 3 of [Remove a worktree folder](../.claude/skills/cleanup/SKILL.md#remove-a-worktree-folder). If a link stays, stop.
4. Remove the folder. Do not follow a link. The worktree itself stays, so do not run `git worktree remove`.

**Answer.** `answer` writes the exact words and the local date to the bead, and saves them in the entry with the UTC time. It sets `tries` to 0 and moves the entry to the front as `queued`. An agent runs it only for an answer that the human gave in that chat. It accepts an entry that is `blocked`, `queued`, `parked` or `failed`, because these entries wait for a start or for the human. An entry in another state gives an error. For a `waiting` entry, the error gives the `claude attach` command.

A queue session must not answer. `answer` reads the session id of its caller from the variable `CLAUDE_CODE_SESSION_ID` (set in 2.1.358). If this id is the `sessionId` of an entry, or the changed id of its session, `answer` refuses. It logs the id, or `unknown` if the variable is not set.

The entry keeps the answer through a new try, a usage limit and `retry` (section 3, `answer`). So a session that ends before it removes the label `human` does not lose it. A new answer replaces the saved one. The bead notes keep both.

**Resume.** The runner starts a **new** session, which continues in the kept worktree. The prompt quotes the answer. It also says that the build files are gone and that the session must run `npm ci` first. If the human opened the old session again, rule 2 of section 5 applies first. Do not send the answer to the old session, because a running session refuses a relayed answer.

## 9. Start, stop and restart

**Start.** At the request of the human, `/dispatch` runs `node scripts/queue.mjs start` from the primary checkout. The human can run the same command in a terminal. `start` does these steps:

1. Run `node scripts/doctor.mjs --dispatch`. If the effort pin is overridden, stop.
2. Start `run` as a detached process with no console window. Remove the environment variables that belong to the session that calls it, but keep the settings of the user such as `CLAUDE_CONFIG_DIR`.
3. Wait until the new process holds `runner.lock`. Print its process id and the paths of the log and the output. If it does not hold the lock in 30 seconds, end that process and print an error.

If a runner works, `start` prints its process id and starts nothing.

**Risk 1: a permission check refuses the start.** `/dispatch` stops and gives the human the command for a terminal. It adds no permission rule and tries no other way. There is only one check, because the runner starts the sessions itself.

**Risk 2: the runner ends with the dispatch session.** The detached start is there to prevent this. A test (`scripts/queue-runner.test.mjs`) kills the process tree that ran `start`, and the runner stays. On Windows, a detached process also stayed after the Claude Code tool call that started it, and its child command had no window. No test ends a real dispatch session: the trial (cce6.11) must do that. If the runner ends, no work is lost: Claude Code runs the bead sessions in its own service, and the state is in `queue.json`. `list` shows that no runner works and prints the start command. The human then starts it from a terminal.

**One runner.** A new runner starts only if it gets `runner.lock` (section 3, "Locks"). No time limit takes the lock from a process that lives. Each child command has a time limit, so that a pass ends. If the runner still hangs, the human ends the process that `list` shows.

**Stop.** `node scripts/queue.mjs stop` asks the runner to end. It ends within one pass and starts nothing more. The bead sessions continue. In a terminal, Ctrl+C also ends `run`.

**After a reboot.** Nothing starts by itself. Run `start` again. Sessions from before the reboot can show as `failed`, `stopped` or `blocked`. Before its first start, the runner compares each entry with the real sessions, beads, worktrees and PRs. It starts no second session for a bead that has a live one. A `waiting` entry has no process then, so it goes to `parked` at once.

**Watch.** Use `node scripts/queue.mjs list`, `_queue/runner.out.log` and `_queue/queue.log`, for example `tail -f <factory-root>/_queue/queue.log` (PowerShell: `Get-Content <factory-root>\_queue\queue.log -Wait`). `node scripts/queue.mjs questions` shows the open questions.

### Systems

| | Windows | Linux and macOS |
|---|---|---|
| Child commands | Hide each console window | Nothing special |
| Process list and start time | PowerShell `Get-CimInstance` (`CreationDate`), also when the caller is Git Bash | `ps`. The start time on Linux is the boot id and the ticks in `/proc`, because `lstart` can move. |
| Folder removal (only in the cleanup script) | Links first, then long-path removal | Do not follow symbolic links |
| Sleep | Sessions and the runner continue after it | The same |
