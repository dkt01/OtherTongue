---
name: fetch-source
description: Read the real text of a web source when the normal fetch is blocked or returns only a search summary. Reads robots.txt first. Then tries standard fetch, then official APIs, then curl with a plain honest user-agent, then a real browser (Playwright, then Chrome), then skips. Use for research, citations, licence checks and any claim that depends on a web page. Argument is one or more URLs.
---

# fetch-source

Read `.claude/skills/fetch-source/SKILL.md` in the repository root and follow it.
The text after the skill name in the request is the skill argument.
For tool names that Codex does not have, use the table in `docs/codex.md`.
