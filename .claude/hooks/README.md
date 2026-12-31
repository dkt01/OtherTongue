# Agent hooks (Claude Code and Codex)

Claude Code registers these hooks in `.claude/settings.json`. Codex registers them in `.codex/hooks.json` and runs them only after you trust them ([docs/codex.md](../../docs/codex.md#set-up)). In Codex, `guard-secrets` runs on `apply_patch`, and `guard-git` checks each command as bash, and on Windows also as PowerShell. In Codex, `guard-git` also blocks merge text anywhere in a command and a bare interactive shell. If a Codex guard script cannot load, it blocks the call.

These hooks enforce the hard rules in [docs/factory.md](../../docs/factory.md). They have no dependencies. The hooks and their tests need a Node.js version that `engines` in `package.json` allows.

| Hook | Event | What it does |
|---|---|---|
| `guard-git.mjs` | PreToolUse (Bash, PowerShell) | Blocks a commit on `main` or `master`. Blocks a push to `main` or `master`, and `git push --all` or `--mirror`. Blocks `--no-verify` on commit or push, `-n` on commit, and changes to `core.hooksPath`. The guard allows a read-only query of `core.hooksPath`. Use `git config core.hooksPath`, or add `--get`, `--get-all`, `-l`, `--list` or the `get` subcommand. Scope flags such as `--local` are also allowed. Put `git -C <dir>` before `config`. The guard blocks `git -c core.hooksPath=...` for any command. It blocks any other form that names the key. Examples are a new value, `--add`, `--replace-all`, `--unset`, `--unset-all`, `set` and `unset`. A redirect or a substitution after the key blocks a query that has no read flag. Example: `git config core.hooksPath 2>/dev/null`. Use `--get` instead. A backtick, bracket or brace after the key also blocks it, as in `$(git config core.hooksPath)`. `--get` avoids this block. Blocks `gh pr merge` and `gh stack merge` (also through `gh extension exec`, `gh-stack`, `gs` or a full path to `gh`). Blocks the merge URLs `pulls/<n>/merge` and `repos/<owner>/<repo>/merges` in `gh api` and `curl`. Blocks the GraphQL merge and auto-merge mutations in `gh api`. Blocks a `gh alias set` that names `stack` or `merge`. Blocks `gh alias import`, `gh stack alias`, `gh-stack alias` and `gs alias`. On Windows, blocks `git worktree remove` of a worktree that contains a junction or a symbolic link. Git deletes the files in the link target. To remove such a worktree, follow [Remove a worktree folder](../skills/cleanup/SKILL.md#remove-a-worktree-folder). On Windows, also blocks the removal if the hook cannot check the folder. This occurs if the command has no path. It occurs if `xargs` runs the command. It occurs if the path starts with `~`, or has `$`, `%`, `*` or `?`. It occurs if the path starts with `/` and not with a drive, such as `/tmp/x`. It occurs if a relative path follows a `cd` or `git -C` to a folder that does not exist, or to such a `/` path. It occurs if a relative path follows `cd -`, `popd` or a `cd` with no folder. It occurs if the path matches no folder and no worktree name. It also occurs if a folder cannot be read. Give the literal absolute path. For a folder that is already gone, use `git worktree prune`. |
| `guard-secrets.mjs` | PreToolUse (Write, Edit, MultiEdit, NotebookEdit) | Blocks text that looks like a secret: private keys, tokens, API keys, JWTs, and URLs with a password for a non-local host. Blocks `.env` and `.envrc` files. Allows `.env.example`, `.env.sample` and `.env.template`. |
| `check-format.mjs` | Stop | Runs `cargo fmt --all -- --check` if a `Cargo.toml` exists. Checks Prettier format if `package.json` has the script `format:check`. Each check runs only if a file that it checks changed ([When a format check runs](#when-a-format-check-runs)). If a check fails, the agent must fix it before it stops. A tool that is not installed is skipped. A check that does not start or does not finish in time shows a message to the user. The hook runs once for each stop. |

The `SessionStart` hook of both tools is `bd-prime.mjs` ([The beads context hook](#the-beads-context-hook)). It does not enforce a rule.

## The beads context hook

Each bd command waits for one lock on the beads database. With 8 sessions that started at the same time, plain `bd prime` took 10 seconds at the median. So `bd-prime.mjs` prints the output of `bd prime --hook-json` from a short cache.

- If the context text is longer than 9,000 characters, the hook adds one warning line at its start. Claude Code limits this text to 10,000 characters ([docs/dev-setup.md](../../docs/dev-setup.md#beads-context)). The cache holds the text without the warning.
- If the cached text is younger than 60 seconds, the hook prints it and does not run `bd`. So a session can miss a memory that was saved in the last 60 seconds. `bd memories` always reads the database.
- A session that finds a text older than 60 seconds runs `bd prime` and takes its full time. The sessions that start at the same time wait for its result.
- If there is an older text, a session waits 10 seconds at most and then prints the older text. If there is no text, it waits until the run ends. After 3 minutes, the lock of the run counts as left over, and a waiting session takes it over.
- If `bd prime` fails, the hook prints the older text and writes one warning line to stderr. With no older text, the hook fails.
- The cache is `ot-bd-prime.json` in the main `.git` folder of the repository (`git rev-parse --git-common-dir`), so all worktrees use it. It holds beads memories. Git never commits it. To force a new text, delete it.
- If the hook cannot write in the git folder, or cannot remove a left-over lock, it runs `bd prime`.
- A cached text is used only for the same value of `BEADS_DIR`. This is a variable of bd, not of this project, so [docs/configuration.md](../../docs/configuration.md) has no row for it.

Do not run `bd setup claude` or `bd setup codex` to repair this hook. bd knows only its own command text. So `bd setup claude --check` and `bd setup codex --check` report the hook as missing, and setup adds a second `SessionStart` hook. If you run setup for another reason, remove the hook that it adds. `npm run test:hooks` fails when there are two.

## When a format check runs

- The hook writes the work tree, with untracked files and without ignored files, to a git tree object. It uses a copy of the index, so your index does not change.
- After a check passes, or when no file that it checks changed, the hook saves that tree in `ot-format-check.json` in the git folder of the worktree. The next stop compares the work tree with it. A commit during a turn does not hide a change.
- With no saved tree, the hook compares with the point where the branch left the main branch (`origin/HEAD`, `origin/main` or `origin/master`). So the first stop on a branch with changes runs the check.
- A check that fails or does not finish saves nothing for itself, so it runs again at the next stop.
- If git cannot answer, the check runs. For example, there is no saved tree and the repository has none of the three `origin` references.
- `cargo fmt` runs when one of these changed: `*.rs`, `Cargo.toml`, `rustfmt.toml`, `.rustfmt.toml`, `rust-toolchain` or `rust-toolchain.toml`.
- Prettier runs unless every changed file is of a type that it never checks, such as `*.md` (`.prettierignore` excludes it), `*.rs`, `*.toml` or `*.sql`. The list is `PRETTIER_NEVER` in `check-format.mjs`. A type that is not in the list runs the check.
- Prettier gets only the changed files (`prettier --check --ignore-unknown <files>`), without deleted files and links. It does not check the other files. CI checks all files.
- The hook runs `npm run format:check`, which checks all files, if one of these changed: `.prettierrc*`, `prettier.config.*`, `.prettierignore`, `.editorconfig`, `package.json`, `package.yaml` or `package-lock.json`. It does the same if git cannot list the changed files, if Prettier is not in `node_modules`, if the project folder is not the top of the repository, or if the file names are too long for one command.
- The two checks run side by side. Each has a limit of 120 seconds. All of the hook, with its git calls, has a limit of 140 seconds, which is less than the 150 seconds of the hook entry.
- The saved file is a cache. It is not a security control. If it is damaged, the hook ignores it. To check all files, run the command of the check, such as `npm run format:check`.
- The hook checks only the project folder of the session. It does not check other worktrees.

## How `guard-git` reads a command

- It lexes the command. Text in quotes, PowerShell here-strings and bash heredocs is data, not commands. So a commit message that contains "gh pr merge" is allowed.
- Bash uses `\` as the escape character. PowerShell uses `` ` ``.
- It skips the words `command`, `builtin`, `time`, `exec`, `nohup`, `rtk` and `rtk proxy` before a command.
- It skips the wrappers `env`, `nice`, `sudo`, `timeout` and `xargs`, with their options. So it checks `timeout 60 gh pr merge 1` as `gh pr merge 1`.
- It skips the shell keywords `if`, `then`, `elif`, `else`, `do`, `while`, `until` and `!` before a command.
- It checks the command string of `bash -c`, `sh -c` (also `-lc`), `eval`, `iex`, `Invoke-Expression` and `cmd /c` with the same rules. It blocks a command with more than 5 such levels.
- It checks `Start-Process` of `gh`, `gh-stack`, `gs` or `git`, with its argument list.
- It follows `cd <dir>`, `git -C <dir>`, and `git checkout` or `git switch` inside one command. It checks the branch of the repository that the command acts on. This matters for builder agents that work in worktrees.
- It reads the branch name of a new repository that has no commit yet (an unborn branch), so a commit in a temporary repository on a branch other than `main` or `master` is allowed.

## Limits

Codex runs no hook on text typed into a command that is already running.

The hooks guard against mistakes. They are not a sandbox, and an agent can bypass them. For a commit or a push, if the hook cannot read a directory that the command changes to, it checks the session directory instead. The hooks are the first line of defense. For commits and pushes, the second line is pre-commit, CI (gitleaks, formatters, linters) and GitHub branch protection on `main`. Branch protection does not stop an agent from merging a PR if the ruleset needs 0 approvals. For merges, the hook is the only control.

### Known gaps

`guard-git` does not block these:

- `gh` or `git` that is run through a shell variable or `$(command -v gh)`.
- A PowerShell `Set-Alias` or function.
- A `gh` alias that is already in `config.yml`.
- A custom wrapper or alias name, or a wrapper that is not in the lists above.
- Another shell with a command string, such as `pwsh -Command` or `zsh -c`.
- A command that a shell reads from a pipe, a heredoc or a file, such as `echo "gh pr merge 1" | bash`.
- A PowerShell array in `@( )` as the argument list of `Start-Process`.
- A GraphQL query that is read from a file.
- A merge request from a program other than `gh` or `curl`, or a GraphQL mutation sent with `curl`.
- Merge text that is built at run time, such as `git push origin $(echo main)`.

In Codex, the merge text check blocks some of these.

On Windows, `guard-git` also does not block these deletions:

- `git worktree remove` of a worktree that gets its link earlier in the same command.
- `git worktree remove` that `find -exec` runs.
- A command other than `git worktree remove` that deletes a folder.

If `node` is missing, the hooks fail open: Claude Code and Codex both treat the error as non-blocking. The project requires a Node.js version that `engines` in `package.json` allows.

## Test

```sh
npm run test:hooks
```

The tests make temporary git repositories in the system temp folder. They use the variable `OT_HOOK_BRANCH` to set a branch without git, and `OT_HOOK_PLATFORM` to run the Windows rules on another system. The hooks read these variables only when `NODE_ENV=test`.
