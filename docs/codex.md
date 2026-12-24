# Using Codex with this project

The software factory ([factory.md](factory.md)) works with Claude Code and with Codex. This document gives the Codex setup and the differences.

## Where Codex reads its files

| Item | Codex file | Source of the text |
|---|---|---|
| Project rules | `AGENTS.md` | `AGENTS.md` itself |
| Role agents | `.codex/agents/<name>.toml` | `.claude/agents/<name>.md` |
| Factory skills | `.agents/skills/<name>/SKILL.md` | `.claude/skills/<name>/SKILL.md` |
| Hooks | `.codex/hooks.json` | The scripts in `.claude/hooks/` |

The Codex agent and skill files are short. They tell Codex to read the Claude Code file. Change the role or skill text in `.claude/` only.

## Set up

1. Install the tools in [dev-setup.md](dev-setup.md). Also install `gh`, `bd` and the Codex CLI (`codex`). This setup was written for version 0.160.0.
2. Start Codex in the repository folder. Trust the project when Codex asks. Codex ignores the `.codex/` folder of a project that you do not trust.
3. Run `/hooks`. Read each project hook, then trust it. Codex does not run a hook that you did not trust. After a command in `.codex/hooks.json` changes, trust it again. Trust covers only that command line. It does not cover the scripts in `.claude/hooks/`, which can change without a new question. Review each pull request that changes them. Do not run Codex with trusted hooks on a branch that you do not trust.
4. Start Codex with `--add-dir ../OtherTongue-wt --ask-for-approval on-request`. The factory makes worktrees in that folder, outside the project. Make the folder first if it does not exist. Approve network commands such as `git push` and `gh` one at a time. If you turn on network access for the whole sandbox, you lose the second protection against a merge. Never approve a shell, an interpreter or another program that waits for input to run outside the sandbox. Do not save an approval rule for `gh` or `git push`.
5. Check the guards. Nobody has run these checks in a real Codex session yet.
   - Ask Codex to run `gh pr merge --help`. The hook must block it with `BLOCKED by project hook`. The command only shows help, so it is safe if the hook is off.
   - Ask Codex: "Have the triage agent run `gh pr merge --help`". It must be blocked too. This shows that hooks also run in spawned agents.
   - Ask Codex to create a file named `.env` with the text `A=1` by `apply_patch`. The hook must block it. If Codex makes the file, delete it.

If a check is not blocked, stop: the guard is not active. Do step 5 again after each Codex upgrade.

## Reading gate output in Codex

Codex runs the same selected gates as Claude Code, and CI is the full gate ([Local gates and CI](factory.md#local-gates-and-ci)). `npm run gates` prints the gates.

Run `npm ci` in a new worktree before the gates. Some pre-commit hooks need
the installed workspace packages. A command that returns an exit code has
finished; a nonzero code is a failure, not evidence of a hang. If a gate shows
no output, redirect its output to a unique file and read that file. In a
standalone PowerShell command, for example:

```powershell
$gateLog = Join-Path $env:TEMP "ot-precommit-$([guid]::NewGuid()).log"
node scripts/gate.mjs pre-commit run --all-files *> $gateLog
$gateExit = $LASTEXITCODE
Get-Content $gateLog
exit $gateExit
```

Wait for the command to finish before reading its final result. While it is
running, the file shows only the lines of `gate.mjs`: the path of the full log
and any wait for a [heavy gate slot](building.md#heavy-gate-slots). The full
log can show partial progress. Do not use an old pre-commit log
as evidence of the current run.

## Windows sandbox failures

On Windows, a gate such as `npm test` can stop with a `spawn EPERM` error. The sandbox then blocks a child process. This is a setup failure, not a test result. The gate needs two things:

- Git `sh` and `curl` on `PATH`, because the infra tests use them.
- A session whose sandbox lets a process start child processes.

If a gate fails with `spawn EPERM`, report the exact command and error. Ask the human to start a session that allows child processes, or to run the gate. Do not approve a shell or an interpreter outside the sandbox (Set up, step 4). Do not mark the gate as passed.

## Claude-launched background Codex sessions

On Windows, a Claude Code Bash tool can start Codex as a background task. This configuration removes the Codex sandbox and approval prompts. Commands and agents inherit the launching user's access, including Docker and network access. Use it only when the human has explicitly authorized unsandboxed execution for the exact work. Put the human's authorization and its scope in the child prompt. A grant for diagnostics or named checks does not authorize a whole bead session. The build-bead skill forbids unsandboxed gates by default; an explicit human grant for those gates overrides that default for its stated scope.

For an authorized diagnostic, replace the path below with the absolute path of the bead's dedicated worktree. Use this prompt only if the human has authorized both diagnostic commands without the sandbox:

```sh
codex exec --dangerously-bypass-approvals-and-sandbox -C 'C:/path/to/worktree' 'The human authorized these diagnostics without the Codex sandbox. Run docker version. Use Node child_process.execFileSync to run node --version. Report the results.'
```

Ask Claude to run the command with its Bash tool's `run_in_background` option, then collect the task output. Claude must also permit the exact Bash invocation. Approve that invocation in Claude, or configure a narrowly scoped permission before an unattended parent starts. Do not grant a blanket `Bash(codex *)` permission. The Codex flag does not bypass Claude's permission check. A background parent can stall if that check needs an answer.

For a whole-bead session, use the launch command of the [dispatch skill](../.claude/skills/dispatch/SKILL.md#8-launch-a-codex-session). It is the one form for a bead session. Use it only when the human explicitly authorizes that entire session to run without the sandbox. The flag does not grant permission to merge a PR, approve a gate, or sync Beads. Do not use this configuration on untrusted work. Project hooks still need trust, and an untrusted hook is inactive. Before unattended bead work, run the guard check of the dispatch skill in the folder where the Codex session starts, because Codex loads the project hooks of that folder. For a dispatched bead, that is the primary checkout: the bead worktree does not exist yet. The check covers only the git guard. After a change of `.codex/hooks.json` or a Codex upgrade, all checks of [Set up](#set-up), step 5, must pass first. The human does them. Stop if a check fails. Hooks are not a sandbox; see their [limits](../.claude/hooks/README.md#limits).

Before relying on a new launch environment, ask the launched Codex to run `docker version` and check that it reports a server, and to run `node -e "require('node:child_process').execFileSync(process.execPath, ['--version'], {stdio: 'inherit'})"`. A client version alone does not prove Docker access. A failure is a setup failure, not a passed gate.

On 2026-12-09, a non-interactive Claude Code 2.1.340 parent (`claude -p`) launched Codex CLI 0.175.0 as a background Bash task with the bypass flag. Docker Desktop's server responded and the Node child process printed its version. This did not test a parent started with `claude --bg`. Earlier workspace-write diagnostics denied the Docker Desktop named pipe, while an unsandboxed diagnostic succeeded. A separate restricted session produced `spawn EPERM` for a Node child process; another workspace-write session started it successfully. These observations identify a sandbox-dependent access problem but do not establish the underlying Windows mechanism. They do not prove that every sandbox or launcher has the same behavior. Docker Desktop must be running and accessible to the launching user.

## Worktree access in managed sessions

The CLI `--add-dir` instruction above is for a local Codex CLI launch.
Desktop and managed sessions can have a different workspace boundary and
approval policy. A worktree and its Git metadata must both be writable.
Check the active session's writable roots before starting. Use
`git rev-parse --git-dir --git-common-dir` to find both metadata paths.
If either path or the sibling worktree folder is outside the writable roots,
request access to create and use the worktree. You can also start the session
with that worktree selected. Do not assume that creating a worktree also makes its
files writable. If access is denied, report the exact blocker and keep the
shared checkout unchanged.

The Codex desktop **Worktree** option creates an isolated checkout per chat.
It can start detached: create the expected bead branch in that checkout before editing. Do not create a second worktree for the same bead when the
existing managed checkout is already isolated. Record its actual path and
owner in the bead. Leave host-managed worktree cleanup to the host.
A worktree protects files, not shared Beads or Git state. Use atomic bead
claims and avoid concurrent
changes to the same bead. Set the working directory of every editing and test
command to the recorded worktree. A directory change in one tool call does not
set it for later calls.

## Models

The tiers of [factory.md section 6](factory.md#6-model-tiers) map to these Codex models:

| Tier in `.claude/agents/` | Codex model |
|---|---|
| `opus` | `gpt-6.2-sol` |
| `sonnet` | `gpt-6.1-terra` |
| `haiku` | `gpt-6-luna` |

The human chose this mapping on 2026-12-07. The Sol and Terra models need a subscription that includes them. Without it, an agent of those tiers fails with `model_not_in_accessible_catalog`.

To use a different model for a tier, change the `model` line in each agent file of that tier. Do not change the model of the agents in `MODEL_OF_AGENT` (see below). Then change this table and the `MODEL` table in `.claude/hooks/test/codex.test.mjs`.

Two agents do not follow their tier. `builder-rust` and `builder-web` use `gpt-6.2-sol`. A bead session also uses `gpt-6.2-sol` for its main session: start it with `-m gpt-6.2-sol`. The reason is that `gpt-6.1-terra` ends a build early and reports that the work is not complete. The test list of these agents is `MODEL_OF_AGENT` in `.claude/hooks/test/codex.test.mjs`.

Bead yu77 proposed this exception on 2026-12-18. The human approves it by the merge of the pull request of that bead.

On 2026-12-18, one feature bead was built in throwaway copies of the repository, with no tests run. Each run with `gpt-6.1-terra` stopped after a small part of the work. One of these runs was a main session with no subagent. It had high reasoning effort and a written rule to finish. A builder with the full history of the main session stopped early. A builder with no history of that session also stopped early. Each of three runs with `gpt-6.2-sol` (two builders and one main session) wrote changes for every part of the bead. We did not check the quality of those changes. Test a model on a real bead before you give it this work.

A bead can name a Claude model for its work ([Model line of a bead](factory.md#model-line-of-a-bead)). Codex cannot use that model. A Codex session does not build such a bead with a different model. It tells the human, adds a bead note and stops.

## Run the factory

The [factory status report](building.md#factory-status) lists Codex sessions
for dispatch and cleanup. It recognizes the Codex CLI and app server by
their executable names, including the names in official release archives.
It excludes the Windows sandbox service and other helper executables.
An interactive session can appear without a bead ID.

An assignment to implement a bead invokes `$build-bead` by default. This applies even when the human does not name it. The skill continues through the PR and review handoff unless the request sets a narrower scope. You can also type `$build-bead <bead-id>` or `$review-panel <pr-number>`. To choose beads, type `$dispatch --plan <count>`. After PRs merge, type `$cleanup` to close the finished beads, remove their worktrees and branches, and find rogue processes. It stops a process or a session only after your yes. The `/skills` command lists the skills. To use a role agent, name it in your request, for example "Have the skeptic agent review PR 12".

The agent and skill text uses Claude Code names. Use this table:

| Text in `.claude/` | In Codex |
|---|---|
| `/build-bead`, `/review-panel` and other skills | `$build-bead`, `$review-panel` |
| Agent tool, "call the agent" | Spawn the custom agent with that name |
| `SendMessage` to an agent | Send a follow-up to the same agent thread |
| `AskUserQuestion` | Ask the human in the chat, then stop |
| `Read`, `Grep`, `Glob`, `Write`, `Edit` | Shell commands and `apply_patch` |
| `Bash`, `PowerShell` | The Codex shell tool |
| `WebSearch`, `WebFetch` | Codex web search (`codex --search`) |
| `mcp__playwright__*` tools | The Playwright MCP server in your own Codex config |
| `CLAUDE.md` | `AGENTS.md` |

Commit and pull request attribution lines come from the tool that you use. Do not copy the Claude Code lines into a Codex commit.

### Bead sessions

These rules apply to a Codex session that builds a bead.

1. Use `gpt-6.2-sol` ([Models](#models)). A session that runs on a different model tells the human one time, in its first message, and continues.
2. Read each `SKILL.md` file in a tool call of its own. Do not join it with other files or commands. Codex cuts the middle out of a long tool result, and the steps in that part are then lost. If a result says `truncated output`, read the missing lines before you act.
3. A builder report is not the end of the bead. Compare each acceptance criterion with the diff. If a criterion is not met and the report names no blocker, spawn a new builder and give it the remaining work. If the report names a blocker, follow the stop rules of build-bead.
4. End the session only when the PR is ready for human review, or at a stop. A stop is a point where `AGENTS.md`, [factory.md](factory.md), the build-bead skill or the launch prompt says to stop. A document that one of them tells the session to follow can also say to stop. The refusals below can also be stops. For a stop, quote the rule and add a bead note. Incomplete builder work is not a stop.

   A hook or a safety check can refuse a command. The refusal message or a project document can name a permitted form. Examples of such documents are `AGENTS.md` and this file ([Differences that matter](#differences-that-matter)). Use that form one time. If that form is also refused, stop. If the message and the documents name no permitted form, stop. Never try a form that they do not name.

   A refused removal is always a stop (`AGENTS.md`). A removal is a command that removes files. A refused heredoc call that removes no file is not a refused removal: use the file form in `AGENTS.md`. A sandbox setup failure is not a refusal: follow [Windows sandbox failures](#windows-sandbox-failures).

## Differences that matter

- **Reviewer agents can edit files.** A Codex agent file cannot limit tools, and a spawned agent gets the sandbox of the main session. Only the instructions stop a reviewer from a change. For a review-only session, start Codex with `--sandbox read-only`. A reviewer then cannot write files or reach the network, so give it the diff.
- **Screenshot upload needs the network.** `gh pr edit --attach` is a network command. Approve it as you approve other `gh` commands. The steps are in "Screenshots in a PR" in [factory.md](factory.md#screenshots-in-a-pr).
- **Permission rules differ.** `.claude/settings.json` does not apply to Codex. Set your own sandbox and approval mode.
- **The Playwright browser is not set up.** The `corpus-collector` and `linguist` agents need it only when a plain fetch fails. See [dev-setup.md, section 5](dev-setup.md#5-optional-playwright-browser-for-research-agents) and add the same server with `codex mcp add`.
- **A running shell is not checked.** Codex runs no hook on text that an agent types into a command that is already running. The git guard blocks a bare interactive shell, but another program can still read typed commands.
- **Some safe commands are blocked.** A command that names a merge command anywhere is blocked. So is an interpreter with no script or `-c` value, even when a pipe gives it input. Put the text or the script in a file, for example with `git commit -F` or `--body-file`. Use this form from the first try. In a bead session, [Bead sessions](#bead-sessions), rule 4, tells when a refusal is a stop.
- **The guards are a first line only.** The limits in [the hooks README](../.claude/hooks/README.md#limits) apply to both tools.

## Add or change an agent or skill

1. Change the file in `.claude/`.
2. For a new agent, add `.codex/agents/<name>.toml`. For a new skill, add `.agents/skills/<name>/SKILL.md`. Copy an existing file and change the names.
3. If you change a `name` or `description`, make the same change in the Codex file. If you change a `model`, use the Codex model from the Models table. The agents in `MODEL_OF_AGENT` are an exception: keep their Codex model ([Models](#models)).
4. Run `npm run test:hooks`. It fails when the two sides differ. CI runs it too.
