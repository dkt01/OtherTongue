# Legal and privacy review: caption data as evidence of modern words

- **Date:** 2026-12-20
- **Bead:** OtherTongue-48ek.1 (epic OtherTongue-48ek)
- **Status:** Draft. A lawyer checks it before Gate G6.
- **Author:** legal-privacy review (an agent, not a lawyer)
- **Policy:** [ADR-0007](../adr/0007-content-licence-and-source-use.md). This page does not change it.
- **Result:** Counting words from caption text is Low risk only when the project has a clear right to the text. The main usable v1 routes are open datasets (A2) and public-domain or open media (A3). Creator grants (A1) come later, because the human chose no outreach. Do not use the YouTube API route, scraping, or any subtitle site. The human must decide the points in section 10 (Decisions and lawyer items).

> **Not legal advice.** An agent wrote this page. It is not a lawyer. It collects the public terms and laws that bear on the epic and gives the smallest safe step. Items marked **Lawyer** need a qualified lawyer before public launch (Gate G6). Items marked **Human** need the human to decide.

No agent fetched caption data for this review. The agent read only public terms, robots files and law pages. Section 9 lists what it could read and what it could not. The agent read the YouTube terms live by mistake (section 4).

## Summary

| # | Question | Risk | Smallest fix |
|---|---|---|---|
| L1 | Transient local copy of caption text, for counts only | **Medium** (India: Medium to High). **Low** with a grant or an open license. | Process only text that we have a right to (section 1). Delete it after the count. Commit nothing. |
| L2 | OPUS OpenSubtitles frequency data | **Medium** for the existing use. **High** for new use. | No new fetch and no new use. Keep the existing counts as weak backup (the human chose to follow the legal review, bead 48ek.3). |
| L3 | Published frequency table | **Low** | Single forms, a band, a minimum of works and owners, a person-name check, no run of 3 or more tokens. |
| L4 | YouTube terms and API policy | **High** for the API and for scraping. **Low** for a file that the owner gives. | Owner gives a file with a written grant (later, not v1). No API route. No Creative Commons route. |
| L5 | Link-out versus embedded player (Phase C) | Link: **Low**. Embedded player: **Medium**. | Plain link to the owner's official channel. No embed. |
| L6 | Creator permission and private contacts (not used in v1) | **Low** with the grant text in section 6 | Use the grant text. Keep contacts outside git and beads. |
| L7 | Personal data in captions and channels | **Medium** for private individuals without a grant. **Low** otherwise. | Delete input after the count. Publish only forms that pass the work threshold. Check person names. |
| L8 | `robots.txt` and AI-crawler rules | **High** for YouTube and opensubtitles.org. | Do not fetch from a source that blocks or reserves rights. |

## 1. L1: a transient local copy for counts

**Question.** Is a temporary, local, uncommitted copy of caption text, used only to compute counts, lawful in the US, the UK, the EU and India?

**Facts.** A caption file is a copy of the words of a film, a show or a video. The words are a work, and the creator or the studio holds the rights. A count needs a copy for a short time. The count itself holds no sentences (L3).

| Place | What the law offers | Fit for this project | Risk |
|---|---|---|---|
| US | Fair use, [17 U.S.C. 107](https://www.law.cornell.edu/uscode/text/17/107). The four factors are purpose, nature of the work, amount used and market effect. The agent read the statute on 2026-12-20. | A count is a non-expressive use. It does not replace the work. The copy is deleted. This is a good case, but fair use is decided case by case. A commercial fork has a weaker case (ADR-0007 section 2). | Low to Medium |
| UK | [CDPA 1988 section 29A](https://www.legislation.gov.uk/ukpga/1988/48/section/29A), text and data analysis. The agent read it on 2026-12-20. It needs lawful access, "the sole purpose of research for a non-commercial purpose", and a sufficient acknowledgement. The copy must not go to another person. A contract term that blocks it is "unenforceable" (29A(5)). | An open-source learning project can be "non-commercial", but a commercial fork could change this. We keep the copy on one machine. Whether counting words for a learning app is "research" is an open point. | Medium. **Lawyer.** |
| EU | DSM Directive 2019/790, article 3 (research organizations and cultural heritage institutions) and article 4 (any user with lawful access). Article 4 does not apply when the rights holder reserves the right "in an appropriate manner, such as machine-readable means" (article 4(3)). The agent could not read the EUR-Lex text (section 9). This reading is from the agent's background knowledge. | A project that is not a research organization relies on article 4. A machine-readable reservation stops it. opensubtitles.org has such a reservation (L8). The copy must be kept only as long as the analysis needs (article 4(2)). | Medium. **Lawyer.** |
| India | [Copyright Act 1957 section 52(1)(a)](../adr/0007-content-licence-and-source-use.md#2-quotations-default-and-limits): fair dealing for private or personal use, including research. ADR-0007 section 2 already describes it from the official text. There is no text and data mining exception. News summaries report that a 2026 Delhi High Court order in *ANI v OpenAI* (interim) touched fair dealing for research. The agent did not read the order. This is unverified. The court limited the order to that case. | A public app is not clearly "private or personal use". The industry enforces its rights. | Medium to High. **Lawyer.** |

**Conclusion.** The law is not settled for this use in the UK, the EU and India. The risk falls to Low when the project has a right to the text from the owner or from an open license. Then the count does not rely on an exception.

**Smallest fix.**

1. Count only text from an allowed route (section 7).
2. Keep input in a gitignored folder that the spike names. Never commit it. Never put it in a bead, a PR, a log or a chat.
3. Delete the input when the count ends. Keep no copy in a backup, a cache or a temp folder.
4. A source that blocks AI crawlers or reserves rights (L8) is not an allowed route, even for a transient copy.
5. **Lawyer:** before the tool counts text from any source that is not a creator's grant or an open license.

## 2. L2: OPUS OpenSubtitles frequency data

**Question.** May the project keep citing, and newly use, the OPUS OpenSubtitles frequency data (code `OS` in [content/plans/core-entry-list.md](../../content/plans/core-entry-list.md)) under ADR-0007 section 4 item 4?

**Facts.**

- The OPUS OpenSubtitles corpus is built from subtitle files that users upload to opensubtitles.org. ADR-0007 item 4 lists "unofficial subtitle sites" among the sources not to use. The `OS` file is one step away from such a site.
- The OPUS corpus page was HTTP 404 at the address tried in this review. The agent could not read its license and use terms, or the OpenSubtitles terms (section 9). The license facts in this review are therefore **unknown**.
- [content/plans/core-entry-list.md](../../content/plans/core-entry-list.md) line 40 says the text is from copyright subtitles and is not under an open license. This review did not check that statement.
- [opensubtitles.org/robots.txt](https://www.opensubtitles.org/robots.txt) (read 2026-12-20) carries `Content-Signal: search=yes,ai-train=no,use=reference`. It says that content signals are "EXPRESS RESERVATIONS OF RIGHTS UNDER ARTICLE 4" of the DSM Directive. It disallows GPTBot, ClaudeBot, CCBot, anthropic-ai and Google-Extended. The OPUS 2018 file is older than this text, but the site's position is clear today.
- [opus.nlpl.eu/robots.txt](https://opus.nlpl.eu/robots.txt) (read 2026-12-20) disallows its archive downloads (`/opus/*.tar`, `*.gz`, `*.zip`) and its tool paths for `*`. The `OS` file lives on another host (`object.pouta.csc.fi`). The agent did not read the robots file of that host.
- The core entry list says the file is small (about 113 000 tokens), is translated text, and was **not** committed. The `OS` numbers are counts of single written forms.

**Findings.**

| Use | Risk | Reason |
|---|---|---|
| Existing use: the counts in core-entry-list.md, as backup evidence | **Medium** | A count of single forms is a fact (L3). The source is a user-upload subtitle site. The license is unknown. The use was one fetch and nothing was committed. |
| New fetch of the file, or a different OPUS or OpenSubtitles file | **High** | An express rights reservation exists. The license is unknown. The epic wants better evidence than this file gives. |
| Use of the `OS` count to set a published band | **High** | The band would be published in the content pack. The data is translated text. It is weak evidence (core-entry-list.md). |

**Smallest fix.** Treat the `OS` file like Ling in ADR-0007 item 5d: existing citations stay as backup only, and nobody adds a new fetch or a new use. Do not use `OS` to set a band. The human chose "follow the legal review" on 2026-12-20 (bead OtherTongue-48ek.3). Option 1 applies:

1. **Backup only (applied).** Keep the existing `OS` numbers in the plan. No new use. A later ADR change can write this into item 4.
2. **Remove.** Remove `OS` from the plan and the entry lists. This costs a small edit and loses a weak signal.
3. **Allow.** Allow new use after a lawyer reads the OPUS terms. Not recommended: the reservation and the item 4 rule both point against it.

This page does not change ADR-0007. A separate bead can edit the ADR or the plan.

## 3. L3: a published frequency table

**Question.** Is a published table (form, band, count of works) a copy of any work? Where is the threshold?

**Facts.** A count of how often a word occurs is a fact about a body of text. Copyright protects expression, not single words and not statistics. Single Telugu word forms are not a work. A table that holds sentences, or word order from a work, would hold expression. Some countries protect databases (EU, UK), but the table takes a very small part of any source and adds the analysis of the project.

**Risk: Low** for the table below.

**Smallest fix: the rules of the table.**

1. **Unit.** One word form, or one fixed two-token phrase that is also a project entry. No run of 3 or more input tokens (the test in the epic design, section 8). The test must run on the committed table.
2. **Value.** A band (for example 1 to 5), not the raw count. Keep a raw count only if the source license allows it.
3. **Work threshold.** A form enters the table only when it occurs in at least 3 independent works and at least 2 owners. There is no waiver for a dataset with one owner. For dataset input:
   - A work is one distinct text: a prompt sentence, one article, or one speaker's transcript.
   - Works are independent when they come from different speakers or different source outlets.
   - The owner is the contributing speaker or the source outlet. It is not the dataset publisher.
   - A dataset with fewer than 2 owners cannot feed the table. If this makes some datasets unusable, the spike reports it.
4. **Person names.** A human or a linguist checks the candidate list for names of persons. This is a check, not an automatic filter. Keep forms that are also common nouns.
5. **No identifiers.** No title, channel, timestamp, line number or order of words from a work. The citation names the aggregate record (type `dataset`, made by the project), not each work.
6. **Source record.** The aggregate record lists the route class (grant, open license) and a count of works. It names no creator. A named credit needs an ADR-0007 amendment (ADR-0007 section 3 and Q13).
7. **Not evidence of truth.** The table never sets `verification` (epic design section 7).

**Data that may stay after a count.**

1. Per-work form counts may stay on the local machine. Keep them in a gitignored folder that the spike names.
2. Each work has an opaque ID. The ID is not a title or a URL.
3. The counts hold no sentences.
4. Delete them when the project stops the analysis, or when a creator asks.

## 4. L4: YouTube terms and API policy

**Question.** Which routes are allowed (owner export, OAuth grant by the owner, Creative Commons videos)? Who owns a caption track on a CC BY video?

The agent read these pages on 2026-12-20: the [API Services Terms](https://developers.google.com/youtube/terms/api-services-terms-of-service), the [Developer Policies](https://developers.google.com/youtube/terms/developer-policies), the [captions.download reference](https://developers.google.com/youtube/v3/docs/captions/download), the [license help article](https://support.google.com/youtube/answer/2797468) and [youtube.com/robots.txt](https://www.youtube.com/robots.txt). The Developer Policies have no revision date on the page. The agent read part III.I to III.L only in a summary.

**Mistake.** The agent also read the [YouTube Terms of Service](https://www.youtube.com/t/terms) (dated 2023-12-15) live. youtube.com/robots.txt disallows `/t/terms` for `*`. ADR-0007 item 5a therefore allows no live fetch of that page. The ToS clauses below are labeled "read live, not allowed by item 5a; re-check from an archive copy". The project owner must accept them or re-check them from one archived copy (D1).

| Fact | Source |
|---|---|
| A user may not "access the Service using any automated means (such as robots, botnets or scrapers)", except for a public search engine under robots.txt or with prior written permission. | ToS, Permissions and Restrictions, item 3 (read live, not allowed by item 5a; re-check from an archive copy) |
| A user may not "access, reproduce, download, distribute" any Content, except as the Service expressly allows or with prior written permission. | ToS, item 1 (read live, not allowed by item 5a; re-check from an archive copy) |
| API clients "must not ... scrape YouTube Applications" or "obtain scraped YouTube data or content". | Developer Policies III.E.6 |
| API clients must not "access or use API Data to create new or derived data or metrics". | Developer Policies III.E.4.h |
| Stored API data must be deleted or refreshed after 30 days. | Developer Policies III.E.4.c |
| `captions.download`: "Calling this method requires permission to edit the video's captions." | captions.download reference |
| The CC BY option applies to "your video". The article says nothing about captions. | Help article 2797468 |
| The license other users get is only "as enabled by a feature of the Service". It gives no right to use Content "independent of the Service". | ToS, License to Other Users (read live, not allowed by item 5a; re-check from an archive copy) |
| robots.txt disallows `/api/`, `/timedtext_video`, `/youtubei/`, `/t/terms` and others for `*`. | youtube.com/robots.txt |

**Findings.**

| Route | Allowed for agents? | Risk | Reason |
|---|---|---|---|
| Owner exports their own caption file (YouTube Studio) and gives it to the project with a written grant (section 6) | **Yes** | Low | The owner holds the right and is the one who can edit the captions. No YouTube API call by the project. Not used in v1. Check that the owner's own Studio terms allow giving the file to a third party. **Lawyer** (small). |
| Owner gives OAuth access, and the project calls `captions.download` | **No** | High | The API terms ban "derived data or metrics". Counts are derived data. The 30-day storage rule and the audit duty also apply. Allow only with written approval from YouTube (**Human**). |
| Videos with the CC BY license | **No** | High | The license covers the video, as the help article says. It does not say that caption text is under CC BY. A caption track can be by the uploader, by a community member or auto-generated. The project also has no allowed way to get the text: `captions.download` needs edit rights, and the ToS ban download tools (ToS clause read live, see above). |
| Scraping, `yt-dlp`, timedtext URLs, third-party caption sites | **No** | High | ToS item 3 and item 1. Developer Policies III.E.6. ADR-0007 section 4 item 5. |
| Auto-generated captions of other people's videos | **No** | High | Same as scraping. They are also noisy (epic design section 5). |
| ASR of the audio of other people's videos | **No** | High | The project would need to download the audio. Same terms as above. |

**Who owns a caption track on a CC BY video.** There is no single answer.

- A track that the uploader wrote: the uploader has the copyright in the translation or transcription. The uploader may hold the copyright in it. The help article does not say so (Lawyer, not checked).
- A track from a community contributor: the contributor, under YouTube's terms for that feature. The agent did not read those terms.
- An auto-generated track: no human author. The rights in the machine output are unclear (ADR-0007 R9 for a similar case). The spoken words still belong to the video's rights holder.

**Lawyer** and **Human**: if a future bead wants a CC route, a lawyer must say that caption text is under the license. Until then, no.

## 5. L5: link-out versus embedded player (Phase C only)

**Short answer.**

- **Plain link, with a timestamp, to the official channel of the owner, or to a creator who gave permission: Low risk.** A link is not a copy. The ToS lets users view and share. The project gives the learner the link and no data.
- **A link to an unofficial upload: Medium to High.** A claim of contributory or facilitating infringement is possible. The agent did not check which countries allow it. **Lawyer**, not checked. Rule: link only to the owner's own channel, or to a work that the owner or an official channel posts.
- **Embedded player: Medium (privacy).** The ToS allow the embeddable player. The Developer Policies III.E.4.i say that the embed "collects and shares some basic user data with YouTube". The page also sets cookies, so it needs a cookie disclosure (III.A.2.g). The embed loads third-party code and needs a CSP `frame-src` entry. For videos made for kids, the policy asks for tracking to be off (III.E.4.j). The alpha privacy note says adults only. The privacy policy would still need an entry.

**Smallest fix.** Plain link only, with a visible "opens YouTube" label, `rel="noopener noreferrer"`, and no embed in v1. An embed needs a separate ADR with a privacy review and a consent step (the `youtube-nocookie.com` host reduces cookies but does not remove the data share). The epic already requires 3 design options, an accessibility review and the answer to H11 before Phase C.

## 6. L6: creator permission and private contacts

Not used in v1 (the human chose no outreach). Kept for later.

**Smallest grant text.** Send this text by email. The creator answers "I agree", or signs it. Keep the reply.

> I am the owner of the channel or videos that I name in my reply, or I have the owner's permission to give this file. I give the project owner and the people who run Other Tongue (an open-source Telugu learning project) permission to read the caption file that I send. They may read it only to count words and word forms. Other Tongue will not publish the caption text, video titles or my channel name. It will delete the file after counting. Other Tongue may keep private word counts of my file, with no text, until the analysis stops or I ask to delete them. Other Tongue keeps my email and this reply privately, only as a record of this permission. It keeps them for [retention period, set by the project]. I can ask to delete them. Other Tongue may publish a band that shows only how common a word form is, mixed with bands from other sources. Published bands are reusable under CC BY-SA 4.0. I can withdraw this permission by email. A band that is already mixed into the published table stays. I get no payment. This does not say that I support Other Tongue. I am an adult.

Do not send this text until D3 sets the retention period.

The text covers these points:

- Ownership or authority.
- A narrow purpose (counting).
- No publication or storage of the text.
- Deletion of the file, and private word counts that hold no text.
- Private keeping of the reply, for the retention period.
- Publication of bands only, reusable under CC BY-SA 4.0.
- Withdrawal.
- No payment and no endorsement.
- Age.

Default is no name. A credit by name needs an ADR-0007 amendment first (ADR-0007 section 3 and Q13: `author` is the publisher, never a private individual).

**Private storage of contacts.** A contact (name, email, channel) is personal data. The repository is public. Beads data stays on this machine, but the project rule for the speaker map is the same: keep contacts outside git and beads.

1. Keep the replies and the contact list in a private place outside the repository, for example the owner's password manager or a private document, as for `ns-1` (ADR-0007 section 5).
2. In the repository, use an opaque ID (for example `cr-1`) in the aggregate source record. Never put a name, a channel, a URL or an email in git, a bead, a PR or a chat.
3. On withdrawal, remove the creator's input from the next count. The published table stays (see the grant text). The human decides if a full rebuild is needed.
4. Delete the email and the reply when the retention period ends or when the creator asks. The human sets the period (D3).
5. A PR or a bead may state only the count of grants.

**Risk: Low.** **Lawyer:** Indian Copyright Act section 30 covers a license from the owner (background knowledge, not read). The 2012 amendment removed the word "signed" from section 30. Section 30A applies section 19, which needs a signature. Whether an email reply is enough is open (Lawyer, not checked). Until a lawyer answers, ask the first creators to reply by email and to sign a PDF.

## 7. Allowed and forbidden routes

### Allowed routes (approved by the human on 2026-12-20 for Low-risk routes, bead OtherTongue-48ek.3)

| # | Route | Condition | Risk |
|---|---|---|---|
| A1 | **Creator permission with an owner export** (section 6). Not used in v1 (bead decision 2, no outreach). Kept for later. | Written grant kept privately. Count only. Delete the input. | Low |
| A2 | **Open datasets of Telugu text or transcripts** under CC0, CC BY 4.0 or CC BY-SA 4.0, for example transcripts of spontaneous speech or Common Voice Telugu | The spike (bead OtherTongue-48ek.2) reads each license page first and records it. Only from the dataset's own official site. No NC, ND or "research only" terms (ADR-0007 item 7). No download that needs a login, an account or a click-through agreement. ADR-0007 section 4 item 1 does not allow it (see D4). The agent did not read these licenses in this review. | Low once checked |
| A3 | **Public-domain or openly licensed Telugu media** with a clear license on the owner's page | Same as A2, including the login and click-through rule (D4). | Low once checked |
| A4 | **Lists from the native speaker** (S16 and S17 of the curriculum) | Existing process. | Low |

### Routes that agents must not use

| # | Route | Reason |
|---|---|---|
| X1 | Scraping or downloading from YouTube by any tool (`yt-dlp`, timedtext, page scraping, browser automation) | ToS items 1 and 3. Developer Policies III.E.6. |
| X2 | The YouTube API without a written approval from YouTube (including OAuth grants) | "Derived data or metrics" ban, III.E.4.h. |
| X3 | Caption text of videos under the CC BY option | The license covers the video, not clearly the captions (section 4). |
| X4 | Auto-generated captions of videos that no grant covers, and ASR of other people's audio | Same terms as X1. Noisy. |
| X5 | opensubtitles.org, its mirrors, other subtitle sites, and any new OPUS OpenSubtitles file | ADR-0007 item 4. An express rights reservation (L8). |
| X6 | Pirate or leaked copies, torrent sites, unofficial lyrics sites, unofficial uploads | ADR-0007 item 4. |
| X7 | Ling and Omniglot for new fetches or citations | ADR-0007 items 5b and 5d. |
| X8 | Private spaces: closed groups, WhatsApp, Telegram, direct messages, content behind a login | ADR-0007 item 1. |
| X9 | Data with NC, ND or "research only" terms | ADR-0007 item 7. |
| X10 | Content by or about children | ADR-0007 item 3. |
| X11 | Quotes of any length, in the repository, a bead, a PR or a content file | ADR-0007 section 2 (Q2 option 2). |
| X12 | A source that reserves text and data mining rights (for example an article 4(3) machine-readable reservation, or terms that ban automated analysis), or that blocks AI crawlers in robots.txt (ADR-0007 item 5a), for caption-count input in this epic | L8. |

### Human decisions already made

The human answered five questions on 2026-12-20 (chat; recorded in bead OtherTongue-48ek.3). This page calls them bead decision 1 to bead decision 5. Section 10 has its own items, D1 to D10.

1. Bead decision 1: yes, Low-risk routes only.
2. Bead decision 2: no outreach. No creator permission grants in v1.
3. Bead decision 3: original text only.
4. Bead decision 4: films, web series, YouTube vlogs, TV shows and News.
5. Bead decision 5: follow the legal review.

### News domain note

News captions and transcripts are copyrighted by the outlets. The same routes apply. Do not scrape news sites. News counts only from an openly licensed source (A2 or A3). If the spike finds none, it reports to the human. News text is written register. Learners need the spoken register too.

## 8. L7 and L8

### L7. Personal data in captions and channels

**Facts.** A caption can name private people, give phone numbers or places, and quote a child. A channel of a private individual is personal data (name, face, voice, links). GDPR, UK GDPR and India's DPDP Act 2023 can apply. The DPDP Act has an exemption for personal data that the data principal made public (section 3(c)(ii)). The agent could not read it (section 9). This page does not rely on it.

**Risk.** Medium for text of a private individual without a grant. Low with a grant, because the creator knows and agrees, and the output holds no personal data.

**Smallest fix.**

1. A creator's grant covers the creator's own words and voice. It does not cover third parties named in the file. Delete the file after counting, so the third-party data is not kept.
2. Output only forms that pass the work threshold (L3, rule 3). A name in fewer than 3 independent works, or fewer than 2 owners, does not enter the table. L3 rule 3 defines works, independence and owners. A human or linguist check also looks for person names (L3, rule 4).
3. Skip files that a creator marks as about children, and skip channels of people who appear to be under 18 (ADR-0007 item 3).
4. Write no sample line, no name and no handle to a log, a bead, a PR or a chat. The tool prints counts only.
5. The privacy policy needs no new entry if the tool keeps no personal data and the creators are told what happens to their file. **Lawyer** if a future route processes more than the creator's own file.

### L8. `robots.txt` and AI-crawler rules for each candidate source

The agent read the robots files on 2026-12-20. It followed ADR-0007 item 5a for sites that block AI crawlers: no new fetch of the live site, no fallback. It read the YouTube ToS live by mistake (section 4).

| Source | What the file or terms say | Result |
|---|---|---|
| youtube.com | `User-agent: *` disallows `/api/`, `/timedtext_video`, `/youtubei/`, `/t/terms` and other paths. The terms ban automated access except for search engines. | No v1 route. Later: creator grants only (A1). Do not fetch, including `/t/terms`. |
| opensubtitles.org | `Content-Signal: search=yes,ai-train=no,use=reference`. Express Article 4 reservation. GPTBot, ClaudeBot, CCBot, anthropic-ai and Google-Extended are disallowed. `/*/download/` is disallowed for `*`. | Blocks AI crawlers. Item 5a applies. No new fetch. |
| opensubtitles.com | The terms and robots pages returned HTTP 403. | Unknown. Treat as blocking (ADR-0007 item 5a). |
| opus.nlpl.eu | `*` disallows archive downloads (`/opus/*.tar`, `*.gz`, `*.zip`) and tool paths. No AI-agent rule. The corpus pages returned 404. | No new fetch (L2). |
| object.pouta.csc.fi (host of the `OS` file) | Not read. | Unknown. No new fetch. |
| Open datasets (A2) | Not read in this review. | The spike reads the robots file and the license of each host before it downloads. |
| Creator files (A1) | Not applicable. The creator sends the file. | Allowed. |

## 9. Sources read and not read

| Source | Status on 2026-12-20 |
|---|---|
| [YouTube Terms of Service](https://www.youtube.com/t/terms) | Read live, dated 2023-12-15. **Not allowed by item 5a**: robots.txt disallows `/t/terms`. The project owner must accept the clauses or re-check them from one archived copy (D1). |
| [YouTube API Services Terms](https://developers.google.com/youtube/terms/api-services-terms-of-service) | Read. No date on the page. |
| [YouTube Developer Policies](https://developers.google.com/youtube/terms/developer-policies) | Read. Part III.E in full. Parts III.I to III.L in a summary only. No date on the page. |
| [captions.download reference](https://developers.google.com/youtube/v3/docs/captions/download) | Read. |
| [YouTube license help article](https://support.google.com/youtube/answer/2797468) | Read. |
| [youtube.com/robots.txt](https://www.youtube.com/robots.txt) | Read. |
| [opensubtitles.org/robots.txt](https://www.opensubtitles.org/robots.txt) | Read. |
| [opus.nlpl.eu/robots.txt](https://opus.nlpl.eu/robots.txt) | Read. |
| OPUS OpenSubtitles corpus page and its terms | **Not read.** The pages returned HTTP 404 at the address tried here. The license facts are unknown. [core-entry-list.md](../../content/plans/core-entry-list.md) line 40 says the text is from copyright subtitles and is not under an open license. This review did not check that. |
| OpenSubtitles terms and disclaimer, opensubtitles.com robots | **Not read.** HTTP 403. The agent used no fallback (ADR-0007 item 5a). |
| [17 U.S.C. 107](https://www.law.cornell.edu/uscode/text/17/107) | Read. |
| [UK CDPA 1988 section 29A](https://www.legislation.gov.uk/ukpga/1988/48/section/29A) | Read. |
| EU Directive 2019/790 articles 3 and 4 (EUR-Lex) | **Not read.** The server returned an empty answer. The statements about articles 3, 4(2) and 4(3) are from the agent's background knowledge. **Lawyer:** check them. |
| India Copyright Act 1957 section 52 | **Not re-read.** The official sites failed. This page uses the text that ADR-0007 section 2 records (read 2026-12-05). |
| India DPDP Act 2023 | **Not read.** |
| *ANI v OpenAI* (Delhi High Court, interim order of 2026) | News summaries only. The order was not read. Unverified. The court limited the order to that case. |
| Wayback copies of robots files | **Not tried.** |
| India Copyright Act 1957 sections 19, 30 and 30A | **Not read.** Background knowledge. **Lawyer.** |
| Licenses of A2 datasets (for example Common Voice, IndicVoices) | **Not read.** The spike does this. |

Note: epic design section 5 lists a CC-licensed caption route. This page overrides it for now (X3). The human should update the design (D6).

## 10. Decisions and lawyer items

The human has already answered the route scope, the OPUS question and the news question (section 7, "Human decisions already made"). These items are still open.

| # | Item | Who |
|---|---|---|
| D1 | YouTube ToS: the agent read the clauses live, which item 5a does not allow. Accept them, or re-check them from one archived copy. | **Human** |
| D2 | Ask YouTube for written approval of the API route (X2)? Recommended: no. | **Human** |
| D3 | The grant text in section 6, the retention period for creator emails and replies, and whether a named credit needs an ADR-0007 amendment. Needed only when A1 starts. | **Human** |
| D4 | Amend ADR-0007 item 1 (separate bead) if a dataset behind a login, an account or a click-through agreement is wanted. As the ADR stands, such a dataset is not allowed. | **Human** |
| D5 | Read the A2 dataset licenses, robots files and news site terms before any download. | Spike (bead OtherTongue-48ek.2) |
| D6 | Update the epic design section 5, which lists a CC-licensed caption route. This page overrides it for now. | **Human** |
| D7 | Does a PDF or an email reply meet Copyright Act sections 30 and 30A for a creator's grant? | **Lawyer** |
| D8 | L1: whether a transient copy for counts is lawful in the UK (section 29A, non-commercial, and whether the project has a "research purpose"), the EU (article 4) and India (section 52) for sources outside A1 and A2. | **Lawyer** |
| D9 | L4: whether caption text on a CC BY video is under the CC license, and who owns a community or auto track. | **Lawyer** (only if a CC route is wanted) |
| D10 | L5: contributory liability for a link to an unofficial upload. Phase C only. | **Lawyer** |

## Revisit when

- A lawyer reviews L1, L4 or section 30 of the Indian act.
- YouTube changes its terms or Developer Policies.
- The human wants quotes (ADR-0007 Q2) or an embedded player.
- opus.nlpl.eu or opensubtitles.org publish new terms.
