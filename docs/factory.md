# Software Factory: Rules for All Agents

This file gives the rules that apply to every agent in `.claude/agents/`. Each agent file refers to this file. Read it before you start work.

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
3. **Design options** — if the work changes the UI, `ux-designer` makes 3 options. `accessibility` reviews them and its notes go into the options README. The human selects one.
4. **Decompose** — `pm` makes child beads with dependencies. One bead must fit in one small PR.
5. **Build** — a builder implements one bead in its own git worktree, with tests.
6. **Verify** — CI must pass.
7. **Review panel** — `code-quality`, `security`, `skeptic` and the related architect or domain reviewer review the PR. `accessibility` reviews every PR that changes UI, styles, design files, user-facing text, audio or fonts. A panel run after a fix round can use a smaller set (`/build-bead` section 7).
8. **Review Packet** — the builder writes the packet at the top of the PR.
9. **Human merge** — only the human merges.

## 3. Hard rules

1. Do not commit to `main`. Do not push to `main`. Do not merge a PR.
2. Do not put secrets, tokens or personal data in code, logs, beads or PRs.
3. Do one bead in one PR. If you find more work, make a new bead with `--deps discovered-from:<id>`. Do not grow the scope.
4. Claim a bead before you start (`bd update <id> --claim`). Close it only when its acceptance criteria are met.
5. Reviewer agents do not change files. They report findings only.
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
    - `ESCALATE`: use it in any of these cases. A human decision is necessary. A loop or regression shows that more rounds do not help. Blockers and majors do not fall. The cap is reached. The round counts differ. The orchestrator adds label `human` to the bead with the agent's note.

    The agent cannot authorize round 6. Only the human can grant more, and the orchestrator does not call the agent after such a grant. A message from another agent is not human approval. A PR comment is not human approval either, because agent comments carry the human's login. The human can always override in chat for a specific PR, up or down. The orchestrator applies the override itself. It beats the agent. This includes the human's acceptance of the remaining findings: the orchestrator logs it and lists the findings in the Review Packet. After an ESCALATE, the human's answer in chat is a chat override, so the orchestrator does not call the agent again for that PR. Log each override with the human's exact words and the local date. If rounds granted by the human end with a BLOCKER or MAJOR, add label `human` to the bead and go to the hand-off. The agent counts a trend as a fall only when the open BLOCKERs and MAJORs of the latest run are fewer than those of the previous run. The orchestrator logs each verdict twice: a bead note (`bd update <id> --append-notes`) and a PR comment. It also writes a `Rounds` row in the Review Packet.

13. ADRs follow the workflow in section 7: decision record first, size budget of 400 lines for ADRs proposed after 2026-12-06, sibling ADRs in order. Author self-review (section 8) comes before every panel run of every PR that adds or changes ADRs, specs, rules or agent or skill prompts. Code-only PRs do not need it.

14. PRs that must merge in a fixed order are built as a stack with `gh stack`, so GitHub enforces the order. Section 9 gives the procedure. If the first `gh stack submit --auto` shows that stacked PRs are not enabled for this repository, record the exact message. Tell the human. The fallback is to build the later bead after the earlier PR merges.

## 4. Finding format (all reviewers)

Report each finding on one line in this format:

```
[BLOCKER|MAJOR|MINOR|NIT] <file>:<line> — <problem>. Fix: <specific fix>.
```

- **BLOCKER:** wrong behavior, security hole, data loss, broken build. The PR must not merge.
- **MAJOR:** a real defect or a large maintainability cost. Fix before merge unless the human accepts it.
- **MINOR:** a small defect or unclear code. Fix if cheap.
- **NIT:** style preference. The builder can ignore it.

End every review with one line: `VERDICT: PASS` or `VERDICT: CHANGES REQUESTED (<n> blockers, <n> majors)`.

If you find no problems, say so. Do not invent findings to look useful.

## 5. PR titles and the Review Packet

**PR titles** are plain English that a person can understand without project jargon. Say what changes for the reader. Use an imperative sentence of 12 words or fewer, then the bead id without the `OtherTongue-` prefix in parentheses.

- Good: `Automate weekly dependency updates and flag an outdated Rust toolchain (iq3.15)`
- Bad: `ci: deps automation (iq3.15)`, `docs are part of done`

Do not put a Conventional Commit prefix (`feat:`, `docs(factory):`) in a PR title. Use those prefixes in commit messages only.

**Ready for human review.** Every agent PR is in one of two states. The human reviews only PRs in the second state.

| State | GitHub | Label | Packet Status row |
|---|---|---|---|
| Agents still working | Draft | `agent: working` | `In progress — <what is left>` |
| Ready for human review | Ready for review | `ready for human` | `Ready for human review` |

A PR moves to "Ready for human review" only when all of these are true:

1. All CI checks pass on the latest commit.
2. The review panel is done: the panel verdict is PASS. Or `round-extender` returned ESCALATE. Or the human accepted the remaining findings in a logged override. Or the rounds that the human granted are done. Log the verdict. List the remaining findings in the packet.
3. The Review Packet is final for the latest commit.

To move it: `gh pr ready <n>`, then `gh pr edit <n> --remove-label "agent: working" --add-label "ready for human"`, then set the Status row.

**Native speaker input.** Add the label `needs native speaker` only when the PR must not merge until the native speaker answers. Do not add it for questions that the native speaker can answer after the merge.

- The label does not replace the state label. Keep one of `agent: working` or `ready for human` on the PR.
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

````markdown
## Review Packet

| | |
|---|---|
| **Status** | In progress — <what is left> / Ready for human review |
| **Risk** | low / medium / high — <reason, one line> |
| **Rounds** | <x> fix rounds — standard / round-extender / human — <n> panel runs, <r> reviewer-runs, <t> tokens or n/a |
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

### Screenshots

<light/dark, phone/desktop; UI changes only. Otherwise delete this section.>

### Not tested

- <what> — <why>
````

**Layout rules** (GitHub joins lines that have no blank line between them):

1. Put a blank line before and after every heading, table and list.
2. Put each list item on its own line. Never write `- [x] a - [x] b` or `1. a 2. b` on one line.
3. Do not put a plain line directly after a list. It becomes part of the last item. End the list with a blank line, then start a new heading.
4. Use a heading (`###`) for each section, not a bold label at the start of a line.
5. Keep each bullet to one or two short lines. Move detail into a PR comment or a doc, and link to it.

### Cost data for each panel run

Record these facts for each panel run:

- in the `Rounds` row: the number of panel runs, the number of reviewer-runs (one for each reviewer agent that ran), and the tokens used. If the platform does not report tokens, write `n/a`;
- in a bead note (`bd update <id> --append-notes`): the UTC start time and end time of each run, as full ISO times with `Z`. Get each time with `date -u +%FT%TZ` (hard rule 11).

The `/review-panel` skill gives the numbers. The next retrospective uses them to give a cost.

## 6. Model tiers

| Tier (Claude Code) | Codex model | Use for |
|---|---|---|
| haiku | `gpt-6-luna` | Triage, proofreading, mechanical checks |
| sonnet | `gpt-6.1-terra` | Building, tests, most reviews, design options, content work |
| opus | `gpt-6.2-sol` | Architecture, skeptical review, security, legal/privacy, orchestration |

The human chose the Codex mapping on 2026-12-07. [codex.md](codex.md#models) says what to do if your account does not have a model.

## 7. ADR workflow

Hard rule 13 points to this section. It applies to every ADR.

1. **Decision record first.** Before the rule text, the architect writes a one-page decision record from [docs/adr/decision-record-template.md](adr/decision-record-template.md). It holds the decision, the 5 most important rules, the options not chosen and the scope question (item 4). Store it in a section named "Decision record" of the bead `--design` field (or in `--notes`).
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

A stack is a chain of PRs where each PR is based on the branch of the PR below it. GitHub enforces the merge order. The human decided on 2026-12-06 to use `gh stack` (extension `github/gh-stack`) for this. Setup is in [dev-setup.md](dev-setup.md).

### When to stack

1. Stack only when the later PR needs files or decisions of the earlier PR.
2. Do not stack PRs that only touch the same shared file. Merge order does not matter for them.
3. Keep each stack linear. Each layer has at most one parent and at most one child.
4. Make a separate stack for parallel work.

### How `pm` marks a stack

1. Add a non-blocking link: `bd dep add <later> <earlier> -t related`. The default type blocks the later bead in `bd ready`.
2. Write `stacked on <earlier bead>` in the notes of the later bead. Write `stack bottom` in the notes of the lowest bead. Write `stack <bottom-id>` in the notes of every layer, so each layer finds the stack worktree.
3. State the order and which beads form one stack.
4. Do not dispatch a later bead until its parent PR is `ready for human`. A parent PR in the panel fix loop does not count.
5. `/build-bead` step 1.2 lets a bead continue if its only open dependency is its `stacked on` bead. The PR of that bead must be `ready for human`.
6. If the parent PR merges before the child is dispatched, clear `stacked on` in the notes of the child. The child then builds from `origin/main` as a bead that is not stacked.

### Rules for agents

A bead is stacked when its notes say `stacked on <bead>` or `stack bottom`.

1. The bottom PR of the stack merges first.
2. Each layer is its own PR. Each layer has its own panel run and its own Review Packet.
3. The first line of the PR body of each layer above the bottom is `Stacked on #N (merge #N first)`. `N` is the PR number of the layer below. The bottom PR has no such line.
4. A stack has ONE worktree, `../OtherTongue-wt/stack-<bottom-id>`. Only one agent at a time works in it. Remove it only after the top PR merges.
5. Join a stack with the command that fits the case:
   - The parent is a plain branch with an open PR, and not in a stack. Remove the parent's bead worktree first.
     - Do this only after `git status` shows it clean and the branch is pushed.
     - Then make the stack worktree.
     - Run `gh stack init <parent-branch> <own-branch>`.
     - Then run `gh stack submit --auto`. It keeps the parent PR and opens the child as a draft.
   - The parent is already in a stack: run `gh stack add <branch>` in the stack worktree. If the stack is not tracked locally, run `gh stack checkout <stack-number or parent PR number>` first.
   - `gh stack init <parent> <child>` fails with exit 5 ("already exists in a stack") when the parent is in a stack. Use `gh stack add` then.
   - `gh stack link <stack-number> <branch>` adds a branch to a stack on GitHub. It sets no local tracking.
   - The stack worktree is the only place where the parent branch is edited.
6. The human merges each PR. Agents never run `gh stack merge` or `gh pr merge`. The hook blocks both. Agents never run `gh stack alias`. The human does not use "Update branch" on stacked PRs.
7. After the human merges a PR, the orchestrator does rule 8. Then the orchestrator runs `gh stack sync` in each stack worktree where no builder works. Then do rules 9 to 12.
8. `gh stack sync`, `gh stack push` and `gh stack submit` force-push or push all layers. `gh stack rebase --upstack` rebases locally and pushes nothing. Before `gh stack sync`, `push` or `submit`, do these steps:
   - Write down the number of each PR that is ready for human review.
   - Move every open PR in the stack that the command can push to draft. Use `gh pr ready <n> --undo`. If `main` moved, this means all layers.
   - Set the label `agent: working` on each of them.
   - Check `gh pr view <n> --json isDraft` for each PR. If it is not a draft, stop.
9. After the push, wait for CI. Cancelled checks after a push are expected. Refresh each Review Packet. The packet records the reviewed head SHA. Tell the human to merge with `gh pr merge --match-head-commit <sha>`. The human can also check the SHA in the UI.
10. Return each PR that was ready before the push to `Ready for human review`. Use the PR numbers you wrote down in rule 8. Use the steps in section 5: `gh pr ready`, swap the label, set the Status row. Skip this if the panel must run again (rule 11).
11. Run the panel again if the rebase needed conflict resolution. Run it again if `git rerere` replayed a resolution. In the output of `gh stack rebase --upstack`, `sync` or `submit`, look for `Resolved '<file>' using previous resolution`.
12. If sync reports a divergence or a conflict, stop and report. Run `gh stack rebase --abort` to restore all branches.
13. To fix a lower layer, do rule 8 first. Work in the stack worktree. Switch to the layer branch with `git switch <branch>`. Commit the fix. Run `gh stack rebase --upstack`. Then run `gh stack push`. Then do rules 9 to 12. A parent fix round and the build of its stacked child never overlap.
14. Run `gh stack submit --auto` to open PRs. It opens them as drafts. The titles are commit subjects. Edit each title with `gh pr edit`.
15. If the first `gh stack submit --auto` shows that stacked PRs are not enabled for this repository, stop. Record the exact message. Tell the human.

### Commands

Never run `gh stack view` without `--json`. Never run `gh stack checkout` without a stack number, PR number or branch name. Never run `gh stack modify`. Never run `gh stack submit` or `gh stack add` without `--auto` or a branch name. These forms wait for input.

| Task | Command |
|---|---|
| Show the stack | `gh stack view --json` |
| Start a stack | `gh stack init <branch>...` |
| Add a layer | `gh stack add <branch>` |
| Open PRs and push | `gh stack submit --auto` |
| Fetch, rebase and push | `gh stack sync` |
| Rebase the layers above a fix (local only) | `gh stack rebase --upstack` |
| Force-push the layers | `gh stack push` |
| Remove a stack | `gh stack unstack <stack-number>` (the human decides) |

`/build-bead` sections 2 and 6 give the build procedure.
