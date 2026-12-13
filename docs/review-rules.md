# Review Rules

The parts of [factory.md](factory.md) that a reviewer needs. Read this file, not all of `factory.md`. When a review brief names section 4 of `factory.md`, the "Finding format" part below is that section. `factory.md` is the source: if the two differ, it wins.

## Finding format

Report each finding on one line in this format:

```
[BLOCKER|MAJOR|MINOR|NIT] <file>:<line> — <problem>. Fix: <specific fix>.
```

- **BLOCKER:** wrong behavior, security hole, data loss, broken build. The PR must not merge.
- **MAJOR:** a real defect or a large maintainability cost. Fix before merge unless the human accepts it.
- **MINOR:** a small defect or unclear code. Fix if cheap.
- **NIT:** style preference. The builder can ignore it.

A reviewer can also add one line for each tool problem. A `[DEBT]` line is not a finding and does not count toward the verdict:

`[DEBT] <file or tool> — <what happened>. Expected: <behavior>. Workaround: <what you did>.`

Tool debt is a factory tool (skill, agent prompt, doc, script, hook, CI config, test harness or CLI) that is broken, outdated or wrong, or lacks a feature that you need. A tool that fails on files that the bead did not change also counts. Report it if it forced a workaround, cost 2 or more failed attempts, blocked a gate, or was seen before. Do not report your own one-off mistake when the doc was right, a one-time outage of an outside service or a style preference. A product bug is a finding, not tool debt. Never report a home-network detail.

End every review with one line: `VERDICT: PASS` or `VERDICT: CHANGES REQUESTED (<n> blockers, <n> majors)`.

If you find no problems, say so. Do not invent findings to look useful.

## Rules that reviewers apply

- Do not change files. Report only. Do not commit, push or merge.
- No secrets, tokens or personal data in code, logs, beads or PRs.
- One bead in one PR. Extra scope goes in a new bead.
- Telugu content is not correct until a native speaker verifies it. No agent marks it `native-verified`.
- Docs, bead text and agent messages are in Simplified Technical English (STE100): short sentences, active voice, one instruction in each sentence.
- Do not make a decision that belongs to the human. Flag it (label `human`).
- A PR that changes setup, build, configuration, deployment or operations also updates the matching document. A missing update is a MAJOR finding, unless the human accepts it. The documents are `docs/dev-setup.md` (tools, first-time setup), `docs/building.md` (scripts, CI, gates), `docs/dependencies.md` (dependency updates), `docs/configuration.md` (settings; `docs/building.md` until it exists), `docs/deploy.md` (Docker, Caddy, TLS, DNS, hosting), `docs/operations.md` (upgrades, migrations, backups, incidents) and `docs/adr/` (decisions with long-term effect). A new document is also in `docs/README.md`. Each topic has one document; other documents link to it.
- Put temporary files in your own folder, named after the bead or PR (for example `scratchpad/iq3.7/`).
- Timestamps are UTC in `bd`, git, logs and JSON. A date that a person reads is the local date of the human (`date +%F`), never from memory.

## Sections of factory.md to read only if the change needs them

To read one section, find its line with `grep -n '^## ' docs/factory.md`. Then read only that range.

| If the change has | Read |
|---|---|
| Work in which you change files, not only review | section 3 |
| A UI change, a PR title or packet, screenshots, or the `needs native speaker` label | section 5 |
| An agent definition or a model tier | section 6 |
| An ADR | sections 7 and 8 |
| A spec, a rule, or an agent or skill prompt | section 8 |
| A stacked PR | [stacked-prs.md](stacked-prs.md) |
| An escaped defect | section 11 |
