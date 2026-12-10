---
name: review-panel
description: Run the factory review panel on a pull request or branch. Chooses reviewer agents from the changed files, runs them in parallel, merges and ranks their findings, and posts one summary comment on the PR. Use when asked to review a PR, run the panel, or before handing a PR to the human. Argument is a PR number or branch name.
---

# /review-panel <pr-number | branch>

Follow `docs/factory.md`. Reviewers report. They do not change files.

## 1. Collect the change
- For a PR: `gh pr view <n> --json number,title,body,baseRefName,headRefName,headRefOid,files` and `gh pr diff <n> --name-only`.
- For a branch: `git diff --name-only origin/main...<branch>`.
- The caller gives the panel run number `<n>` (1 to 6, or higher when the human grants more rounds). Use it in the PR comment header.
- Find the bead id in the PR title, body or commits (`Refs: <id>`). Run `bd show <id>` for the acceptance criteria.

## 2. Choose reviewers
Always: `code-quality`, `skeptic`.

Add a reviewer when a changed path matches:

| Path or content | Reviewer |
|---|---|
| `apps/api/**`, `**/migrations/**`, `*.rs`, `Cargo.toml` | `architect-backend` |
| `apps/web/**`, `apps/site/**`, `packages/**`, `*.svelte`, `*.ts` | `architect-frontend` |
| auth, session, permission, token, password, crypto; `infra/**`; `Dockerfile`; `.github/workflows/**`; `.claude/hooks/**`, `.claude/settings.json`; new or changed dependencies; error reporting; telemetry | `security` |
| `docs/legal/**`; telemetry; licences; fonts; TTS models; new third-party data | `legal-privacy` |
| `content/**` | `linguist` |
| `*.md`, `.claude/agents/**`, `.claude/skills/**`, user-facing strings | `docs-proofreader` |
| Setup, build, config or deploy files: `package.json`, `Cargo.toml`, `rust-toolchain.toml`, `.nvmrc`, `.github/**`, `.pre-commit-config.yaml`, `scripts/**`, `infra/**`, `Dockerfile`, `compose*.yml`, `.env.example`, `apps/api/src/config.rs`, `apps/web/vite.config.ts`, `apps/site/astro.config.mjs`, `deny.toml`, `clippy.toml`, `eslint.config.*`, `.prettierrc.json`, `.prettierignore`, `.claude/hooks/**` | `docs-proofreader` (doc coverage: hard rule 9 in `docs/factory.md`) |
| UI files with a design in `design/<id>/` | `ux-designer` |
| `*.svelte`, `*.astro`, `*.html`, `*.css` in `apps/` or `packages/`; theme or color token files; keyboard, focus and answer-checking code; user-facing strings; audio or font changes; `design/**` (the options were reviewed already at station 3, so check only what changed since) | `accessibility` |
| New behavior without new tests | `qa` |

If the PR holds an ADR that depends on a sibling ADR, check the sibling. It must have a panel PASS or be merged. Or the same PR must hold both (`docs/factory.md` section 7). If not, do not run the panel. Tell the caller.

For an ADR, check also these points. The ADR's "Decision record" field names the bead and the acceptance. An ADR proposed after 2026-12-06 has 400 lines or fewer. If the design is larger, a spec stub exists and the ADR links to it.

If only docs changed, use `docs-proofreader` and `skeptic` only. Add `accessibility` if its row matches.

Check that the `needs native speaker` label and the packet's `Native speaker` row agree with `docs/factory.md` section 5.

For panel runs 2 and later, use the smaller set in `/build-bead` section 7. Keep every reviewer whose row in the table above matches a file or content that the fix changed.

An accessibility BLOCKER or MAJOR that is deferred, not fixed, becomes a bug bead with label `accessibility`: P0 for a BLOCKER, P1 for a MAJOR.

## 3. Run the reviewers in parallel
Run `date -u +%FT%TZ` before you start the reviewers, and again after the last one ends. Keep both times for the report.

Start all the reviewers in one message with the Agent tool. Give each one the same short brief:

```
Review PR #<n> (<title>) in repo <owner/repo>. Base <base>, head <headRefOid>.
Bead <id>. Acceptance criteria: <list>.
Read the diff yourself (gh pr diff <n>). Read nearby code as needed.
Report in the finding format from docs/factory.md section 4. End with the VERDICT line.
Stay in your role. Do not change files.
Do not check out the branch. Read it with gh pr diff <n> or git show.
```

## 4. Merge the findings
1. Remove duplicates. Keep the most severe copy. Credit all reviewers who found it.
2. Sort: BLOCKER, MAJOR, MINOR, NIT. Inside each level, sort by file.
3. Check each BLOCKER and MAJOR yourself against the diff. If a finding is wrong, move it to a "Rejected" list with one line of reason. Do not drop findings silently.
4. Panel verdict: PASS if there are no BLOCKER and no MAJOR findings left. Otherwise CHANGES REQUESTED.
5. Collect the `[DEBT]` lines of all reviewers (`docs/factory.md` section 4). Remove repeats. They do not change the verdict and are not fix-round work.

## 5. Post and report
First, file each `[DEBT]` problem once with `node scripts/tool-debt.mjs file ... --from <id>` (see `--help`). Put each value in single quotes. First remove each `'` from the value. This stops the shell from running the text. Do not file a problem again if this bead already filed it, for example in an earlier panel run. If the script lists a candidate for the same problem, run `bd show <candidate-id>`. This bead already filed it if the candidate has a `discovered-from` link to this bead, or a note `seen again <date> from <id>` with the id of this bead. Then skip it. Do not use `--seen-again` for a repeat from the same bead. Keep the bead ids for the comment.

Post one PR comment (`gh pr comment <n> --body-file <file>`) in this format:

```
## Review panel run <n> — <PASS | CHANGES REQUESTED>
Reviewers: <list with each verdict>
Reviewed head: <headRefOid from section 1>
Tool debt: <bead ids filed in this run> (omit this line if none)

### Blockers
- [reviewer] file:line — problem. Fix: ...
### Majors
### Minors
### Nits (collapsed)
<details>...</details>
### Rejected findings
- [reviewer] <finding> — rejected because ...
```

Then report the verdict and the counts to the caller. Also report the cost data of this run. Give the number of reviewer-runs. Run `python -I scripts/factory-usage.py --output scratchpad/<id>/usage.csv --bead OtherTongue-<id>`. In this command, `<id>` has no `OtherTongue-` prefix. Add `--session <session-id>` for each session of the bead that the command does not find: a session started with `/review-panel <pr-number>` (this session too, if it started that way), or a session that worked on more than one bead ([Factory usage](../../../docs/building.md#factory-usage)). Report the tokens and the estimated cost as `docs/factory.md` section 5, "Cost data for each panel run", tells you. Give the UTC start and end times as full ISO times with `Z`. The caller records them (`docs/factory.md` section 5).

## 6. At the round limit
If this is panel run 3 or later and a BLOCKER or MAJOR remains, tell the caller to run `round-extender` (`docs/factory.md` rule 12). Do not label the bead `human` yourself. Skip the agent after any human override for this PR. The `/build-bead` skill (section 7, step 5) says what to do with each verdict.
