# Rules for Reviewer and Specialist Agents

This file holds the parts of [factory.md](factory.md) that reviewer and specialist agents need. Read this file, not all of `factory.md`. When a review brief names section 4 of `factory.md`, the "Finding format" part below is that section. `factory.md` is the source: if the two differ, it wins.

- When you review, do not change files, commit, push or merge. Report only.
- Read a branch by its full commit SHA, for example `git show <sha>:<path>`. Do not use `FETCH_HEAD`: all agents in the repository share it, and another fetch changes it. When your brief gives the head SHA, do not run `git fetch`.
- When your agent file tells you to write, follow your agent file. First read sections 3 and 10 of `factory.md`.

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

Tool debt is a problem in a factory tool: a skill, agent prompt, doc, script, hook, CI config, test harness or CLI. The tool is broken, outdated or wrong, or lacks a feature that you need. A tool that fails on files that the bead did not change also counts.

Report tool debt if one of these is true:

- It forced a workaround.
- It cost 2 or more failed attempts.
- It blocked a gate or a bead.
- It was seen before.

Do not report your own one-off mistake when the doc was right. Do not report a one-time outage of an outside service or a style preference. A product bug is a finding, not tool debt. Never report a home-network detail.

End every review with one line: `VERDICT: PASS` or `VERDICT: CHANGES REQUESTED (<n> blockers, <n> majors)`.

If you find no problems, say so. Do not invent findings to look useful.

## Large files and outputs

A large file or output is one with more than 20 000 characters. Examples are `docs/factory.md`, `docs/building.md`, `docs/deploy.md`, most specs and most ADRs. These rules limit repeated reads and unchanged context. They do not limit what you must check.

1. Read a large file by section. If you do not know the size, check it first (`wc -c <file>`). Use Grep with line numbers to find the headings or names (`^##` for a doc). Then use Read with `offset` and `limit` for the sections that you need. If you need all of the file, read it one time, in parts.
2. Do not print a whole large file in the shell, for example with `cat` or `git show <ref>:<path>`. For a file on a branch, run `git show <ref>:<path> > <file in your folder>`. Then use rule 1. In Claude Code, read a range with Read, not with `sed -n`, `head` or `tail`. Codex has no Read tool, so `sed -n '<first>,<last>p'` is its range read ([codex.md](codex.md#run-the-factory)).
3. When a tool result says `Output too large` and names a file, do not read the whole file. Search it with Grep, then Read the ranges that you need. Read every test failure and error that applies to your work.
4. For a diff, write it to a file in your folder one time (`gh pr diff <n> > <file>`), or use the file that your brief names. Find the start of each changed file with Grep (`^diff --git`). Read the diff one changed file at a time, with `offset` and `limit`. A reviewer reads every changed line. If a line exceeds the read limit, follow [Diff lines that exceed the read limit](#diff-lines-that-exceed-the-read-limit).
5. Do not read again a range that is still in your context.

A temporary file for rules 2 and 4 is not a change to the project.

### Diff lines that exceed the read limit

Create a subfolder in the bead's scratch folder in the repository.
Use a name unique to you and the current panel run.
Run these commands from that subfolder.
Use Bash, or Git Bash on Windows.

For `packages/api-client/openapi.json`, compare the JSON structure. Find
the file's `index` line in the review diff. Set `old` to the blob ID
before `..`. Set `new` to the ID after `..`. Format both blobs with the
same command.

```sh
git show "$old" > old.json
git show "$new" > new.json
node -p 'JSON.stringify(JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8")), null, 2)' old.json > old.pretty.json
node -p 'JSON.stringify(JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8")), null, 2)' new.json > new.pretty.json
git diff --no-index --no-ext-diff --no-color -- old.pretty.json new.pretty.json > openapi.diff
```

Check each command before you run the next one. For `git diff --no-index`,
exit code 1 means the files differ. Read the changes in `openapi.diff`
by range. Use the next method if you cannot prepare the JSON diff or if
a line in it still exceeds the read limit.

For a long line, such as an embedded font in HTML, wrap the affected
part of the diff in a temporary copy. Set `diff_file` to the absolute
path of the diff. To wrap lines 42 to 48, run:

```sh
sed -n '42,48p' "$diff_file" | fold -w 200 > wrapped.diff
```

Read `wrapped.diff` by range. Use the original diff for hunk headers and
source line numbers.

## Project rules

- No secrets, tokens or personal data in code, logs, beads or PRs.
- One bead in one PR. Extra scope goes in a new bead.
- Telugu content is not correct until a native speaker verifies it. No agent marks it `native-verified`.
- Docs, bead text and agent messages are in Simplified Technical English (STE100): short sentences, active voice, one instruction in each sentence.
- Do not make a decision that belongs to the human. Flag it (label `human`).
- A PR that changes setup, build, configuration, deployment or operations also updates the matching document. A missing update is a MAJOR finding: fix it before merge, unless the human accepts it. If the document does not exist yet, write the part your change needs. Each topic has one document; other documents link to it. Add each new document to `docs/README.md`. The documents, and when each must exist:
  - `docs/dev-setup.md`: required tools or versions, first-time setup. Gate G0.
  - `docs/building.md`: npm or cargo scripts, CI jobs, quality gates. Gate G0.
  - `docs/dependencies.md`: dependency update process. Gate G0.
  - `docs/configuration.md`: environment variables or settings. Gate G2. Until it exists, list settings in `docs/building.md`.
  - `docs/deploy.md`: Docker, Compose, Caddy, TLS, DNS, hosting. Gate G2.
  - `docs/operations.md`: upgrades, migrations, backups, certificates, incident steps. Gate G6.
  - `docs/adr/`: a new ADR for a decision with long-term effect. When the decision is made.
- Put temporary files in your own folder, named after the bead or PR (for example `scratchpad/iq3.7/`).
- Timestamps are UTC in `bd`, git, logs and JSON. A date that a person reads is the local date of the human (`date +%F`), never from memory.

## Beads

Read a bead with `node scripts/bead.mjs <id>...`, not with `bd show` ([factory.md](factory.md#beads), rules 1 and 2).

## Sections of factory.md to read only if the change needs them

To read one section, find the numbered headings with `grep -n '^## [0-9]' docs/factory.md`. Then read from its heading up to the next numbered heading.

| If the change has | Read |
|---|---|
| Work in which you change files, not only review | sections 3 and 10 |
| A UI change, a PR title or packet, screenshots, or the `needs native speaker` label | section 5 |
| An agent definition or a model tier | section 6 |
| An ADR | sections 7 and 8 |
| A spec, a rule, or an agent or skill prompt | section 8 |
| A stacked PR | [stacked-prs.md](stacked-prs.md) |
| An escaped defect | section 11 |
