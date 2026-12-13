# Retrospective: factory token efficiency, 2026-12-05 to 2026-12-09

Bead: OtherTongue-cam. Author: Claude (factory analysis).
Status: DECIDED. On 2026-12-09 the human accepted the recommendations in
section 9 (decision bead OtherTongue-h77).

## 1. Summary

- The factory delivered 96 merged PRs and closed 130 beads in 5 days.
- Claude Code used about **$520** at API list prices (section 2 tells
  what this number means). Codex used 224 M more tokens, 96% of them cached.
- Two early long sessions cost **$446 (86%)**. Each one ran for days in
  one context of up to 367 k tokens.
- One session for each bead (PR #91, bead jxl) already fixed most of this.
  Since 2026-12-08, a bead session costs **$3.80 median** ($0.60 to $11.80).
- In the bead sessions, reviewers use 45% of the cost and the main session
  uses 28%.
- Cache writes are the largest cost component (41%). Each new subagent
  writes its start context to the 1-hour cache at 2x the input price.
  More reviewer-runs mean more cache writes.
- The skeptic finds the most findings that no other reviewer finds (97 solo
  majors, 4 solo blockers). Keep it, and keep it on Opus.
- We cannot measure cost for each bead or quality after merge yet. The
  `Rounds` row has a tokens field, but 34 of 54 PRs with the row show
  `n/a`. No record links a session to a bead.

## 2. Data and limits

| Source | Scope |
|---|---|
| Claude Code transcripts (local) | 21 main sessions, 613 subagent transcripts |
| Codex rollouts (local) | 65 sessions whose working folder is this repo |
| GitHub | 107 PRs (96 merged), panel comments, Review Packets |
| Beads | 427 beads (130 closed) |
| git | 105 commits on `main` |

Limits:

- Cost is `tokens x list price` for each model. On a subscription plan, it
  is a relative measure of load on the usage limit, not a bill. Prices:
  Opus 5.5 $4/$20, Sonnet 5.5 $2/$10, Haiku 5.5 $0.10/$0.50 per M tokens.
  Cache read 0.05x, 5-minute cache write 1.25x, 1-hour cache write 2x.
- The parser counts each assistant message one time (deduplicated by
  message id across all transcripts). A continued session copies earlier
  messages and subagent transcripts; the first count of this report
  counted them twice ($5 too high, now fixed).
- The finding counts come from the reviewer tags in the panel comments
  (`[skeptic]`, `[docs-proofreader, skeptic]`). Some early comments use
  other names (`arch-backend`, `proofreader`). Runs before the panel format
  are not counted.
- The `gitBranch` field in a transcript shows the branch of the shared
  checkout, not the bead worktree. So we cannot join a transcript to a bead
  from that field.

## 3. Metrics

### 3.1 Cost by component

| Component | Cost | Share |
|---|---|---|
| Cache write | $216 | 41% |
| Output | $166 | 32% |
| Cache read | $143 | 27% |
| Uncached input | $0 | 0% |

### 3.2 Cost by agent (subagents only, $372 in total)

| Agent | Model | Runs | Cost | $/run |
|---|---|---|---|---|
| skeptic | opus | 175 | $89.3 | 0.51 |
| architect-backend | opus | 41 | $69.3 | 1.69 |
| architect-frontend | opus | 34 | $55.4 | 1.63 |
| linguist | sonnet | 55 | $29.5 | 0.54 |
| general-purpose | mixed | 9 | $24.7 | 2.74 |
| builder-web | sonnet | 20 | $22.2 | 1.11 |
| security | opus | 47 | $20.3 | 0.43 |
| legal-privacy | opus | 23 | $14.6 | 0.64 |
| pm | opus | 6 | $9.9 | 1.66 |
| ux-designer | sonnet | 3 | $9.6 | 3.21 |
| accessibility | sonnet | 19 | $8.0 | 0.42 |
| builder-rust | sonnet | 4 | $6.8 | 1.71 |
| code-quality | sonnet | 39 | $6.7 | 0.17 |
| docs-proofreader | haiku | 123 | $3.7 | 0.03 |
| round-extender | sonnet | 10 | $0.9 | 0.09 |

The architect costs include ADR and spec writing, not only reviews.

### 3.3 Reviewer yield (from panel comments)

| Reviewer | Panel runs | Blockers | Majors | Minors | Solo blockers | Solo majors |
|---|---|---|---|---|---|---|
| skeptic | 66 | 10 | 176 | 184 | 4 | 97 |
| docs-proofreader | 44 | 4 | 47 | 102 | 2 | 33 |
| architect-backend (all names) | 13+ | 2 | 61 | 53 | 1 | 23 |
| linguist | 11 | 1 | 29 | 34 | 0 | 14 |
| security | 22 | 0 | 26 | 54 | 0 | 9 |
| code-quality | 20 | 2 | 11 | 56 | 0 | 8 |
| architect-frontend (all names) | 9+ | 0 | 13 | 32 | 0 | 5 |
| legal-privacy | 5 | 0 | 4 | 18 | 0 | 3 |
| accessibility | 9 | 0 | 3 | 12 | 0 | 3 |

A "solo" finding is one that only that reviewer found. Approximate cost
for each solo major: docs-proofreader $0.11, skeptic $0.90,
code-quality $0.84, security $2.30, accessibility $2.70.

### 3.4 Rounds

- A PR has 9 reviewer-runs on average (40 PRs report the count).
- Fix rounds, from the `Rounds` row: 0 (5 PRs), 1 (13), 2 (22), 3 (4),
  4 (2), 5 (4), 9 (1), 11 (1). 42 merged PRs have no `Rounds` row. Most of
  them are older than the row.
- The PRs with the most panel runs were ADRs (#41: 12, #39: 10, #73, #22,
  #76: 7). The ADR retro (`2026-12-adr-review-cycles.md`) covers them.
- Time from open to merge: median 1.1 h, p90 14.6 h.

### 3.5 Skeptic runs that no panel comment records

There are 175 skeptic transcripts but only 66 skeptic runs in panel
comments. Gate checks, ADR reviews, decision records and cross-PR reviews
run the skeptic outside a panel, and early runs came before the panel
comment format. No run repeats in the same session. (The first draft of
this report named a repeat on PR 88. That was one transcript that a
continued session copied.) The subagent description does not always say
why a run started, so we cannot split these runs by station (T3).

## 4. Findings

F1. **Long sessions were the main cost, and that is fixed.** The early
sessions kept 300 k+ tokens of context, so each turn read and wrote a large
cache. One session for each bead keeps the main context at 90 k to 160 k.
Keep this rule. Add a guard (E6).

F2. **Reviewer-runs are now the largest part of the cost for each bead.**
Each run pays a cache write for its start context (agent prompt, CLAUDE.md,
diff). A run that finds nothing still costs this.

F3. **The skeptic is the most useful reviewer.** It finds more solo majors
than all the other reviewers together. Do not move it to a smaller model.

F4. **docs-proofreader on Haiku gives the best value.** It is cheap and
finds 33 solo majors.

F5. **security and legal-privacy on Opus give few solo findings for their
cost.** On panels they found 9 and 3 solo majors. A trial on Sonnet for
routine panel runs can test if quality stays the same (E2).

F6. **The tokens field in the Rounds row stays empty.** The platform does
not give an agent its token count, so the rule from retro P7 cannot work as
written. A script must read the local transcripts (T1).

F7. **We do not measure quality after merge.** We count findings during
review, but not escaped defects, reverts or changes the human asks for.
Without these numbers, a cut in review cost can lower quality and nobody
sees it (T4, T5).

## 5. Efficiency changes (decided in section 9)

| Id | Change | Expected effect | Quality guard |
|---|---|---|---|
| E1 | For panel runs 2 and later, start only the reviewers who had an open blocker or major, plus the skeptic. Give them the diff since the last reviewed head. | Fewer reviewer-runs in each PR (now 9 on average) | The skeptic always runs. A reviewer runs again if the fix touches its paths. |
| E2 | Trial: `security` and `legal-privacy` on Sonnet for routine panel runs. Keep Opus for auth, crypto, infra, telemetry, licence decisions and ADRs. | About 50% less cost for these two agents | Compare their findings on 10 PRs with an Opus control run before adoption. |
| E3 | Merge `code-quality` into the skeptic brief for docs-only and small (< 50 lines) PRs. | One reviewer-run fewer on small PRs | Watch the escaped-defect rate (T4). |
| E4 | Split `build-bead/SKILL.md` (23 KB) into a short core and appendices (resume path, stacks, Codex). Load an appendix only when it is needed. | A smaller start context in each bead session | Hook tests and the panel check the change. |
| E5 | Record the reason for each reviewer-run (panel run N, gate, ADR, retry), and do not start the same review again while one runs. | No duplicate runs exist (section 3.5). See section 9. | None needed. |
| E6 | Add a hook that warns when the main context goes above 200 k tokens: hand off to a new session. | Stops a return to F1 | None needed. |

## 6. Telemetry additions (decided in section 9)

| Id | Addition | Answers |
|---|---|---|
| T1 | `scripts/factory-usage.py` (prototype in this PR) becomes a factory command. It writes cost for each session, agent and bead to a local CSV. `review-packet` fills the tokens field from it. | Cost for each bead, each station, each agent |
| T2 | Link each session to its bead. At claim time, `build-bead` writes a bead note: `session <id> start <UTC>`. At handoff, it writes `session <id> end <UTC>`. | Join transcripts to beads |
| T3 | Give each subagent a fixed description format: `<bead> <station> r<N> <agent>`, for example `6l7.42 panel r2 skeptic`. The `.meta.json` file keeps it. | Cost for each panel run and station, with no guessing |
| T4 | Record escaped defects. A bug found after merge gets `--deps discovered-from:<bead>` for the bead that added it, and the label `escaped`. | Quality after merge, for each reviewer set |
| T5 | Add a hidden JSON block to each panel comment: reviewer, model, severity, finding id. After each fix round, add the result for each finding: fixed, rejected or deferred. | Reviewer precision and yield, without manual parsing |
| T6 | (Joins existing bead iq3.25.) Record human review: time from "Ready for human review" to merge, and the number of changes the human asks for. | Human time used, and the quality the human sees |

## 7. Re-evaluation schedule

A deferred bead holds each re-evaluation. The bead comes out of
`bd ready` on its date. Its acceptance criteria tell the agent to make the
next bead, deferred 2 weeks. The first re-evaluation is on 2026-12-16. It
measures the effect of PR #91 and of any proposal above that the human
adopts.

Each re-evaluation compares these numbers with the numbers in section 3:

- cost for each merged bead (median and p90), and cost for each station
- reviewer-runs and fix rounds for each PR
- solo findings and cost for each reviewer
- the escaped-defect rate ([factory.md section 11](../factory.md#11-escaped-defects))
- human change requests (when T6 exists)
- the largest session context

## 8. How to reproduce

The numbers in this report came from the prototype script in commit
5473287 (PR #111). It wrote one JSON row for each transcript: session,
agent type, model, token counts, list-price cost, maximum context and tool
counts. The current command writes a CSV without the last two fields. See
[Factory usage](../building.md#factory-usage).

The PR and bead numbers come from `gh pr list --state all --json ...` and
`bd list --all --json`.
The commands for the escaped-defect rate are in
[factory.md section 11](../factory.md#escaped-defect-rate).

## 9. Evaluation of the proposals

The data for this section: reviewer-runs grouped by PR and panel run from
the subagent descriptions (101 runs), the merged PRs under 50 changed
lines, the blocker and major findings of `security` and `legal-privacy`,
the first prompt of each bead session, and the bug beads.

| Id | Recommendation | Evidence | Saving | Quality risk |
|---|---|---|---|---|
| E1 | **Adopt, changed.** The smaller set for run 2+ is already in `build-bead` section 7. Add: each reviewer in run 2+ gets the diff since the `Reviewed head` and the list of open findings to check. A reviewer stops when it has no open finding and the fix did not touch its paths. | Runs do not get smaller: 2.8 agents and $0.85 in run 1, 2.9 and $0.78 in run 2, 2.3 and $0.90 in run 3+. Most PRs have 2 or more later runs. | About 30% of the cost of later runs, about $0.50 a PR (13% of the median bead). | Low. The skeptic still runs on every panel run. |
| E2 | **Reject.** | The panel blockers and majors of `security` were real faults: a path that escapes the content root (#108), package write access for PR jobs (#107), merge-guard bypasses (#90). The `legal-privacy` majors were licence, terms of service and consent judgments (#38, #92, #101). | About $0.20 a run. | High: a smaller model can miss these faults. Look again only if T5 data shows low yield. |
| E3 | **Adopt, low priority.** | 15 merged PRs with fewer than 50 changed lines. `code-quality` found nothing on them. | About $0.20 to $0.30 for each small PR. | Low. T4 shows if a fault gets through. |
| E4 | **Reject.** | The skill is about 6 k tokens. In a bead session of about 35 calls, it costs about $0.09 (2% of the median bead). | Too small. | A change to a skill that hooks test, and that was fixed recently, needs a panel run ($3 to $5) and can break the resume path. |
| E5 | **Reject.** | No duplicate runs exist (section 3.5). T3 records why a run starts. | None. | None. |
| E6 | **Defer.** | Since 2026-12-08 the largest main context is 78 k to 205 k; only one session went above 200 k. Claude Code compacts the context itself. | Unknown. | None. Each re-evaluation reports the largest context. Build the hook only if it grows again. |
| T1 | **Adopt, first.** | All the other telemetry needs it. The tokens field is empty on 34 of 54 PRs. | Not a saving; it measures. | None. |
| T2 | **Put into T1.** | All 11 bead sessions since 2026-12-08 give the bead id in their first prompt. T1 can read it there, so no skill change is needed. Add the bead notes only if T1 misses sessions. | | None. |
| T3 | **Adopt; small.** | Most descriptions already give the PR and run (`Panel 2 PR 54: skeptic`), but in more than 6 formats. One line in `review-panel` and `build-bead` fixes this. | | None. |
| T4 | **Adopt, first.** | It is the only check that E1 and E3 do not lower quality. 9 of 13 bug beads already have a link; add the `escaped` label and the link to the bead of the merged PR. | | None. |
| T5 | **Adopt, simpler.** | The panel comments could already be parsed for this report. The problems are reviewer names that vary (`arch-backend`, `proofreader`) and results in free text. Require agent names in the tags and a fixed end on each finding: `Fixed in fix round N`, `Rejected: <reason>` or `Deferred: <bead>`. Do not add a JSON block. | | None. |
| T6 | **Already in bead iq3.25.** | | | |

Recommended set: E1 (changed), E3, T1 with T2, T3, T4 and T5 (simpler).
Reject E2, E4 and E5. Defer E6.

Decision (human, 2026-12-09): accept the recommended set as written.
