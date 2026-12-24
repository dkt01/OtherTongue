---
name: review-packet
description: Write or refresh the Review Packet at the top of a pull request body, so the human can review fast. Uses the bead, the diff, test results and the latest review-panel comment. Use after opening a PR and again after the review panel. Argument is a PR number.
---

# /review-packet <pr-number>

The packet saves the human's time. Be accurate and short. Do not sell the change.

## 1. Gather
- `gh pr view <n> --json title,body,baseRefName,headRefName,files,additions,deletions,comments`
- The diff: run `gh pr diff <n> > <file in your folder>`. Read it per changed file (`docs/factory.md`, "Large files and outputs").
- The bead: find `Refs: <id>` in commits, then `node scripts/bead.mjs <id>`.
- The latest "## Review panel" comment on the PR, if one exists.
- Test and CI status: `gh pr checks <n>`.
- Token and cost totals: after the panel, run `python -I scripts/factory-usage.py --output scratchpad/<id>/usage.csv --bead OtherTongue-<id>`. In this command, `<id>` has no `OtherTongue-` prefix. Add `--session <session-id>` for each session of the bead that the command does not find: a session started with `/review-panel <pr-number>`, or a session that worked on more than one bead. See [Factory usage](../../../docs/building.md#factory-usage).

## 2. Set the risk tier
- **high:** auth, sessions, permissions, crypto, migrations that change or delete data, infra, CI, hooks, security headers, payments of any kind, content shown to all users as verified.
- **medium:** new behavior with user impact; new dependency; change to sync or offline storage; agent prompts or skills.
- **low:** docs, tests only, refactor with no behavior change and good test cover, styling.
Give the reason in a few words.

## 2b. Native speaker
If the PR asks the native speaker a question, add a row to the top table: `| **Native speaker** | <what is asked> — <file or bead> — blocks merge / after merge |`. Add the label `needs native speaker` (`gh pr edit <n> --add-label "needs native speaker"`) only for `blocks merge`. See `docs/factory.md` section 5.

## 3. Choose "Human, look at these"
Give 1 to 5 items. Each item is `file:line — why it needs human judgment`. Choose items where:
- a product, legal, content or security decision is hidden in the code;
- the review panel disagreed or a finding was rejected;
- the code is hard to test automatically (UI feel, Telugu correctness, wording);
- a migration or irreversible step happens.
Do not list items that CI already proves.

## 4. Write

Use the template in `docs/factory.md` section 5 exactly. The table has the Status, Risk, Rounds and Bead rows. Add a `Head SHA` row for a stacked PR. Add a `Native speaker` row when the PR needs native speaker input. Then write one `###` heading for each section.

For a PR that changes ADRs, specs, rules or prompts, put one line `Self-review: <done / what was found and fixed>` in the "Review panel" section. It reports the author self-review (`docs/factory.md` section 8). Fill the `Rounds` row with the number of panel runs, the reviewer-runs, the tokens and the estimated cost. For tokens and cost, obey the rules in `docs/factory.md` section 5, "Cost data for each panel run". Do not put UTC times in the row. They go in a bead note (`docs/factory.md` section 5).

Fill "Ran only in CI" from these sources: the `CI only` list of `npm run gates`, each selected gate that could not run here, and the full end-to-end suite (a local run is only the selection). Name the reason of each, and give the CI result on the head commit (`gh pr checks <n>`). A check that is pending or failed is not evidence.

Check off an acceptance criterion only if there is evidence (a test name, a screenshot, a command output). Put each criterion that is not met in "Not tested" with the reason.

Keep any line that the existing body has above the packet. For a stacked PR above the bottom layer, the first line is `Stacked on #N (merge #N first)`. The bottom PR has no such line (`docs/stacked-prs.md`). For a stacked PR, record the reviewed head commit in the `Head SHA` row of the packet table. Put these lines first, then a blank line, then the packet.

### Verification report

A PR that changes a file under `content/` has this section (`docs/factory.md` section 5). `<base>` is the base branch of the PR.

1. In a worktree that is at the head commit of the PR, run `git fetch origin`.
2. Run `npm run content:validate -- --base "$(git merge-base origin/<base> HEAD)" > <file in your folder> 2>&1`. The merge base keeps newer changes of the base branch out of the report. If the command fails, list its errors under "Not tested".
3. Copy the lines from `Verification report` to the line before `Checked` into a `text` code block. Do not edit them. Keep a list that says `(none)`. A cell can hold backticks, so use a fence longer than the longest backtick run in the report, and three backticks or more.
4. Make the report again after each push that changes `content/`.
5. A PR body holds 65536 characters at most. If the body would be longer than 60000, post the report as PR comments. In the body, keep every line of list 1 (anomalies), with its detail lines, and link the comments.

See [Verification report](../../../docs/building.md#verification-report) for the lines. Use list 1 when you choose the items of "Human, look at these" (section 3 of this skill).

### Screenshots

For a PR that changes the UI of `apps/web`, the Screenshots section has one table for each screen: rows Light and Dark, columns Phone and Desktop, with alt text on each image. To make and upload the images, follow "Screenshots in a PR" in `docs/factory.md` section 5, with its privacy rule.

- When you refresh the packet, keep the uploaded image links of the live body. Upload again only if the screens changed.
- Do not write that screenshots are "not attached" or are on the build machine. If the upload failed, write the exact error instead.
- Delete the section for a PR with no UI change.

### Layout rules (GitHub markdown)

GitHub joins lines that have no blank line between them, and it adds a plain line that follows a list item to that item. So:

1. Put a blank line before and after every heading, table and list.
2. Put one list item on each line. Never put two items on one line.
3. Never put a plain line directly after a list. End the list with a blank line and a new heading.
4. Use `###` headings for sections. Do not start lines with bold labels such as `**Risk:**`.
5. Keep each bullet to one or two short lines. Put long detail in a PR comment and link to it.
6. Put file paths, commands and code in backticks.
7. Delete a section that does not apply (for example Screenshots for a docs-only PR). Do not write "n/a" lines.

### Set the Status row

- `In progress — <what is left>` (for example, `In progress — review panel round 1`) for a draft PR with `agent: working`.
- `Ready for human review` only when the PR meets the three conditions in `docs/factory.md` section 5. The caller marks the PR ready at the same time.
- `Escalated — open BLOCKER or MAJOR findings remain` when `round-extender` returns ESCALATE or human-granted rounds end with a BLOCKER or MAJOR. Keep this status during further fixes and list the open findings under "Review panel". Use the ready status only after a later panel passes or the human accepts the findings in a logged override, and all ready conditions hold.

### Check the PR title

The title must follow `docs/factory.md` section 5: plain English, imperative, 12 words or fewer, bead id without the `OtherTongue-` prefix in parentheses, no Conventional Commit prefix. If it does not, fix it with `gh pr edit <n> --title "..."`.

### Check before you publish

Read the body as plain text. Confirm that:

- every `###` heading has a blank line above and below it;
- no line contains two list markers (`- [x] ... - [x]` or `1. ... 2.`);
- the line after the last item of each list is blank.

## 5. Update
Write the new body to a temporary file in the scratchpad. Run `gh pr edit <n> --body-file <file>`. To upload new screenshots, add `--attach <image>` for each one and run it from the worktree root. Report the risk tier and the "Human, look at these" list.
