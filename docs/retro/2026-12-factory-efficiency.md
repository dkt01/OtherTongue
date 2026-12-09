# Retrospective: factory token efficiency, 2026-12-05 to 2026-12-09

Bead: OtherTongue-cam. Author: Claude (factory analysis). Status: PROPOSED.
The human decides which proposals to adopt.

## 1. Summary

- The factory delivered 96 merged PRs and closed 130 beads in 5 days.
- Claude Code used about **$525** at API list prices (section 2 tells
  what this number means). Codex used 224 M more tokens, 96% of them cached.
- Two early long sessions cost **$452 (86%)**. Each one ran for days in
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
  message id).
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

### 3.2 Cost by agent (subagents only, $376 in total)

| Agent | Model | Runs | Cost | $/run |
|---|---|---|---|---|
| skeptic | opus | 176 | $90.9 | 0.52 |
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

There are 176 skeptic transcripts but only 66 skeptic runs in panel
comments. Gate checks, ADR reviews and cross-PR reviews explain some of the
difference. Some runs repeat: for example, two identical "Skeptic review of
PR 88" runs cost $1.58 each. We cannot tell retries from planned runs
because nothing records why a run started.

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

## 5. PROPOSED efficiency changes (NOT APPROVED)

| Id | Change | Expected effect | Quality guard |
|---|---|---|---|
| E1 | For panel runs 2 and later, start only the reviewers who had an open blocker or major, plus the skeptic. Give them the diff since the last reviewed head. | Fewer reviewer-runs in each PR (now 9 on average) | The skeptic always runs. A reviewer runs again if the fix touches its paths. |
| E2 | Trial: `security` and `legal-privacy` on Sonnet for routine panel runs. Keep Opus for auth, crypto, infra, telemetry, licence decisions and ADRs. | About 50% less cost for these two agents | Compare their findings on 10 PRs with an Opus control run before adoption. |
| E3 | Merge `code-quality` into the skeptic brief for docs-only and small (< 50 lines) PRs. | One reviewer-run fewer on small PRs | Watch the escaped-defect rate (T4). |
| E4 | Split `build-bead/SKILL.md` (23 KB) into a short core and appendices (resume path, stacks, Codex). Load an appendix only when it is needed. | A smaller start context in each bead session | Hook tests and the panel check the change. |
| E5 | Record the reason for each reviewer-run (panel run N, gate, ADR, retry), and do not start the same review again while one runs. | No more duplicate runs (section 3.5) | None needed. |
| E6 | Add a hook that warns when the main context goes above 200 k tokens: hand off to a new session. | Stops a return to F1 | None needed. |

## 6. PROPOSED telemetry additions (NOT APPROVED)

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
- escaped defects and human change requests (when T4 and T6 exist)
- the largest session context

## 8. How to reproduce

```bash
python -I scripts/factory-usage.py "$HOME/.claude/projects/<project-folder>" usage.json
```

The script writes one JSON row for each transcript: session, agent type,
model, token counts, list-price cost, maximum context and tool counts.
The PR and bead numbers come from `gh pr list --state all --json ...` and
`bd list --all --json`.
