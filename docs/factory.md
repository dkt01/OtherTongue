# Software Factory: Rules for All Agents

This file gives the rules that apply to every agent in `.claude/agents/`. Each agent file refers to this file. Read it before you start work.

## 1. Sources of truth

| Item | Location |
|---|---|
| Plan, phases, gates | [docs/plan.md](plan.md) |
| Decisions | [docs/adr/](adr/README.md) |
| Work items | beads (`bd`). Do not use markdown TODO lists. |
| Project memory | `bd remember` / `bd memories <keyword>` |

## 2. Stations

Work moves through these stations in this sequence:

1. **Intake** — a bead exists with a description and acceptance criteria.
2. **Spec** — `pm` and an architect write the spec into the bead (`--design`).
3. **Design options** — if the work changes the UI, `ux-designer` makes 3 options. The human selects one.
4. **Decompose** — `pm` makes child beads with dependencies. One bead must fit in one small PR.
5. **Build** — a builder implements one bead in its own git worktree, with tests.
6. **Verify** — CI must pass.
7. **Review panel** — `code-quality`, `security`, `skeptic` and the related architect or domain reviewer review the PR.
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

## 5. Review Packet (top of every PR)

```
## Review Packet
**Risk:** low | medium | high — <why>
**Bead:** <id> — <title>
**What changed:** <3 lines max>
**Acceptance criteria:** - [x] ... (each criterion, checked)
**Screenshots:** light/dark, phone/desktop (UI changes only)
**Review panel:** <reviewer>: PASS | <finding> → <resolution>
**Human, look at these:** 1. <file:line — why> 2. ...
**Not tested:** <what and why>
```

## 6. Model tiers

| Tier | Use for |
|---|---|
| haiku | Triage, proofreading, mechanical checks |
| sonnet | Building, tests, most reviews, design options, content work |
| opus | Architecture, skeptical review, security, legal/privacy, orchestration |
