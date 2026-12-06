---
name: fetch-source
description: Read the real text of a web source when the normal fetch is blocked or returns only a search summary. Tries standard fetch, then official APIs, then curl with an honest user-agent, then the Chrome browser tools, then skips. Use for research, citations, licence checks and any claim that depends on a web page. Argument is one or more URLs.
---

# /fetch-source <url> [<url> ...]

Human-approved strategy (2026-12-05). Read the real page before you cite it. Try the steps in order. Stop at the first step that gives the real text.

## Steps

1. **Standard fetch.** Use the WebFetch tool. If you have none, use the `web-fetch` agent.
2. **Official or public APIs.** They are made for programs.
   - PubMed abstract: `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=<PMID>&retmode=text&rettype=abstract`
   - DOI metadata: `https://api.crossref.org/works/<DOI>`
   - Wikipedia text: `https://en.wikipedia.org/w/index.php?title=<Title>&action=raw` or `https://en.wikipedia.org/api/rest_v1/page/html/<Title>`
   - Archived copy: `https://archive.org/wayback/available?url=<url>`. Then fetch the `archived_snapshots.closest.url`.
   - Do not use a service that needs the user's email address.
3. **curl with an honest identity.** Always use exactly this user-agent. Never use a browser one.
   ```bash
   curl -sL -m 30 -A 'OtherTongue-research/1.0 (open-source Telugu learning project; https://github.com/dkt01/OtherTongue)' -o "$TEMP/page.html" '<url>'
   ```
   Save files to the temp folder, not the repo. Convert HTML to text with a short script. For a PDF, save it and read it with the Read tool (`pages` option) or `pdftotext`.
4. **Chrome.** Use the `claude-in-chrome` tools in the user's own browser: `tabs_context_mcp`, `tabs_create_mcp`, `navigate`, `get_page_text`. Close the tabs you open. Only the main session may use this step. A subagent lists its failed URLs and stops at step 3.
5. **Skip.** If nothing works, keep the label "search summary only" on that source. Do not guess what the page says.

A step has failed when it returns a bot check, a login wall, a CAPTCHA, an error page or no text. A real HTTP 404 means the page does not exist. Do not try the next step for a 404 unless the URL may be wrong.

## Hard limits
- Never fake a browser user-agent or other headers.
- Never solve or bypass a CAPTCHA, bot check, paywall or login. Never use cookies or tokens that are not yours.
- Respect robots.txt and the site terms. Make one request per URL. Wait between retries.
- Never put the user's name or email address in a request.
- Copyright: read pages to check facts. Follow the quote rules in `docs/adr/0007-content-licence-and-source-use.md`. Do not commit downloaded files.

## After you read a source
- Check each claim that cites it. Fix claims the real text does not support.
- Label the source "fetched" with the date. Keep "search summary only" for sources you could not read.
- Report which step worked for each URL (a short table), and list the URLs that failed steps 1 to 3.
