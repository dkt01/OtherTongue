# Retrospective: review cycles on PRs #36 to #44

- **Date:** 2026-12-06
- **Bead:** OtherTongue-37z
- **Status:** Analysis is final. Section 9 lists PROPOSED changes. The human has not approved any of them.

## 1. Summary

1. PRs #36 to #44 had 49 panel runs. Two PRs took 22 of them: #41 took 12 and #39 took 10.
2. Those two PRs used 62 of the 98 reviewer-runs that the posted panel comments show (63 percent).
3. Of 141 majors (blockers included), 38 came in run 1. The other 103 came in later runs. About 78 of those 103 (76 percent) were in text that the previous fix added or changed. About 22 were missed earlier. 3 were an incomplete fix.
4. The ADRs grew while they were under review. ADR-0009 grew from 353 to 736 lines and from about 6 100 to about 20 000 words. ADR-0008 grew from 655 to 1 115 lines and from about 7 200 to about 18 800 words.
5. One new rule can cost many findings. Rule 4.8.18 of ADR-0009 came in fix round 7. It then produced 6 majors in run 8, 3 in run 9 and 2 in run 10.

## 2. Method and limits

Sources:

- The panel comments on PRs #36 to #42 (`gh pr view <n> --comments`).
- The Review Packets of PRs #39, #41, #43 and #44.
- The commit lists and `git show --numstat` of the fix commits.
- `docs/factory.md` (hard rule 12), `.claude/agents/round-extender.md` (PR #42) and the bead notes of i3w.1 and i3w.7.

How the numbers were made:

- A "run" is one panel comment. A "fix round" is one fix commit after a panel run.
- Severity counts are the items in the "Blockers" and "Majors" lists of each comment. The comments merge duplicates, so these are merged findings.
- "New text" means the finding is about a rule, example or table that the previous fix added or changed. "Missed" means the text was in the earlier draft and no earlier run raised it. "Incomplete fix" means the same defect class stayed in other places after a fix.
- This classification is the reading of the comment text and the commit messages. I did not check each of the 141 majors against a diff. Treat the split as an estimate, plus or minus about 10 majors.

Data that is missing:

- **Tokens and money.** No file records them. The cost data below is a count of reviewer-runs and wall-clock time only.
- **PR #37, run 4** and **PR #38, run 3.** The comments are not on the PR. The run numbers show that the runs happened. Their findings are not counted.
- **PRs #43 and #44.** The PRs have no panel comments. Only the Review Packet gives the rounds. The packet of #43 says "3 fix rounds" and "panel run 3 passed". The two numbers disagree, because 3 fix rounds make 4 runs. I use 4 runs for #43. The packet of #44 says 2 fix rounds, but the log shows 3 fix commits. The third commit is a wording polish. I use 3 runs for #44.
- **Minors.** Minors are often packed into one bullet. The counts below are bullets, so they are a lower bound.
- **The round-extender agent.** No bead note or PR comment records a call to it. The human gave the extra rounds for #37, #39 and #41 in chat. There is no data on how the agent performs.
- **Wall-clock time.** Gaps while a PR waited for the human (for example 07:33 to 15:12 UTC on #41) are not agent time.

## 3. Question 1: runs, findings and the origin of majors

### 3.1 Panel runs and fix rounds

| PR | Bead | Panel runs | Fix rounds | Who gave rounds beyond 2 | Notes |
|---|---|---|---|---|---|
| #36 | i3w.20 | 5 | 4 | Human | Runs 4 and 5 were skeptic-only checks. |
| #37 | i3w.29 | 6 | 5 | Human | Run 4 comment is missing. |
| #38 | i3w.5 | 5 | 4 | Human | Run 3 comment is missing. Run 5 passed, then 1 commit of minors. |
| #39 | i3w.7 | 10 | 9 | Human (5, then 2, then 2) | |
| #40 | x61 | 1 | 0 | None | PASS at run 1. |
| #41 | i3w.1 | 12 | 11 | Human (5, then 2, then 2, then 2) | |
| #42 | 6d4 | 3 | 2 | None | |
| #43 | hbl | 4 | 3 | None | From the packet. |
| #44 | aev | 3 | 2 | None | From the packet. |
| Total | | 49 | 40 | | |

### 3.2 Blockers and majors in each run

Format: blockers / majors. A dash means the run does not exist or its comment is missing.

| Run | #36 | #37 | #38 | #39 | #41 | #42 |
|---|---|---|---|---|---|---|
| 1 | 0 / 3 | 0 / 6 | 0 / 6 | 1 / 9 | 0 / 9 | 0 / 4 |
| 2 | 0 / 3 | 0 / 4 | 0 / 3 | 0 / 14 | 0 / 6 | 0 / 1 |
| 3 | 0 / 1 | 0 / 5 | missing | 1 / 5 | 0 / 6 | 0 / 0 |
| 4 | 0 / 1 | missing | 0 / 1 | 0 / 8 | 2 / 5 | |
| 5 | 0 / 0 | 0 / 1 | 0 / 0 | 0 / 5 | 0 / 8 | |
| 6 | | 0 / 0 | | 0 / 2 | 0 / 3 | |
| 7 | | | | 0 / 1 | 0 / 1 | |
| 8 | | | | 0 / 2 | 0 / 6 | |
| 9 | | | | 0 / 3 | 0 / 3 | |
| 10 | | | | 0 / 0 | 0 / 2 | |
| 11 | | | | | 0 / 0 | |
| 12 | | | | | 0 / 0 | |

Notes:

- #36 run 4 is the skeptic-only check (1 major for the human). Run 5 is the PASS.
- #40 had no finding above minor.
- #43 and #44 have no per-run data.
- Total: 4 blockers and 137 majors in the posted comments. Three of the four blockers were new text from the previous fix. The fourth (#39, run 1) was in the first draft.

Minor bullets (lower bound) per run in the same comments ran from 3 to 13. In #41 they were 3, 9, 10, 5, 3, 4, 3, 13, 10, 6, 9 and 5 for runs 1 to 12. The count did not fall as the majors fell. Reviewers keep finding minors in every run.

### 3.3 Majors by origin

| PR | Majors in run 1 (first draft) | Majors in later runs | New text from the previous fix | Missed earlier | Incomplete fix |
|---|---|---|---|---|---|
| #36 | 3 | 5 | 1 | 1 | 3 |
| #37 | 6 | 10 | 8 | 2 | 0 |
| #38 | 6 | 4 | 2 | 2 | 0 |
| #39 | 10 | 41 | 30 | 11 | 0 |
| #41 | 9 | 42 | 36 | 6 | 0 |
| #42 | 4 | 1 | 1 | 0 | 0 |
| Total | 38 | 103 | 78 | 22 | 3 |

Reading of the table:

- 27 percent of all majors (38 of 141) were in the first draft and found in run 1.
- Of the later majors, 76 percent were in new text. A fix that closes a finding often adds a rule. The next run then finds a hole in that rule.
- #39 and #41 are the extreme cases. In these two PRs, 66 of 83 later majors (80 percent) were in new text.
- Run 2 of #39 had 14 majors, the highest count. The panel wrote that all run 1 fixes held. So run 2 majors were mainly in the text that run 1 fixes added.

Examples that show the pattern:

- #39, run 3 and run 4: the panel wrote that the new findings were "all in the batch-file and promotion rules" and then "again in the batch-file rules and the evidence binding". These rules came from the fixes of runs 2 and 3.
- #41, run 3: "four design gaps ... all come from the new attestation and restore parts".
- #41, runs 8 to 10: rule 4.8.18 (a record is required for each answer) came in fix round 7. It gave 6 majors in run 8, 3 in run 9 and 2 in run 10.
- #37, run 3: all 5 majors came from the letter budget that the run 2 fix added.

### 3.4 Size of the fixes

Lines added and removed in each fix commit:

| Fix after run | ADR-0008 (#39) | ADR-0009 (#41) | Majors in the next run (#39 / #41) |
|---|---|---|---|
| Draft | +655 | +353 | |
| 1 | +510 / -236 | +315 / -184 | 14 / 6 |
| 2 | +157 / -97 | +176 / -113 | 6 / 6 |
| 3 | +68 / -38 | +156 / -86 | 8 / 7 |
| 4 | +66 / -47 | +62 / -41 | 5 / 8 |
| 5 | +47 / -40 | +100 / -79 | 2 / 3 |
| 6 | +27 / -23 | +33 / -32 | 1 / 1 |
| 7 | +82 / -54 | +23 / -17 | 2 / 6 |
| 8 | +59 / -29 | +72 / -36 | 3 / 3 |
| 9 | +39 / -31 | +74 / -44 | 0 / 2 |
| 10 | | +47 / -47 | / 0 |
| 11 | | +26 / -22 | / 0 |

Reading:

- Small fixes still opened new majors. Fix 7 of #39 changed 136 lines and run 8 had 2 majors. Fix 7 of #41 changed 40 lines and run 8 had 6 majors.
- The only drop in the table that follows a simplification is #39 fix 4. Its commit message says "simplify ADR-0008 evidence rules". Majors went 8, 5, 2, 1. This is one case, not a test.

## 4. Question 2: finding classes that repeat

The class counts below are from my reading. A finding can sit in only one class here. The counts are a lower bound.

| Class | Count (majors) | Examples |
|---|---|---|
| A new rule has a hole or a bypass | about 50 | #41 runs 3 to 10 (status not tied to verdict; "no" answers lost); #39 runs 3 to 5 (answer cell frozen, evidence binding) |
| A new rule contradicts another rule in the same ADR | about 15 | #39 run 6 (bullets 4 and 5 of batch rule 5); #41 run 8 (3.10 against 4.8.18) |
| Cross-ADR seam (a rule disagrees with a sibling ADR or PR) | at least 12 | #39 run 2 (audio shape against ADR-0009); #41 run 6 (row ID `A<n>-<nn>` against `A<n>-<nnn>`); #41 run 10 (repair rule) |
| Numbering, IDs and cross-references | about 8 | #36 run 1 (label clash with batch 1); #41 run 5 (list numbered 1, 2, 3, 4, 6, 5, 6, 7, 8) |
| Over-claim or an unproven number | about 6 | #38 runs 1 and 2 (stop-rule false-alarm rates); #37 run 2 (skill report that no quiz measures) |
| First-draft gap in the design | the rest of run 1 | #41 run 1 (token and write access in one job) |

Two points:

- The same finding came back across PRs. The unpinned description tokenizer was a run 1 major on #38 and again a run 2 major on #41.
- #39 and #41 changed each other. The commit messages of f2c993a and 6032a3a on #39 say "ADR-0009 sync". Each PR edit made the other PR out of date. The two PRs were open for review at the same time.

## 5. Question 3: did reviewers duplicate each other?

Data: the tags at the start of each major, such as `[skeptic, arch-backend]`. 135 majors carry a tag.

| PR | Majors with a tag | Found by 2 or more reviewers | Share |
|---|---|---|---|
| #36 | 7 | 4 | 57 percent |
| #37 | 11 | 6 | 55 percent |
| #38 | 9 | 0 | 0 percent |
| #39 | 52 | 18 | 35 percent |
| #41 | 51 | 28 | 55 percent |
| #42 | 5 | 0 | 0 percent |
| Total | 135 | 56 | 41 percent |

Findings found by only one reviewer, by name (all PRs): skeptic 40, architect-backend about 23, linguist 6, security 4, docs-proofreader 3, legal-privacy 1, accessibility 1.

Reading:

- Overlap is real but it is not waste. The skeptic and `architect-backend` agree on 41 percent of the majors. The orchestrator merges them, so the human reads each finding once.
- The skeptic is the main source of unique majors. Removing any other reviewer from the later runs would have lost fewer findings. `build-bead` step 4 already limits runs 2 and later to the skeptic and the reviewers who raised a major. The data shows this rule was followed: #41 used 3 or 4 reviewers in runs 2 to 6 and 2 reviewers in runs 7 to 12.
- Severity disagreed in the late runs. In #41 runs 9 and 10, the skeptic called a finding a major. `security` and `architect-backend` rated the same finding a minor. The fix for the run 10 majors took about two sentences, as the run 10 comment says.

## 6. Question 4: was the scope too big?

Facts:

| ADR | Lines at first push | Lines at merge | Words at first push | Words at merge |
|---|---|---|---|---|
| ADR-0006 (#38) | 291 | 378 | about 4 700 | about 7 300 |
| ADR-0008 (#39) | 655 | 1 115 | about 7 200 | about 18 800 |
| ADR-0009 (#41) | 353 | 736 | about 6 100 | about 20 000 |

- `docs/adr/template.md` asks for one or two sentences of decision, then details. It sets no size limit.
- ADR-0008 and ADR-0009 are validator specifications as well as decisions. They hold numbered rules (for example 4.8.18, 6.8.4) that a validator can check. Review then tests the rules like code, and rule text is where the holes were.
- The #41 run 11 packet still lists an open question for the human: build "v1 with one row per clip, no `pick` sets". This question would have removed some of the rules that produced majors in runs 8 to 10. It came late.
- Smaller ADRs would have cut the seams. #39 and #41 shared rules for batch files, `tts_text`, row IDs and the repair of duplicates. 12 or more majors were in these shared rules.

Data I do not have: no PR was written as a one-page decision first, so I cannot measure the saving. The evidence is indirect:

- Majors in run 1 of #38 (291 lines of ADR) were 6, and the PR needed 5 runs.
- Majors in run 1 of #41 (353 lines) were 9, and the PR needed 12 runs.
- The growth after run 1 was +30 percent for ADR-0006 and +108 percent for ADR-0009.

## 7. Question 5: cost against value

Cost data that exists:

| Item | Value |
|---|---|
| Panel runs, all PRs | 49 |
| Reviewer-runs in 38 posted panel comments for #36 to #42 | 98 |
| Reviewer-runs in #39 and #41 | 62 (63 percent) |
| Agent wall-clock for one fix and panel cycle | about 8 to 12 minutes |
| Agent wall-clock for #41 (excluding the wait for the human) | about 2 hours 10 minutes for 12 runs |
| Tokens | not recorded |

Value, by my judgment. The split is a reading, not a measure.

- **High value.** Run 1 to run 3 of #41 found real design faults: PR data chose the model while the job held a write token; one job held all privileges; an attestation that did not cover the status field. The ADR is the place to fix these.
- **High value.** Run 1 of #39 had a blocker (rule 5 had nothing that derives cousins). Run 3 of #39 had a blocker (batch rule 4 would reject every PR that records answers).
- **Lower value.** Runs 7 to 10 of #39 and #41 gave 18 majors (6 in #39, 12 in #41). They are rule-consistency gaps in a validator that does not exist yet. Bead i3w.13 builds it. The builder and the tests can find some of these when the code runs. I cannot say how many.
- **Share of the work.** Runs 7 to 12 of #41 are 6 of its 12 runs. After them, the human answered Q1 to Q11 and accepted ADR-0009 (commit `074662e`). The human accepted ADR-0008 in `29751a9`.

## 8. Questions 6 and 7: self-review and the severity bar

### 8.1 Question 6: would an author self-review checklist help?

Count of majors that a plain checklist could find without a reviewer:

- Numbering and cross-references: about 8 majors (#41 run 5 item 8; #36 runs 1 and 2).
- Example against rule (an example in the ADR breaks its own rule): at least 4 majors (#39 run 5 item 4; #39 run 9 item 3; #41 run 6 items 2 and 3).
- A cross-ADR seam that a text search finds (the same term spelt two ways, `ttsText` and `tts_text`; a rule number cited in the sibling): about 6 of the 12 seam majors.

This is about 18 majors of 141 (13 percent). They sit in about 10 of the 40 fix rounds. A checklist does not find holes in a new rule. These are the bulk of the later majors.

### 8.2 Question 7: is the major bar right for ADRs?

Factory rule: MAJOR is "a real defect or a large maintainability cost" that must be fixed before merge.

Facts:

- Majors that are wording, numbering or example only: about 8 of 141 (6 percent). Examples: #36 run 2 (line 75, "M10 and W8" should be "M11 and W9"); #42 run 1 item 4 (build-bead wording); #41 run 5 item 8 (numbering); #39 run 6 item 2 (`reviewer` null for `draft`).
- Majors that need only two sentences to close: the run 10 comment of #41 says so for both of its majors.
- Majors where reviewers disagreed on severity: at least 2 (#41 runs 9 and 10).
- Majors that point at a real hole or bypass: the large majority. The panel checks "no way for an unreviewed clip to ship". That test is the reason for the bar. It is right for the core rules.

My reading: the bar is right for rules that protect the key properties (no unreviewed clip ships; hard rule 7). The bar is too low for an internal contradiction that an implementer will see when the validator is built, because a major forces a full fix round of about 10 minutes of agent time and about 3 reviewers.

## 9. PROPOSED changes (NOT APPROVED: the human decides)

None of these changes is in effect. Each entry gives the expected saving and the cost. The savings are estimates from the data above. I did not test them.

| # | Proposal | Expected saving | Cost |
|---|---|---|---|
| P1 | **Design first.** Before the rule text, the architect writes a one-page decision record. It lists the decision, the 5 most important rules, and the options not chosen. The skeptic does a simplicity check on it ("what can we cut?"). The human or the pm accepts it. Then the detailed rule text starts. | Cuts the "new rule has a hole" class (about 50 majors). If it removed half of the rounds after round 3 on #39 and #41, it saves about 9 of 22 runs, or about 28 reviewer-runs. | One short skeptic run and one short human look for each ADR. The risk is a plan that the later text does not follow. |
| P2 | **Size budget for an ADR.** Set a limit (for example 400 lines). A larger ADR splits into a decision ADR plus a spec in `docs/specs/` that the validator bead owns. The spec is reviewed with the code. | Late-run majors in rule text move to the build, where tests find them. Possible saving: part of the 18 majors of runs 7 to 10 of #39 and #41. | Splitting costs one more review of the link between the two files. Seams can move into the split. |
| P3 | **Review sibling ADRs in order.** When two ADRs depend on each other, merge or finalize the first before the second goes to the panel. If this is not possible, one PR holds both. | Removes at least 12 seam majors and the "sync" commits (at least 2 on #39). | A longer wait for the second ADR. The time to merge one ADR and then start the next. |
| P4 | **Author self-review checklist before the panel.** Check cross-references and numbering; every example against its rule; every term spelt as in the sibling ADR; every new rule tested against the 3 rules nearest to it. Put one line in the Review Packet. | About 18 majors (13 percent) and about 10 of the 40 fix rounds could end sooner. | A few minutes for each builder and one more line in the packet. It does not find holes in new rules. |
| P5 | **Lower severity for self-contained ADR rule faults.** In an ADR that has no code, a rule fault is MINOR if the implementer can resolve it when building and no key property (hard rule 7, no unreviewed clip) is at risk. MAJOR is kept for design holes and key-property bypasses. A tag `[new-text]` marks a major in text that the last fix added. | About 8 wording majors, plus part of the 18 majors of runs 7 to 10. Each major avoided saves one fix round of about 10 minutes and 2 to 3 reviewer-runs. | The risk that a real hole waits until the build. Mitigation: each deferred minor goes into the validator bead as a test case. |
| P6 | **Fix budget after round 3.** After run 3, a fix round may change only the text of the listed majors. A new rule needs a one-line reason, and the fix says which existing rule it touches. If a fix adds more than 30 net lines, the next panel run includes the architect that wrote the ADR. | Targets the pattern in 3.3 and 3.4: small fixes that add a rule opened 6 majors (#41 fix 7). | More work for the fix author in rounds 4 and later. It does not bound the rounds. |
| P7 | **Record cost data.** Put the reviewer-run count and the UTC start and end times of each run in the `Rounds` row or in a bead note. If the platform can report tokens, record them too. | No direct saving. It fixes the gap in section 2 so the next retro can give a money cost. | One line for each panel run. |
| P8 | **Ask scope questions at the start.** The question "can v1 be simpler?" (for example one row per clip, no `pick` sets) goes to the human with the one-page record (P1), not in run 11. | Possible removal of the rules behind 11 majors (4.8.18 and its neighbours). I cannot confirm it. | One more human decision early. |

I do not propose a change to the panel members. The data shows the later-run reviewer set is already small. I do not propose a change to the round limits. The data has no use of the round-extender agent, so I cannot judge it.

## 10. Questions for the human

1. Do you want P1 (design first) for every ADR, or only for ADRs larger than a set size?
2. Do you accept P5 (lower severity for self-contained rule faults in ADRs)? This changes the finding bar in `docs/factory.md` section 4 for ADRs only.
3. Do you want me to open follow-up beads for the proposals you accept?
