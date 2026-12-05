# Claude Code hooks

These hooks enforce the hard rules in [docs/factory.md](../../docs/factory.md). They need Node.js 20 or later. They have no dependencies.

| Hook | Event | What it does |
|---|---|---|
| `guard-git.mjs` | PreToolUse (Bash, PowerShell) | Blocks a commit on `main`/`master`, a push to `main`/`master`, `--no-verify` / `-n`, and `gh pr merge`. |
| `guard-secrets.mjs` | PreToolUse (Write, Edit) | Blocks text that looks like a secret (private keys, tokens, API keys, connection strings with passwords). Blocks real `.env` files. `.env.example` is allowed. |
| `check-format.mjs` | Stop | Runs `cargo fmt --check` and `npm run format:check` if those projects exist. If they fail, the agent must fix them before it stops. It runs only once for each stop, so it cannot loop. |

These hooks are a fast first line of defense. They can be worked around. The second line is pre-commit and CI (gitleaks, formatters, linters) and GitHub branch protection.

## Test

```sh
node --test .claude/hooks/test/hooks.test.mjs
```
