---
name: review-panel
description: Run the factory review panel on a pull request or branch. Chooses reviewer agents from the changed files, runs them in parallel, merges and ranks their findings, and posts one summary comment on the PR. Use when asked to review a PR, run the panel, or before handing a PR to the human. Argument is a PR number or branch name.
---

# /review-panel <pr-number | branch>

Follow `docs/factory.md`. Reviewers report. They do not change files.

## 1. Collect the change
- For a PR: `gh pr view <n> --json number,title,body,baseRefName,headRefName,headRefOid,files,additions,deletions` and `gh pr diff <n> --name-only`.
- For a branch, run `git fetch origin`. Then run `git diff --name-only origin/main...origin/<branch>` and `git diff --shortstat origin/main...origin/<branch>`.
- The changed lines of the change are its additions plus its deletions.
- The caller gives the panel run number `<n>` (1 to 6, or higher when the human grants more rounds). Use it in the PR comment header.
- Find the bead id in the PR title, body or commits (`Refs: <id>`). Run `node scripts/bead.mjs <id>` for the acceptance criteria.
- Get the CI status of the head one time for each panel run, just before you build the brief. Reviewers do not query CI themselves. Write one line, `<ci-status>`. Use the `headRefOid` from the first bullet.
  - For a PR, run `gh pr checks <n>` and `gh pr view <n> --json headRefOid`.
  - `passed`: the `gh pr checks` exit code is 0, the list has the jobs of the `CI` workflow (for example `Rust tests` and `Web tests`), and `gh pr view` gives a `headRefOid` that equals the one from the first bullet.
  - `pending`: the exit code is 8, or the output is `no checks reported`.
  - `failed: <name and link of each failed check>`: the exit code is 1. Also list a cancelled check, and a failed check that has no run id in its link. Write its link as given. Ignore a skipped job: it is not a failure, and a normal PR has many skipped jobs. Do not write `passed` while any failed or cancelled check is in the list.
  - `no PR, no CI result`: the change is a branch with no PR.
  - Any other result (exit 0 but no `CI` workflow jobs in the list, a `headRefOid` that differs from the one in the first bullet, another exit code, or a `gh` error): write `pending: <reason>`. If the head differs, read `headRefOid` again and rebuild the brief with it.
  - A CI job can fail and then pass with no code change. A job can also fail on files that the change does not touch. In both cases, follow `docs/factory.md` hard rule 3, "Intermittent CI failures". The orchestrator does this, not a reviewer.
- Get the head commit one time, before you start the reviewers. The reviewers read the head by this SHA and do not fetch.
  - For a PR, run `git fetch origin pull/<n>/head`.
  - For a branch, run `git fetch origin`. Then run `git rev-parse origin/<branch>`. Its output is `<headRefOid>`.
  - Run `git cat-file -e <headRefOid>^{commit}`. It must succeed.
  - If it fails, read the head SHA again. Then fetch again and rebuild the brief.
- Write the diff to a file one time: `gh pr diff <n> > <diff-file>` (for a branch, `git diff origin/main...origin/<branch> > <diff-file>`). `<diff-file>` is the absolute path of `scratchpad/<id>/pr<n>-r<run>.diff`. In this file name, `<n>` is the PR number and `<run>` is the panel run number. `<id>` is the bead id without the `OtherTongue-` prefix. If the PR has no bead, `<id>` is `pr-<n>`. Make the folder first. All reviewers of the run read this file.

## 2. Choose reviewers
These rules are for panel run 1. For a later run, see [Panel runs 2 and later](#panel-runs-2-and-later).

Always: `skeptic`.

Add `code-quality` when the change has 50 or more changed lines and is not docs-only.

A **small PR** has fewer than 50 changed lines and changes a file that is not documentation. It gets no `code-quality` reviewer. Its `skeptic` does the code quality checks instead (see [Small PR brief](#small-pr-brief)).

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

An accessibility BLOCKER or MAJOR that is deferred, not fixed, becomes a bug bead with label `accessibility`: P0 for a BLOCKER, P1 for a MAJOR.

### Panel runs 2 and later
These runs check the fix, not the whole PR again.

1. Find the previous panel comment: the `## Review panel run <n>` comment with the highest number. Its `Reviewed head` line gives `<reviewed-head>`.
2. Get the fix diff. Run `git fetch origin`. Then run both commands. `<head>` is `headRefOid` and `<base>` is `baseRefName` (section 1). `<fix-file>` is the absolute path of `scratchpad/<id>/pr<n>-r<run>-fix.diff`.
   ```sh
   git log --no-merges --cherry-pick --right-only -p <reviewed-head>...<head> --not origin/<base> > <fix-file>
   git log --merges --remerge-diff -p <reviewed-head>..<head> --not origin/<base> >> <fix-file>
   ```
   The first command has three dots. It shows the new commits of the PR. It omits commits from the base and commits that a rebase copied without a change. The second command has two dots. It shows how merge conflicts were resolved. The fix diff is the content of `<fix-file>`. `--remerge-diff` needs Git 2.36 or later. If the two commands succeed but show no diff, the fix diff is empty. Continue with step 4.
3. If the comment has no `Reviewed head` line, or a command fails, do this run as run 1: the same reviewer rules and the same brief.
4. The open findings of a reviewer are the BLOCKER and MAJOR findings with its name in the previous panel comment. Such a finding stops being open only in these cases:
   - The panel rejected it. That comment lists it under `Rejected findings`.
   - The human accepted it in a logged override (`docs/factory.md` rule 12). A bead note has the human's exact words and the local date, and the Review Packet lists the finding.
   - It is an accessibility finding that became a bug bead with label `accessibility` (see the rule above this subsection). The bug bead records it.

   Any other deferred finding stays open.
5. Start only these reviewers:
   - the `skeptic`, in every run;
   - the reviewers with an open finding;
   - the reviewers whose row in the table above matches a file or content in the fix diff.

   Do not start any other reviewer. `code-quality` has no row in the table, so it runs only if it has an open finding. If the PR is a small PR now and `code-quality` does not run, add the [Small PR brief](#small-pr-brief) to the `skeptic`.

## 3. Run the reviewers in parallel
Run `date -u +%FT%TZ` before you start the reviewers, and again after the last one ends. Keep both times for the report.

Start all the reviewers in one message with the Agent tool.

Set each `description` to `<bead> panel r<N> <agent>`, for example `6l7.42 panel r2 skeptic`. `<bead>` has no `OtherTongue-` prefix. If the PR has no bead, use `pr-<number>`. `<N>` is the panel run number. See [Subagent description format](../../../docs/building.md#subagent-description-format).

In panel run 1, give each one the same short brief:

```
Review PR #<n> (<title>) in repo <owner/repo>. Base <base>, head <headRefOid>.
Bead <id>. Acceptance criteria: <list>.
CI for the head: <ci-status>. Do not run `gh pr checks`. To read a failed log, run `gh run view <run-id> --log-failed`; the run id is in its link. Do not filter the log; for a large log, follow docs/review-rules.md, "Large files and outputs".
The diff is in <diff-file>. Read it yourself. Read every changed line.
Find each changed file with Grep (^diff --git), then Read one file at a time with offset and limit.
Read nearby code as needed. For large files and outputs, follow docs/review-rules.md, "Large files and outputs".
Report in the finding format from docs/factory.md section 4. End with the VERDICT line.
Stay in your role. Do not change files. A temporary file in your folder is not a change.
Do not check out the branch. Read it with the diff file or by SHA: `git show <headRefOid>:<path>`, `git grep <pattern> <headRefOid>`. Write a large git show output to a file.
The files in the checkout can be a different commit from the head.
Do not run `git fetch`. Do not use `FETCH_HEAD`: all reviewers share it. If the head commit is missing, report that.
```

In panel runs 2 and later, give each one this brief. Fill in `<fix-file>` from section 2. List only the open findings of that reviewer.

```
Review the fix in PR #<n> (<title>) in repo <owner/repo>. Base <base>, head <headRefOid>, reviewed head <reviewed-head>.
Bead <id>. Acceptance criteria: <list>.
CI for the head: <ci-status>. Do not run `gh pr checks`. To read a failed log, run `gh run view <run-id> --log-failed`; the run id is in its link. Do not filter the log; for a large log, follow docs/review-rules.md, "Large files and outputs".
Your open findings: <each one with severity, file:line, problem and fix, or "none">
The fix diff is in <fix-file>. The full PR diff is in <diff-file>. Read the fix diff yourself. Read every changed line of it.
Read one changed file at a time with offset and limit. For large files and outputs, follow docs/review-rules.md, "Large files and outputs".
Check each open finding. If it is not fixed, report it again.
Look for new problems that the fix caused. Read nearby code as needed.
Do not review the unchanged parts of the PR again. If you see a BLOCKER or MAJOR there, report it.
Report in the finding format from docs/factory.md section 4. End with the VERDICT line.
Stay in your role. Do not change files. A temporary file in your folder is not a change.
Do not check out the branch. Read it by SHA: `git show <headRefOid>:<path>`. Write a large output to a file.
The files in the checkout can be a different commit from the head.
Do not run `git fetch`. Do not use `FETCH_HEAD`: all reviewers share it. If the head commit is missing, report that.
```

### Small PR brief
For a small PR, add these lines to the brief of the `skeptic`. Do not add them when `code-quality` runs in the same panel run.

```
This is a small PR, so the code-quality reviewer does not run. Do its checks too.
Read the "Check" list in .claude/agents/code-quality.md. Apply it to the changed code that you review.
Report these findings in your own report.
```

In the panel comment, write this reviewer as `skeptic (with code quality checks)`.

## 4. Merge the findings
1. Remove duplicates. Keep the most severe copy. Credit all reviewers who found it.
2. Sort: BLOCKER, MAJOR, MINOR, NIT. Inside each level, sort by file.
3. Check each BLOCKER and MAJOR yourself against the diff. Start with the part of `<diff-file>` for the file of the finding. Also read the parts or files that the finding names. If a finding is wrong, move it to a "Rejected" list with one line of reason. Do not drop findings silently.
4. Panel verdict: PASS if there are no BLOCKER and no MAJOR findings left. Otherwise CHANGES REQUESTED.
5. Collect the `[DEBT]` lines of all reviewers (`docs/factory.md` section 4). Remove repeats. They do not change the verdict and are not fix-round work.

## 5. Post and report
First, file each `[DEBT]` problem once with `node scripts/tool-debt.mjs file ... --from <id>` (see `--help`). Put each value in single quotes. First remove each `'` from the value. This stops the shell from running the text. Do not file a problem again if this bead already filed it, for example in an earlier panel run. If the script lists a candidate for the same problem, run `node scripts/bead.mjs <candidate-id>`. This bead already filed it if the candidate has a `discovered-from` link to this bead, or a note `seen again <date> from <id>` with the id of this bead. Then skip it. Do not use `--seen-again` for a repeat from the same bead. Exception to these skip rules: record each intermittent CI failure of a new CI run (`docs/factory.md` hard rule 3). Keep the bead ids for the comment.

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
