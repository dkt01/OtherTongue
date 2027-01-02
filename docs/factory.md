# Software Factory: Rules for All Agents

This file gives the rules that apply to every agent in `.claude/agents/`. Before you start work, read the sections that your agent file, your skill or your task names. Read them by section ([Large files and outputs](#large-files-and-outputs)).

The factory works with Claude Code and with Codex. Codex users read [codex.md](codex.md) for setup, tool names and differences.

## 1. Sources of truth

| Item | Location |
|---|---|
| Plan, phases, gates | [docs/plan.md](plan.md) |
| Decisions | [docs/adr/](adr/README.md) |
| Work items | beads (`bd`). Do not use markdown TODO lists. |
| Project memory | `bd remember` / `bd memories <keyword>` |
| Human documentation | [docs/README.md](README.md) (index) |

## 2. Stations

Work moves through these stations in this sequence:

1. **Intake** — a bead exists with a description and acceptance criteria.
2. **Spec** — `pm` and an architect write the spec into the bead (`--design`). For an ADR, the architect first writes the one-page decision record (section 7).
3. **Design options** — if the work changes the UI, `ux-designer` makes 3 options. `accessibility` reviews them and its notes go into the options README. The human selects one. Exception: if the [design standard](design-standard/README.md) answers the design question, `ux-designer` applies that answer and makes no options for it. The human gave this goal for the standard on 2026-12-23: "The end goal is to generate a comprehensive design standard future ux designers will draw from and expand upon using a common design language".
4. **Decompose** — `pm` makes child beads with dependencies. One bead must fit in one small PR.
5. **Build** — a builder implements one bead in its own git worktree, with tests.
6. **Verify** — CI must pass. CI is the full gate ([Local gates and CI](#local-gates-and-ci)).
7. **Review panel** — `skeptic` and the related architect or domain reviewers review the PR. `security` reviews the changes that `/review-panel` section 2 lists. `code-quality` reviews a PR with 50 or more changed lines that is not docs-only. On a smaller code PR, `skeptic` does its checks. `accessibility` reviews every PR that changes UI, styles, design files, user-facing text, audio or fonts. A panel run after a fix round checks only the fix, with fewer reviewers (`/review-panel` section 2).
8. **Review Packet** — the agent that opens the PR writes the packet at the top of the PR.
9. **Human merge** — only the human merges.

## 3. Hard rules

1. Do not commit to `main`. Do not push to `main`. Do not merge a PR.
2. Do not put secrets, tokens or personal data in code, logs, beads or PRs.
3. Do one bead in one PR. If you find more work, make a new bead with `--deps discovered-from:<id>`. Do not grow the scope. For an escaped defect, `<id>` is the bead that added the bug, not the bead that you work on (section 11).
   - **Tool debt** is a problem in a factory tool: a skill, agent prompt, doc, script, hook, CI config, test harness or CLI use (`bd`, `gh`, `git`, an agent CLI). The tool is broken, outdated or wrong, or lacks a feature that you need. A tool that fails on files that your bead did not change also counts.
   - Record it if it forced a workaround, cost 2 or more failed attempts, blocked a gate or a bead, or was seen before. Do not record your own one-off mistake when the doc was right. Do not record a one-time outage of an outside service or a style preference. A product bug is not tool debt: make a bug bead. Never record a home-network detail.
   - To record it, run `node scripts/tool-debt.mjs file ...` (see `--help` and [building.md](building.md#factory-tool-debt)). A reviewer, or an agent that cannot write beads, reports a `[DEBT]` line instead (section 4).
   - **Intermittent CI failures** are tool debt. Use these steps for a CI job that fails and then passes with no code change. Use them also for a job that fails on files that your bead did not change. Record each intermittent failure, also when it blocks nothing:
     1. Get the run id from the check link. Read the failed log with `gh run view <run-id> --attempt <n> --log-failed`. `<n>` is the number of the attempt that failed. Without `--attempt`, `gh` shows only the latest attempt. Find the test file and the test name.
     2. If the job did not run again yet, run `gh run rerun <run-id> --failed` one time.
     3. If the rerun fails on the same test, find the cause before you record it. Record the sighting unless your PR causes the failure. A failure on the base branch without your change proves that your PR is not the cause. You do not need that proof. If your PR causes the failure, fix it in the PR. The 20-line limit below does not apply to this fix, because the PR must not merge with the failure. Do not record it as intermittent. If the rerun fails on another test, do steps 1 to 4 for that test. After the first rerun, you may run `gh run rerun <run-id> --failed` one more time for that other test.
     4. Run `node scripts/tool-debt.mjs file ...` with the test file as `--target`. Put the test name and the CI run id in `--what`. Give `--workaround` and `--from` too. A new bead also needs `--title` and `--expected`. If a candidate is about the same test, add `--seen-again <id>`. `--seen-again` raises the count and the priority: P3, then P2, then P1 from the third sighting.
     - Count each CI run one time. Before you add a sighting, look for the run id in the bead. Record each new run, also if the bead has an earlier run.
     - If all candidates are about other tests, add `--new`.
     - If the cause is a product defect, make a bug bead instead.
     - An outage of an outside service (the network, a package registry, the CI runner service) is not an intermittent CI failure. A test timeout on a slow CI machine is one.
   - Then use the workaround and continue. Fix it in your PR only if the fix is about 20 lines or less. In addition, your bead must already change that file, or must need the fix to meet its acceptance criteria. Never bypass a guard hook.
   - Put a new factory script and its test in `scripts/factory/` ([Factory files](building.md#factory-files)).
   - If it blocks a required gate or your bead, look for a workaround or a fix within that limit. If you have neither, file it with `--blocks`, stop and report. Add the label `human` to the tool-debt bead only in 2 cases. The first case: the fix needs a human decision (permissions, harness settings, secrets, spending, a safety rule). The second case: the bead is P1, blocks 2 or more beads and no agent can fix it.
4. Claim a bead before you start (`bd update <id> --claim`). Close it only when its acceptance criteria are met.
5. Reviewer agents do not change files. They report findings only. They read a branch by its full commit SHA, not by `FETCH_HEAD` ([review-rules.md](review-rules.md)).
6. If a decision belongs to the human, flag it: `bd create ... --labels human`. Then stop that line of work.
7. Telugu content is not correct until a native speaker verifies it. Do not mark content `native-verified` yourself.
8. Write all docs, bead text and agent-to-agent messages in Simplified Technical English (STE100). Use short sentences, active voice and one instruction in each sentence.
9. Keep the docs current. A PR that changes setup, build, configuration, deployment or operations must also update the matching document in the table below. If the document does not exist yet, write the part your change needs. Exception: until `docs/configuration.md` exists, list settings in `docs/building.md`. Each topic has one document; other documents link to it. A missing doc update is a MAJOR finding: fix it before merge, unless the human accepts it.

| If the PR changes | Update | Must exist by |
|---|---|---|
| Required tools or versions, first-time setup | `docs/dev-setup.md` | Gate G0 |
| npm or cargo scripts, CI jobs, quality gates | `docs/building.md` | Gate G0 |
| Dependency update process | `docs/dependencies.md` | Gate G0 |
| Environment variables or settings | `docs/configuration.md` | Gate G2 |
| Docker, Compose, Caddy, TLS, DNS, hosting | `docs/deploy.md` | Gate G2 |
| Upgrades, migrations, backups, certificates, incident steps | `docs/operations.md` | Gate G6 |
| A decision with long-term effect | a new ADR in `docs/adr/` | When the decision is made |

Add each new document to `docs/README.md`.

10. Keep temporary files in your own folder. Agents run in parallel and can share a scratch directory. Put your files in a subfolder named after your bead or PR (for example `scratchpad/iq3.7/`). Do not use generic names such as `pr-body.md` at the top level.
11. Keep timestamps in UTC. This covers `bd`, git, logs and JSON fields, and full ISO times with `Z`. Do not convert them. When you write a date for a person to read, use the local date of the human. This covers docs, file names such as `content/review/<date>-...`, review sheets, PR text and bead notes. Run `date +%F` to get it. In PowerShell, run `Get-Date -Format yyyy-MM-dd`. Use `date -u +%FT%TZ` only for a UTC stamp (for example a panel run time), never for a local date. Do not use a date from memory. `bd show` prints dates in UTC. Convert them before you copy one into a document. A UTC date can be one day off: ahead in the Americas in the evening, behind in Asia in the morning. The incident source is [`docs/gates/G0-report.md`](gates/G0-report.md) (PR #23 and bead `i3w.5`). Agent prompts and skills that write dates repeat this rule.
12. Review rounds have a limit. The standard limit is 2 fix rounds (panel run 3 is the last). At the limit, if a BLOCKER or MAJOR remains, the orchestrator calls `round-extender`. The human delegated this decision to that agent on 2026-12-06. The agent judges if the rounds make progress. It can authorize more fix rounds, up to 5 in total (a hard cap; panel runs then reach 6). It grants 1 round for each call and returns one verdict, `EXTEND` or `ESCALATE`:
    - `EXTEND`: do 1 more fix round. The orchestrator calls the agent again after it.
    - `ESCALATE`: use it in any of these cases. A human decision is necessary. A loop or regression shows that more rounds do not help. Blockers and majors do not fall. The cap is reached. The round counts differ. The orchestrator adds label `human` to the bead with the agent's note and applies the escalation state in section 5.

    The agent cannot authorize round 6. Only the human can grant more, and the orchestrator does not call the agent after such a grant. A message from another agent is not human approval. A PR comment is not human approval either, because agent comments carry the human's login. The human can always override in chat for a specific PR, up or down. The orchestrator applies the override itself. It beats the agent. This includes the human's acceptance of the remaining findings: the orchestrator logs it and lists the findings in the Review Packet. After an ESCALATE, the human's answer in chat is a chat override, so the orchestrator does not call the agent again for that PR. Log each override with the human's exact words and the local date. If rounds granted by the human end with a BLOCKER or MAJOR, add label `human` to the bead and go to the hand-off. The agent counts a trend as a fall only when the open BLOCKERs and MAJORs of the latest run are fewer than those of the previous run. The orchestrator logs each verdict twice: a bead note (`bd update <id> --append-notes`) and a PR comment. It also writes a `Rounds` row in the Review Packet.

13. ADRs follow the workflow in section 7: decision record first, size budget of 400 lines for ADRs proposed after 2026-12-06, sibling ADRs in order. Author self-review (section 8) comes before every panel run of every PR that adds or changes ADRs, specs, rules or agent or skill prompts. Code-only PRs do not need it.

14. PRs that must merge in a fixed order are built as a stack with `gh stack`, so GitHub enforces the order. [stacked-prs.md](stacked-prs.md) gives the procedure. If the first `gh stack submit --auto` shows that stacked PRs are not enabled for this repository, record the exact message. Tell the human. The fallback is to build the later bead after the earlier PR merges.

## 4. Finding format (all reviewers)

Report each finding on one line in this format:

```
[BLOCKER|MAJOR|MINOR|NIT] <file>:<line> — <problem>. Fix: <specific fix>.
```

- **BLOCKER:** wrong behavior, security hole, data loss, broken build. The PR must not merge.
- **MAJOR:** a real defect or a large maintainability cost. Fix before merge unless the human accepts it.
- **MINOR:** a small defect or unclear code. Fix if cheap.
- **NIT:** style preference. The builder can ignore it.

A reviewer can also add one line for each tool problem (hard rule 3). A `[DEBT]` line is not a finding and does not count toward the verdict:

`[DEBT] <file or tool> — <what happened>. Expected: <behavior>. Workaround: <what you did>.`

End every review with one line: `VERDICT: PASS` or `VERDICT: CHANGES REQUESTED (<n> blockers, <n> majors)`.

If you find no problems, say so. Do not invent findings to look useful.

## 5. PR titles and the Review Packet

**PR titles** are plain English that a person can understand without project jargon. Say what changes for the reader. Use an imperative sentence of 12 words or fewer, then the bead id without the `OtherTongue-` prefix in parentheses.

- Good: `Automate weekly dependency updates and flag an outdated Rust toolchain (iq3.15)`
- Bad: `ci: deps automation (iq3.15)`, `docs are part of done`

Do not put a Conventional Commit prefix (`feat:`, `docs(factory):`) in a PR title. Use those prefixes in commit messages only.

### Local gates and CI

CI is the full gate. An agent runs only the selected gates on its machine (human decisions, 2026-12-23).

1. `npm run gates` selects the gates that the changed files need ([building.md](building.md#local-gates-for-the-changed-files)). Its end-to-end gate is `npm run test:e2e:select`. Do not run the full end-to-end suite as a gate.
2. A draft PR can open after the selected gates pass. The full end-to-end suite does not have to run first. If a selected gate needs a tool or a service that is missing, first try to install or start it. If the gate still cannot run and a CI job runs it, list it under "Ran only in CI" with the reason. If no CI job runs it, stop and report.
3. A PR is marked ready only with green CI on its head commit.
4. A fix round runs only the gates that the fix needs: `npm run gates -- --base <reviewed head>`. For a stacked bead, add `--pr-base <parent-branch>`.
5. The Review Packet lists what ran only in CI.

**PR states.** Every agent PR has one state label. The human reviews ready PRs and decides what to do about findings on escalated PRs.

| State | GitHub | Label | Packet Status row |
|---|---|---|---|
| Agents still working | Draft | `agent: working` | `In progress — <what is left>` |
| Ready for human review | Ready for review | `ready for human` | `Ready for human review` |
| Escalated | Draft | `escalated: not for merge` | `Escalated — open BLOCKER or MAJOR findings remain` |

A PR moves to "Ready for human review" only when all of these are true:

1. All CI checks pass on the head commit.
2. The latest panel verdict is PASS or the human accepted the remaining findings in a logged override. Log the verdict or override and list any accepted findings in the packet.
3. The Review Packet is final for the latest commit.

Finalize the packet, run `gh pr ready <n>`, then swap the current state label for `ready for human` with one `gh pr edit` call.

**Escalation.** If `round-extender` returns ESCALATE or the human-granted rounds end with a BLOCKER or MAJOR, keep the PR in draft, swap its state label for `escalated: not for merge`, and update the packet. List the open findings under "Review panel". Apply this state even while CI is pending or failing. Keep the escalation label during further fixes. Remove it only when a later panel passes or the human accepts the remaining findings in a logged override, and all ready conditions above hold. Run `node scripts/check-pr-labels.mjs` to list open escalated PRs and detect conflicts with `ready for human`.

**Native speaker input.** Add the label `needs native speaker` only when the PR must not merge until the native speaker answers. Do not add it for questions that the native speaker can answer after the merge.

- Keep the PR's state label alongside `needs native speaker`.
- A PR that adds or changes Telugu lesson content must not merge until a native speaker verifies it, so it needs the label (hard rule 7). Exceptions:
  - `agent-checked` dictionary items show an "unverified" badge (`docs/plan.md` section 3.4), so they do not need it.
  - Draft lesson content does not need it ([ADR-0012](adr/0012-alpha-mode-draft-lessons-and-draft-audio.md) section 9). Draft lesson content is a `track`, `unit`, `lesson` or `note` record, or an `agent-checked` record that a lesson refers to. An alpha pack shows it with the banner "Draft lesson, not yet checked by a native speaker". A strict pack leaves it out.
  - Hard rule 7 stays for both exceptions. No agent marks content `native-verified`.
- Questions that can wait go in a bead. Do not add the label for them.
- Native speaker time is limited (human decision, 2026-12-06). Agents that prepare a batch ask only about doubtful dictionary items, most doubtful first. They mark high-confidence dictionary items `agent-checked` and list the rows they left out at the end of the sheet. The `linguist` agent file has the steps. This does not change hard rule 7 or the label rule above for Telugu lesson content.
- The Review Packet gets a `Native speaker` row when the PR asks the native speaker a question. The row says what is asked, where the questions are, and `blocks merge` (with the label) or `after merge` (without the label).
- The label does not stop the move to "Ready for human review". The human waits for the answers before the merge.
- The agent that applies the answers, or moves them to a bead, removes the label and the `Native speaker` row. If a question's merge status changes, update the label and the row in the same commit. If the PR is ready, the agent first runs `gh pr ready <n> --undo`. The human can also remove the label.

If an agent must push more commits after that (for example, to fix a review comment from the human), it moves the PR back first: `gh pr ready <n> --undo` and swap the labels again. Do not leave a PR marked ready while agents change it.

### Review Packet (top of every PR)

The packet must be fast to scan on GitHub. Use this layout exactly. Add the `Native speaker` row when the PR asks the native speaker a question. The `/review-packet` skill has the full rules.

**Verification report** ([ADR-0008](adr/0008-content-schema.md) section 10, question H10). The Review Packet of a PR that changes `content/` includes the verification report of the content validator. Put it in its own section, `### Verification report`. The [`/review-packet`](../.claude/skills/review-packet/SKILL.md) skill says how to make it, and what to do when it is too long for the PR body.

````markdown
## Review Packet

| | |
|---|---|
| **Status** | In progress — <what is left> / Ready for human review / Escalated — open BLOCKER or MAJOR findings remain |
| **Risk** | low / medium / high — <reason, one line> |
| **Rounds** | <x> fix rounds — standard / round-extender / human — <n> panel runs, <r> reviewer-runs, <t> tokens, <cost> estimated cost |
| **Bead** | <id> — <title> |
| **Head SHA** | <reviewed head commit> (only for a stacked PR) |
| **Native speaker** | <what is asked> — <file or bead> — blocks merge / after merge |

### What changed

- <one change per bullet, 3 bullets max>

### Acceptance criteria

- [x] <criterion> — <evidence>
- [ ] <criterion> — <why not met>

### Human, look at these

1. `<file>:<line>` — <why it needs human judgment>

### Review panel

- Self-review: <done / what was found and fixed> (only for PRs that change ADRs, specs, rules or prompts)
- <reviewer>: PASS
- <reviewer>: <finding> → <resolution>

### Verification report

<PRs that change `content/` only: the report in a `text` code block. Otherwise delete this section.>

### Screenshots

<UI changes only: one Light and Dark by Phone and Desktop table for each screen. See "Screenshots in a PR". Otherwise delete this section.>

### Ran only in CI

- <check> — <why it did not run here> — <CI result on the head commit>

### Not tested

- <what> — <why>
````

**Layout rules** (GitHub joins lines that have no blank line between them):

1. Put a blank line before and after every heading, table and list.
2. Put each list item on its own line. Never write `- [x] a - [x] b` or `1. a 2. b` on one line.
3. Do not put a plain line directly after a list. It becomes part of the last item. End the list with a blank line, then start a new heading.
4. Use a heading (`###`) for each section, not a bold label at the start of a line.
5. Keep each bullet to one or two short lines. Move detail into a PR comment or a doc, and link to it.

### Screenshots in a PR

A PR that changes the UI of `apps/web` shows screenshots in the Screenshots section. The human reviews them on GitHub. A file on your machine does not count: upload it. `gh` can upload images.

**Privacy rule** (human decision, 2026-12-10). An uploaded image is public to anyone who has its address, and `gh` cannot delete it. Upload an image only if all of these are true:

- It shows only synthetic test data: the test data of the end-to-end tests and the API stub.
- It comes from a server on localhost.
- It shows only the page. It does not show the browser window or the desktop.
- It has no personal data and no home-network detail.

If an image meets this rule, upload it. You do not need to ask the human. Do not upload a mockup image: the human has not allowed that.

**What to show.** Show each changed screen in the light and dark themes, each at phone size (360x800) and desktop size (1280x800). Use Chromium only. Show at most 3 screens (12 images) in one PR. Add forced-colors or zoom images only if the bead asks for them. `apps/site` does not need screenshots yet.

**Steps.** Run them from the root of your worktree.

1. Run `npm run screenshots -w apps/web -- --bead <id> --route <route>`. `<id>` is the bead id without the `OtherTongue-` prefix. See [PR screenshots](building.md#pr-screenshots) for the routes.
2. Open each image and look at it. Check the privacy rule.
3. Put the tables of `scratchpad/<id>/shots/packet-screenshots.md` in the Screenshots section of your body file. Keep them as markdown image links. `gh` does not upload the file of an HTML `<img>` tag.
4. Run `gh pr edit <n> --body-file <body file> --attach <image> --attach <image>`. The command of step 1 prints all the `--attach` options. `gh pr create` also takes `--attach`. An image link in the body keeps its own alt text. For an image with no link in the body, give the alt text in the option: `--attach '<image>#<alt text>'`.
5. Read the PR body (`gh pr view <n> --json body`). Each image link must start with `https://github.com/user-attachments/`. A link to `scratchpad/` means that the path in the body and the path after `--attach` differ. `gh` puts an image that the body does not link at the end of the body.

**When you write the packet again,** copy the uploaded links from the PR body that is on GitHub. Upload again only if the screens changed. Then take new screenshots and replace the tables.

**For a PR comment,** run `gh pr comment <n> --body-file <file> --attach '<image>#<alt text>'`. The alt text rule of step 4 applies. Check the links with `gh pr view <n> --json comments`.

**A screen that needs clicks** (a quiz step, the lesson end) has no route. Add `--click <name>` options to the command of step 1 ([PR screenshots](building.md#pr-screenshots)). **A special state** needs more than clicks, for example an error screen or typed text. The command cannot capture it. Write a short Playwright script in `scratchpad/<id>/` that uses the same test data, sizes and themes. Make the same table. Every such script must do these things:

- Stop if the address is not localhost. Use `assertLocalUrl` in `apps/web/e2e/lib/shots.ts`.
- Block requests to all other origins, and block service workers. `capture()` in `apps/web/e2e/lib/capture.ts` shows how.

**If the upload fails,** run the command again once. If it fails again, write the exact error in the Screenshots section. This is the only case in which a PR says that images are not attached.

### Cost data for each panel run

Record these facts for each panel run:

- in the `Rounds` row: the number of panel runs, the number of reviewer-runs (one for each reviewer agent that ran), the tokens and the estimated cost;
- in a bead note (`bd update <id> --append-notes`): the UTC start time and end time of each run, as full ISO times with `Z`. Get each time with `date -u +%FT%TZ` (hard rule 11).

Use these rules for the tokens and the estimated cost:

1. Get both numbers from `scripts/factory-usage.py` ([Factory usage](building.md#factory-usage)).
2. Write the total for the bead at that time. Do not write the number for one panel run.
3. The total covers only the sessions that the command attributes to the bead, and the sessions that you add with `--session`.
4. If a session of the bead is missing from the total, write `partial` after the tokens and after the cost.
5. If some costs are unknown, write `partial` after the cost.
6. If all costs are unknown, write `n/a` for the cost.
7. If no transcript matches, write `n/a` for the tokens and for the cost.

The `/review-panel` skill gives the numbers. The next retrospective uses them to compare costs.

## 6. Model tiers

| Tier | Use for |
|---|---|
| haiku | Triage, proofreading, mechanical checks |
| sonnet | Building, tests, most reviews, design options, content work |
| opus | Architecture, skeptical review, security, legal/privacy, orchestration |

The tier names are Claude Code models. [codex.md](codex.md#models) maps each tier to a Codex model. The builder agents are an exception: in Codex, `builder-rust` and `builder-web` use `gpt-6.2-sol`.

The session of a bead is the orchestrator of that bead. [`/dispatch`](../.claude/skills/dispatch/SKILL.md) starts each Claude Code bead session with `--model sonnet --effort medium`. The runner of the [factory queue](factory-queue.md) uses the same flags. The human decided this on 2026-12-13. A change needs a new decision of the human. The two flags replace the user default in these sessions. The variable `CLAUDE_CODE_EFFORT_LEVEL` is stronger than `--effort`. If it overrides the pinned effort, `/dispatch` launches nothing. `node scripts/doctor.mjs --dispatch` shows the pin and warns when the user default differs.

Each agent in `.claude/agents/` names its model, so the session model does not change it. An agent with no model of its own, for example `general-purpose`, takes the session model. A session that you start by hand takes your user default.

### Model line of a bead

The human can choose the model for the work of one bead. The description or the notes of the bead then have the text `Model: <name>, by human instruction <date>`. Write `<date>` as YYYY-MM-DD. The text can be alone on a line or inside a longer line. An agent adds this text only on an instruction of the human. When `pm` splits a bead that has this text, it copies the text to each new bead. This copy is not a new instruction. If two such texts name different models, use the one with the latest date. If the dates are equal, ask the human.

1. The caller of a subagent that does the work of the bead passes `model: <name>` to the Agent tool. The work is design, ADR, spec, implementation, content, fix rounds and QA of the bead. The value replaces the model in the agent file. Do not use a fork, because a fork ignores the value.
2. If a skill tells the session to do the work itself (for example a docs-only bead), the session starts a `general-purpose` subagent with that model to do the work.
3. The model line does not change the bead session. It keeps `--model sonnet --effort medium`.
4. The model line does not change the model of a reviewer. This includes each agent of the review panel, `skeptic` on a decision record, `accessibility` on design options and `round-extender`.
5. A session that cannot use the model does not do the work with a different model. It tells the human, adds a bead note with the reason and stops. A Codex session cannot use a Claude model, so [`/dispatch`](../.claude/skills/dispatch/SKILL.md) does not start a Codex session for such a bead.

## 7. ADR workflow

Hard rule 13 points to this section. It applies to every ADR.

1. **Decision record first.** Before the rule text, the architect writes a one-page decision record from [docs/adr/decision-record-template.md](adr/decision-record-template.md). It holds the decision, the 5 most important rules, the options not chosen and the scope question (item 4). Store it in a section named "Decision record" of the bead `--design` field (or in the notes). The `--design` and `--design-file` flags replace the whole field. Before you change the field, read it with `bd show <id> --json --brief-deps`. Do not use `scripts/bead.mjs` for this read, because it changes whitespace ([Beads](#beads), rule 2). Write the old text and your change to a file. Pass the file with `bd update <id> --design-file <path>`, so that the shell does not run text in backticks. To add to the notes, use `bd update <id> --append-notes`, because `--notes` replaces all notes.
2. **Simplicity check.** The orchestrator (`pm`, or the caller of `/build-bead`) calls the `skeptic` on the record. The skeptic reads only the record. It answers one question: "What can we cut?" It does not review rule text yet.
3. **Acceptance.** The human or `pm` accepts the record after the skeptic answer and the human's scope answer (item 4). Then the architect writes the detailed rule text. The text follows the record. If the text must change the decision or one of the 5 rules, update the record and ask for acceptance again.
4. **Scope question.** The record asks the human: "Can v1 be simpler?" (for example one row for each clip, or no sets). The question goes to the human with the record, not in a late panel run. `pm` labels the bead `human` until the human answers. `pm` cannot answer it. The human answers in chat or on the bead. Log the human's exact words and the local date (as in rule 12). The orchestrator writes the human's answer into the record and removes the `human` label.
5. **Size budget.** An ADR proposed after 2026-12-06 has at most 400 lines. Older ADRs keep their length. A larger design splits into a decision ADR and a spec in `docs/specs/`. The ADR PR adds a spec stub. The stub has links and the status "to be completed in bead <id>". The panel on the ADR PR reviews only the stub and the links. The bead that implements the ADR (for content, the validator bead) completes the spec. The panel reviews the full spec in the PR of that bead. The ADR links to the spec, and the spec links back.
6. **Sibling ADRs in order.** If two ADRs depend on each other, finalize the first (panel PASS, or merged) before the second goes to the panel. If this is not possible, one PR holds both.

## 8. Author self-review before the panel

The author (builder or architect) does these checks before the first panel run, and before each later one. This applies to every PR that adds or changes ADRs, specs, rules or agent or skill prompts. Code-only PRs do not need it.

1. Check each cross-reference and each number (rules, sections, IDs, bead ids). Each one must point to the right item.
2. Check each example against the rule that it shows.
3. Check that each term is spelt as in the sibling ADR or spec.
4. Test each new rule against the 3 existing rules nearest to it. They must not conflict.

Put one line in the Review Packet "Review panel" section: `Self-review: <done / what was found and fixed>`. The checklist does not find holes in a new rule. The panel does that.

## 9. Stacked PRs

A stack is a chain of PRs where each PR is based on the branch of the PR below it. The rules are in [stacked-prs.md](stacked-prs.md). Read that file only when your bead is stacked (its notes say `stacked on <bead>` or `stack bottom`), or when you mark a stack.

## 10. Sessions and agent contexts

Each model call sends the full context again. A long context costs more at each step. The work state is in beads, git and the PR, so a new agent or session can continue it.

### Rules for agents

1. Use a new agent for each fix round and each revision round. A fix round follows panel findings. A revision round follows a change request from the human or from a design review. This applies to every author agent (an agent that changes files). Start a new reviewer for each panel run.
2. Send a message to an agent only to correct or complete its current task, while it runs or waits for its own command ([build-bead](../.claude/skills/build-bead/SKILL.md) section 9, rule 6). Do not send more work to an agent that gave its final report.
3. Give a new agent the bead id, the worktree path, the base branch, and the PR number if one exists. For a fix round, also give the findings to fix. Do not paste what it can read for itself.
4. Before an author agent ends, it adds a hand-off note to the bead (`bd update <id> --append-notes`). The note has 10 lines or fewer. It says what the agent did, what it tried that failed, and each choice that a later agent must not undo, with the reason.
5. A new agent in a fix or revision round reads the hand-off notes before it changes a file.

### Large files and outputs

A large file or output is one with more than 20 000 characters. Examples are `docs/factory.md`, `docs/building.md`, `docs/deploy.md`, most specs and most ADRs. These rules limit repeated reads and unchanged context. They do not limit what you must check.

1. Read a large file by section. If you do not know the size, check it first (`wc -c <file>`). Use Grep with line numbers to find the headings or names (`^##` for a doc). Then use Read with `offset` and `limit` for the sections that you need. If you need all of the file, read it one time, in parts.
2. Do not print a whole large file in the shell, for example with `cat` or `git show <ref>:<path>`. For a file on a branch, run `git show <ref>:<path> > <file in your folder>`. Then use rule 1. In Claude Code, read a range with Read, not with `sed -n`, `head` or `tail`. Codex has no Read tool, so `sed -n '<first>,<last>p'` is its range read ([codex.md](codex.md#run-the-factory)).
3. When a tool result says `Output too large` and names a file, do not read the whole file. Search it with Grep, then Read the ranges that you need. Read every test failure and error that applies to your work.
4. For a diff, write it to a file in your folder one time (`gh pr diff <n> > <file>`), or use the file that your brief names. Find the start of each changed file with Grep (`^diff --git`). Read the diff one changed file at a time, with `offset` and `limit`. A reviewer reads every changed line. If a line exceeds the read limit, follow [Diff lines that exceed the read limit](review-rules.md#diff-lines-that-exceed-the-read-limit).
5. Do not read again a range that is still in your context.

A temporary file for rules 2 and 4 is not a change to the project (hard rules 5 and 10). [review-rules.md](review-rules.md) repeats these rules for reviewers.

### Beads

These rules apply to every agent and to the main session.

1. Read a bead with `node scripts/bead.mjs <id>...`. It prints every text field in full, without padding. It also prints the linked beads. A closed linked bead shows as its id only. Give all the ids in one command, not in a loop. Do not read a bead again while its text is in your context. Read it again only if another agent or session can have changed it, or in the first case of rule 2.
2. Use `bd show` only in these two cases:
   - You read a field before you replace it (section 7, item 1). Run `bd show <id> --json --brief-deps`. The script changes whitespace, so do not write its output back to a field.
   - You need data that the script does not print. Examples are the history of a bead (`--as-of`) and the dispatch lines that the script omits.

   Do not use `bd show --json` without `--brief-deps`. It prints the full text of each linked bead.

3. A note holds only what a later agent or the human needs and cannot read elsewhere. Examples:
   - a human decision (exact words and local date)
   - a hand-off or a blocker
   - a session line or a worktree line
   - the run times that section 5 asks for

   Do not copy a diff, test output or review findings into a note if the PR holds them. Give the PR number and the run number.

4. Do not rewrite, shorten or delete old notes, because `--notes` replaces all notes. The script summarizes old session lines. These are the lines `dispatched <time> <tool> session <id>`. The script prints only the last one. It also prints the number of lines that it omitted.

### How the human runs sessions

A session is one Claude Code or Codex conversation.

1. Use one session for each bead. In that session, run `/build-bead <id>`.
2. End the session when the PR is ready for human review, or when the bead waits for a decision.
3. For review comments or a decision, start a new session. In it, run `/build-bead <id>` again. Put your request or decision in the same message, after the id. The session continues from the PR ([`/build-bead` section 1b](../.claude/skills/build-bead/SKILL.md)). For the steps after one or more merges, run [`/cleanup`](../.claude/skills/cleanup/SKILL.md). It closes the finished beads and removes their worktrees and branches.
4. To choose work and start it, run [`/dispatch`](../.claude/skills/dispatch/SKILL.md) in a short session. `/dispatch --plan` only shows the picks. `bd ready` and `pm` also help you choose. Do not build in that session.
5. Run `node scripts/factory-status.mjs --text` to see the factory status. The report includes PRs, worktrees, branches and sessions. It changes nothing. See [Factory status](building.md#factory-status).

### Factory queue

The factory queue takes many beads in one request. The queue mode of [`/dispatch`](../.claude/skills/dispatch/SKILL.md#queue-mode) picks the beads that match the criteria of the human. Then it adds them to the queue. The runner of the queue is a script with no model call. The runner starts the bead sessions. It also cleans up, and it parks a session that has a question. [factory-queue.md](factory-queue.md) has all its rules. The queue commands and the runner are built. The trial with real sessions is not done (epic OtherTongue-cce6).

Only the runner can stop a queue session, or remove the build files of a parked bead, without a question. After a merge, it also closes a bead and removes its worktree. It can do this only with the proofs in sections 7 and 8 of that file. It never removes a container, an image or a branch: `/cleanup` does. An agent does not get this authority. The runner never merges a PR, approves a gate, runs `bd dolt push` or exports beads.

### Parallel sessions

Each bead has its own session. Each bead has its own worktree, but the beads of a stack share one. In Claude Code, two things start background sessions: the [`/dispatch`](../.claude/skills/dispatch/SKILL.md) skill, and the runner of the [factory queue](#factory-queue). `/dispatch` holds the launch commands for Claude Code and Codex, picks the beads, and checks rules 1 to 3 and 5 below.

```sh
claude agents   # list the sessions, read their state, answer their questions
```

`/dispatch status` reports each running session, its PR, and each session that stopped. A Codex session that `/dispatch` starts is a background task of the dispatcher session. Keep that session open until Codex finishes.

A background session cannot answer a permission prompt, so it stalls. Do not use the `EnterWorktree` tool in a bead session: it always prompts for a worktree outside `.claude/worktrees/`, even with an allow rule. The session makes the worktree with `git worktree add <absolute path>` and works in it with `cd` or `git -C`. If a session shows "Entering worktree" in `claude agents`, stop it and start a new one.

1. Run beads in parallel only if no blocking dependency links them. Also read their descriptions and designs. If two beads name the same file to change, do not run them in parallel.
2. Start only one session for a bead at a time. The bead claim does not stop a second session.
3. A stack has one worktree. Run only one session for each stack at a time.
4. After a merge, only one session at a time runs `gh stack sync`.
5. All sessions share your usage limits, CPU and disk. `/dispatch` runs at most 6 bead sessions unless your request gives a number. With `max=N`, the total never passes N. If a count of new sessions makes the total more than 6, it warns you, asks and waits. If it cannot ask, it starts only up to 6. The queue runner has its own maximum. It counts all bead sessions, also those that it did not start.

In Codex, open one Codex session for each bead. The same rules apply. In a sandboxed Codex session, `$dispatch` only shows the picks and the commands.

## 11. Escaped defects

An escaped defect is a bug that a merged PR added to `main`, and that someone finds after the merge. The human, a user, an agent or a CI run can find it. The number of escaped defects shows what the review panel does not catch.

These are not escaped defects:

- a bug that someone finds before the merge;
- a failure with a cause outside the repository, for example a new security advisory or a yanked dependency;
- a request for new behavior;
- a correction from the native speaker to content that was not marked `native-verified`.

A test that a merged PR added, and that fails only on a loaded machine, is an escaped defect.

### How to record one

This applies to each agent that files or triages a bug.

1. Search for an existing bead: `bd search <keywords>`.
2. Find the merged PR that added the bug. Use `git log -S "<text>" origin/main` or `git blame <file>`. The commit subject on `main` shows the bead id and the PR number, for example `(i3w.55) (#150)`. Some commits show the bead id in a `Refs:` line of the message.
3. For a new bug, make the bead with the label, the link and the metadata. `<cause-id>` is the bead that added the bug. Write its full id, for example `OtherTongue-i3w.55`.

   ```sh
   bd create "<title>" --type bug --labels escaped \
     --deps discovered-from:<cause-id> \
     --metadata '{"escaped_from":"<cause-id>"}' \
     --description "<what is wrong>. Added by PR #<n>. Found during <current-id>."
   ```

4. For a bug that has a bead already, add the same three items:

   ```sh
   bd update <id> --add-label escaped --set-metadata escaped_from=<cause-id>
   bd dep add <id> <cause-id> --type discovered-from
   ```

Rules:

- The `discovered-from` link names the bead that added the bug. Name the bead that you work on only in the description.
- If the bug bead already has a `discovered-from` link to another bead, keep it. `escaped_from` names the cause.
- `bd` has no `content-error` type. For a content error, use `--type bug` and add the label `content-error`.
- If the PR has no bead, set `escaped_from` to `PR-<n>` and add no link.
- If you cannot find the PR, do not guess. Set `escaped_from` to `unknown` and add no link.
- Two PRs that each pass alone can break `main` together. Set `escaped_from` to `merge-race`, name both PRs in the description and add no link.

### Escaped-defect rate

Each factory re-evaluation reports this rate for its period:

> escaped-defect rate = beads with the label `escaped` that were created in the period / PRs merged to `main` in the period

Do not count a bead that was closed as a duplicate. Do not count a `merge-race` bead; report that number on its own line.

Run these commands in Git Bash or another POSIX shell. `<start>` and `<end>` are UTC dates (`YYYY-MM-DD`), and the period includes both. The first command prints the escaped defects, the `merge-race` beads and the bugs that have no `escaped_from` value. The second prints the number of merged PRs.

```sh
bd list --all --limit 0 --json | node -e '
  const [start, end] = process.argv.slice(1);
  const beads = JSON.parse(require("fs").readFileSync(0, "utf8")).filter((b) => {
    const day = b.created_at.slice(0, 10);
    const duplicate =
      /^duplicate/i.test(b.close_reason ?? "") ||
      (b.dependencies ?? []).some((d) => d.type === "duplicates");
    return day >= start && day <= end && !duplicate;
  });
  const cause = (b) => b.metadata?.escaped_from;
  const show = (name, list) => {
    console.log(name + ": " + list.length);
    for (const b of list) console.log("  " + b.id, cause(b) ?? b.title);
  };
  const escaped = beads.filter((b) => b.labels?.includes("escaped"));
  show("escaped", escaped.filter((b) => cause(b) !== "merge-race"));
  show("merge-race", escaped.filter((b) => cause(b) === "merge-race"));
  show("bugs to check", beads.filter((b) => b.issue_type === "bug" && !cause(b)));
' <start> <end>

gh pr list --state merged --base main --limit 1000 --search "merged:<start>..<end>" --json number --jq length
```

- Not every bug gets a check when someone files it. Check each bug under `bugs to check`. If it is an escaped defect, record it (step 4). Then run the first command again.
- For each escaped defect, also report the PR that added it and the reviewers that ran on that PR (see its panel comments). This shows whether a smaller reviewer set lets more bugs through.
- Bugs filed before 2026-12-10 have no label. Do not start a period before that date.
