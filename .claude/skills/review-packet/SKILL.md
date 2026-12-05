---
name: review-packet
description: Write or refresh the Review Packet at the top of a pull request body, so the human can review fast. Uses the bead, the diff, test results and the latest review-panel comment. Use after opening a PR and again after the review panel. Argument is a PR number.
---

# /review-packet <pr-number>

The packet saves the human's time. Be accurate and short. Do not sell the change.

## 1. Gather
- `gh pr view <n> --json title,body,baseRefName,headRefName,files,additions,deletions,comments`
- `gh pr diff <n>`
- The bead: find `Refs: <id>` in commits, then `bd show <id>`.
- The latest "## Review panel" comment on the PR, if one exists.
- Test and CI status: `gh pr checks <n>`.

## 2. Set the risk tier
- **high:** auth, sessions, permissions, crypto, migrations that change or delete data, infra, CI, hooks, security headers, payments of any kind, content shown to all users as verified.
- **medium:** new behavior with user impact; new dependency; change to sync or offline storage; agent prompts or skills.
- **low:** docs, tests only, refactor with no behavior change and good test cover, styling.
Give the reason in a few words.

## 3. Choose "Human, look at these"
Give 1 to 5 items. Each item is `file:line — why it needs human judgment`. Choose items where:
- a product, legal, content or security decision is hidden in the code;
- the review panel disagreed or a finding was rejected;
- the code is hard to test automatically (UI feel, Telugu correctness, wording);
- a migration or irreversible step happens.
Do not list items that CI already proves.

## 4. Write
Use the packet format in `docs/factory.md` section 5. Check off each acceptance criterion only if there is evidence (a test name, a screenshot, a command output). Put unchecked criteria in "Not tested" with the reason.

Keep any text in the existing body that is below the packet (for example "Stacked on #1"). Put that line above the packet.

## 5. Update
Write the new body to a temporary file in the scratchpad. Run `gh pr edit <n> --body-file <file>`. Report the risk tier and the "Human, look at these" list.
