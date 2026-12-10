# Decision record: <short title>

Use this page before you write the rule text of an ADR (`docs/factory.md` section 7). Keep it to one page. Keep it in a section named "Decision record" of the bead `--design` field (or in the notes). The `--design` flag replaces the whole field. Read the field first (`bd show <id> --json`) and keep its text in the new value. To add to the notes, use `bd update <id> --append-notes`. The `--notes` flag replaces all notes.

- **Bead:** <beads issue id>
- **ADR number:** <NNNN>

## Decision

<One or two sentences.>

## The 5 most important rules

1. <rule>
2. <rule>
3. <rule>
4. <rule>
5. <rule>

## Options not chosen

| Option | Why not |
|---|---|
| <B> | |
| <C> | |

## Size

<Expected length of the ADR. If it can pass 400 lines, say what goes into the spec that the implementing bead completes.>

## Scope question for the human

Can v1 be simpler? <Name the one or two features that you can cut or delay, for example "one row for each clip" or "no sets". Say what the cut saves.>

- **Human answer:** <cut / keep, with the date>

## Simplicity check (skeptic)

What can we cut? <Skeptic answer.>

## Acceptance

- **Accepted by:** <human or pm>, <local date>
