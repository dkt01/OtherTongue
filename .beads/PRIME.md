# Beads (`bd`) in Other Tongue

Track all work with `bd`, not TodoWrite, TaskCreate or markdown TODO lists. Keep knowledge with `bd remember`, not MEMORY.md.

## Rules that `bd` does not override

- **Beads data is local only.** This repository is public. Do not run `bd dolt push`. Do not commit or export beads data (`issues.jsonl`).
- Do not put details of the owner's home network in a committed file, a commit message or a pull request. Keep them in local beads.
- Never merge a PR or approve a human gate.
- Commit and push only for bead implementation or when the user asks. See `docs/orchestrator.md`.
- Do not run `bd edit`. It opens an editor and blocks the agent.

## Commands

- Read a bead: `node scripts/bead.mjs <id>`.
- Find work: `bd ready`, `bd blocked`, `bd list --status=open` (or `in_progress`), `bd search <word>`.
- Make a bead: `bd create --title="..." --description="..." --type=task|bug|feature --priority=2` (0 is critical, 4 is backlog). Options: `--parent=<id>`, `--acceptance="..."`.
- Change a bead: `bd update <id> --claim`, `bd update <id> --append-notes "..."` (`--notes` replaces all notes), `bd label add|remove <id> <label>`, `bd dep add <issue> <depends-on>`.
- Finish: `bd close <id> --reason="..."`. Close or update your beads before you report that the work is done.
- Memory: `bd remember "..." --key <key>`, `bd recall <key>`, `bd memories <word>`, `bd forget <key>`.
