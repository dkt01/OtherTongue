# Spec: festival decorations and culture notes

- **Status:** Proposed (beads OtherTongue-cdta.4 and OtherTongue-cdta.40). Bead OtherTongue-cdta.31 (F3) builds the content tools of sections 3, 4 and 5, and the warning of section 7, rule 6: the schema, the validator checks, the festival report and the pack rows. Bead OtherTongue-cdta.35 (F7) builds section 8 in the app, and the row "Culture notes" of Settings. Bead OtherTongue-cdta.36 (F8) builds sections 6, 7, 9 and 10 in the app, with 2 test skins (section 10, rule 10). No festival skin ships yet, so no festival decorates the app. `content/te/festivals/` has the 16 festival records of the Telugu list (bead OtherTongue-cdta.33, F5), and each of them is `agent-checked`. Section 15 lists the beads: F1 to F10 are OtherTongue-cdta.29 to OtherTongue-cdta.38, and F11 to F13 are OtherTongue-cdta.39 to OtherTongue-cdta.41. The human answered questions Q1 to Q10 on 2026-12-23, and this spec holds the answers (section 16). The later answers of the human, of 2026-12-23 to 2026-12-27, are in section 3 (rules 10 and 12), section 15 and section 16. A rule that is still marked "Proposal" is not decided by those answers. It waits for the human. On 2026-12-28 the human decided that the badge shows on Settings, on a dictionary entry and on a culture note on a phone, and on the welcome page and the privacy note (section 6, rule 7; section 16, points 5 and 6). No Telugu name, greeting, word, note or date that this spec uses is native-verified.
- **Decisions:** the design standard, chapters [Festivals](../design-standard/festivals.md) and [Add a festival](../design-standard/add-a-festival.md) (state: proposal, with some points decided; D11, D12, D13 and A2 have their answers; D14, D15, D16, D21 and A3 are open). [ADR-0021](../adr/0021-design-token-architecture.md) (proposed), section 6: it leaves the festival files to the beads of this spec. [ADR-0008](../adr/0008-content-schema.md) (records, sources, verification). [ADR-0010](../adr/0010-lesson-and-quiz-format.md), section 4 (the note record). [ADR-0002](../adr/0002-offline-storage-and-sync.md) (packs, `ot-settings`). [ADR-0007](../adr/0007-content-licence-and-source-use.md) (no text of a source, privacy of a reviewer). If this spec and an accepted ADR disagree, the ADR wins.
- **Inputs:** [content/plans/2026-12-23-festivals.md](../../content/plans/2026-12-23-festivals.md) ("the plan": the Telugu list that the human accepted on 2026-12-23, the draft input for each note, the dates of 2027, the date sources and the questions for the native speaker). [SYSTEM.md](../../design/OtherTongue-cdta.1/SYSTEM.md), part 1 (the mockups of option B). [dictionary.md](dictionary.md) and [lessons.md](lessons.md).
- **Request of the human, 2026-12-23:** "I like the idea of festival decorations for major festivals as it helps immerse the learner in the culture.  I would like some way to help the learner discover more instead of being confused about why the app looks different."

This spec gives the data, the dates, the rule for the day, the notice, the culture notes, the setting, the code structure and the tests of the festival feature. The design standard owns the look. This spec does not repeat a size, a color or an interface text of the standard. Section 13 lists each point where this spec differed from the standard or answered one of its open decisions. Each such point was a proposal for the human. Version 9 of the standard has the rows that bead F10 applied (section 13).

## 1. Terms

| Term | Meaning |
|---|---|
| Festival | One `festival` record of a language (section 3). Its kind is `decorate` or `note-only` |
| Festival skin | The 3 decoration colors and the 3 drawings of one festival ([standard](../design-standard/festivals.md#what-a-festival-skin-has)) |
| Home page | A page of the Home template of the standard: Learn or Script |
| Page view | The time from the load of a page (app start or a change of route) to the next change of route. Section 6 gives 2 more starts: rule 5, and the point "After the first-run tour" of rule 6 |
| Festival of the day | The one festival that decorates the app on a day (section 6, rules 3 and 4) |
| Decorated page | A Home page in a page view that shows a festival (section 6) |
| Page with only the badge | A page that can have the badge and is not a Home page, on a day with a festival of the day. Its one festival part is the badge on the logo tile. A task page and the review portal cannot have the badge (section 6, rule 7) |
| Notice | The box on a decorated page that names the festival and says why the app looks different |
| Last line | The text line at the end of a decorated page that names the festival |
| Culture note | The page about one festival. It is open on each day of the year |
| On | A festival is on when one of its date rows holds the local date of the device |
| Reader | A native speaker who confirms content. The data names a reader only by a role ID (ADR-0008 section 11) |

The decoration, the notice and the culture note always come together ([standard](../design-standard/festivals.md#the-3-parts)). A festival of the kind `note-only` has the culture note only. A page with only the badge is the one case of a drawing of the festival of the day on a page with no notice and no last line (section 6, rule 7).

## 2. Who decides

| Who | Decides or does |
|---|---|
| The human | Owns the list, the kind of each festival, the order of the list (section 3, rule 13) and the order of delivery. Finds each reader, adds the reader role and promotes a confirmed record (ADR-0008 sections 10 and 11) |
| A reader | Confirms each name, greeting, note, word and drawing (hard rule 7 of [factory.md](../factory.md)) |
| `linguist`, `ux-designer` | Propose the list, write the drafts and make the drawings |
| `legal-privacy` | Checks the terms of each date source before it is used. Decides how festival content names a reader (rule 4) |
| No agent | Approves a festival or sets `native-verified` |

Rules:

1. **The list.** The Telugu list is in the plan, section 1. On 2026-12-23 the human accepted the list that the plan proposed: 7 festivals of the kind `decorate` and 8 of the kind `note-only`. The answer accepts the kind and the name of each of them. In the same answer (Q2), the human added New Year's Day as a festival of the kind `decorate`. Thus the list now has 8 festivals of the kind `decorate` and 8 of the kind `note-only`. On 2026-12-25 the human accepted the name of New Year's Day (section 3, rule 12). The plan also has candidates. They are not in the list.
2. **Respect.** The [rules of respect](../design-standard/festivals.md#rules-of-respect) apply to the list, to each text and to each drawing. This spec adds no rule of respect. It adds checks for them: rule 6 of this section, and section 3, rule 6.
3. **A reader confirms only a festival that the reader says they can confirm.** The first festival batch of a reader starts with one question for each festival of the list, for example "Are you confident to check a short note about Sankranti?" (plan, section 7, part 1). Without the answer "yes" of a reader for a festival, no answer of that reader is evidence for the festival record, its note, its `name` lexeme or its greetings. The plan and the beads ask for "a reader who says they can confirm this festival". They name no faith, region or community of a reader. The human accepted this rule on 2026-12-23 (D12, Q3).
4. **No file records the faith, the home region or the community of a reader,** and no question asks for it (ADR-0007 section 5). The repository is public, and these parts name a reader role beside a festival: an answer to a question of rule 3, the `**Reviewer:**` line of a batch file, the `reviewer` of an evidence item and of `verification`, and the verification report (ADR-0008 sections 10 and 11). A pattern across festivals can point to more than the role ID must show. Thus `legal-privacy` decides how these parts name a reader for festival content. It decides before a question of rule 3 is sent and before a festival record gets evidence (F2). The human agreed on 2026-12-23 (Q8). If the result needs a change of ADR-0008, that change is an amendment for the human.
5. **Regions.** A statement about a region in a note or in a festival text needs a citation that is not a native speaker (ADR-0008 section 9). The texts say "many families", not "all".
6. **The festival report.** For a PR that changes a festival record, the validator prints one festival report. The Review Packet holds it, and the human reads it at merge. The report prints no reader role and no count of readers. It has 2 lists:
   - Each festival with its kind, its state, and if it gets a decoration (section 5). For a festival of the kind `decorate` with no decoration, the list names each record that blocks the decoration.
   - Each changed date row, with the title of its source.
7. **Balance of the decorations.** With rule 3, fewer festivals can have a decoration than the list has, and the decorations can then lack the balance of the list. The list of culture notes keeps the balance. The human decided on 2026-12-23 (Q3): a set of decorations that lacks the balance does not block the start of the decorations, and the human looks for more readers. The festival report shows the set of decorations at each merge, so the human has the fact in view.

## 3. The `festival` record

**Amendment 5 of ADR-0008** (decision A2 of the standard, which has its answer). The change is additive (ADR-0008 section 13, rule 4), so `schema_version` stays 1. The bead that built the validator wrote the amendment note (section 15, F3). The note is [Amendment 5](../adr/0008-content-schema.md#amendment-5-festival-records-additive-bead-othertongue-cdta31). Its status line says "Proposed (2026-12-25)", and that the human approves the amendment at the merge of its PR. The human merged that PR (PR 539). No later change of the ADR records the merge, so the status line still says "Proposed". The note says how the validator reads each rule that leaves a choice. In 4 points it does more than the words of this spec: when the festival report prints (section 2, rule 6), a pack with no festival row (section 5, rule 1), the field `culture_note` outside all aspects (rule 8), and one culture note for one festival (the field table).

Files: `content/<lang>/festivals/<id>.json`. An ID starts with `<lang>-fest-`. A lexeme ID must not start with it. The schema is closed. The record has the common fields of ADR-0008 section 2 with `type` `festival`, and these fields:

| Field | Type | Required | Rule |
|---|---|---|---|
| `revision`, `verification` | | yes | ADR-0008 sections 2 and 10 |
| `name_en` | string | yes | 1 to 40 characters. The English name: "Sankranti" |
| `name` | lexeme ID | yes | The name in the script (rule 1). One name only (rule 12) |
| `kind` | `decorate` or `note-only` | yes | The human decides it. A day of mourning or fasting is `note-only` |
| `skin` | string | for `decorate` | It matches `^[a-z0-9-]{1,32}$`. It is the value of `data-festival` (section 10). Not allowed for `note-only`. 2 festivals of one language cannot have the same `skin` |
| `list_order` | integer | for `decorate` | 1 to 999. The place of the festival in the list that the human accepted (rule 13). Not allowed for `note-only`. 2 festivals of one language cannot have the same `list_order` |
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
   - `dates`, `yearly`, `list_order` and `sources` are outside all aspects. A person checks a date against its source (section 4, rule 10). The human decides `list_order` (rule 13).
9. **A changed drawing.** A PR that changes a drawing or a color of a festival skin adds a `reopened` item for `drawing` to the festival record. No tool checks this, because the drawings are in `apps/web`. The Review Packet of that PR says that the item is there.
10. **How a reader sees a drawing: a drawing sheet.** Bead F6 (section 15) proposed this rule. The human accepted it on 2026-12-27, with the selection of the drawings: "Accept as written (Recommended)". The reasons and the other choices are in [the README of that bead](../../design/OtherTongue-cdta.34/README.md#how-a-reader-sees-a-drawing).
    - **No tool shows a picture today.** The review portal shows each text of a batch as text ([review-portal.md](review-portal.md), section 8, rule 10), and it has no festival skin (section 13, row S12). The review email has no images ([review-email.md](../review-email.md)). The `content-batch` skill has no category for a picture. Thus a batch row cannot hold a drawing.
    - **The sheet.** A drawing sheet is 1 picture of 1 festival skin. It shows the 3 drawings in their slots, in the light theme and in the dark theme, and each drawing alone at a larger size. It shows the 3 colors, and a label beside each color gives the name of the color in words, for example "Green". A label names no thing that the sheet does not show.
    - **The texts of the sheet** are the English name of the festival, the sheet ID and the names of the colors. The logo tile also keeps the letter of the logo, because the letter is a part of the logo. The sheet has no other text and no other letter. 2 slots have text in the app: the notice has text beside its drawing, and text of the card crosses the card drawing. On the sheet, a plain bar is in the place of each line of that text. A bar has the color of the text and no letters. Thus the reader sees each drawing beside text and behind text, and does not confirm a text with the picture.
    - **The sheet ID** is the `skin`, a hyphen and a number: `ugadi-1`. The picture shows its ID.
    - **The source.** A person or an agent makes the picture with Playwright from the selected symbols and color values of the design files, at one commit of `main`. A commit of a branch is not sufficient, because a squash merge removes it. The picture is a PNG file with a device scale of 2 or more, so that a reader can enlarge it. The file is in the git-ignored folder `review-email-out/`. Nobody commits it, and nobody puts it on GitHub.
    - **The rows.** The questions about one sheet are `confirm-list` rows with the choices `yes; no`, as the festival batches already have them for a statement. Each row asks one thing. The `linguist` writes each row so that "yes" is the answer that confirms the drawing. Each row names the festival and the sheet ID, and gives the subject of the drawings in words. The row about the colors gives the name of each of the 3 colors, as the sheet labels them. Thus each value that the reader confirms is in the question cells (rule 5 of the skill), and the row stands alone (rule 6 of the skill). A reader who cannot tell 2 colors apart can also find each color by its name.
    - **The minimum rows.** Each sheet has these 4 rows:
      1. Recognition: the picture shows the named subject in a way that people recognize.
      2. Regions: families from many regions know the subject as a sign of the festival. If the subject has 2 things, the row asks about them together, as one sign. If the plan gives the festival to one state or to one community (plan, section 1.1), the row asks about the families who keep the festival.
      3. Respect: the subject is fit as a decoration, and it is not a thing of worship (rule of respect 1).
      4. Colors: the 3 colors fit the festival.
    - **One row for each open doubt.** Each sheet also has one row for each open doubt of the selected choice. An open doubt is a doubt about the drawings that the plan (section 6) or [the README of bead F6](../../design/OtherTongue-cdta.34/README.md#doubts) records for that choice. It is about the subject, a part of a drawing or a color. It is open until an answer of a reader closes it. The row asks about the statement of that one doubt. If one row of the table of the README holds 2 doubts, each doubt gets a row of its own. A minimum row does not replace the row of a doubt. A doubt about the name or the spelling of a word is not a doubt about the drawings. It gets no row about the sheet. The rows about the text that has the word ask about it.
    - **Groups.** Each row about a sheet is about the aspect `drawing` only. It does not ask about a name, a greeting or a sentence. Thus a group of these rows has one aspect, and the skill requires that for `confirm-list`. A group has 5 rows at most (the skill). The 4 minimum rows are one group. The row of one open doubt can be the fifth row of that group. More rows of open doubts are a second group, and each of its rows names the same sheet.
    - **An example.** The human selects `ugadi-a`, and its sheet is `ugadi-1`. The choice has one open doubt: neem flowers are white, and the drawing has them in yellow. The group has 5 rows:
      1. Recognition: "Sheet ugadi-1 is for Ugadi (ఉగాది). Do people recognize its drawings as a raw mango and neem flowers?"
      2. Regions: "Do families from many regions know a raw mango and neem flowers, together, as one sign of Ugadi (ఉగాది)? (Sheet ugadi-1)"
      3. Respect: "Is it right that an app shows a raw mango and neem flowers as a decoration for Ugadi (ఉగాది), because they are not a thing of worship? (Sheet ugadi-1)"
      4. Colors: "Sheet ugadi-1 for Ugadi (ఉగాది) shows a raw mango and neem flowers in the colors green, yellow and brown. Do these 3 colors fit the festival?"
      5. The open doubt: "Sheet ugadi-1 for Ugadi (ఉగాది) shows a raw mango and neem flowers. The neem flowers are yellow in the drawing. Do people still recognize them as neem flowers?"
    - **"As the batch row shows them"** (rule 8) means the drawings and the colors on the sheet that the rows name. Coverage of `drawing` needs the answer "yes" to each row about the sheet: the 4 minimum rows and the row of each open doubt. If one of these rows has another answer or no answer, the record has no coverage of `drawing`.
    - **The row map** of the batch file records the sheet ID, the design file of each drawing and the commit of `main`.
    - **How the reader gets it.** The human sends the picture with the batch: as an attachment of the review email, or in the message that has the link to the portal. The rules about a reader stay as they are (section 2, rules 3 and 4). A reader who did not get the picture answers "Not sure".
    - **A reader who cannot see the picture well.** The words of a row do not replace the picture. A reader who cannot see the picture well enough to judge the drawings answers "Not sure", and the human asks another reader. No row asks for the reason of a "Not sure".
    - **A changed drawing** (rule 9) gets a new sheet with the next number (`ugadi-2`) and new rows in a new batch, because a committed row does not change.
    - **Not in this version:** a drawing on the card of the portal. That needs a change of the portal spec, of row S12 and of the test "a task page and the review portal" of section 14. A later bead can propose it.
11. **No stable ID.** No event names a festival, and the human can remove a festival for a reason of respect. Thus the amendment makes one exception to ADR-0008 section 2, "Retired items", rule 9: a festival ID is not in `content/shipped-ids.json`. The record has no `superseded_by`, and a person can delete it. The note record of the festival obeys rule 9 as each note does.
12. **One name.** A festival has one `name`. Some festivals have a second name, or a second day with a name of its own (plan, rows B6 to B8). The second name is then a lexeme in `items` of the note, and `text_en` of the note gives it. `name_en` can hold 2 English names: "Good Friday and Easter". The human accepts the `name` of each festival with the list. On 2026-12-23 the human accepted the names of the proposed list (Q2). New Year's Day came into the list with that answer, so it had no accepted `name` then. The plan has 3 drafts (plan, section 1.1). On 2026-12-25 the human accepted one of them: కొత్త సంవత్సరం (kotta saṁvatsaraṁ). No native speaker checked this name. The human accepted it before a reader got the question. Bead F5 made the record with this name. Row F-38 of the plan still asks a reader, as a check for later (section 16, point 1).
13. **The order of the list.** `list_order` is the place of a `decorate` festival in the list that the human accepted. The app uses it only in the rule for 2 festivals on one day (section 6, rule 4). For Telugu, it is the number of the row in the plan, section 1.1: 1 for A1, and 8 for A8. The numbers of a language need not be in sequence. A festival that comes into the list later gets a number that the human decides. The field is a part of amendment 5.

## 4. Dates

A date row has these fields:

| Field | Type | Required | Rule |
|---|---|---|---|
| `start`, `end` | date, `YYYY-MM-DD` | yes | The first and the last day. A calendar date with no time and no time zone. `end` is not before `start` |
| `certainty` | `fixed`, `official` or `expected` | yes | Rules 3 to 5 |
| `sources` | citations (ADR-0008 section 8) | for `official` and `expected` | 1 or more |

Rules:

1. **Nothing computes a lunar date:** not the app, not the validator and not a build tool. A person reads each date in a named source and enters it.
2. **The date authority.** The plan of a language names the source that decides a date. For Telugu, it is the yearly holiday orders of the governments of Telangana and of Andhra Pradesh (plan, section 4.1). If the list of the central government differs, the state orders win. A row can cite the list of the central government only for a day that no state order has. If the 2 states differ for a festival, no row is entered and the human decides. On 2026-12-28 the human decided on the Muharram row of 2027, 15 to 17 June, although the 2 state orders differ.
3. **`fixed`:** the festival is on the same month and day in each year (Christmas, New Year's Day). The row needs no source. The validator checks that all `fixed` rows of a festival have the same month and day.
4. **`official`:** an order that rule 2 names gives the date for that year. The row cites the order. The `title` of the source record names the body, the number and the date of the order. The repository holds no text of an order (ADR-0008 section 8, validator rule 1).
5. **`expected`:** the day depends on the sighting of the moon. The row cites the order that gives the expected day. The row holds the expected day and 1 day on each side. The texts say "about now" in place of "today". The human accepted this on 2026-12-23 (Q5).
6. **3 days at most** (D14, the proposal of the standard): `end` is 2 days after `start`, or less. A longer festival gets its main days. A reader says which days they are. The question is a row of a festival batch, and `questions` of the festival record holds its ID. The answer is the evidence item that closes that question (ADR-0008 section 10, change rule 9).
7. **Rows are not keyed by year.** The rows of a festival are in the order of `start`, and they do not overlap. A festival can have 0, 1 or more rows in a calendar year. Reasons: a festival of the Islamic calendar can be 2 times in one calendar year, and a festival can be absent in a year.
8. **2 festivals on one day.** Rows of 2 `decorate` festivals of one language can hold the same day. The validator gives no error and no warning for such a day. The author does not select the festival that keeps the day, and the human does not decide each case: the app applies a fixed rule (section 6, rule 4). The human decided this on 2026-12-23 (Q6). Example: in 2027 the last day of Bathukamma is 2 days before Dasara (plan, section 3.1), so a row of 3 days for each of them can hold the same day.
9. **When the dates end.** The app only looks for a row that holds the day (section 6). A festival with no such row has no decoration and no notice. Its culture note stays. From 1 December, the validator gives a warning for a festival in this case: the festival has 1 or more rows, it is not `yearly: false`, and none of its rows starts in the next calendar year. This is a warning and not an error: a check must not fail on a PR because the calendar date changed. A task that returns each December enters the dates of the next year when the orders come out (section 15, F9). The app gets the rows only with a pack. Thus a release with the new rows must be out before the first festival of the year that has its date from an order (for Telugu, Sankranti in the middle of January).
   - **`fixed` rows.** A `fixed` row needs no source (rule 3), so a person can enter it before the orders for its year come out. Bead F5 and the task of each December keep the `fixed` rows 1 calendar year ahead of the rows of the orders. Example: the task of December 2027 enters the rows of the orders for 2028. The pack then already has the `fixed` rows for 2028, and the task adds the `fixed` rows for 2029. Reason: for Telugu, the first festival of the calendar year is New Year's Day on 1 January, and its row is `fixed`. Thus the row for 1 January is in a pack 1 year before that day. It does not wait for the release with the rows of the orders.
   - **Version 1 has the dates of orders only.** The human decided this on 2026-12-23 (Q4). A later version adds computed dates of a source with low authority, for the years that no order covers (section 15, F13). That version needs a change of this spec, and the check of rule 12 for its source.
10. **A person reads the order itself** before an `official` or `expected` row ships. The copy is on the official site, or it is a mirror copy that the human accepts ([legal check](../legal/festival-sources-and-readers.md), section 1, C2 and C8). A news report of an order is not sufficient. The festival report (section 2, rule 6) shows each changed row to the human. One exception: for the rows of 2027, the human accepted on 2026-12-28 that an agent read the orders.
11. **Other countries.** A row is the date in the place of the date authority. The app applies it to the local calendar of the device (section 6, rule 1). A community in another country can keep the festival on another day. The app does not model this.
12. **Terms of the sources.** `legal-privacy` checks the terms of a date source before a PR adds the first row that cites it. The repository is public, so the commit already publishes the row (plan, section 4.2). The human agreed on 2026-12-23 (Q8). A release with a date row of an order also shows the name of the order to the learner ([legal check](../legal/festival-sources-and-readers.md), section 1, condition C4). Until the credits list does this, the About group of Settings has one sentence that names the orders of the year.

## 5. Verification and the pack

1. **Pack rows.** The pack of the language gets a list `festivals`. A row has `id`, `name_en`, `name`, `skin`, `list_order`, `decoration`, `state`, `summary_en`, `when_en`, `culture_note`, `greetings`, `notice_en`, `look_en` and `dates` (`start`, `end`, `certainty`). The pack build makes `decoration` and `state` (rule 2). The row of a `note-only` festival has no `skin`, no `list_order`, no `notice_en` and no `look_en`, and its `decoration` is `false`. A row does not ship `kind`, `sources`, `questions`, `note`, `tags`, `yearly` or `verification`.
2. **What ships.** `draft` records never ship (ADR-0008 section 10, "What ships"). The pack build decides the other cases:

| Case | Result in the pack |
|---|---|
| The festival record, its note or its `name` lexeme is `draft` | The festival is left out. The pack build prints its ID |
| A greeting or an item of the note is `draft` | The festival ships without that greeting or item |
| The festival record or its note is `agent-checked` | `state` is `agent-checked`. The culture note shows the tag "Unverified" |
| The festival record and its note are `native-verified` | `state` is `native-verified` |
| The kind is `decorate`, and the festival record, its note, its `name` lexeme and each greeting are `native-verified` | `decoration` is `true`. A word of the note does not block it. The human accepted this on 2026-12-23 (Q10) |
| Each other case | `decoration` is `false`. The festival has the culture note only |

3. **This is D15, as the standard proposes it:** a note can ship with the tag "Unverified", and a decoration waits for the readers. The app has no state logic of its own. It reads `decoration` and `state`.
4. **Alpha packs and strict packs** use the same rules, as the "Unverified" label of the dictionary does ([dictionary.md](dictionary.md), section 11.1, rule 6). A culture note is not a lesson.
5. **Notes.** The pack ships a note that a shipped festival names. Today it ships only the notes of lessons.
6. **Pack format.** The pack format version is apart from the schema version (ADR-0008 section 13, rule 6). Bead F3 tests that the app of the last release accepts a pack with the new list. If it does not, the bead raises `schemaVersion` of the pack. The test does not show that the learner gets the list, because the app of the last release drops it. A newer app then installs the same pack version again and stores the list ([ADR-0002](../adr/0002-offline-storage-and-sync.md), "Content packs", rule 14). This needs a network, and the server must still offer that version.
7. **Unknown values.** The app ignores a date row with an unknown `certainty` (ADR-0008 section 13, rule 7).

## 6. Which festival is on, and when the app decorates

1. **The day is the local calendar date of the device.** The app makes `YYYY-MM-DD` from the local year, month and day (`getFullYear`, `getMonth`, `getDate`). It does not use `toISOString`, which gives the UTC date. No server call decides the day. Example: on a device in Chicago, a festival with a row for 2027-04-07 is on from 00:00 to 24:00 of 7 April, Chicago time.
2. **On.** A festival is on if one of its rows has `start` ≤ the day ≤ `end`. The compare is a string compare.
3. **The festival of the day.** A festival is a candidate for the day if it is a festival of the active language, is on, has `decoration` `true`, and has a `skin` that is in the skin list of the app. The build makes that list from the drawing files (section 10). A pack can be newer than the app: a festival with a skin that the app does not know has the culture note only. With 1 candidate, that festival is the festival of the day. With no candidate, the day has no festival of the day.
4. **Two festivals.** A pack can have a day with 2 candidates or more (section 4, rule 8). The app then applies a fixed rule, and the day has 1 festival of the day. The human decided this rule on 2026-12-23 (Q6).
   - The candidate with the shorter row wins. The row of a candidate is its row that holds the day. The length of a row is the number of its calendar dates: 1, 2 or 3 (section 4, rule 6). The number includes the date of `start` and the date of `end`. The rule counts the days of the row. It does not count the days of the festival: a festival of 1 day with an `expected` row has a row of 3 days (section 16, point 4).
   - If the rows have the same length, the candidate with the lower `list_order` wins (section 3, rule 13).
   - Thus a festival of 1 day gets its day, and a longer festival keeps its other days.
   - Example of the first step, with dates that are not real: Christmas has a row of 1 day. If the `expected` row of Ramzan holds 24, 25 and 26 December in some year, Christmas is the festival of the day on 25 December, and Ramzan is the festival of the day on 24 and 26 December.
   - Example of the second step: a row of Bathukamma and a row of Dasara have 3 days each, and they hold the same day. Bathukamma is the festival of the day on that day, because it is A4 in the list and Dasara is A5 (plan, section 1.1).
5. **When.** The app finds the festival of the day in the load step of each page that can have the badge (rule 7). It does this one time for each page view. It uses no timer. A page that stays in view does not change at midnight. A Home page that stays in view reads its data again after a sync, with a new pack and after a lesson reset. Such a read is not a load step, and the page keeps its decision. The app applies no rule then: it only keeps the new pack rows for the next decision (rule 6). An app that comes back into view on another day must not show the notice of the old day. Thus the app applies the rule for the day again if 2 conditions are true. The first: the page comes back into view (`visibilitychange` to `visible`, or `pageshow` from the back-forward cache). The second: the day is not the day of the last decision. A change of the switch "Show festival decorations" also applies the rule again, with no new page view (rule 8).
   - If the rule gives the same festival, or again no festival, nothing changes.
   - If not, the festival parts of the old day go at once. The parts of another festival come when its files are loaded. On a Home page they come only if the files load in the time of rule 6.
   - The page does not load again, on a Home page and on a page with only the badge. Thus the focus and the scroll position stay. There is one exception. If the focus is in the notice or in the last line when that part goes, the title of the next-lesson card takes the focus, and the page shows that title (section 11, rule 3). Thus the focus does not go to `body`.
   - While a dialog is open, the change waits until the dialog closes.
6. **All or none in a page view of a Home page.** The page content of a Home page is the notice slot and each part below it: the cards and the path. The app shell (the bars) can paint before it. The load step of a Home page already reads the pack and the settings before the page content paints. The rule for the day runs in that step, also at a cold start.
   - On a day with no festival of the day, the step waits for nothing more.
   - If the rule gives a festival, the step loads the festival chunk and the drawing file of the skin (section 10). It waits for them for 300 ms at most, from the time when the pack rows and the settings are ready. The number is provisional: no person measured the load on the reference phone yet. `architect-frontend` decided this on 2027-01-01, in the review of PR #705. Bead OtherTongue-cdta.126 measures the load before the first real festival skin ships, and `architect-frontend` then sets the number.
     - The build of the end-to-end tests (`--mode e2e`) waits for 3 s at most, not 300 ms. A test machine that runs many tests at one time can load the files too late for 300 ms. The page then correctly shows no festival part, and a test that expects one fails. Each other build has 300 ms. The tests of late data (section 14) hold the drawing file until the limit is over, so they do not depend on the number.
   - In time: the first paint of the page content has the card drawing and the notice (if it is not closed). The app sets `data-festival` on the root element for that paint, so the badge shows in the same paint. The badge is in a slot of the shell, so no part moves.
   - The last line is at the end of the page, below the path. A Home page paints its path in a second task, after the next-lesson card. The last line comes with the path, in the same paint. Thus it moves no part that is in view.
   - Not in time, or a load fails: that page view has no festival part, and the page does not change. The next page view tries again. An error in the festival code has the same result. It does not stop the load of the page, because a decoration must not stop the lessons.
   - **One decision for each page view.** The load step decides one time. While the Home page stays in view, its festival parts change only in 3 cases. The first: the app comes back into view on another day (rule 5). The second: the switch changes (rule 8). The third: the learner changes between Learn and Script (the point "A change between Learn and Script"). No other event adds a festival part to a page that is in view, because a new notice moves the next-lesson card. Examples of such events: a sync, a new pack, a lesson reset, and a lesson that the learner chooses. A change to a page with no festival part removes the parts (rule 7). A newer decision can replace the decision of a load step that still waits for the files. The load step then waits for the newer decision. Thus the page content does not paint before its festival parts.
   - **After the first-run tour.** The tour shows after the load step of a Home page. It takes the place of that page, with no change of route. When the learner ends the tour with "Skip to lessons", a new Home page comes, again with no change of route. That page starts a new page view. Its load step applies the rule for the day again. Thus a late load before the tour does not leave the first Home page of a new learner with no festival part.
   - **A change between Learn and Script** has no load step: the 2 pages are one component. The app applies the rule for the day again at this change of route. If the rule then gives other parts than the last decision gave, the parts change after the first paint of the new page. This occurs in 2 cases: after a late load, and at the first such change on a new day. This is a known limit. `architect-frontend` accepted it for version 1 on 2027-01-01 (the review of PR #705): the learner starts the change, and the files are then usually in memory.
   - **From one page to the next.** On a change of route to a page that can have the badge (rule 7), the app keeps `data-festival`. The rule for the day runs again in the load step of that page (rule 5). If it gives the same festival, the attribute stays. The files of that festival are already loaded, because the app sets the attribute only after their load. Thus the badge stays in view between 2 such pages, and no paint is without it. A Home page that comes next has the files already, so its load is in time. If the rule gives no festival of the day or another festival, the app removes the attribute at once. For another festival, the app then loads the files of that festival and sets the attribute again. A Home page does this as the points above say, and a page with only the badge does it as rule 7 says. On a change of route to a page that cannot have the badge, the app removes `data-festival` before that page paints. Such a page is a task page or the review portal (rule 7). A form is a task page, so the sign-in page is such a page.
7. **Which pages** (D13). The human decided this on 2026-12-23 (Q7). The drawings stay on Learn and Script. The badge is on each page.
   - **The Home pages** (Learn and Script) are the decorated pages. Only they have the card drawing, the notice and the last line. Thus each page with a card drawing or a notice has its reason on it.
   - **The badge** is on the logo tile of each page that shows the logo tile, as the standard has it ([Logo tile](../design-standard/components/navigation.md#logo-tile), rule 3). There are 2 exceptions: a task page and the review portal. They have no badge, and they read no `--f-*` token (the standard: [Motifs](../design-standard/motifs.md#slots), rule 7, and [Layers](../design-standard/layers.md#how-each-layer-applies), rule 8). Each other page that shows the logo tile is a page that can have the badge.
   - **A form is a task page.** The standard lists the task pages: a lesson step, a quiz, a review, a form and the review portal ([Festivals](../design-standard/festivals.md#rules), rule 5). Thus the sign-in page and each other form have no badge, and the app removes `data-festival` before such a page paints (rule 6). In the built app, a form is each page that uses `apps/web/src/lib/auth/AuthLayout.svelte`. Such a page shows the logo tile (`apps/web/src/lib/path/Masthead.svelte`). The tile has no badge there.
   - **The welcome page and the privacy note.** The built app also shows the logo tile on these 2 pages (the same file). They are not in the list of task pages of the standard. Thus they are pages that can have the badge, and they show it on a festival day. The human decided this on 2026-12-28: "Show the badge" (section 16, point 6).
   - **A page that shows no logo tile** shows no badge ([Festivals](../design-standard/festivals.md#rules), rule 6, of the standard).
   - **Settings, a dictionary entry and a culture note on a phone.** These pages have the top bar with the logo tile ([Page templates](../design-standard/layout-navigation.md#page-templates), rule 5, of the standard). Thus they show the badge. The human decided this on 2026-12-28: "Tile with badge" (section 16, point 5).
   - **The width of the window.** The rule for the day does not read the width of the window. The app sets `data-festival` on a phone as on desktop.
   - **A page with only the badge** is a page that can have the badge and is not a Home page. Examples: the Dictionary, a dictionary entry and Settings. It has no card drawing, no notice and no last line. Thus the reason is not on that page.
   - **Where the reason is.** The reason is on the Learn page and on the Script page. A page with only the badge has the place navigation of the standard ([Page templates](../design-standard/layout-navigation.md#page-templates)), and one press on the place "Learn" of that navigation opens the Learn page. The built app has 2 exceptions: the welcome page and the privacy note have no place navigation (the point "The welcome page and the privacy note" of this rule). The table of page templates of the standard does not list these 2 pages. On them, the learner first leaves the page with a control of that page. With no session, the control of the privacy note can lead to a form. Thus a learner can see the badge there, and the reason is not 1 press away. The human accepted this on 2026-12-28 (section 16, point 6). On the Learn page, the reason is in the notice above the next-lesson card, if the learner did not close the notice. The reason is also in the last line, at the end of the page. One rule for the day and one setting decide the badge and the festival parts of a Home page. Thus on a day when a page has the badge, a Home page has the last line. The one exception is a page view of a Home page with a late load (rule 6).
   - **The other choice** is the last line on each page with the badge. Version 1 does not have it, because the answer of the human to Q7 changes only the place of the badge. The human accepted this on 2026-12-23: "Accept it" (section 16, point 2).
   - **Load on a page with only the badge.** The page waits for nothing. When the rule gives a festival of the day, the app loads the festival chunk and the drawing file of the skin. When they are loaded, the app sets `data-festival`, and the badge shows. This can be after the first paint: the badge is in a slot of the shell and adds no box, so no part moves ([Layers](../design-standard/layers.md#how-each-layer-applies), rule 7). If the load fails, that page view has no badge.
   - The drawing beside the name on a culture note is not a decoration of a day: that page is about the festival, and its drawing does not depend on the day (section 8, rule 4).
8. **The setting.** With "Show festival decorations" off, no day has a festival of the day (section 9). The switch is on Settings, and Settings can have the badge (rule 7). Thus a change of the switch applies the rule for the day again at once, on the page that is in view. With the switch off, the app removes `data-festival`, and the badge goes. With the switch on again, the app loads the files as rule 7 says, and then it sets `data-festival`. The app sets and removes `data-festival` on a phone as on desktop.
9. **The clock.** The app does not correct a wrong device clock. One function gives the day, and tests replace it.
10. The lesson-end drawing, the lessons, the "Next" rule and the review queue do not change on a festival day (D16, the proposal of the standard).

## 7. The notice and the last line

The look, the parts and the texts are in the standard ([The notice](../design-standard/festivals.md#the-notice)). These rules give the data and the behavior.

1. **Data.** The heading is `name_en`. The name in the script and its main romanization come from the `name` lexeme. The sentence is `notice_en`. The drawing is `f-motif-tile` of the skin.
2. **Helpers.** The switch "Romanization" hides the romanization in the notice, as on a word tile. `name_en` and the sentence always show, because they carry the reason. Proposal.
3. **"Read about …"** opens the culture note of the festival (section 8).
4. **"Close"** stores the key `<festival id>:<start>` of the row that is on (section 9). The notice is then hidden on each Home page, on this device, until that row ends. The drawings and the last line stay. The standard says "in that year": section 13, S3.
5. **The last line** has 2 links: the culture note, and the group "Festivals" of Settings. The second link opens Settings with the mark `#festivals` in the address. The title of the group "Festivals" then takes the focus, and the browser brings it into view. The mark is for one time: the app removes it from the address.
6. **`expected`.** For a row with the certainty `expected`, the kicker and the last line use the "about now" texts of the standard. `notice_en` of such a festival also says "about now". The validator warns if a festival has an `expected` row and its `notice_en` has the word "today".
7. **No count and no offer.** The app shows no text before a festival starts and no text after it ends.
8. **A long English name.** The standard lets a long name break inside the word in the heading and in the button "Read about …", at a soft hyphen ([The notice](../design-standard/festivals.md#the-notice), rule 8). The break points are not in `name_en` of the record, because the culture note, the list and the page title show that text. The break points are in `apps/web/src/lib/festival/notice-name.ts`, by festival ID. The `linguist` or a reader selects each break point. None is selected yet: a name with no break point breaks where the line ends. The accessible name of the button "Close" is "Close the … notice". That name has `name_en` as the record has it, with no break point.

## 8. Culture notes

1. **The list** is the view "Culture notes" of the Dictionary ([standard](../design-standard/components/content.md#list-of-culture-notes)). It shows each festival of the pack, of the 2 kinds. Path (proposal): `/dictionary/culture`. It is a fixed path, as `/dictionary/category/<tag id>` is, and the router tests the fixed paths first. It cannot be the entry path of a word (`/dictionary/<lexeme id>`), because a lexeme ID starts with the language code and a hyphen (ADR-0008 section 2).
2. **Order of the list.** First the festivals that are on. The festival of the day is the first of them (section 6, rules 3 and 4). The other festivals that are on follow in the order of `name_en`. Then the festivals with a later row, in the order of the `start` of that row. Then the other festivals, in the order of `name_en`. Proposal.
3. **The tag "Today"** is on a row whose festival is on. For an `expected` row, the tag is "About now".
4. **The page** of one festival has the path `/dictionary/culture/<festival id>` (proposal). Its parts are in the standard ([Culture note](../design-standard/components/content.md#culture-note)). The data of each part:

| Part | Data |
|---|---|
| Kicker | The fixed words of the standard, then `when_en` |
| Name | `name_en` (`h1`). Then the script and the main romanization of the `name` lexeme. The drawing `f-motif-tile` shows only if `decoration` is `true`, the app has the skin and the setting is on |
| "Unverified" | `state` is `agent-checked` |
| "What it is" | The paragraphs of `text_en` of the note |
| "What people say" | Each greeting: the `script`, the main romanization and `translation_en` of the example, and its audio (rule 5). With no greeting, the page has no such part |
| "Words for the festival" | Each lexeme in `items` of the note that the read layer returns, as a dictionary result. A word in state `agent-checked` has its own "Unverified" label |
| "Why the app looks different" | `look_en`, then the link to Settings. The part shows only if `decoration` of this festival is `true` and the app has the skin. This condition also applies to the 2 fixed texts of this row: without it, the note has no such part. With the setting off, a fixed text takes the place of `look_en`: it says that the festival decorations are off. The link to Settings stays (S15). One more case: the setting is on, this festival is on, and another festival is the festival of the day (section 6, rule 4). A second fixed text then takes the place of `look_en`. It gives the `name_en` of the festival of the day and a link to the culture note of that festival. The link to Settings stays. Thus a note does not say that the app shows a festival that the app does not show on that day (S6). With the setting off, only the first fixed text applies, also on such a day. The standard has the words of the 2 texts ([Culture note](../design-standard/components/content.md#culture-note), part 9) |
| "Read it again" | Fixed text |

5. **Audio.** The audio of a greeting obeys the rules for an example on a dictionary entry page ([dictionary.md](dictionary.md), section 11.2). If [ADR-0018](../adr/0018-device-voice-for-dictionary-items.md) (proposed) is accepted, the device voice speaks a greeting that has no clip, with the label "Draft audio". Until then, such a greeting shows the no-audio text of that section. The name of the play control of a greeting is visible text with the greeting in the script and its main romanization (rule 4 of that section). Thus 2 greetings have 2 names (S15).
6. **Read layer.** The list and the page read the pack only through the pack read layer ([dictionary.md](dictionary.md), section 2, rule 5). An ID that the layer does not return gives the "not found" page of the dictionary (section 11.3, rule 4 of that spec).
7. **Always open.** The list and each page are open on each day of the year, also offline, and also with the setting off.
8. **A link from the word.** The dictionary entry of a lexeme that is the `name` of a festival has a link to the culture note. Proposal. Thus a learner who searches for the name finds the note.
9. **No festival.** If the pack of the active language has no festival, the Dictionary has no view "Culture notes".
10. **Title, headings and focus.** Rules 7 and 10 of [dictionary.md](dictionary.md), section 11.3, apply to the 2 routes.
    - Each route sets the page title and has one `h1`. The title of the list is "Culture notes - Other Tongue". The `h1` of a note is `name_en`, and its title is `<name_en> - Other Tongue`.
    - Each part of a note from "What it is" to "Read it again" has an `h2`.
    - On a new route, the focus moves to the `h1`.
    - "Back" puts the focus on the row, the link or the button that opened the note. If that item is gone, the focus goes to the `h1`.
    - After "Back" and "Forward", a route shows the part that it showed before. If no part of the item that gets the focus shows there, `main` takes the focus, and the page does not scroll to that item ([focus rule 12](../design-standard/accessibility.md#focus) of the design standard). The item is the `h1`, or the row, the link or the button that opened the note.
    - Each row of the list is one link. Its name has the name in the script, the romanization and `name_en`.

## 9. The setting and the data on the device

**Proposal: an amendment of ADR-0002** (open decision A3 of the standard). The bead that builds the switch writes it (section 15, F8). The human approves it. Bead F8 wrote it on 2027-01-01: it is in ADR-0002, section "Local databases", and its approval is pending.

| Key | Store | Value |
|---|---|---|
| `setting:festivalDecorations` | `kv` of `ot-settings` | Boolean. Default `true` |
| `setting:festivalClosed` | `kv` of `ot-settings` | A list of keys `<festival id>:<start>`. At each page view of a Home page, also on a day with no festival, the settings store removes each key whose `start` is more than 7 days before the day. A row has 3 days at most (section 4, rule 6), so such a key has no use |

Rules:

1. The 2 values are device preferences. They hold no personal data. They survive sign-out, and each user and each language of the device shares them. The amendment adds them to the `ot-settings` row and to sign-out rule 5 of ADR-0002.
2. They are not events. They do not sync. The app sends them to no server. The feature adds no event and no telemetry: nothing records a shown festival, a closed notice, the state of the switch or an opened culture note.
3. The feature adds no key to `localStorage`. Section 6, rule 6 makes a copy for the first paint unnecessary. The part of A3 about a copy of the active skin for a second language stays open.
4. **Settings.** The group "Festivals" is in the standard ([Setting](../design-standard/festivals.md#setting)). The switch shows if the pack of the active language has 1 or more festivals with `decoration` `true`. The row "Culture notes" shows if the pack has 1 or more festivals.
5. With the switch off, no page has the badge, and a Home page has no card drawing, no notice and no last line. A culture note has no drawing. The culture notes stay.

## 10. Code structure, offline use and budgets

ADR-0021 section 6 leaves these points to the beads of this spec. Each row is a proposal.

| Part | Where | Loaded |
|---|---|---|
| The `--f-*` values of a language | `apps/web/src/tokens/festival-<lang>.css`. It declares only `--f-*` tokens, with the 2 dark blocks of ADR-0021 section 3. The selector is `:root[data-skin='<lang>'][data-festival='<skin>']` for a decorated page and for a page with only the badge, and `:root[data-skin='<lang>'] [data-festival='<skin>']` for the drawing box of a culture note | In the initial CSS. It is small: each skin has 3 colors, and each color has a light value and a value in each of the 2 dark blocks |
| The 3 drawings of a festival skin | One file for each skin in `apps/web/src/lib/festival/skins/<lang>/`, as SVG symbols | Only on a day when that festival is the festival of the day (for a decorated page and for a page with only the badge), and for its culture note. In the service worker precache |
| The rule for the day, the skin list and the code of the page views | `apps/web/src/lib/festival/`: the festival rule chunk, a lazy chunk of its own (`page.svelte.ts`, `rule.ts`, `skins.ts`). The rule is a pure function of the pack rows, the day, the 2 settings and the skin list | After the initial load, with each page view (section 6, rules 5 and 7). In the precache. The initial JS has only the slots of the drawings, the call that loads the chunk, and the 2 settings |
| The store, the notice and the last line | `apps/web/src/lib/festival/`: the festival chunk, a lazy chunk of its own | Only when the rule gives a festival of the day (section 6, rules 6 and 7). In the precache |
| The list and the page of culture notes | A lazy chunk of their own. The chunks of the Dictionary keep their budgets ([dictionary.md](dictionary.md), section 9) | When the learner opens the view or a note. In the precache |

Rules:

1. **Name check.** Bead OtherTongue-cdta.10 added `scripts/check-token-names.mjs`. Bead F8 extends it: a file `festival-<lang>.css` has the owner `f`, and cases (b) and (e) of [ADR-0021, section 4](../adr/0021-design-token-architecture.md#4-name-check) apply to it. Case (e) applies to each festival skin of the file. An `--f-*` token has no value with no `data-festival`, and no forced-colors value (ADR-0021 section 2.4, item 1). Only a festival drawing reads an `--f-*` token. Case (f) of the check is one case with these 3 conditions. It also fails if a skin does not set its 3 colors ([building.md](../building.md#token-name-check)).
2. **No inline style.** The content security policy forbids it. A drawing gets its colors from tokens and from `currentColor`.
3. **State owners:**

| State | Owner | Persisted |
|---|---|---|
| Festival rows, notes, words | The pack read layer | In the pack |
| The festival of the day for this page view | One store in the festival chunk | No |
| The switch and the closed keys | The settings store | `ot-settings` (section 9) |
| `data-festival` | The same store. Rules: section 6, rules 6 to 8 | No |

4. **Offline.** A festival day needs no network. The dates, the notes and the words are in the pack. The token file and the drawings are static files of the app shell. A greeting clip is in the pack cache.
5. **Service worker.** No new cache rule. The existing precache pattern holds the token file, the festival chunk and the drawing files. The bead tests that the chunk and each drawing file are in the precache.
6. **Server.** No route, no table and no event changes.
7. **Budgets.** The initial JS budget (64 KiB, gzip) and the initial CSS budget (20 KiB, gzip) do not grow.
   - On 2026-12-23 the initial JS of `main` was 63.6 KiB (the bundle check of CI, commit `c3e7c3cd`). It has almost no room. The first plan was: the initial JS gets only the rule for the day, the skin list and the slots, and each other festival part is in a lazy chunk.
   - **Measured by bead F8, 2027-01-01.** The initial JS of `main` was then 65 526 bytes of the 65 536 bytes of the budget (commit `45016fb5`): it had room for 10 bytes. Thus the rule for the day and the skin list are not in the initial JS. They are in the festival rule chunk, with the code of the page views. The initial JS has only the slots, the call that loads that chunk, and the 2 settings. To make room for these, the bead moved the letter grid of Script and the card "Good to know" from the initial JS to the lazy code of home. With the bead, the initial JS is 65 363 bytes (63.8 KiB), and the initial CSS is 10 950 bytes (10.7 KiB; it was 10 807 bytes).
   - **Budgets, each gzip.** `architect-frontend` confirmed these 4 numbers and the counting rule on 2027-01-01, in the review of PR #705:
     - The festival rule chunk is 3 KiB or less, JS and CSS.
     - The festival chunk is 4 KiB or less, JS and CSS, without the files of the rule chunk.
     - The drawing file of one festival skin is 4 KiB or less.
     - The chunk of the culture notes is 7 KiB or less. This number does not include the files of the rule chunk, because each page loads the rule chunk first. New code for the culture notes must fit in the 7 KiB. If the code does not fit, its bead asks `architect-frontend` for a larger budget.
   - Measured by bead F8 on 2027-01-02: the festival rule chunk is 2.7 KiB, the festival chunk is 3.5 KiB, and the chunk of the culture notes is 6.8 KiB.
   - The 2 initial budgets stay as they are. Bead OtherTongue-cdta.125 finds room in the initial JS. It also sets a budget line for the lazy code of home.
   - The bead adds each line to `scripts/check-bundle-size.mjs` and to [building.md](../building.md). If a budget fails, the bead stops and reports to `architect-frontend` ([dictionary.md](dictionary.md), section 9, definition 6).
8. **One skin at a time.** The page holds the drawings of 1 festival at most. The one exception is the culture note of another festival on a day with a festival of the day: the page has the badge of the festival of the day and the drawing of its own festival.
9. **Skins and records agree.** A test compares the `skin` values in `content/<lang>/festivals/` with the drawing files and the token file of the app (`apps/web/src/lib/festival/skins.test.ts`). A skin with no record is an error. A record of the kind `decorate` with no skin files is not an error: the test lists it, and the app shows that festival with the culture note only (section 6, rule 3).
10. **Test skins.** The end-to-end tests need a festival that decorates the app, and no festival skin is confirmed yet. Thus bead F8 adds 2 test skins, `harvest` and `river`: plain shapes and test colors, which are the look of no festival.
    - Their drawing files are in `apps/web/src/lib/festival/test-skins/`, and their colors are in `apps/web/src/tokens/festival-<lang>.e2e.css`. Only the build of the end-to-end tests (`--mode e2e`) has these files.
    - No festival record has a test skin. The test of rule 9 fails if a record gets one, or if a test skin gets the name of a skin that ships.
    - `scripts/check-bundle-size.mjs` fails if a release build holds a file of a test skin.
    - The rules of the drawing files are in `apps/web/src/lib/festival/skins/README.md`.

## 11. Accessibility

The rules are in the standard ([Festivals](../design-standard/festivals.md#rules), [Accessibility](../design-standard/accessibility.md), [Motifs](../design-standard/motifs.md)). This list says what the build must prove (section 14).

1. **Words carry the reason.** A drawing carries no meaning. On a decorated page, a drawing is never the one sign of a festival: the notice or the last line names the festival. A page with only the badge is not a decorated page (section 1). It has no words about the festival: the words are on the Home pages (section 6, rule 7). The human accepted this on 2026-12-23 (section 16, point 2). A drawing has `aria-hidden="true"`, takes no pointer input and cannot get the focus.
2. **No control moves.** With the notice closed, each control of a Home page above the last line is at the same place with and without the festival. The last line is above "Report a problem" ([The notice](../design-standard/festivals.md#the-notice), rule 3). Thus that one control, at the end of the page, is lower on a festival day.
3. **The notice** is a `section` with a heading. It is not a dialog and not a live region. After "Close", the focus goes to the title of the next-lesson card, which is the item after the notice. The title has `tabindex="-1"`. The target is not a button, so a second press of the key starts no lesson. If the page has no next-lesson card, the focus goes to the `h1` of the page. The notice and the last line can go away while the focus is in one of them (section 6, rule 5). The focus then goes to the same target.
4. **Contrast.** No text is on an `--f-*` color. The card drawing uses the color of the letter of the skin, so a festival adds no pair to the pair list ([the declared case](../design-standard/festivals.md#the-declared-case)).
5. **Forced colors.** The app hides each festival drawing. The notice stays. It has an edge, and its text and its 2 buttons have the system colors that the core tokens and the skin tokens give (ADR-0021 section 2.4).
6. **Reduced motion.** Version 1 has no motion and no sound, so nothing changes. A later motion is a change of the standard.
7. **Language of a text.** A text in the script has the language tag that the app uses for the active language (`lang="te"` for Telugu). A romanization has that tag with `-Latn` (`lang="te-Latn"`). A component takes the tag from the language data and holds no fixed `te`. The English texts of section 3, rule 5 have neither tag. The app does not cut a string of the script by code unit.
8. **Large text.** At 200% text and at a width of 320 px, the notice, the last line, the list of culture notes and a culture note have no sideways scroll and cut no word of the script. A drawing stays in its slot. It covers no text, but for the declared case of rule 4. A romanization is not a word of the script. In the notice, a romanization that does not fit beside the name in the script goes to the next line in one piece. If one word of a romanization is wider than the notice, the word breaks, because its width depends on the font of the device.
9. **No pressure.** No count of days, no offer and no "do not miss" (rule of respect 7).
10. **Names.** Each link and each button of the feature has a name that is unique on its page. The standard gives the names in the notice and in the last line. Section 8, rules 5 and 10 give the names on a culture note and in the list.
11. The `accessibility` agent reviews each build PR and each festival skin.

## 12. How another language adds festivals

A festival is data and a skin. A new language changes no component and no store.

1. **A reader for the language exists.** A language can ship with no festival ([Add a language](../design-standard/add-a-language.md#festivals)).
2. **A plan file** in `content/plans/` holds the proposed list, the date authority of the language (section 4, rule 2) and the questions for the readers. The human accepts the list. The order of the `decorate` festivals in the accepted list gives `list_order` (section 3, rule 13).
3. **Content.** The records are in `content/<lang>/festivals/`, with their notes, lexemes and examples. Each festival obeys [Add a festival](../design-standard/add-a-festival.md) and sections 2 to 5.
4. **Skin.** The language gets `festival-<lang>.css` and one drawing file for each skin (section 10). A `skin` value is unique in its language only.
5. **Active language only.** The app reads the festivals of the pack of the active language. A festival of another language never decorates ([standard](../design-standard/festivals.md#rules), rule 9).
6. **Device values.** The switch is one value for all languages. A closed key holds the festival ID, which starts with the language code.
7. **Interface text.** A fixed text that names the language takes `name_en` of the language record.

## 13. Differences from the design standard, and changes that it needs

The text of this spec changes no file of the standard. Each row was a proposal for the human. Bead F10 (section 15) applied rows S1 to S4, S6 to S13 and S15 to the standard, in its version 9 of 2026-12-27. It did not apply S14 as a row. The column "Where in the standard" shows the standard as it was before version 9. With that version, D11, D12, D13 and A2 left the list of open decisions of the standard. The table has no row S5: see the text below the table. The numbers of the other rows did not change.

| # | Where in the standard | This spec |
|---|---|---|
| S1 | Festivals, "Data" 2; Add a festival 2.2: certainty "fixed, computed or expected", and one row for each year | The values are `fixed`, `official` and `expected`. Version 1 has no `computed` value: computed dates are for a later version (section 4, rule 9; Q4). A `fixed` row needs no source. Rows are not keyed by year (section 4, rules 3 to 7) |
| S2 | Festivals, "Data" 3; Add a festival 2.5: 12 months of dates, and a warning below 12 months | A government order gives 1 year only. The warning starts on 1 December (section 4, rule 9) |
| S3 | Festivals, "The notice" 1 and "Data" 5: "Close" by festival and year | By festival and row (section 7, rule 4) |
| S4 | Layers, rule 7: `data-festival` can come after the first paint | On a Home page: all or none in a page view (section 6, rule 6). The festival parts are in the first paint of the page content, or that page view has none. A card drawing with no notice and no last line must not occur. On a page with only the badge, the standard applies as it is: the badge can come after the first paint (section 6, rule 7) |
| S6 | No rule for 2 festivals on one day | The app has a fixed rule: the festival with the shorter row wins, and then the order of the list decides (section 6, rule 4). Such a day is not an error of the validator (section 4, rule 8). On such a day, the list of culture notes has the festival of the day first. The culture note of the other festival has a fixed text that names the festival of the day (section 8, rules 2 and 4) |
| S7 | Add a festival 2.4: an `expected` date | The row holds 1 day on each side (section 4, rule 5). The standard gives the "about now" form of the kicker, of the last line and of the tag "Today" |
| S8 | D12; rule of respect 5: "a second reader from that tradition" | A reader who says they can confirm the festival. No record of a faith or a region (section 2, rules 3 and 4) |
| S9 | Culture note, part 7: one greeting | 0 to 2 greetings (section 3) |
| S10 | A2 and A3 | Sections 3 and 9. The amendments are in beads F3 and F8 |
| S11 | D11: the feature is later than stage 1 | The feature is later than stage 1. The order is in section 15: the notes first, then the decorations |
| S12 | D21: the public site and e-mail | No festival skin, no notice and no culture note on the Astro site, in e-mail or in the review portal |
| S13 | Layers, step 3: the festival skin applies with `data-festival` on the root element | Also on the drawing box of a culture note, on each day of the year (section 10) |
| S14 | The Telugu skin, "Festival skins": the list, the drawings and the draft note | The plan, section 6, lists 11 doubts of the linguist. Examples: kites for Sankranti, the crescent for Ramzan, the stack of flowers for Bathukamma, and Dasara as a candidate only |
| S15 | Culture note, part 7: one button "Play the greeting". Part 9: no rule for the setting off. The notice, rule 2: the focus after "Close" goes to "the next item" | The name of a play control has the greeting, so 2 greetings have 2 names (section 8, rule 5). With the setting off, part 9 has a fixed text that says so (section 8, rule 4). The focus goes to the title of the next-lesson card (section 11, rule 3) |

**Row S5 is withdrawn.** It proposed the badge on the Home pages only. On 2026-12-23 the human kept the badge on each page, as the standard has it (Q7). Thus D13 keeps the proposal of the standard, with this reading: the card drawing, the notice and the last line are on the pages of the Home template (Learn and Script), and the badge is on the logo tile of each page that shows it (section 6, rule 7). Bead F10 wrote this reading into the standard ([Festivals](../design-standard/festivals.md#rules), rule 6), and D13 is now an answered decision.

D14, D15 and D16 keep the proposal of the standard (section 4, rule 6; section 5, rule 3; section 6, rule 10). They are still open decisions of the standard, because no answer of the human names them.

## 14. Tests

| Test | Proves |
|---|---|
| Unit: the rule for the day | A day before, in and after a row. The local date in a zone ahead of UTC and in a zone behind UTC, near midnight. An `expected` row. An unknown `certainty`. An unknown skin. 2 candidates on one day: the festival with the shorter row is the festival of the day, and the other festival is the festival of the day on its other days. 2 candidates with rows of the same length: the festival with the lower `list_order`. The setting off gives none |
| Validator: one test for each error and each warning of sections 3, 4 and 7 | A record that breaks a rule gets the error or the warning of that rule. A correct record gets none. The festival report prints no reader role |
| Pack build | Each row of the table in section 5. A note of a festival ships |
| Playwright: a Home page with a fixed day, in the 2 themes, phone and desktop | The 3 drawings and the notice are in the first paint of the page content, and the last line is in the paint of the path (section 6, rule 6). No part moves after that paint. Axe passes |
| Playwright: a cold start on a festival day (a new page, with the pack and the service worker installed) | The first page view has the 3 drawings, the notice and the last line |
| Playwright: late data | With a drawing file that comes after the limit, the page view has no festival part and does not change. A sync after that adds no festival part to the page that is in view, and a lesson that the learner chooses adds none. The next page view shows the festival. After a late file and the first-run tour, the Home page that comes next has each festival part in its first paint |
| Playwright: a page with only the badge (the Dictionary, a dictionary entry and Settings, on a festival day) | On desktop, the badge is on the logo tile of each of the 3 pages. On a phone, the badge is also on the logo tile of each of the 3 pages. The test also checks a culture note, the welcome page and the privacy note. On desktop and on a phone, the badge is on the logo tile of each of these 3 pages. The page has no card drawing, no notice and no last line. No part moves when the badge comes. With a drawing file that does not load, the page has no badge and does not change. On a change of route between 2 pages that can have the badge, the root element keeps `data-festival`, and the badge stays in view |
| Playwright: another day | A Home page that comes back into view on a later day shows no notice of the old day. The page does not load again, and the focus stays. If the focus is in the notice or in the last line, it goes to the title of the next-lesson card. While a dialog is open, the change waits. A Home page that stays in view past midnight gets no festival part from a sync, and it gets the festival parts when it comes back into view. On a day with another festival, the page shows that festival. A page with only the badge that comes back into view on a day with no festival shows no badge |
| Playwright: the positions of the controls | With the notice closed, 0 controls above the last line move between a festival day and a normal day. The last line is new above "Report a problem", so that one control can move |
| Playwright: "Close" | The notice stays closed after a reload, and on the other Home page. The focus goes to the title of the next-lesson card. A key that is older than 7 days leaves the list |
| Playwright: keyboard only | The tab order of a Home page has the 2 buttons of the notice and the 2 links of the last line, and no drawing. Enter opens the note from the notice, from the last line and from a row of the list. "Back" puts the focus on the item that opened the note. "Festival settings" opens Settings, and the title of the group "Festivals" has the focus and is in view. Each play control works with Enter and with Space |
| Playwright: titles, headings and names | Each of the 2 routes has the title, the one `h1`, the `h2` parts and the focus of section 8, rule 10. A note with 2 greetings has 2 names for its 2 play controls |
| Playwright: the language of a text | In the notice, the list and a note, each text in the script has the tag of section 11, rule 7, and each romanization has the tag with `-Latn`. An English text has neither |
| Playwright: 200% text at a width of 320 px, on a Home page, the list and a note | No sideways scroll. No cut word of the script. No drawing covers text, but for the declared case. At 320 px and at 360 px, the notice passes with the name of each festival of the kind `decorate`, and with a long name that has a break point. A romanization of one word that is wider than the notice breaks, and the page has no sideways scroll. A romanization of 2 words is on one line |
| Playwright: the setting off | A Home page has no card drawing, no badge, no notice and no last line. A page that is not a Home page has no badge. The list of culture notes stays. On Settings, on a phone and on desktop, on a festival day, the badge goes when the learner sets the switch to off, with no change of route. It comes back when the learner sets the switch to on |
| Playwright: offline | A festival day and a culture note work with no network |
| Playwright: forced colors, in the 2 themes | 0 festival drawings show. The notice has an edge, and its text and its buttons have system colors |
| Playwright: the culture note | Each part of section 8. With no greeting, no part "What people say". With the setting off, the fixed text of the part "Why the app looks different". With a skin that the app does not have, no such part. On a day with 2 festivals that are on, the list has the festival of the day first. The note of the other festival has the fixed text with the name of the festival of the day. The link of that text opens the culture note of the festival of the day. Axe passes in the 2 themes |
| Playwright: a task page and the review portal, on a festival day | No `--f-*` token and no festival drawing. The logo tile of the review portal has no badge |
| Playwright: a form, and the width of the window, on a festival day | After a change of route from a page with the badge to the sign-in page, the root element has no `data-festival` when that page paints, and the logo tile of the sign-in page has no badge. For a person with no session, the same is true after a change of route from the privacy note to a form. A drawing file that comes after that change gives the form no badge. On a dictionary entry on a phone, the root element has `data-festival`, and the badge is on the logo tile. When the window gets the desktop layout, the badge is on the logo tile |
| Bundle check, and the test of section 10, rule 9 | The budgets of section 10, rule 7. The skins and the records agree |
| Screen reader (NVDA and TalkBack), by a person | The notice: a region with its heading, the name in the script in the right language, and the 2 buttons with their names. The last line with its 2 links. The list: the name of the view, and each row with its lines and the tag "Today". A note: the title, each heading, each greeting in the right language, and the name of each play control. No drawing is read |

**Where the tests are.** The unit tests of the rule and of the skins are in `apps/web/src/lib/festival/` (`rule.test.ts`, `skins.test.ts`). The Playwright tests of a festival day are in `apps/web/e2e/festival.spec.ts` (the Home pages) and `apps/web/e2e/festival-pages.spec.ts` (each other page, the setting, forced colors, no network). The Playwright tests of the culture notes are in `apps/web/e2e/culture.spec.ts`. The bundle check and the name check have their tests in `scripts/`. [building.md](../building.md) describes each file.

## 15. Delivery order and beads

The human decides the order and makes or approves the beads. This table is a proposal.

**Beads F2 to F8 and F10 are in release 0.1.0-alpha.3.** On 2026-12-24 the human decided: "Have a pm agent move the rest of the cdta redesign into alpha.3". The `pm` agent then put these beads into that release. Rule 4 does not change: a reader gets the first festival batch only after that release (Q9). Thus no festival decorates the app in that release. A decoration needs records that are `native-verified` (rule 2), and the evidence for them comes from the batches.

A bead ID in the table has the prefix `OtherTongue-`.

| # | Bead ID | Bead | Agent | After |
|---|---|---|---|---|
| F1 | cdta.29 | Human: accept the festival list and answer the questions of section 16. Done on 2026-12-23 | The human | This spec |
| F2 | cdta.30 | Legal: the terms of the date sources, and how the questions, the batch files, the evidence and the reports name a reader (section 2, rule 4) | `legal-privacy` | This spec |
| F3 | cdta.31 | The `festival` record: schema, validator, festival report, pack rows, amendment 5 of ADR-0008 | `builder-web` | F1, F12 |
| F4 | cdta.32 | Content: the name and greeting records as drafts, the loan-word rule for romanization.md, and festival batch 1 for the readers | `linguist` | F1, F2, F12. Rule 4 says when the batch is sent |
| F5 | cdta.33 | Content: the festival records, notes, words and greetings of the list, and the dates of the year | `linguist` | F2, F3, F4 |
| F6 | cdta.34 | Design: the 3 drawings and the 3 colors of each `decorate` festival, and how a reader sees them | `ux-designer` | F1, F4, F12 |
| F7 | cdta.35 | Web: the list and the page of culture notes, and the row "Culture notes" of Settings | `builder-web` | F3, the Dictionary of the redesign |
| F8 | cdta.36 | Web: the rule for the day, the switch and the closed keys (amendment of ADR-0002), `data-festival`, the token file, the festival chunk and the slots. Then each confirmed skin | `builder-web` | F6, F7, the Learn and Script pages of the redesign |
| F9 | cdta.37 | Each December: enter the dates of the next year | `linguist` | F5 |
| F10 | cdta.38 | Standard: apply the accepted rows of section 13 | `ux-designer` | F1, F12 |
| F11 | cdta.39 | Content: the later festival batches, one for each reader. A batch asks about each note, greeting, name and drawing that has no answer yet and that the reader says they can confirm. A new reader gets the questions of section 2, rule 3 first. Then the evidence from the answers. Then the human promotes each confirmed record | `linguist`, then the human | F2, F5, F6 |
| F12 | cdta.40 | Spec and plan: the answers of the human of 2026-12-23 (section 16) | An author agent, docs only | F1 |
| F13 | cdta.41 | A later version: computed dates for the years that no order covers (section 4, rule 9). Not in version 1 | Not decided | Version 1 |

1. After F7, the learner can read the culture notes, with the tag "Unverified" where it applies.
2. A festival decorates after F8 and F11. Section 5, rule 2 gives the records that must be `native-verified`, and F11 gets the evidence for them. Only a human maintainer writes that state, in a promotion PR of its own (ADR-0008 section 10). No agent writes it.
3. A festival row or a skin reaches the learner only with a release. The release with the rows of F5 or F9 must be out before the first festival that it holds (section 4, rule 9).
4. **No festival batch goes to a reader before release 0.1.0-alpha.3 is out.** The human decided this on 2026-12-23 (Q9). Bead F4 can write the drafts and the batch file before that release. The human sends each batch, and also waits for the result of F2 (section 2, rule 4).

## 16. Questions for the human

**The human answered each question on 2026-12-23** (bead F1). The first table has the questions and the proposals as they were before the answers. The second table has the answers. If a proposal of the first table and an answer disagree, the answer applies, and the rules of this spec follow the answers.

| # | Question | Proposal of this spec, before the answers |
|---|---|---|
| Q1 | Can version 1 be simpler? | Yes, in 4 ways that this spec already uses: the notes ship before the decorations (F7, then F8); only Learn and Script are decorated; no `computed` dates; and 2 festivals on one day are an error, not a rule in the app. One more cut is possible: the Learn page only, with no decoration on Script |
| Q2 | Is the list of the plan (section 1) accepted, with the kind of each festival? The plan, section 7, also asks if New Year's Day is in the list, and if the Sankranti note names the cockfights | The list of the plan |
| Q3 | D12: a reader confirms only a festival that the reader says they can confirm. Do the decorations start if the confirmed set does not have the balance of the list? | Accept the rule. Do not block the start, but look for more readers first. The festival report shows the set at each merge |
| Q4 | Dates: only dates of a government order, for 1 year, with a task in each December? Or also computed dates of a source with low authority for later years? | Orders only. A wrong day for a religious festival is worse than no decoration |
| Q5 | An `expected` festival (Ramzan): the expected day and 1 day on each side, with "about now"? Or the expected day only? | 1 day on each side. The real day is then in the row in most years |
| Q6 | 2 `decorate` festivals on one day: the validator stops it, and you decide each case? | Yes |
| Q7 | D13: decorations on Learn and Script only, with the badge only there? | Yes |
| Q8 | Can `legal-privacy` check 2 points before F4 and F5 start: the terms of the date sources, and how the questions, the batch files, the evidence and the reports name a reader beside a festival (section 2, rule 4)? | Yes (F2). Before its result, no festival batch is sent and no festival record gets evidence |
| Q9 | Does the first festival batch go to the native speaker before the redesign of release 0.1.0-alpha.3 is done? | Yes. The answers take the most time, and they block F5 and F6 |
| Q10 | Does a word of a note that is not `native-verified` block the decoration of its festival? | No (section 5, rule 2). The festival record, the note, the `name` lexeme and each greeting must be `native-verified`. A word has its own "Unverified" label, as in the dictionary. Reason: a lexeme is `native-verified` only when a reader confirmed each form and each spelling of it (ADR-0008 section 10), so one word can hold a festival for a long time. The other choice: each word blocks, and the note of a decorated festival then has no "Unverified" label |

**The answers.** The words in quotation marks are the exact words of the answer that the human selected.

| # | Answer of the human, 2026-12-23 | Where this spec has it |
|---|---|---|
| Q1 | "Yes, those 4 cuts (Recommended)". The answers to Q6 and Q7 then changed 2 of the cuts. The result for version 1: the notes ship before the decorations; the drawings and the notice are on Learn and Script only, and the badge is on each page (Q7); no `computed` dates (Q4); and 2 festivals on one day have a rule in the app (Q6). The answer does not have the cut to the Learn page only | Section 15, rule 1. Section 6, rules 4 and 7. Section 4, rule 9 |
| Q2 | "Accept list and names (Recommended)": the 7 festivals of the kind `decorate` and the 8 of the kind `note-only`, as the plan had them. New Year's Day in the list: "Add as decorated". The Sankranti note names the cockfights: "Do not name them (Recommended)" | Section 2, rule 1. Section 3, rule 12. The plan, sections 1 and 2.1 |
| Q3 | "Start, seek more readers (Recommended)" | Section 2, rules 3 and 7 |
| Q4 | "Also computed dates". Then, on the difference with Q1: "Orders in v1, computed later". Thus version 1 has only the dates of orders, and computed dates are for a later version | Section 4, rule 9. Section 15, F13 |
| Q5 | "Expected day +/- 1 day (Recommended)" | Section 4, rule 5 |
| Q6 | "No, use a fixed rule". Which rule: "Shorter wins, then list order (Recommended)". The festival of 1 day gets its day, and the longer festival keeps its other days. With equal length, the order of the list decides. On the difference with Q1: "Rule in the app". Thus version 1 has this rule in the app, and no error of the validator | Section 4, rule 8. Section 6, rule 4. Section 3, rule 13 |
| Q7 | "Badge on every page". The drawings stay on Learn and Script. The badge is on the logo tile of each page, as the standard has it | Section 6, rule 7. Section 13: row S5 is withdrawn |
| Q8 | "Yes, check first (Recommended)" | Section 2, rule 4. Section 4, rule 12 |
| Q9 | "No, after alpha.3" | Section 15, rule 4 |
| Q10 | "No, do not block (Recommended)" | Section 5, rule 2 |

**Points after the answers, and the state of each.** The points come from the answers of 2026-12-23. They are not answers to Q1 to Q10. The human answered points 2, 4 and 5 on 2026-12-23, after the answers to Q1 to Q10, and point 1 on 2026-12-25. On 2026-12-28 the human answered point 5 again, and point 6. For these points, the words in quotation marks are the exact words of the answer that the human selected.

1. **The `name` of New Year's Day** (section 3, rule 12). The plan has 3 drafts (plan, section 1.1). **Answered on 2026-12-25:** the human selected "కొత్త సంవత్సరం" (kotta saṁvatsaraṁ). No native speaker checked this name. A reader gets no festival batch before release 0.1.0-alpha.3 (section 15, rule 4). The human accepted the name without the answer of a reader. Row F-38 of the plan stays: it asks a reader about the name, as a check for later. The name is not `native-verified`.
2. **A page with only the badge has no reason on it** (section 6, rule 7). This spec keeps the reason on the Home pages. The other choice was the last line on each page with the badge. **Answered on 2026-12-23:** "Accept it". No rule changes.
3. **How the record holds the order of the list** (section 3, rule 13). This spec proposes the field `list_order`. The human approves it with amendment 5 of ADR-0008. The number 8 for New Year's Day is a choice of the author of this spec. It is not an answer of the human. The answer was "Add as decorated", and the plan then put the festival last in group A (row A8). The human can give it another number. **State:** the amendment has the field and the number 8 as points that the human approves with it. The human merged the PR of the amendment (PR 539). The status line of the amendment still says "Proposed" (section 3). The record of New Year's Day has `list_order` 8.
4. **The rule of Q6 counts the days of the row, not the days of the festival** (section 6, rule 4). An `expected` row always has 3 days: the expected day and 1 day on each side (section 4, rule 5). Ramzan is the one festival of the kind `decorate` in the Telugu list with such a row. Thus Ramzan loses each day that it shares with a row of 1 or 2 days. That day can be its expected day, as in the first example of that rule. On a day that it shares with a row of 3 days, `list_order` decides. Ramzan has `list_order` 3. Thus it loses to Sankranti (`list_order` 1) and to Ugadi (`list_order` 2). The answer of the human to Q6 names a festival of 1 day and a longer festival. It does not name a festival of 1 day with a row of 3 days. Ramzan is also the one Muslim festival of that kind, so this is a point of respect.
   - **The other choice** was that the rule counts an `expected` row as 1 day. That choice has a cost too. On a day that Ramzan shares with a row of 1 day, `list_order` then decides. Ramzan (`list_order` 3) is before Christmas (`list_order` 7). Thus in the first example of that rule, Ramzan is the festival of the day on each of the 3 days, and Christmas has no day.
   - **Answered on 2026-12-23:** "Keep the rule". No rule changes.
5. **The badge on Settings, on a dictionary entry and on a culture note on a phone** (section 6, rule 7). The design standard then drew no logo tile on a phone on a page of the Detail template. **Answered on 2026-12-23:** "Correct, no badge". That question did not say that the built app shows the logo tile on these pages. **Answered again on 2026-12-28** (bead OtherTongue-cdta.105): "Tile with badge". This answer replaces the answer of 2026-12-23. The standard changed with it (bead OtherTongue-cdta.108).
6. **The badge on the welcome page and on the privacy note** (section 6, rule 7). These 2 pages have no place navigation, so the reason is not always 1 press away there. **Answered on 2026-12-28** (bead OtherTongue-cdta.105): "Show the badge".

## Links

- Design standard: [Festivals](../design-standard/festivals.md), [Add a festival](../design-standard/add-a-festival.md), [Add a language](../design-standard/add-a-language.md), [Layers](../design-standard/layers.md), [Motifs](../design-standard/motifs.md), [open decisions](../design-standard/changing-the-standard.md#open-decisions), [the Telugu skin](../design-standard/skins/telugu.md#festival-skins)
- [ADR-0002](../adr/0002-offline-storage-and-sync.md), [ADR-0007](../adr/0007-content-licence-and-source-use.md), [ADR-0008](../adr/0008-content-schema.md), [ADR-0010](../adr/0010-lesson-and-quiz-format.md), [ADR-0018](../adr/0018-device-voice-for-dictionary-items.md), [ADR-0021](../adr/0021-design-token-architecture.md)
- [The plan: festival list, dates and questions](../../content/plans/2026-12-23-festivals.md)
- Mockups: [design/OtherTongue-cdta.1](../../design/OtherTongue-cdta.1/SYSTEM.md), frames F1a, F1b, F2, F2b and F3
