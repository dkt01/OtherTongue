---
name: gate-check
description: Collect evidence for a phase gate (G0–G6), get the skeptic's case against advancing, and write a gate report for the human to approve or send back. Use when a phase looks complete or when asked to check a gate. Argument is the phase number.
---

# /gate-check <phase-number>

The human decides the gate. This skill gives the human the evidence in one page.

## 1. Find the gate and its phase
1. `bd list --label gate --label phase-<n> --json` → the gate bead. `node scripts/bead.mjs <gate-id>` → acceptance criteria.
2. Find the phase epic (the bead the gate depends on). `node scripts/bead.mjs <epic-id>`.
3. List the epic's children and their status: `bd list --parent <epic-id> --all`.

## 2. Collect evidence for each criterion
For each acceptance criterion of the gate, find hard evidence:
- merged PRs (`gh pr list --state merged --search "<bead ids>"`),
- passing CI on `main` (`gh run list --branch main --limit 5`),
- documents (ADRs with status Accepted, spike reports, review sheets with answers),
- test results, screenshots, measured numbers (performance, bundle size),
- human answers recorded in beads (`node scripts/bead.mjs <id>`) or files.

Mark each criterion **MET** (with links), **NOT MET** (with what is missing), or **PARTLY MET**.

Also list:
- open beads in the phase (not done), with their status;
- open `human` beads;
- open bugs P0 and P1 (`bd list --type bug --status open`).

Check the docs. Use the table under hard rule 9 in `docs/factory.md`. Each document due by this gate or an earlier gate must exist. It must match the current commands, settings and CI jobs. If a due document is missing or out of date, mark it **NOT MET**. Put the result in a "Documentation" section of the report.

## 3. Case against advancing
First write a draft of `docs/gates/G<n>-report.md` in the form of section 5 of this skill, with the evidence of section 2. Leave the recommendation and the skeptic section empty. Then run the `skeptic` agent. Set the Agent tool `description` to `<gate-bead> gate r<N> skeptic` ([format](../../../docs/building.md#subagent-description-format)):

```
Gate G<n> check. Read docs/gates/G<n>-report.md (draft) and the beads it lists.
Write "The case against advancing" as your agent file says: the 3 to 5 strongest
reasons, each with evidence and the smallest action that removes it. Then say
whether you think they should block the gate.
```

## 4. Factory health
Add the numbers for this phase (from `gh` and `bd`):
- PRs merged; PRs merged with no fix round after the panel;
- defects found after merge vs found by the panel;
- beads closed per week;
- any agent prompt changes made in this phase and why.

## 5. Write the report
Complete `docs/gates/G<n>-report.md` in this form:

```
# Gate G<n> report — Phase <n>: <name>
Date · Gate bead <id> · Recommendation: ADVANCE | ADVANCE WITH CONDITIONS | DO NOT ADVANCE

## Criteria
| Criterion | Status | Evidence |
|---|---|---|

## Documentation
## Open work in this phase
## Case against advancing (skeptic)
## Factory health
## Decision for the human
- To approve: `bd human respond <gate-id> --response "approved"` (or close the gate bead).
- To send back: comment on the gate bead with what must change.
```

Commit the report on a branch and open a PR, or give the path if the human asks for a local report only. Do not close the gate bead yourself.

## Dates

Keep timestamps in UTC (`bd`, git, logs, JSON fields). Do not convert them. When you write a date for a person to read (docs, file names, review sheets, PR text, bead notes), use the local date of the human. Run `date +%F` (PowerShell: `Get-Date -Format yyyy-MM-dd`). `bd show` prints UTC dates: convert before you copy one into a document. Use `date -u +%FT%TZ` only for a UTC stamp (for example a panel run time), never for a local date. Do not use a date from memory. See rule 11 in `docs/factory.md`.
