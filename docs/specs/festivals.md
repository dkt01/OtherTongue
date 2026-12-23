# Spec: festival decorations and culture notes

- **Status:** Proposed (bead OtherTongue-cdta.4). No bead builds it yet: section 15 proposes the beads. A rule that is marked "Proposal" waits for an answer of the human (section 16). No Telugu name, greeting, word, note or date that this spec uses is native-verified.
- **Decisions:** the design standard, chapters [Festivals](../design-standard/festivals.md) and [Add a festival](../design-standard/add-a-festival.md) (state: proposal; open decisions D11 to D16, D21, A2 and A3). [ADR-0021](../adr/0021-design-token-architecture.md) (proposed), section 6: it leaves the festival files to the beads of this spec. [ADR-0008](../adr/0008-content-schema.md) (records, sources, verification). [ADR-0010](../adr/0010-lesson-and-quiz-format.md), section 4 (the note record). [ADR-0002](../adr/0002-offline-storage-and-sync.md) (packs, `ot-settings`). [ADR-0007](../adr/0007-content-licence-and-source-use.md) (no text of a source, privacy of a reviewer). If this spec and an accepted ADR disagree, the ADR wins.
- **Inputs:** [content/plans/2026-12-23-festivals.md](../../content/plans/2026-12-23-festivals.md) ("the plan": the proposed Telugu list, the draft input for each note, the dates of 2027, the date sources and the questions for the native speaker). [SYSTEM.md](../../design/OtherTongue-cdta.1/SYSTEM.md), part 1 (the mockups of option B). [dictionary.md](dictionary.md) and [lessons.md](lessons.md).
- **Request of the human, 2026-12-23:** "I like the idea of festival decorations for major festivals as it helps immerse the learner in the culture.  I would like some way to help the learner discover more instead of being confused about why the app looks different."

This spec gives the data, the dates, the rule for the day, the notice, the culture notes, the setting, the code structure and the tests of the festival feature. The design standard owns the look. This spec does not repeat a size, a color or an interface text of the standard. Section 13 lists each point where this spec differs from the standard or answers one of its open decisions. Each such point is a proposal for the human.

## 1. Terms

| Term | Meaning |
|---|---|
| Festival | One `festival` record of a language (section 3). Its kind is `decorate` or `note-only` |
| Festival skin | The 3 decoration colors and the 3 drawings of one festival ([standard](../design-standard/festivals.md#what-a-festival-skin-has)) |
| Home page | A page of the Home template of the standard: Learn or Script |
| Page view | The time from the load of a page (app start or a change of route) to the next change of route |
| Decorated page | A Home page in a page view that shows a festival (section 6) |
| Notice | The box on a decorated page that names the festival and says why the app looks different |
| Last line | The text line at the end of a decorated page that names the festival |
| Culture note | The page about one festival. It is open on each day of the year |
| On | A festival is on when one of its date rows holds the local date of the device |
| Reader | A native speaker who confirms content. The data names a reader only by a role ID (ADR-0008 section 11) |

The decoration, the notice and the culture note always come together ([standard](../design-standard/festivals.md#the-3-parts)). A festival of the kind `note-only` has the culture note only.

## 2. Who decides

| Who | Decides or does |
|---|---|
| The human | Owns the list, the kind of each festival and the order of delivery. Decides each case of section 4, rule 8 |
| A reader | Confirms each name, greeting, note, word and drawing (hard rule 7 of [factory.md](../factory.md)) |
| `linguist`, `ux-designer` | Propose the list, write the drafts and make the drawings |
| `legal-privacy` | Checks the terms of each date source, and the reader questions of rule 3, before they are used |
| No agent | Approves a festival or sets `native-verified` |

Rules:

1. **The list.** The proposed Telugu list is in the plan, section 1: 7 festivals of the kind `decorate`, 8 of the kind `note-only`, and candidates. The human did not accept it yet (Q2).
2. **Respect.** The [rules of respect](../design-standard/festivals.md#rules-of-respect) apply to the list, to each text and to each drawing. This spec adds no rule of respect. It adds checks for them: rule 6 of this section, and section 3, rule 6.
3. **A reader confirms only a festival that the reader says they can confirm.** Before the first festival batch, a reader gets one question for each festival, for example "Are you confident to check a short note about Sankranti?" (plan, section 7, part 1). The linguist records evidence for a festival only from a reader who answered "yes" for it. Proposal (D12, Q3).
4. **No file records the faith, the home region or the community of a reader,** and no question asks for it (ADR-0007 section 5). A pattern of answers to rule 3 in a public batch file can still point to the faith or the region of a reader role. Thus `legal-privacy` reads the questions of rule 3 before they are sent (Q8).
5. **Regions.** A statement about a region in a note or in a festival text needs a citation that is not a native speaker (ADR-0008 section 9). The texts say "many families", not "all".
6. **The festival report.** For a PR that changes a festival record, the validator prints one report: each festival with its kind, its state, the reader role of each evidence item and if it gets a decoration (section 5), and each changed date row with the title of its source. The Review Packet holds the report. The human reads it at merge.
7. **Balance of the decorations.** With rule 3, fewer festivals can have a decoration than the list has, and the decorations can then lack the balance of the list. The list of culture notes keeps the balance. The festival report shows the set of decorations, so the human decides with the fact in view (Q3).

## 3. The `festival` record

**Proposal: amendment 5 of ADR-0008** (open decision A2 of the standard). The change is additive (ADR-0008 section 13, rule 4), so `schema_version` stays 1. The bead that builds the validator writes the amendment note (section 15, F3). The human approves it.

Files: `content/<lang>/festivals/<id>.json`. An ID starts with `<lang>-fest-`. A lexeme ID must not start with it. The schema is closed. The record has the common fields of ADR-0008 section 2 with `type` `festival`, and these fields:

| Field | Type | Required | Rule |
|---|---|---|---|
| `revision`, `verification` | | yes | ADR-0008 sections 2 and 10 |
| `name_en` | string | yes | 1 to 40 characters. The English name: "Sankranti" |
| `name` | lexeme ID | yes | The name in the script (rule 1) |
| `kind` | `decorate` or `note-only` | yes | The human decides it. A day of mourning or fasting is `note-only` |
| `skin` | string | for `decorate` | It matches `^[a-z0-9-]{1,32}$`. It is the value of `data-festival` (section 10). Not allowed for `note-only`. 2 festivals of one language cannot have the same `skin` |
| `summary_en` | string | yes | 1 to 60 characters. The description in a list row: "Harvest festival" |
| `when_en` | string | yes | 1 to 40 characters. The time of the year: "January", "The date follows the moon" |
| `culture_note` | note ID | yes | The note record with the text "What it is" and the words (rules 2 to 4) |
| `greetings` | example IDs, in order | yes | 0 to 2, each once. Empty for a day of mourning |
| `notice_en` | string | for `decorate` | 1 to 200 characters. The sentence of the notice: one fact about the festival, then why the app looks different. Not allowed for `note-only` |
| `look_en` | string | for `decorate` | 1 to 200 characters. What the app shows on the days of the festival. Not allowed for `note-only` |
| `dates` | date rows | yes | Section 4. Can be empty |
| `yearly` | boolean | no | Default `true`. `false` for a festival that is not in each year (section 4, rule 9) |
| `tags`, `sources`, `questions`, `note` | | no | As in an ADR-0008 example record |

Rules:

1. **The name is a lexeme.** Thus the name is a word of the dictionary, with its spellings, its sound and its own verification. The app takes the script and the main romanization from it. A Latin spelling that is another word (`diwali`, `dussehra`, `ramadan`) goes into `search_spellings` of the lexeme, not into `romanization_casual`. [romanization.md](romanization.md) has no rule yet for a loan word that people type with its English spelling (`christmas`, `ramzan`). The content bead proposes that rule first (plan, row 5.8).
2. **The words are the items of the note.** "Words for the festival" shows each lexeme in `items` of the note record, in stored order. The festival record has no second list of words.
3. **Paragraphs.** `text_en` of a culture note has 1 to 3 paragraphs. A line feed (U+000A) ends a paragraph. The limit of 1000 characters stays ([lessons.md](lessons.md), section 1).
4. **The field name is `culture_note`,** because `note` is the author comment of ADR-0008.
5. **English text.** `name_en`, `summary_en`, `when_en`, `notice_en` and `look_en` have no character of the Telugu block and no `{` or `}`. The warning of [lessons.md](lessons.md), section 6, for a Latin-letter Telugu word applies to them. Their linked items are the `name` lexeme, the items of the note and the greetings.
6. **Not "Happy".** `notice_en` and `look_en` do not have the word "Happy". This is an error. The app does not greet the learner (rule of respect 3). A greeting is an example record, and its `translation_en` can have the word.
7. **Refs.** Each ID in `name`, `culture_note` and `greetings` exists, has the right type and the language of the record, and is not superseded.
8. **Aspects** (ADR-0008 section 10). The record gets 2 new aspects. They are not per target.
   - `festival`: `name_en`, `name`, `kind`, `summary_en`, `when_en`, `greetings` with their order, `notice_en` and `look_en`.
   - `drawing`: `skin`, with the 3 drawings and the 3 colors of that skin as the batch row shows them.
   - `native-verified` needs coverage of `festival`. For the kind `decorate` it also needs coverage of `drawing`.
   - `dates`, `yearly` and `sources` are outside all aspects. A person checks a date against its source (section 4, rule 10).
9. **A changed drawing.** A PR that changes a drawing or a color of a festival skin adds a `reopened` item for `drawing` to the festival record. No tool checks this, because the drawings are in `apps/web`. The Review Packet of that PR says that the item is there.
10. **How a reader sees a drawing is open.** A batch row is text today. The bead of the drawings decides it with the `content-batch` skill (section 15, F6).
11. **No stable ID.** No event names a festival, and the human can remove a festival for a reason of respect. Thus the amendment makes one exception to ADR-0008 section 2, "Retired items", rule 9: a festival ID is not in `content/shipped-ids.json`. The record has no `superseded_by`, and a person can delete it. The note record of the festival obeys rule 9 as each note does.

## 4. Dates

A date row has these fields:

| Field | Type | Required | Rule |
|---|---|---|---|
| `start`, `end` | date, `YYYY-MM-DD` | yes | The first and the last day. A calendar date with no time and no time zone. `end` is not before `start` |
| `certainty` | `fixed`, `official` or `expected` | yes | Rules 3 to 5 |
| `sources` | citations (ADR-0008 section 8) | for `official` and `expected` | 1 or more |

Rules:

1. **Nothing computes a lunar date:** not the app, not the validator and not a build tool. A person reads each date in a named source and enters it.
2. **The date authority.** The plan of a language names the source that decides a date. For Telugu, it is the yearly holiday orders of the governments of Telangana and of Andhra Pradesh (plan, section 4.1). If the list of the central government differs, the state orders win. A row can cite the list of the central government only for a day that no state order has. If the 2 states differ for a festival, no row is entered and the human decides.
3. **`fixed`:** the festival is on the same month and day in each year (Christmas). The row needs no source. The validator checks that all `fixed` rows of a festival have the same month and day.
4. **`official`:** an order that rule 2 names gives the date for that year. The row cites the order. The `title` of the source record names the body, the number and the date of the order. The repository holds no text of an order (ADR-0008 section 8, validator rule 1).
5. **`expected`:** the day depends on the sighting of the moon. The row cites the order that gives the expected day. The row holds the expected day and 1 day on each side. The texts say "about now" in place of "today". Proposal (Q5).
6. **3 days at most** (D14, the proposal of the standard): `end` is 2 days after `start`, or less. A longer festival gets its main days. A reader says which days they are.
7. **Rows are not keyed by year.** The rows of a festival are in the order of `start`, and they do not overlap. A festival can have 0, 1 or more rows in a calendar year. Reasons: a festival of the Islamic calendar can be 2 times in one calendar year, and a festival can be absent in a year.
8. **One decoration on a day.** If rows of 2 `decorate` festivals of one language hold the same day, the validator gives an error. The author does not select the festival that keeps the day. The human decides each case, because it is a decision of respect. Proposal (Q6). Example: in 2027 the last day of Bathukamma is 2 days before Dasara (plan, section 3.1), so a row of 3 days for each of them can hold the same day.
9. **When the dates end.** The app only looks for a row that holds the day (section 6). A festival with no such row has no decoration and no notice. Its culture note stays. From 1 December, the validator warns for each festival that has 1 or more rows, is not `yearly: false`, and has no row that starts in the next calendar year. This is a warning and not an error: a check must not fail on a PR because the calendar date changed. A task that returns each December enters the dates of the next year when the orders come out (section 15, F9). Proposal (Q4).
10. **A person reads the order itself** before an `official` or `expected` row ships. A news report of an order is not sufficient. The festival report (section 2, rule 6) shows each changed row to the human.
11. **Other countries.** A row is the date in the place of the date authority. The app applies it to the local calendar of the device (section 6, rule 1). A community in another country can keep the festival on another day. The app does not model this.
12. **Terms of the sources.** `legal-privacy` checks the terms of each date source before the first row ships (plan, section 4.2; Q8).

## 5. Verification and the pack

1. **Pack rows.** The pack of the language gets a list `festivals`. A row has `id`, `name_en`, `name`, `skin`, `decoration`, `state`, `summary_en`, `when_en`, `culture_note`, `greetings`, `notice_en`, `look_en` and `dates` (`start`, `end`, `certainty`). The pack build makes `decoration` and `state` (rule 2). The row does not ship `kind`, `sources`, `questions`, `note`, `tags`, `yearly` or `verification`.
2. **What ships.** `draft` records never ship (ADR-0008 section 10, "What ships"). The pack build decides the other cases:

| Case | Result in the pack |
|---|---|
| The festival record, its note or its `name` lexeme is `draft` | The festival is left out. The pack build prints its ID |
| A greeting or an item of the note is `draft` | The festival ships without that greeting or item |
| The festival record or its note is `agent-checked` | `state` is `agent-checked`. The culture note shows the tag "Unverified" |
| The festival record and its note are `native-verified` | `state` is `native-verified` |
| The kind is `decorate`, and the festival record, its note, its `name` lexeme, each greeting and each item of the note are `native-verified` | `decoration` is `true` |
| Each other case | `decoration` is `false`. The festival has the culture note only |

3. **This is D15, as the standard proposes it:** a note can ship with the tag "Unverified", and a decoration waits for the readers. The app has no state logic of its own. It reads `decoration` and `state`.
4. **Alpha packs and strict packs** use the same rules, as the "Unverified" label of the dictionary does ([dictionary.md](dictionary.md), section 11.1, rule 6). A culture note is not a lesson.
5. **Notes.** The pack ships a note that a shipped festival names. Today it ships only the notes of lessons.
6. **Pack format.** The pack format version is apart from the schema version (ADR-0008 section 13, rule 6). Bead F3 tests that the app of the last release accepts a pack with the new list. If it does not, the bead raises `schemaVersion` of the pack.
7. **Unknown values.** The app ignores a date row with an unknown `certainty` (ADR-0008 section 13, rule 7).

## 6. Which festival is on, and when the app decorates

1. **The day is the local calendar date of the device.** The app makes `YYYY-MM-DD` from the local year, month and day (`getFullYear`, `getMonth`, `getDate`). It does not use `toISOString`, which gives the UTC date. No server call decides the day. Example: on a device in Chicago, a festival with a row for 2027-04-07 is on from 00:00 to 24:00 of 7 April, Chicago time.
2. **On.** A festival is on if one of its rows has `start` ≤ the day ≤ `end`. The compare is a string compare.
3. **The festival of the day.** It is the one festival of the active language that is on, has `decoration` `true`, and has a `skin` whose files the app has. A pack can be newer than the app: a festival with a skin that the app does not know has the culture note only.
4. **Two festivals.** A valid pack has no day with 2 such festivals (section 4, rule 8). If the app finds 2, that day has no festival of the day.
5. **When.** The app finds the festival of the day at each load of a Home page, before that page paints. It uses no timer. A page in view does not change at midnight.
6. **All or none in a page view.** A decorated page has the 3 drawings, the notice (if it is not closed) and the last line, from its first paint. If the festival of the day, the setting or the drawings are not ready when a Home page paints, that page view has no festival part. The next load of a Home page shows the festival. The app sets or removes `data-festival` on the root element only at a change of route, before the new page paints.
7. **Which pages** (D13, proposal). The decorated pages are the Home pages: Learn and Script. Each other page has no card drawing, no badge on the logo tile, no notice and no last line. Thus each page with a decoration has its reason on it. The drawing beside the name on a culture note is not a decoration of a day: that page is about the festival, and its drawing does not depend on the day (section 8, rule 4).
8. **The setting.** With "Show festival decorations" off, no day has a festival of the day (section 9).
9. **The clock.** The app does not correct a wrong device clock. One function gives the day, and tests replace it.
10. The lesson-end drawing, the lessons, the "Next" rule and the review queue do not change on a festival day (D16, the proposal of the standard).

## 7. The notice and the last line

The look, the parts and the texts are in the standard ([The notice](../design-standard/festivals.md#the-notice)). These rules give the data and the behavior.

1. **Data.** The heading is `name_en`. The name in the script and its main romanization come from the `name` lexeme. The sentence is `notice_en`. The drawing is `f-motif-tile` of the skin.
2. **Helpers.** The switch "Romanization" hides the romanization in the notice, as on a word tile. `name_en` and the sentence always show, because they carry the reason. Proposal.
3. **"Read about …"** opens the culture note of the festival (section 8).
4. **"Close"** stores the key `<festival id>:<start>` of the row that is on (section 9). The notice is then hidden on each Home page, on this device, until that row ends. The drawings and the last line stay. The standard says "in that year": section 13, S3.
5. **The last line** has 2 links: the culture note, and the group "Festivals" of Settings.
6. **`expected`.** For a row with the certainty `expected`, the kicker and the last line use the "about now" texts of the standard. `notice_en` of such a festival also says "about now". The validator warns if a festival has an `expected` row and its `notice_en` has the word "today".
7. **No count and no offer.** The app shows no text before a festival starts and no text after it ends.

## 8. Culture notes

1. **The list** is the view "Culture notes" of the Dictionary ([standard](../design-standard/components/content.md#list-of-culture-notes)). It shows each festival of the pack, of the 2 kinds. Path (proposal): `/dictionary/culture`.
2. **Order of the list.** First the festivals that are on. Then the festivals with a later row, in the order of the `start` of that row. Then the other festivals, in the order of `name_en`. Proposal.
3. **The tag "Today"** is on a row whose festival is on. For an `expected` row, the tag is "About now".
4. **The page** of one festival has the path `/dictionary/culture/<festival id>` (proposal). Its parts are in the standard ([Culture note](../design-standard/components/content.md#culture-note)). The data of each part:

| Part | Data |
|---|---|
| Kicker | The fixed words of the standard, then `when_en` |
| Name | `name_en` (`h1`). Then the script and the main romanization of the `name` lexeme. The drawing `f-motif-tile` shows only if `decoration` is `true`, the app has the skin and the setting is on |
| "Unverified" | `state` is `agent-checked` |
| "What it is" | The paragraphs of `text_en` of the note |
| "What people say" | Each greeting: the `script`, the main romanization and `translation_en` of the example, and its audio. With no greeting, the page has no such part |
| "Words for the festival" | Each lexeme in `items` of the note that the read layer returns, as a dictionary result. A word in state `agent-checked` has its own "Unverified" label |
| "Why the app looks different" | `look_en`, then the link to Settings. Only if `decoration` is `true` |
| "Read it again" | Fixed text |

5. **Audio.** The audio of a greeting obeys the rules for an example on a dictionary entry page ([dictionary.md](dictionary.md), section 11.2). If [ADR-0018](../adr/0018-device-voice-for-dictionary-items.md) (proposed) is accepted, the device voice speaks a greeting that has no clip, with the label "Draft audio". Until then, such a greeting shows the no-audio text of that section.
6. **Read layer.** The list and the page read the pack only through the pack read layer ([dictionary.md](dictionary.md), section 2, rule 5). An ID that the layer does not return gives the "not found" page of the dictionary (section 11.3, rule 4 of that spec).
7. **Always open.** The list and each page are open on each day of the year, also offline, and also with the setting off.
8. **A link from the word.** The dictionary entry of a lexeme that is the `name` of a festival has a link to the culture note. Proposal. Thus a learner who searches for the name finds the note.
9. **No festival.** If the pack of the active language has no festival, the Dictionary has no view "Culture notes".

## 9. The setting and the data on the device

**Proposal: an amendment of ADR-0002** (open decision A3 of the standard). The bead that builds the switch writes it (section 15, F8). The human approves it.

| Key | Store | Value |
|---|---|---|
| `setting:festivalDecorations` | `kv` of `ot-settings` | Boolean. Default `true` |
| `setting:festivalClosed` | `kv` of `ot-settings` | A list of keys `<festival id>:<start>`. When the app adds a key, it removes each key whose `start` is more than 1 year before the day |

Rules:

1. The 2 values are device preferences. They hold no personal data. They survive sign-out, and each user and each language of the device shares them. The amendment adds them to the `ot-settings` row and to sign-out rule 5 of ADR-0002.
2. They are not events. They do not sync. The app sends them to no server, and no telemetry counts them.
3. The feature adds no key to `localStorage`. Section 6, rule 6 makes a copy for the first paint unnecessary. The part of A3 about a copy of the active skin for a second language stays open.
4. **Settings.** The group "Festivals" is in the standard ([Setting](../design-standard/festivals.md#setting)). The switch shows if the pack of the active language has 1 or more festivals with `decoration` `true`. The row "Culture notes" shows if the pack has 1 or more festivals.
5. With the switch off, a Home page has no drawing, no badge, no notice and no last line. A culture note has no drawing. The culture notes stay.

## 10. Code structure, offline use and budgets

ADR-0021 section 6 leaves these points to the beads of this spec. Each row is a proposal.

| Part | Where | Loaded |
|---|---|---|
| The `--f-*` values of a language | `apps/web/src/tokens/festival-<lang>.css`. It declares only `--f-*` tokens, with the 2 dark blocks of ADR-0021 section 3. The selector is `:root[data-skin='<lang>'][data-festival='<skin>']` for a decorated page, and `:root[data-skin='<lang>'] [data-festival='<skin>']` for the drawing box of a culture note | In the initial CSS. It is small: 3 colors for each skin, 3 times |
| The 3 drawings of a festival skin | One file for each skin in `apps/web/src/lib/festival/skins/<lang>/`, as SVG symbols | Only for a decorated page of that festival, and for its culture note. In the service worker precache |
| The rule for the day, and one store | `apps/web/src/lib/festival/`. The rule is a pure function of the pack rows, the day and the 2 settings | With the Home page |
| The notice and the last line | Components of the Home page | With the Home page |
| The list and the page of culture notes | A lazy chunk of their own. The chunks of the Dictionary keep their budgets ([dictionary.md](dictionary.md), section 9) | When the learner opens the view or a note. In the precache |

Rules:

1. **Name check.** The bead extends `scripts/check-token-names.mjs` (ADR-0021 section 4): a file `festival-<lang>.css` has the owner `f`, and cases (b) and (e) apply to it. An `--f-*` token has no value with no `data-festival`, and no forced-colors value (ADR-0021 section 2.4, item 1). Only a festival drawing reads an `--f-*` token.
2. **No inline style.** The content security policy forbids it. A drawing gets its colors from tokens and from `currentColor`.
3. **State owners:**

| State | Owner | Persisted |
|---|---|---|
| Festival rows, notes, words | The pack read layer | In the pack |
| The festival of the day for this page view | One store in `apps/web/src/lib/festival/` | No |
| The switch and the closed keys | The settings store | `ot-settings` (section 9) |
| `data-festival` | The same store. Rule: section 6, rule 6 | No |

4. **Offline.** A festival day needs no network. The dates, the notes and the words are in the pack. The token file and the drawings are static files of the app shell. A greeting clip is in the pack cache.
5. **Service worker.** No new cache rule. The existing precache pattern holds the token file and the drawing files. The bead tests that each drawing file is in the precache.
6. **Server.** No route, no table and no event changes.
7. **Budgets.** The initial JS budget (64 KiB, gzip) and the initial CSS budget (20 KiB, gzip) do not grow. The drawing file of one festival skin is 4 KiB (gzip) or less. The chunk of the culture notes is 6 KiB (gzip) or less. The 2 numbers are proposals: the bead that builds each part measures it, and `architect-frontend` sets the number. The bead adds each line to `scripts/check-bundle-size.mjs` and to [building.md](../building.md).
8. **One skin at a time.** The page holds the drawings of 1 festival at most.
9. **Skins and records agree.** A test compares the `skin` values in `content/<lang>/festivals/` with the drawing files and the token file of the app. A skin with no record is an error. A record of the kind `decorate` with no skin files is not an error: the test lists it, and the app shows that festival with the culture note only (section 6, rule 3).

## 11. Accessibility

The rules are in the standard ([Festivals](../design-standard/festivals.md#rules), [Accessibility](../design-standard/accessibility.md), [Motifs](../design-standard/motifs.md)). This list says what the build must prove (section 14).

1. **Words carry the reason.** A drawing never is the one sign of a festival. A drawing has `aria-hidden="true"`, takes no pointer input and is no tab stop.
2. **No control moves.** With the notice closed, each control of a Home page is at the same place with and without the festival.
3. **The notice** is a `section` with a heading. It is not a dialog and not a live region. After "Close", the focus goes to the next item of the page.
4. **Contrast.** No text is on an `--f-*` color. The card drawing uses the color of the letter of the skin, so a festival adds no pair to the pair list ([the declared case](../design-standard/festivals.md#the-declared-case)).
5. **Forced colors.** Each festival drawing is hidden. The notice stays and has an edge.
6. **Reduced motion.** Version 1 has no motion and no sound, so nothing changes. A later motion is a change of the standard.
7. **Telugu text** has `lang="te"`, and a romanization has `lang="te-Latn"`. The app does not cut a Telugu string by code unit.
8. **Large text.** At 200% text and at a width of 320 px, the notice has no sideways scroll and cuts no Telugu word.
9. **No pressure.** No count of days, no offer and no "do not miss" (rule of respect 7).
10. The `accessibility` agent reviews each build PR and each festival skin.

## 12. How another language adds festivals

A festival is data and a skin. A new language changes no component and no store.

1. **A reader for the language exists.** A language can ship with no festival ([Add a language](../design-standard/add-a-language.md#festivals)).
2. **A plan file** in `content/plans/` holds the proposed list, the date authority of the language (section 4, rule 2) and the questions for the readers. The human accepts the list.
3. **Content.** The records are in `content/<lang>/festivals/`, with their notes, lexemes and examples. Each festival obeys [Add a festival](../design-standard/add-a-festival.md) and sections 2 to 5.
4. **Skin.** The language gets `festival-<lang>.css` and one drawing file for each skin (section 10). A `skin` value is unique in its language only.
5. **Active language only.** The app reads the festivals of the pack of the active language. A festival of another language never decorates ([standard](../design-standard/festivals.md#rules), rule 9).
6. **Device values.** The switch is one value for all languages. A closed key holds the festival ID, which starts with the language code.
7. **Interface text.** A fixed text that names the language takes `name_en` of the language record.

## 13. Differences from the design standard, and changes that it needs

This bead does not change the standard. Each row is a proposal for the human. Bead F10 (section 15) applies the accepted rows.

| # | Where in the standard | This spec |
|---|---|---|
| S1 | Festivals, "Data" 2; Add a festival 2.2: certainty "fixed, computed or expected", and one row for each year | The values are `fixed`, `official` and `expected`. Version 1 has no `computed` value. A `fixed` row needs no source. Rows are not keyed by year (section 4, rules 3 to 7) |
| S2 | Festivals, "Data" 3; Add a festival 2.5: 12 months of dates, and a warning below 12 months | A government order gives 1 year only. The warning starts on 1 December (section 4, rule 9) |
| S3 | Festivals, "The notice" 1 and "Data" 5: "Close" by festival and year | By festival and row (section 7, rule 4) |
| S4 | Layers, rule 7: `data-festival` can come after the first paint | All or none in a page view (section 6, rule 6). A drawing with no notice must not occur |
| S5 | Festivals, rule 6 (D13): the main pages. The logo badge is in the navigation of each page | The Home pages only, with the badge (section 6, rule 7) |
| S6 | No rule for 2 festivals on one day | Section 4, rule 8 |
| S7 | Add a festival 2.4: an `expected` date | The row holds 1 day on each side (section 4, rule 5). The standard gives the "about now" form of the kicker, of the last line and of the tag "Today" |
| S8 | D12; rule of respect 5: "a second reader from that tradition" | A reader who says they can confirm the festival. No record of a faith or a region (section 2, rules 3 and 4) |
| S9 | Culture note, part 7: one greeting | 0 to 2 greetings (section 3) |
| S10 | A2 and A3 | Sections 3 and 9. The amendments are in beads F3 and F8 |
| S11 | D11: the feature is later than stage 1 | Yes. The order is in section 15: the notes first, then the decorations |
| S12 | D21: the public site and e-mail | No festival skin, no notice and no culture note on the Astro site, in e-mail or in the review portal |
| S13 | Layers, step 3: the festival skin applies with `data-festival` on the root element | Also on the drawing box of a culture note, on each day of the year (section 10) |
| S14 | The Telugu skin, "Festival skins": the list, the drawings and the draft note | The plan, section 6, lists 11 doubts of the linguist. Examples: kites for Sankranti, the crescent for Ramzan, the stack of flowers for Bathukamma, and Dasara as a candidate only |

D14, D15 and D16 keep the proposal of the standard (section 4, rule 6; section 5, rule 3; section 6, rule 10).

## 14. Tests

| Test | Proves |
|---|---|
| Unit: the rule for the day | A day before, in and after a row. The local date in a zone ahead of UTC and in a zone behind UTC, near midnight. An `expected` row. An unknown `certainty`. An unknown skin. 2 festivals on one day give none. The setting off gives none |
| Validator: one test for each error and each warning of sections 3, 4 and 7 | Each check fails when it must |
| Pack build | Each row of the table in section 5. A note of a festival ships |
| Playwright: a Home page with a fixed day, in the 2 themes, phone and desktop | The 3 drawings, the notice and the last line are there from the first paint. Axe passes |
| Playwright: the positions of the controls | With the notice closed, 0 controls move between a festival day and a normal day |
| Playwright: late data | A Home page that paints before the festival is ready does not change in view. The next load shows the festival |
| Playwright: "Close" | The notice stays closed after a reload, and on the other Home page. The focus goes to the next item |
| Playwright: the setting off | No drawing, no badge, no notice and no last line. The list of culture notes stays |
| Playwright: offline | A festival day and a culture note work with no network |
| Playwright: forced colors, in the 2 themes | 0 festival drawings show. The notice has an edge |
| Playwright: the culture note | Each part of section 8. With no greeting, no part "What people say". Axe passes |
| Playwright: a task page and the review portal | No `--f-*` token and no festival drawing |
| Bundle check, and the test of section 10, rule 9 | The budgets of section 10, rule 7. The skins and the records agree |
| Screen reader (NVDA, TalkBack) | The notice is a region with a heading. No drawing is read |

## 15. Delivery order and beads

The human decides the order and makes or approves the beads. This table is a proposal. The feature is not in release 0.1.0-alpha.3.

| # | Bead | Agent | After |
|---|---|---|---|
| F1 | Human: accept the festival list and answer the questions of section 16 | The human | This spec |
| F2 | Legal: the terms of the date sources, and the reader questions | `legal-privacy` | This spec |
| F3 | The `festival` record: schema, validator, festival report, pack rows, amendment 5 of ADR-0008 | `builder-web` | F1 |
| F4 | Content: the name and greeting records as drafts, the loan-word rule for romanization.md, and festival batch 1 for the readers | `linguist` | F1, F2 |
| F5 | Content: the festival records, notes, words and greetings of the list, and the dates of the year | `linguist` | F2, F3, F4 |
| F6 | Design: the 3 drawings and the 3 colors of each `decorate` festival, and how a reader sees them | `ux-designer` | F1, F4 |
| F7 | Web: the list and the page of culture notes, and the row "Culture notes" of Settings | `builder-web` | F3, the Dictionary of the redesign |
| F8 | Web: the rule for the day, the switch and the closed keys (amendment of ADR-0002), `data-festival`, the token file, the notice, the last line and the slots. Then each confirmed skin | `builder-web` | F6, F7, the Learn and Script pages of the redesign |
| F9 | Each December: enter the dates of the next year | `linguist` | F5 |
| F10 | Standard: apply the accepted rows of section 13 | `ux-designer` | F1 |

After F7, the learner can read the culture notes, with the tag "Unverified" where it applies. After F8, a confirmed festival decorates.

## 16. Questions for the human

| # | Question | Proposal |
|---|---|---|
| Q1 | Can version 1 be simpler? | Yes, in 4 ways that this spec already uses: the notes ship before the decorations (F7, then F8); only Learn and Script are decorated; no `computed` dates; and 2 festivals on one day are an error, not a rule in the app. One more cut is possible: the Learn page only, with no decoration on Script |
| Q2 | Is the list of the plan (section 1) accepted, with the kind of each festival? The plan, section 7, also asks if New Year's Day is in the list, and if the Sankranti note names the cockfights | The list of the plan |
| Q3 | D12: a reader confirms only a festival that the reader says they can confirm. Do the decorations start if the confirmed set has festivals of one faith only? | Accept the rule. Do not block the start, but look for more readers first. The festival report shows the set at each merge |
| Q4 | Dates: only dates of a government order, for 1 year, with a task in each December? Or also computed dates of a source with low authority for later years? | Orders only. A wrong day for a religious festival is worse than no decoration |
| Q5 | An `expected` festival (Ramzan): the expected day and 1 day on each side, with "about now"? Or the expected day only? | 1 day on each side. The real day is then in the row in most years |
| Q6 | 2 `decorate` festivals on one day: the validator stops it, and you decide each case? | Yes |
| Q7 | D13: decorations on Learn and Script only, with the badge only there? | Yes |
| Q8 | Can `legal-privacy` check the date sources and the reader questions before F4 and F5 start? | Yes (F2) |
| Q9 | Does the first festival batch go to the native speaker before the redesign of release 0.1.0-alpha.3 is done? | Yes. The answers take the most time, and they block F5 and F6 |

## Links

- Design standard: [Festivals](../design-standard/festivals.md), [Add a festival](../design-standard/add-a-festival.md), [Add a language](../design-standard/add-a-language.md), [Layers](../design-standard/layers.md), [Motifs](../design-standard/motifs.md), [open decisions](../design-standard/changing-the-standard.md#open-decisions), [the Telugu skin](../design-standard/skins/telugu.md#festival-skins)
- [ADR-0002](../adr/0002-offline-storage-and-sync.md), [ADR-0007](../adr/0007-content-licence-and-source-use.md), [ADR-0008](../adr/0008-content-schema.md), [ADR-0010](../adr/0010-lesson-and-quiz-format.md), [ADR-0018](../adr/0018-device-voice-for-dictionary-items.md), [ADR-0021](../adr/0021-design-token-architecture.md)
- [The plan: festival list, dates and questions](../../content/plans/2026-12-23-festivals.md)
- Mockups: [design/OtherTongue-cdta.1](../../design/OtherTongue-cdta.1/SYSTEM.md), frames F1a, F1b, F2, F2b and F3
