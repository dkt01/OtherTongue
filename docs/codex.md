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

1. Install Node.js 20 or later, `git`, `gh` and `bd`. See [dev-setup.md](dev-setup.md).
2. Start Codex in the repository folder. Trust the project when Codex asks. Codex ignores the `.codex/` folder of a project that you do not trust.
3. Run `/hooks`. Read each project hook, then trust it. Codex does not run a hook that you did not trust. After a hook definition changes, trust it again.
4. Check that the merge guard works. Ask Codex to run `gh pr merge --help`. The hook must block the command with the text `BLOCKED by project hook`. The command only shows help, so it is safe if the hook is off. If Codex shows the help text, stop: the guard is not active.

Do step 4 again after each Codex upgrade. The hook is the only control that stops an agent from a merge.

## Models

The tiers of [factory.md section 6](factory.md#6-model-tiers) map to these Codex models:

| Tier in `.claude/agents/` | Codex model |
|---|---|
| `opus` | `gpt-6.2-sol` |
| `sonnet` | `gpt-6.1-terra` |
| `haiku` | `gpt-6-luna` |

The human chose this mapping on 2026-12-07. Not every account can use every model. If an agent fails to start with `model_not_found`, your account does not have its model. On 2026-12-07, a test with a ChatGPT login accepted `gpt-6-luna` and rejected the other two.

To use a different model for a tier, change the `model` line in each agent file of that tier, and the `MODEL` table in `.claude/hooks/test/codex.test.mjs`.

## Run the factory

Type `$build-bead <bead-id>` or `$review-panel <pr-number>`. The `/skills` command lists the skills. To use a role agent, name it in your request, for example "Have the skeptic agent review PR 12".

The agent and skill text uses Claude Code names. Use this table:

| Text in `.claude/` | In Codex |
|---|---|
| `/build-bead`, `/review-panel` and other skills | `$build-bead`, `$review-panel` |
| Agent tool, "call the agent" | Spawn the custom agent with that name |
| `SendMessage` to an agent | Send a follow-up to the same agent thread |
| `AskUserQuestion` | Ask the human in the chat, then stop |
| `Read`, `Grep`, `Glob`, `Write`, `Edit` | Shell commands and `apply_patch` |
| `WebSearch`, `WebFetch` | Codex web search (`codex --search`) |
| `mcp__playwright__*` tools | The Playwright MCP server in your own Codex config |
| `CLAUDE.md` | `AGENTS.md` |

Commit and pull request attribution lines come from the tool that you use. Do not copy the Claude Code lines into a Codex commit.

## Differences that matter

- **Reviewer agents can edit files.** A Codex agent file cannot limit tools, and a spawned agent gets the sandbox of the main session. Only the instructions stop a reviewer from a change. For a review-only session, start Codex with `--sandbox read-only`. A reviewer then cannot write files or reach the network, so give it the diff.
- **Permission rules differ.** `.claude/settings.json` does not apply to Codex. Set your own sandbox and approval mode.
- **The Playwright browser is not set up.** The `corpus-collector` and `linguist` agents need it only when a plain fetch fails. See [dev-setup.md, section 5](dev-setup.md#5-optional-playwright-browser-for-research-agents) and add the same server with `codex mcp add`.
- **The guards are a first line only.** The limits in [the hooks README](../.claude/hooks/README.md#limits) apply to both tools.

## Add or change an agent or skill

1. Change the file in `.claude/`.
2. For a new agent, add `.codex/agents/<name>.toml`. For a new skill, add `.agents/skills/<name>/SKILL.md`. Copy an existing file and change the names.
3. If you change a `name`, `description`, `model` or `tools` line, make the same change in the Codex file.
4. Run `npm run test:hooks`. It fails when the two sides differ. CI runs it too.
