# Spec: dictionary search, word list, entry page and the learned-words filter

- **Status:** Proposed (bead OtherTongue-6l7.27). Bead OtherTongue-6l7.71 builds the index and the matching. Beads OtherTongue-6l7.72 (search screen), OtherTongue-6l7.73 (entry page), OtherTongue-6l7.74 (categories) and OtherTongue-6l7.75 (learned-words filter) build the screens. Bead OtherTongue-6l7.34 designs the screens from this spec.
- **Word list:** Bead OtherTongue-cdta.73.3 adds the word list of the landing page (section 16). Beads OtherTongue-cdta.73.6 to OtherTongue-cdta.73.10 and OtherTongue-cdta.73.12 build it. Beads OtherTongue-cdta.73.6 and OtherTongue-cdta.73.7 built the order, the list, and 2 states of section 16.4: "List" and "The word list chunk does not load". Bead OtherTongue-cdta.73.8 built the other states of the list in section 16.4 and the entrance. Bead OtherTongue-cdta.73.10 built the focus on arrival (section 11.3, rule 7, the exception for the place "Dictionary", and section 16.6, rule 1). Bead OtherTongue-cdta.73.12 built the letter heading as a button, its pin, the sheet "Go to a letter" and the jump (section 16.3, rule 4, and section 16.6, rules 2 to 5). Bead OtherTongue-cdta.73.13 built the focus at a change between 1 and 2 columns (section 16.5, rule 7.8). Bead OtherTongue-cdta.73.9 built the return to the same place (section 16.5, rules 1 to 6 and rule 7.10). It was the last of these build beads. Bead OtherTongue-cdta.73.11 checks the word list. Bead OtherTongue-cdta.73.17 keeps the place at a change between 1 and 2 columns with no entry open (section 16.5, rule 7.11).
- **Decisions:** [ADR-0008](../adr/0008-content-schema.md) (fields, D3 spelling lists), [ADR-0010](../adr/0010-lesson-and-quiz-format.md) section 4, rule 13 (no akshara), [ADR-0002](../adr/0002-offline-storage-and-sync.md) (packs, local databases), [ADR-0006](../adr/0006-tts-model-credits-and-clip-replacement.md) D10, D12 and Q2, [ADR-0012](../adr/0012-alpha-mode-draft-lessons-and-draft-audio.md) section 2, rule 6, and [ADR-0017](../adr/0017-render-audio-on-a-local-machine.md) section 5. If this spec and an ADR disagree, the ADR wins.
- **Inputs:** [romanization.md](romanization.md) section 4.6 (romanized matching and the search key), [keyboard.md](keyboard.md) section 6 (normalization and the akshara segmenter), [progress.md](progress.md) section 6 (learned words).

This spec gives the dictionary entries, the search index, the match rules and the result order. It also gives the word list, categories, the entry page, the learned-words filter and the budgets. It does not give the layout, the wording of messages or the navigation, except where H15 to H25 and section 16 decide them. Bead OtherTongue-6l7.34 designs them. The human chose option A of its [design options](../../design/OtherTongue-6l7.34/README.md) (H15). The word list has its own [design options](../../design/OtherTongue-cdta.73.1/README.md), and the human chose option A (H19).

## 1. Human decisions that this spec uses

| # | Decision | Source |
|---|---|---|
| H1 | Search for a number word matches only the spelled-out words. Digits (for example `30`) do not match. A separate number module (Phase 4, bead OtherTongue-glz) takes a typed number and shows the Telugu words. | Human, 2026-12-06. ADR-0008 section 12, rule 6 stays as written: Latin `search_spellings` have no digits. |
| H2 | The search key of romanization.md section 4.6 is accepted as written: `w` matches `v`; `h` after `b c d g j k p s t` is dropped; a run of the same letter counts as one letter. | Human, 2026-12-10, on bead OtherTongue-6l7.27: "I accept the search rule proposals". |
| H3 | Search and quizzes accept any listed romanization. The app shows the first casual form (the main display form). | Human, 2026-12-06 (design A, romanization.md section 4.5). |
| H4 | A lexeme is learned if `schedule(events)` has a card for the lexeme ID or for the ID of one of its forms. | Human, 2026-12-08 (progress.md section 6). |
| H5 | The dictionary and search do not show akshara items (`part_of_speech` `akshara`). | ADR-0010 section 4, rule 13 (accepted). |
| H6 | `agent-checked` items show in the dictionary with the "unverified" label. A `screened` clip can ship only on an item with that label. | Plan section 3.4, ADR-0006 Q2 (2026-12-06). ADR-0017 section 5: no `screened` clip ships in v1. |
| H7 | The dictionary, the index and the entry page read content only through the pack read layer. Bead OtherTongue-7yp1.8 adds the vulgar-word filter to that layer. Screens show no count of vulgar-hidden items. | Epic OtherTongue-7yp1, human answers of 2026-12-11. |
| H8 | The "only learned words" toggle persists in `kv` of `ot-user-<userId>`. It goes away at sign-out with the user database. It does not sync. | Human, 2026-12-13, answer to Q1 (section 15). |
| H9 | The entries of a category are in course order. | Human, 2026-12-13, answer to Q2 (section 15). |
| H10 | Search finds a word with no tag. No category shows it. A new bead adds a validator warning for a lexeme with no tag (section 13, item 8). | Human, 2026-12-13, answer to Q3 (section 15). |
| H11 | The entry page does not show sources in v1. `legal-privacy` checks if a source licence needs a line on each entry. ADR-0007 section 3 needs an amendment (section 11.5). | Human, 2026-12-13, answer to Q4 (section 15). |
| H12 | Search does not find example sentences in v1. | Human, 2026-12-13, answer to Q5 (section 15). |
| H13 | Lists and the entry page do not follow the "Romanization" and "English" switches (`showRomanization`, `showEnglish`) of the lessons. They show both. | Human, 2026-12-13, answer to Q6 (section 15). |
| H14 | The action "Show all words" saves the toggle as off. | Human, 2026-12-13, answer to Q7 (section 15). |
| H15 | The design is option A (list, then page) of bead OtherTongue-6l7.34, with nothing from options B and C. A link to a reference tool is hidden until the tool ships (section 11.4). | Human, 2026-12-13, on bead OtherTongue-6l7.34: "I like option A", "Nothing (Recommended)", "Yes, hide (Recommended)". |
| H16 | **Replaced by H21.** From the masthead dictionary search link, the focus goes to the search field. Since bead OtherTongue-cdta.12, the place "Dictionary" takes the role of that link. | Human, 2026-12-13, on bead OtherTongue-6l7.34: "Yes, focus field (Recommended)". |
| H17 | A search result row shows a "Matched:" line for an English meaning that is not the main one (section 7). | Human, 2026-12-13, on bead OtherTongue-6l7.34: "Yes, add it (Recommended)". |
| H18 | With an empty search field, the landing page shows an alphabetical list of the learned words, or of all words. The check box "Only learned words" decides which. Search starts at the first letter (section 5, rule 3). | Human, 2026-12-24, on epic OtherTongue-cdta.73: "I would like the dictionary landing page to have a scrollable alphabetical list of all learned (or include unlearned based on the check box state) so a learner can scroll through and tap a word to review it without searching. And the search shouldn't require 3 characters to start." |
| H19 | The design of the word list is option A, "Sticky letters", of bead OtherTongue-cdta.73.1. | Human, 2026-12-25, on bead OtherTongue-cdta.73.2: "I choose option a for cdta.73.1". |
| H20 | The order is A to Z by the romanization that each row shows. It is not the Telugu letter order. | Human, 2026-12-25, answer to Q1 of bead OtherTongue-cdta.73.2: "A to Z, romanized (Recommended)". |
| H21 | No keyboard opens on arrival at the landing page. A second tap on the place "Dictionary" goes to the search field (section 11.3, rule 7). This replaces H16. | Human, 2026-12-25, answer to Q2 of bead OtherTongue-cdta.73.2: "No keyboard on arrival (Recommended)". |
| H22 | A tap on a word of the list opens its entry page. It opens no quiz, and it does not change the review schedule. | Human, 2026-12-25, answer to Q3 of bead OtherTongue-cdta.73.2: "Word page (Recommended)". |
| H23 | A learner with no learned words sees a short text and the button "Show all words". The check box stays on. | Human, 2026-12-25, answer to Q4 of bead OtherTongue-cdta.73.2: "Text + button (Recommended)". |
| H24 | The word list does not have the 9 Telugu digit entries (`te-digit-1` to `te-digit-9`). Search still finds them. | Human, 2026-12-25, on bead OtherTongue-cdta.73.2: "Leave them out". |
| H25 | The tag "Unverified" stays on each row of the word list. The parts above the list do not change. | Human, 2026-12-25, on bead OtherTongue-cdta.73.2: "Keep on each row" and "Leave as is". |

For H8 to H14, the human accepted the recommendation for each open question of this spec, on 2026-12-13, on bead OtherTongue-6l7.27: "I agree with all open question recommendations in the dictionary spec".

For H20 to H23, the words in quotation marks are the labels of the choices that the human selected in the chat of the planning session. Each one was the default of its question.

## 2. Entries

1. **An entry is a lexeme.** Each lexeme that the read layer returns is one entry, except an akshara lexeme. Examples, notes, kin rules, lessons and alias stubs are not entries.
2. **No akshara.** Search results, the index, the word list, category lists, both states of the learned-words filter and synonym links never show an akshara lexeme. `buildIndex` leaves akshara out (section 3, rule 2). The word list, the category list and the entry page check `part_of_speech` themselves, because they do not use the index for every row. The tests of each screen check this rule.
3. **Akshara gloss wording.** The `gloss_en` wording of an akshara (for example "the letter ka") is the convention of [lessons.md](lessons.md) section 3, "Kinds". The dictionary does not index it. So an English query such as `letter` finds no akshara.
4. **Forms belong to their lexeme.** A form is not an entry. A match on a form gives its lexeme (sections 6 and 7).
5. **Read layer only.** The index, the word list, the categories and the entry page get rows from the pack read layer (`apps/web/src/lib/packs` and the filter of bead OtherTongue-7yp1.8). They never open raw pack rows. A row that the layer hides is absent. No screen counts it or says that it exists.
6. **One pack version.** The index reads all rows in one read transaction through the active-pack pointer (ADR-0002, content packs, rule 9).
7. **Unknown values.** An unknown `register`, `part_of_speech`, form `kind` or tag gets no label (ADR-0008 section 13, rule 7). The entry still shows.

## 3. The search index

The index is an in-memory structure. The app builds it from the read layer when it needs it. It is not stored and it does not ship in the pack.

1. **When.** The app builds the index the first time that a session needs it: the dictionary screen opens, or the search field gets focus. The build does not run at app start.
2. **What it holds.** For each entry (section 2), it holds the lexeme ID, the main display form and the tags. It holds the normalized match strings of section 4 for the lexeme and for each of its forms. Each string has its field, form ID and list position (section 7). The index holds no example text, so search does not find example sentences in v1 (H12). This keeps the index small, and a sentence match cannot push words down. A later bead can add a rank below rank 5.
3. **Rebuild.** The app discards the index when the active pack version changes, when the user signs out, and (after bead OtherTongue-7yp1.8) when the vulgar-word setting changes. The next search builds it again. One gap: a list that is on the screen keeps its index and its words when a new pack installs. The next visit of the dictionary builds it again (bead OtherTongue-6l7.214 closes the gap).
4. **Pure functions.** `buildIndex(lexemes, lang)` and `search(index, query, options)` are pure. They read no clock, no database and no settings. A Svelte store owns the index and calls them. The app calls `buildIndexInSlices` (`slices.ts`) in place of `buildIndex`. It reads a clock and gives control to the browser between parts. Its result equals the result of `buildIndex`.
5. **Language module.** The index code is language-neutral. The Telugu rules come from `@othertongue/lang-te/text`: `normalizeTelugu`, `normalizeLatin`, `searchKey`, `aksharas` and `hasNativeScript` (true when the string has a character of the language script). Bead OtherTongue-6l7.71 adds `searchKey` there, with test 11 of romanization.md section 7. A later language gives the same functions.
6. **Why not at pack install or at build time.** A stored index must change when the normalization code changes. Then the app must find and rebuild old indexes, and the pack format must change. A stored index would also hold rows that the vulgar-word setting hides. An in-memory index has none of these problems, and section 9 limits its cost.

## 4. Match strings and normalization

| Holder | Script strings | Latin strings | English strings |
|---|---|---|---|
| Lexeme | `script`, `accepted_spellings`, Telugu items of `search_spellings` | `romanization_casual`, `romanization_iso15919`, Latin items of `search_spellings` | `gloss_en` |
| Form | The same fields of the form | The same fields of the form | `gloss_en` of the form, if any |

Normalization:

1. **Script.** `normalizeTelugu` ([keyboard.md](keyboard.md) section 6.1), on the query and on each script string.
2. **Latin.** Remove `.`, `,`, `?` and `!`, then apply `normalizeLatin` (romanization.md section 4.2), which keeps them. Do this to the query and to each Latin string. This spec calls the result the normalized Latin string. The answer compare does not change. The index also stores `searchKey` of each normalized Latin string (romanization.md section 4.6, H2).
3. **English.** NFKD, remove combining marks, lower case, remove apostrophes (U+0027 and U+2019). Then change each character that is not `a` to `z` into a space, and split into words. So `mother's brother` gives the words `mothers` and `brother`.
4. **Digits are not indexed.** Rule 3 changes each digit into a space, so no English word has a digit. A Latin string has no digit (ADR-0008 section 12, rule 6). A script string can have a Telugu digit, because ADR-0008 section 12, rule 5 allows the Telugu block (Telugu digits are taught, curriculum A6). The index leaves out each script string that has a digit (Unicode `Nd`). So an entry with a digit `script` is found by its romanization and its meaning only.

## 5. Query rules

The `search` function first gives the query one of these outcomes. Only `hits` has results.

| Outcome | When | Screen shows |
|---|---|---|
| `empty` | Nothing is left after trimming and normalization, or the query has no letter and no digit (for example `-`) | The word list (section 16) |
| `digits` | The query has a digit (Unicode `Nd`: `0`-`9`, `౦`-`౯` and others) | A message that asks for the number as a word (H1). No results. |
| `other-script` | The query has a letter that is not Latin and not Telugu (for example Devanagari) | A message: use Telugu or Latin letters. No results. |
| `mixed` | The query has Telugu letters and Latin letters | A message: use one kind of letters. No results. |
| `hits` | Any other query. The list can be empty. | Results, or the "no words found" state |

1. **Order of checks.** An empty query (nothing left) gives `empty`. Then `digits`. Then a query with no letter also gives `empty`. Then `other-script`, then `mixed`. So `30`, `౩౦`, `thirty 30` and `30s` give `digits` and no result. [keyboard.md](keyboard.md) question Q16 says that Telugu and ASCII digits compare as equal in search. That stays true, but it has no effect: no query with a digit matches. The interactive number module is not part of this spec (bead OtherTongue-glz).
2. **Kind of query.** After the `empty`, `digits`, `other-script` and `mixed` checks, a query with a Telugu letter (U+0C00 to U+0C7F) is a script query. Each other query is a Latin query. A Latin query is matched as romanized Telugu and as English at the same time.
3. **Minimum length.** One letter is enough, in Latin or in Telugu (human, 2026-12-24, bead OtherTongue-cdta.73.5). A vowel sign alone is not a letter, so it gives `empty`. A short query matches many words. The ranks (section 6), the order and the size of the results (section 7) do not change. Latin case does not change the results.
4. **Search as you type.** The screen searches on each change of the field. It can wait up to 150 ms after the last change. It does not need a submit button.
5. **Same functions.** The screen passes the raw field text to `search`. It does not change the text in the field (keyboard.md section 6.1).

### 5.1 Status messages

These rules apply to search, to the word list and to category lists (WCAG 4.1.3).

1. **One status region.** The screen has one `role="status"` region. It is in the page before its text changes.
2. **What it announces.** The result count and the shown count, the outcome messages of the table, "no words found", the messages of section 8, rules 5 and 6, and the messages of the word list (section 16.4). It announces after "Show 50 more" and after each settled change (typing that stopped, or a filter change).
3. **When.** A change that typing causes is announced after about 1 second with no change of the field, not at each key. So a count or a message is not announced while the user still types. A screen reader can ignore text that did not change. So for each announcement the screen empties the region and then writes the message. The empty region must reach the page before the screen writes the message (`await tick()` or a short delay). This also applies to a message that repeats, for example a clip failure. The region keeps the old message until the new one is due, so that the results below it do not move at each key. One exception: when the outcome becomes `empty`, the message of the word list comes at once (section 16.4, rule 3).
4. **Errors.** The index error and the error of the word list chunk (section 16.4) use `role="alert"`.
5. **No side effect.** An announcement does not move the focus and does not change the field.

## 6. Match ranks

Each entry gets the best (lowest) rank of all its strings. An entry shows once.

| Rank | Script query | Latin query: romanized | Latin query: English |
|---|---|---|---|
| 1 Exact | The query equals a script string | The query equals a Latin string | The query words equal the words of one `gloss_en` item, in the same order |
| 2 Whole words | - | - | Each query word equals a word of one `gloss_en` item |
| 3 Prefix | A script string starts with the query | A Latin string starts with the query | Each query word is the start of a word of one `gloss_en` item |
| 4 Search key | - | `searchKey(query)` equals the key of a Latin string | - |
| 5 Search key prefix | - | The key of a Latin string starts with `searchKey(query)` | - |

The romanized column compares normalized Latin strings (section 4, rule 2).

Rules:

1. **Whole or prefix.** Both. An exact match ranks above a prefix match.
2. **Romanization.md 4.6.** Ranks 1 and 3 are the first group of romanization.md section 4.6. Ranks 4 and 5 are its second group. So every word that matches after Latin normalization comes before every word that matches only by the search key.
3. **English with romanized.** A Latin query runs both columns. The ranks merge into one list. An exact English match and an exact romanized match are both rank 1.
4. **Script prefix.** A script prefix compares code points of the normalized strings, so `క` finds `కాలు` while the learner types. A screen that marks the matched part marks whole aksharas. It uses `aksharas()` (keyboard.md section 6.2), not `Intl.Segmenter`, and never cuts a Telugu string by code unit. The mark is not color alone. The accessible name of the row holds the whole word, not parts of it.
5. **Multi-word English.** All query words must match in the same `gloss_en` item. For ranks 2 and 3, the order of the words does not matter. So `brother older` is rank 2 for అన్న.

## 7. Order of results

Sort the hits by these keys, in this order:

1. The rank (section 6).
2. A match on the lexeme fields before a match on a form only.
3. The length of the matched string in code points after normalization, shortest first. For English, the length of the normalized `gloss_en` item. So `son-in-law` comes before `younger male cousin (son of ...)`.
4. The position of the matched string, lowest first. Position counts from 0 in one list for each kind of string of a lexeme or form. Script: `script`, `accepted_spellings`, `search_spellings`. Latin: `romanization_casual`, `romanization_iso15919`, `search_spellings`. English: `gloss_en`.
5. The normalized main display form, in code unit order.
6. The lexeme ID, in code unit order.

**Matched string.** An entry can have more than one string at its best rank. Choose one by keys 2, 3 and 4, then Latin before English, then the stored form order. Keys 3 and 4 use that string.

The order is the same on every device and does not depend on locale. The learned state does not change the order.

**Hit data.** Each hit gives `lexemeId`, `rank`, `learned` (section 8) and `matched`. `matched` has the field and the text of the matched string, and the form ID for a form. A screen can show the matched form when it is not the main display form. A screen never shows a `search_spellings` item, also when it matched (romanization.md section 5, rule 2). For such a match, the screen shows only the entry.

**Size of the results.** `search` returns all hits. The screen renders at most 50 hits, then gives an action that shows 50 more. This limits the DOM on low-end phones. This rule is for search results and category lists. The word list has no such action. Section 16.3 limits its cost.

**Rows.** A result row, a row of the word list, a category row and a synonym link each show these parts. All of them are in the accessible name of the link (WCAG 2.4.4, 3.1.2).

1. The script, with `lang="te"`.
2. The main romanization, with `lang="te-Latn"`.
3. The main gloss.
4. The tags, after the meaning in the DOM order: "Learned", when the row shows it, and then "Unverified", when section 11.1 applies.

**Matched line (H17).** A search result row can also show the line `Matched: <meaning>`. It shows when the matched string is an English meaning that is not the main gloss. The main gloss is the first `gloss_en` item of the lexeme. This includes a `gloss_en` item of a form. `<meaning>` is the whole matched item as the content writes it, not the normalized string of section 4. The line is visible text and part of the accessible name of the link. A Latin or script match gives no such line, so it never shows a `search_spellings` item. Rows of the word list, category rows and synonym links do not have it.

A screen that shows the learned state shows it as visible text. Lists and the entry page do not follow the "Romanization" and "English" switches (`showRomanization`, `showEnglish`) of the lessons. They show both (H13). The dictionary is a reference, and a Telugu-only row is not usable for a learner who cannot read the script yet.

## 8. The learned-words filter

1. **Default on.** "Only learned words" is the default in the word list, in search results and in each category list. A toggle shows all words.
2. **Learned.** The rule of progress.md section 6 (H4). The filter maps a form card to its lexeme with the index. A card for an ID that is not in the index does not count.
3. **Entry types.** The filter acts only on entries (section 2). An akshara is never in a list, with the filter on or off, also when the learner has a card for it (H5).
4. **What the filter acts on.** The word list, search results and category lists. It does not act on the entry page. An entry page shows all forms, examples and synonym links, learned or not. A direct link opens any entry.
5. **Count of other matches.** With the filter on, search and each category list give the number of entries that the filter removed. When it is more than 0, the screen shows a message with the number and the action "Show all words". The action is above the status region. So the message, which arrives later (section 5.1, rule 3), does not move the action during a tap. The word list gives no such number. It has the action in two other places (section 16.4, rule 1). The action turns the toggle off, so the new state is saved (rule 8, H14). Later searches then show all words too. The checkbox agrees with the list, and one press sets it back. The number counts only rows that the read layer returns, so it never counts a hidden vulgar row (H7).
6. **No learned words.** With the filter on and no learned word, the screen says that the learner has not learned words yet and offers the action "Show all words". The word list says it also with no query (H23, section 16.4).
7. **Live update.** The learned set comes from the schedule fold of the local event log. It changes after a lesson and after a sync pull brings new events. The filter works offline. A word learned on another device shows after the next pull. Section 16.4, rule 6 says how the word list changes while it is in view.
8. **Persist.** The toggle state persists in `kv` of `ot-user-<userId>` (H8, bead OtherTongue-6l7.75). Learned words belong to one user, so the toggle does too. It goes away at sign-out with the user database. It does not sync. It is a personal app setting (ADR-0002), so ADR-0002 needs no amendment.
9. **Control.** The toggle is a native checkbox, with or without `role="switch"`, with a visible label. So its role and state reach a screen reader.

## 9. Budgets

| Item | Budget | Check |
|---|---|---|
| Index size, full pack | At most 50 % of the size of the lexeme rows that it indexes, and at most 1 MiB | Vitest, bead OtherTongue-6l7.71 |
| Index size, scale fixture | At most 50 % of the size of its lexeme rows | Vitest, bead OtherTongue-6l7.71 |
| Dictionary module (index, search, English words) | 4 KiB JS gzip, without `lang-te` | Vitest size test, bead OtherTongue-6l7.71 (definition 2) |
| Dictionary module chunk, as shipped | At most 7 KiB JS gzip (the 4 KiB and 3 KiB budgets together). The initial app shell does not hold the module. | Build check, bead OtherTongue-6l7.72 (definition 2) |
| Dictionary screen chunk, as shipped | At most 9 KiB JS gzip, without the module chunk. Proposed by bead OtherTongue-6l7.72; `architect-frontend` owns the number, and raised it from 8 KiB (bead OtherTongue-cdta.101). This chunk gets only the small part of the word list that section 16.7 names, and about 1.0 KiB was left for it before bead OtherTongue-cdta.73.7. Section 16.7 also says what to do if it does not fit. The chunk was 5.7 KiB when bead OtherTongue-6l7.72 added the first entry page. Bead OtherTongue-6l7.73 moves the entry body and the audio buttons to lazy chunks of their own (the next two rows). The screens preload the entry body. The screen chunk was 7.5 KiB after that. It was 7.3 KiB on 2026-12-25 (commit `cab626b6`) and 8.0 KiB on 2026-12-27 (commit `c9202d27`). It was 8.8 KiB with the word list of bead OtherTongue-cdta.73.7. It was 9.0 KiB with bead OtherTongue-cdta.73.8, so no room was left for the code of bead OtherTongue-cdta.73.9. Bead OtherTongue-cdta.73.10 changed the focus rule and added no bytes: the chunk was 9,171 bytes before it and 9,170 bytes after it, of 9,216 bytes (2026-12-31). So that bead moved no code. Bead OtherTongue-cdta.73.9 put its code in the word list chunk, which writes the place of section 16.5. This chunk got 5 bytes from that bead: it was 9,208 bytes before it and 9,213 bytes after it, of 9,216 bytes (2027-01-02). The list now gets the page that shows, not only the ID of the open entry. After "Back", this chunk asks the word list which control gets the focus (section 16.5, rule 3). These 2 changes are the 5 bytes. So 3 bytes are left. | Build check, bead OtherTongue-6l7.72 |
| Dictionary entry body chunk, as shipped | At most 4 KiB JS gzip. The chunk is `EntryBody.svelte` with its static imports that the initial load and the screen chunk do not have. It was 3.2 KiB in bead OtherTongue-6l7.73. | Build check, bead OtherTongue-6l7.73 |
| Dictionary audio chunks, as shipped | At most 2 KiB JS gzip. The chunks are `ClipButton.svelte` and `SlowSwitch.svelte` with their static imports that the initial load, the screen chunk, the entry body chunk and `LessonPlayer.svelte` do not have. They were 1.3 KiB in bead OtherTongue-6l7.73. | Build check, bead OtherTongue-6l7.73 |
| Dictionary word list chunk, as shipped | At most 4 KiB JS gzip (definition 10). It is a lazy chunk of its own. `architect-frontend` owns the number, and raised it from 3 KiB (bead OtherTongue-cdta.73.16). | Build check, bead OtherTongue-cdta.73.7 |
| `lang-te/text` with `searchKey` | The existing 3 KiB JS gzip budget (keyboard.md section 9) | Existing lang-te size test |
| Initial JS, with the focus rule of section 11.3, rule 7, and the 2 calls to the word list of section 16.5, rule 5. It was 65,341 of 65,536 bytes before bead OtherTongue-cdta.73.9 and 65,369 bytes after it (2027-01-02). That bead added the 2 calls to the scroll memory, and it removed a wrapper function from the scroll memory. | The existing 64 KiB JS gzip budget | `scripts/check-bundle-size.mjs`, bead OtherTongue-6l7.72 |
| Build, scale fixture (CI guard) | Median of 5 runs at most 300 ms | Vitest, Node thread CPU time, no throttle |
| Query, scale fixture (CI guard) | The 2-letter Latin query `ka` and the 1-letter Latin query `t`, each: median of 20 batches, at most 20 ms per query | Vitest, Node thread CPU time, 10 queries per batch, no throttle |
| Order and letter groups, scale fixture (CI guard) | Median of 5 runs at most 50 ms | Vitest, Node thread CPU time, no throttle, bead OtherTongue-cdta.73.6 |
| Word list, DOM size | At most 16 elements for each word (its `li` included) and 12 for each letter part. With 278 words and 22 letters, that is at most 4,712 elements | Vitest or Playwright, bead OtherTongue-cdta.73.7 |
| Word list, full pack, number of words | At most 1,000 (section 16.3, rule 6) | Vitest, bead OtherTongue-cdta.73.6 |
| Build, full pack, reference phone | At most 300 ms | Measured once (section 12, rule 3) |
| Key change to updated results, reference phone | At most 100 ms | Measured once (section 12, rule 3) |
| Word list, full pack, check box off, reference phone: from the start of the index build to the first rows in view (definition 11) | At most 800 ms: 300 ms for the index build and 500 ms for the rest | Measured once, bead OtherTongue-cdta.73.11 |
| The same list, reference phone: from the start of the index build to all rows in the DOM | At most 3 s | Measured once, bead OtherTongue-cdta.73.11 |
| The same list, reference phone, before all rows are in the DOM: from a press on a far letter, or from "Back" to a word far down, to its rows in view | At most 500 ms | Measured once, bead OtherTongue-cdta.73.11 |
| Performance score of `/dictionary`, reference phone, check box on and off | 83 or higher ([targets](../building.md#targets)) | Median of 5 runs, bead OtherTongue-cdta.73.11 |

Definitions:

1. **Size.** The index size is the UTF-8 byte count of `JSON.stringify(serializeIndex(index))`. `serializeIndex` gives all the data that the index holds. The row size is the UTF-8 byte count of `JSON.stringify` of the lexeme rows that the read layer gave to `buildIndex`. A test rebuilds an index from the output of `serializeIndex` and gets the same hits. So the size leaves out no data.
2. **Code size.** The Vitest test bundles and minifies the dictionary module without `lang-te`, as `packages/lang-te/test/size.test.ts` does. It is a module size test only. Bead OtherTongue-6l7.72 loads the module only with `import()`. It also extends `scripts/check-bundle-size.mjs`, which does not count lazy chunks today. The new check reads the Vite manifest of the build. It takes the chunk of the module and the static imports of that chunk that the initial load does not have. It fails if their gzip size is more than 7 KiB, or if the initial load holds the module. The screens are a second lazy chunk, so the 7 KiB do not count them. The check measures that chunk in the same way, against the 9 KiB of its own row. It measures the entry body chunk and the audio chunks in the same way, against their own rows. It fails if `EntryBody.svelte`, `ClipButton.svelte` or `SlowSwitch.svelte` is not a lazy chunk of its own.
3. **Full pack.** The packs that `npm run content:pack` builds from `content/` at test time, in strict mode and in alpha mode. The test uses the larger of the two.
4. **Scale fixture.** The lexemes of the full pack, copied with new IDs until there are 5,000 lexemes. It tests growth. A content pack of that size needs more than one pack file (ADR-0002, content packs, rule 16).
5. **Estimate.** A rough index of the 182 non-akshara lexemes in `content/te/` on 2026-12-13 (all states, also `draft`) was 31 KB, against 87 KB of rows (36 %). Of these lexemes, 93 are `agent-checked` and ship. At that rate, 5,000 lexemes give about 860 KB.
6. **A miss.** If a budget fails, the builder stops and reports to `architect-frontend`. Do not raise a budget in the same PR.
7. **Memory.** The index is the only new long-lived structure. Its heap use is not a CI gate. Bead OtherTongue-6l7.71 reports the heap growth after a build of the scale fixture in its PR.
8. **Reference phone.** The low-end Android phone of Gate G3 (ADR-0002, context).
9. **CI timing.** Both Node CI rows are loose guards against growth. The reference-phone rows are the real budget, and they measure elapsed time. The Node checks measure CPU time of the test thread. This time excludes the time that the thread waits for the CPU. Load from other processes can still raise it somewhat. It does not count GC work on V8 helper threads. On Windows it moves in steps of about 15.6 ms. So the query check divides each batch time of 10 queries by 10 before it finds the median. Baseline, on a Windows dev machine on 2026-12-16: the scale build took about 80-125 ms of thread CPU time against about 190-275 ms elapsed. One query took about 2-8 ms of CPU time. On this basis `architect-frontend` accepted 300 ms and 20 ms (bead OtherTongue-drzw). On such a machine on 2026-12-25, the query `a` (814 hits) took about 8-10 ms of CPU time. The letter with the most hits, `t` (1,513 hits), took about 13-14 ms (bead OtherTongue-cdta.73.5). So the query check uses `t` as its 1-letter query.
10. **Word list chunk.** The chunk is the component of the word list with its static imports that the initial load and the screen chunk do not have. The sheet "Go to a letter" is in it. The check fails if the component is not a lazy chunk of its own. Bead OtherTongue-cdta.73.7 adds the check to `scripts/check-bundle-size.mjs` and the budget to [building.md](../building.md). A prototype of the list and the sheet was 2.1 KiB (2026-12-25, without the row). With the letter headings and the sheet of bead OtherTongue-cdta.73.12, the chunk was 3039 bytes (2026-12-31). The budget was 3 KiB (3072 bytes) then, and bead OtherTongue-cdta.73.9 needs room in this chunk. So `architect-frontend` raised the budget to 4 KiB (4096 bytes). Bead OtherTongue-cdta.73.16 made this change in a PR of its own (definition 6). With the return to the same place of bead OtherTongue-cdta.73.9, the chunk is 3,798 of 4096 bytes (2027-01-02).
11. **Basis of the word list limits.** A prototype on 2026-12-25 showed the 278 words with the styles of the app, 360 px wide. It ran in Chromium on a dev machine, with the CPU slowed 6 times. With all rows in one step, the first rows came after about 1.7 s. With `content-visibility` they came after about 0.9 s. With `content-visibility` and 20 rows in each step, they came after about 0.3 s, and all rows were in the DOM after about 0.9 s. The list had 3,983 elements. The numbers differ much between runs, so they show the direction only. The times of the prototype do not include an index build. The two limits that start with the index build do. Their clock starts when the words of the pack are in memory and the chunks are loaded. So the time includes the index build, the read of the learned IDs and of the filter state, and the render.
12. **Scale fixture and the word list.** For the 5,000 words, the limits are the CI guard of the order, the elements for each word and the rows for each step (section 16.3, rule 2). There is no time limit for their rendering.

## 10. Categories

1. **Source.** The tags of `content/tags.json` (ADR-0008 section 1, rule 8). The pack ships the `tags` of each lexeme, but not the tag list with `label_en`. Bead OtherTongue-6l7.74 needs the tag list in the pack (section 13, item 2).
2. **Which categories show.** A tag shows if one or more entries have it. The learned-words filter does not hide a category. It acts on the list inside the category.
3. **Order of categories.** By `label_en`, in code unit order of the lower-case label.
4. **Order of entries.** Course order (H9). Numbers then come in taught order, not as "eight, eighty, eleven". First come the entries that a lesson of the Core track introduces. Their order follows the first lesson with the lexeme ID or a form ID in `new_items`. Then come the other entries, by the main display form.
5. **Words with no tag.** Search finds them. No category shows them, and there is no "Other words" category (H10). A new bead adds a validator warning for a lexeme with no tag (section 13, item 8).
6. **No akshara.** No category lists an akshara, also when an akshara has a tag.
7. **Long lists.** A category list renders at most 50 entries, then gives the action that shows 50 more (section 7).

## 11. The entry page

The entry page shows one lexeme. It reads the lexeme, its examples and its synonyms through the read layer in one read transaction.

| Part | Rule |
|---|---|
| Script | `script`, with `lang="te"`. The Telugu font stack of ADR-0003. Do not cut it by code unit. |
| Main romanization | The first item of `romanization_casual` (H3). All romanizations on every screen have `lang="te-Latn"`. |
| Other romanizations | The other items of `romanization_casual`, main form first, as romanization.md section 1 says. Never a `search_spellings` item. |
| ISO 15919 | Not shown by default. One action shows it (romanization.md section 1). |
| Other script spellings | `accepted_spellings`, with `lang="te"`. |
| Meaning | All `gloss_en` items, the main gloss first. |
| Part of speech, register, regions | English labels. `region_notes` is text. A value that the app does not know gets no label (section 2, rule 7). |
| Forms | Each form in stored order: kind label, script (`lang="te"`), main romanization, `gloss_en` if any, register if it differs, audio. |
| Examples | Each ID of `examples` that the read layer returns, in stored order: script (`lang="te"`), main romanization, `translation_en`, `literal_en` if any, audio. An ID that the layer does not return is left out, with no message. |
| Synonyms | A link to the entry page of each ID of `synonyms` that the read layer returns. An akshara and the word itself get no link. |
| Unverified label | Section 11.1 |
| Audio | Section 11.2 |

### 11.1 The "unverified" label

1. A lexeme in state `agent-checked` shows the visible text "Unverified" near its script. Rows show the same label (section 7). An entry page with a label also shows, once, a visible sentence: a native speaker has not checked this yet.
2. An example has its own state. An `agent-checked` example shows the label on that example, also on a `native-verified` lexeme.
3. A form has no state of its own (ADR-0008 section 4). The lexeme label covers its forms.
4. The label covers the audio of the item too (ADR-0006 Q2).
5. The label is visible text, not color alone and not only a tooltip (ADR-0006 D10, rule 6).
6. The label shows in alpha packs and in strict packs (ADR-0012 section 2, rule 6). `draft` items never ship.

### 11.2 Audio

1. **Clips.** The lexeme, each form and each example can have a clip. In v1 only `approved` clips ship, in alpha packs and in strict packs (ADR-0017 section 5). So the dictionary never plays a draft clip. The "Draft audio" label belongs to the device voice, which ADR-0012 section 6 allows only in lessons. So the dictionary shows no such label today (rule 3). The pack does not ship `audio` yet. Bead OtherTongue-6l7.73 shows clips when the pack has them (bead OtherTongue-6l7.53 plays them).
2. **Screened clips.** A `screened` clip plays only on an item that shows the "unverified" label (H6). No `screened` clip ships in v1. A later ADR that lets them ship must also give the pack a clip state. Until then the app needs none.
3. **No clip.** An item with no clip shows the text "No audio for this word" (ADR-0006 D12, rule 3). The device voice does not speak a dictionary item until bead OtherTongue-a2gs is accepted. Then its rules apply.
4. **Control.** No autoplay. The name of the play control is visible text (ADR-0006 D12, rule 5). It holds the word in a `lang="te"` span and the romanization, for example "Play అమ్మ (amma)". The slow toggle of ADR-0006 D12, rule 6 applies. It lasts for one entry page.
5. **Voice label.** Each clip shows the visible text "synthetic voice" or "recorded by a native speaker" (ADR-0006 D10, rule 6). The `synthetic` value of the pack manifest decides which (D10, rule 3). The label is not color alone and not only a tooltip.
6. **Clip failure.** A clip that does not load or play shows "Audio is not available on this device" (ADR-0006 D12, rule 7). A polite live region announces it. Each play button has its own region, next to the button. The region is on the page, empty, before the first press. The next press clears the text. The focus does not move.

### 11.3 Routes and states

1. **Paths (proposal).** `/dictionary` for search, the word list and categories (this spec calls it the landing page or the search page), `/dictionary/category/<tag id>` for one category and `/dictionary/<lexeme id>` for an entry. The design can change the paths.
2. **The query is not in the URL.** The screen keeps the query, the number of shown rows, the opened row and the place in the word list (section 16.5) in `history.state`. A query in the URL goes to the server in a reload and can show in the server logs.
3. **Alias.** An entry path with the ID of an alias stub (ADR-0008 section 2, retired items rule 8) replaces the path with the target lexeme. A form ID opens its lexeme.
4. **Not found.** An ID is not found if the read layer does not return it and it is not an alias or a form ID. An akshara ID is not found too. The page says "not found" and has a way back to search. It does not say why.
5. **No pack.** If no pack is installed yet, the dictionary says that it needs a first download. It shows the sync state. "Try again" starts a new download try, on the search page and on an entry page. On a wide screen, one press serves the list and the entry.
6. **Index error.** If the build fails, the screen shows an error with "Try again". The entry page does not need the index.
7. **Title and heading.** Each route sets the page title (`<page> - Other Tongue`) and has one `h1`. On a new route, the focus moves to the `h1`, but never out of a search field that has the focus. The entry `h1` is the script, with `lang="te"`. Its page title uses the main romanization.

   **Exception: the place "Dictionary" (H21).** The place "Dictionary" is a link in the place bar of a phone and in the rail of desktop ([design standard](../design-standard/layout-navigation.md#places)). The page where the learner presses it decides what it does. A tap, Enter, a switch and a screen reader each fire `click`, so the rules are the same for each of them.

   - **From each other page.** The place opens the landing page and adds a history entry. The focus goes to the `h1`. The search field does not get the focus, so no keyboard covers the word list. This is also the rule on an entry page and on a category page, on a phone and on desktop. The word list starts at its first letter, and the field is empty.
   - **On the landing page.** The place moves the focus to the search field and adds no history entry. The `click` handler focuses the field before it returns. iOS opens the keyboard only for a focus inside the handler of a tap. So the handler cannot wait for `import()`, a fetch or a timer. The field is in the DOM already, so the handler does not need `flushSync()`.
   - **No field.** Some states of the landing page have no field: loading of the screen chunk, no pack and index error. In these states, the place moves the focus to the `h1`. The button "Try again" is the action. If the `h1` is not in the DOM yet, the screen focuses it when it renders, unless the learner moved the focus first. The field can go away while it has the focus. For example, the screen learns after an async read that no pack is installed. Then the focus also moves to the `h1`.
   - **Preload.** The app loads the screen chunk after the first route renders, at idle time or after 5 seconds, and keeps it. A dictionary path loads it at once. So the page opens with no wait. The chunk then imports the module chunk of section 9, the entry body chunk and the word list chunk. So an update of the app cannot remove these files from under an open page. The preload does not build the index (section 3, rule 1). The module of section 9 stays a lazy chunk of its own, and the screen chunk has its own budget (section 9). The initial JS stays within the existing 64 KiB budget. It was 63.9 KiB on 2026-12-25, so bead OtherTongue-cdta.73.10 must not make it larger. That bead made it 31 bytes smaller (62.6 KiB on 2026-12-31).
   - **One search control.** Each dictionary page has the place navigation, and "Dictionary" is the current place. This replaces a rule of design option A ("One search control", H15). With that rule, a page that has the search field had no search link. The place is not a second search control, because it is the navigation of each main page.
   - **Earlier rule.** Bead OtherTongue-cdta.73.10 built these rules. Before that bead, the app obeyed H16: the place moved the focus to the search field from each page, inside the tap.
   - **Tests.** Section 14.

8. **Entry structure.** Forms, Examples and Synonyms each have an `h2` and a list. A part with no items has no heading.
9. **Focus in lists.** After "Show 50 more", the focus moves to the first new row. After "Show all words", it moves to the first row of the results or of the word list. Section 16.6 has the other focus rules of the word list.
10. **Back.** "Back" from an entry restores the query and the number of shown rows, or the place in the word list (section 16.5). It puts the focus on the row that opened the entry. If that row is gone, the focus goes to the `h1`. This rule wins over rule 7. When "Back" or "Forward" opens an entry page, rule 7 applies: the focus goes to the `h1` of the entry. After "Back" and "Forward", a page also shows the part that it showed before ([focus rule 12](../design-standard/accessibility.md#focus) of the design standard, bead OtherTongue-cdta.64). For the word list, section 16.5 says which part that is. Focus rule 12 has one exception to this rule and to rule 7. If no part of the row or the `h1` that gets the focus shows in that part of the page, `main` takes the focus. `main` then has the name of the page, and the page does not scroll to the row or the `h1`. For a row of the search results, this occurs when the learner scrolled away from the row before they left the page. In the word list, the row that gets the focus is the row of the place (section 16.5, rule 3). After a scroll, that row is the first row that is fully in view. The row that opened the entry does not count in the word list: with no place, the `h1` gets the focus. A row or an `h1` that shows partly keeps the focus and comes fully into view.

### 11.4 Links into reference tools

The reference tools are the family tree, the numbers guide and the script combiner. These rules come from design option A (H15).

1. **Dictionary page.** With no query, the links to the tools are under the search field and its check box, and above the status line and the word list. So a learner finds them with no scroll past the list. The links push the list down, so the bead that ships the first tool needs a design for them.
2. **Entry page.** An entry links to a tool that fits the word. The tag `family` gives the family tree. The tag `numbers` gives the numbers guide. The script combiner has no entry link.
3. **Digits.** With the `digits` outcome (section 5), a link to the numbers guide follows the status region. The link is not part of the region (section 5.1), so the region announces only the message.
4. **Hidden until the tool ships.** No link to a tool shows before the tool exists. So Alpha 1 has no tool links.
5. **Same view.** A tool does not open a new browser tab or window. "Back" returns to the word or to the list with its query.

### 11.5 Sources

1. **Not shown in v1** (H11). The pack does not ship `sources`. The pack credits cover the corpus licence.
2. **Licence check.** `legal-privacy` checks if a source licence (for example CC BY-SA from Wiktionary) needs a line on each entry. If yes, a new bead ships `sources` and shows the line.
3. **ADR-0007 section 3.** Bead OtherTongue-vjtr.4 amends it. Its display line is now for credits only, and it says that the entry page shows no sources in v1. So it agrees with rule 1.

## 12. Offline, state and service worker

1. **Offline.** Search, the word list, categories, the filter and the entry page need no network. They read only the installed pack and the local event log.
2. **Service worker.** No new cache rule. The dictionary chunks are in the precache (the existing `**/*.{js,css,html,svg,woff2}` pattern). This includes the lazy screen chunk of section 11.3, rule 7 and the word list chunk, so a preload of them works offline. Clips come from the pack caches (ADR-0002, content packs, rule 7).
3. **Reference-phone check.** Bead OtherTongue-6l7.255 measures the index build and the key change on the reference phone (section 9) with the full pack. Bead OtherTongue-cdta.73.11 measures the rows of the word list.

State owners:

| State | Owner | Persisted |
|---|---|---|
| Query text, shown rows, opened row | The list screen, with `history.state` | No |
| Place in the word list (section 16.5) | The word list component, with `history.state` | No |
| Order and letter groups of the word list | Derived from the words, the learned set and the filter toggle | No |
| The open sheet "Go to a letter" | The word list component. It is not in `history.state` | No |
| Index | One store in `apps/web/src/lib/dictionary/` | No (section 3) |
| Learned set | Derived from the existing schedule fold | No |
| Filter toggle | `kv` of `ot-user-<userId>` (H8) | Yes |
| Entry rows | The read layer | In the pack |

## 13. Changes to other documents and beads

1. **romanization.md section 4.6.** The search key status changes from "proposed" to "accepted" (H2), and the list of open points links here. **keyboard.md section 6.4, rule 5** loses the word "proposed". **progress.md section 6, rule 5** links to section 8 of this spec. This PR makes these three changes.
2. **Pack tag list.** The pack ships the tag list (`id` and `label_en`, in `content/tags.json` order) as an additive pack field. Bead OtherTongue-6l7.74 needs it. The `pm` agent decides if bead 6l7.74 adds it or if a new bead does.
3. **Bead OtherTongue-6l7.255.** The `pm` agent adds the two reference-phone rows of section 9 to its scope.
4. **Bead OtherTongue-6l7.71.** Its description still says to build the index at pack install or at build time. The `pm` agent changes it to match section 3.
5. **Source display.** The `pm` agent files the `legal-privacy` check of section 11.5, rule 2. Bead OtherTongue-vjtr.4 makes the amendment of ADR-0007 section 3 (section 11.5, rule 3).
6. **Bead OtherTongue-6l7.72.** The `pm` agent adds the build check of section 9, definition 2 to its scope.
7. **Screen reader tests.** The `pm` agent files a `qa` bead with the label `accessibility`. It runs the rows of section 14 that name a screen reader on NVDA and TalkBack.
8. **Words with no tag.** The `pm` agent files a bead for a validator warning for a lexeme with no tag (H10).
9. **Bead OtherTongue-6l7.75.** Its description still says to keep the toggle in the settings store of bead OtherTongue-uei.11 (`ot-settings`). The `pm` agent changes it to match H8.
10. **Word list.** The `pm` agent changes these beads to match section 16:
    - OtherTongue-cdta.73.11: the reference-phone rows of the word list in section 9. The check of find-in-page in 3 browsers (section 16.3, rule 5).
    - OtherTongue-cdta.73.7: the check of the word list chunk (section 9, definition 10).
    - OtherTongue-cdta.73.6: the check of the 1,000 words (section 16.3, rule 6).
    - OtherTongue-cdta.73.10: row D1 of [screen-reader-checklist.md](../screen-reader-checklist.md). It said that the focus is in the search field after the place "Dictionary". With H21, the focus is on the `h1`, and a second activation gives the field. That bead changed the row.
    - OtherTongue-2pjs: the state "learned words cannot be read" (section 16.4, rule 8) also in the word list.
    - OtherTongue-cdta.73.9 and OtherTongue-cdta.64: the place is a row and its distance, not only a number of pixels (section 16.5, rule 5).
11. **Design standard.** Bead OtherTongue-cdta.73.4 adds the letter heading, its pin, the entrance motion, the end of a learned list and the fixed words. The standard owns the look. This spec owns the behavior.

## 14. Test cases

Fixtures are copies of the lexeme records of `content/te/`, in pack row shape. A record in state `draft` does not ship, but a fixture can use it, because the index does not read the state. Each case is for bead OtherTongue-6l7.71 unless the column says another bead.

| Query or action | Expected | Bead |
|---|---|---|
| `30` | Outcome `digits`, no hit. ముప్పై is not in the results. | 6l7.71, 6l7.72 |
| `౩౦` | Outcome `digits`, no hit | 6l7.71 |
| `thirty 30` | Outcome `digits`, no hit | 6l7.71 |
| `muppai` | ముప్పై, rank 1 | 6l7.71 |
| `mupai` (a Latin search spelling) | ముప్పై, rank 1. The hit shows no `mupai` text. | 6l7.71, 6l7.72 |
| `thirty` | ముప్పై, rank 1 (English) | 6l7.71 |
| `ముపై` (a Telugu search spelling) | ముప్పై, rank 1 | 6l7.71 |
| `amma.` | అమ్మ, rank 1 | 6l7.71 |
| `mother’s brother` (U+2019) | The same hits as with U+0027. మామయ్య is rank 2. | 6l7.71 |
| `अम्मा` | Outcome `other-script`, no hit | 6l7.71 |
| `hundred` | నూరు, then వంద, both rank 1 (order key 5: `nooru` before `vanda`) | 6l7.71 |
| `son` | కొడుకు (rank 1) before తమ్ముడు (rank 2, a word of the second gloss) | 6l7.71 |
| `older brother` | అన్న, then అన్నయ్య, both rank 1 | 6l7.71 |
| `brother older` | The same entries, rank 2 | 6l7.71 |
| `tammudu` (listed) | తమ్ముడు, rank 1 | 6l7.71 |
| `thamudu` (not listed) | తమ్ముడు, rank 4 | 6l7.71 |
| `tham` | తమ్ముడు, rank 3 | 6l7.71 |
| `kalu` | కాలు rank 1, before కన్ను (form కళ్ళు, `kallu`) rank 4 | 6l7.71 |
| `wanda` | వంద, rank 4 | 6l7.71 |
| `midu` | No మూడు hit | 6l7.71 |
| `k` | Outcome `hits`: the words that match from 1 letter | cdta.73.5 |
| `A` and `a` | The same hits | cdta.73.5 |
| `-` | Outcome `empty`: the word list and its message. Before bead cdta.73.7: no list and no message. | cdta.73.5, cdta.73.7 |
| "Only learned words" on, a query of 1 letter | The learned matches, and the count of the other matches | cdta.73.5 |
| No network, type 1 letter, open a result | The entry page of the word shows | cdta.73.5 |
| `తమ్ముడు` | తమ్ముడు, rank 1 | 6l7.71 |
| `తమ్ము` | తమ్ముడు, rank 3. A screen marks whole aksharas only. | 6l7.71, 6l7.72 |
| `కళ్ళు` | కన్ను, rank 1, `matched` names the form `te-kallu-plural` | 6l7.71 |
| `అ` | No akshara hit. Words that start with అ show. | 6l7.71, 6l7.72 |
| `letter` | No hit | 6l7.71 |
| `amma` + `అ` (mixed) | Outcome `mixed`, no hit | 6l7.71 |
| The same query twice, and on two runtimes | The same hits in the same order | 6l7.71 |
| Filter on, a card only for `te-kallu-plural` | కన్ను shows as learned | 6l7.71, 6l7.75 |
| Filter on, a card for an akshara | No akshara in the list, also with the filter off | 6l7.75 |
| Filter on, no learned word, query `amma` | No hit. The count of other matches is 1 or more. | 6l7.75 |
| Toggle, then reload the app | The toggle keeps its state | 6l7.75 |
| A vulgar row, setting off (after 7yp1.8) | Not in the index, not in the count of other matches | 6l7.71 |
| Category `numbers` | Lists number words, no akshara, filter applies | 6l7.74 |
| An `agent-checked` entry and a `native-verified` entry | The first shows "Unverified", the second does not | 6l7.73 |
| An `agent-checked` example on a `native-verified` lexeme | The label shows on the example only | 6l7.73 |
| A synonym link | Opens the entry of the synonym | 6l7.73 |
| An entry path with an alias ID or a form ID | Opens the target lexeme | 6l7.73 |
| An entry path with an akshara ID | "Not found" | 6l7.73 |
| An item with no clip | "No audio for this word" | 6l7.73 |
| A synthetic clip and a recorded clip | "synthetic voice" on the first, "recorded by a native speaker" on the second | 6l7.73 |
| A clip that fails to load | "Audio is not available on this device", announced, focus stays | 6l7.73 |
| Keyboard only: search, "Show 50 more", "Show all words", open an entry, "Back" | Each step works. The focus follows section 11.3, rules 9 and 10. | 6l7.72, 6l7.75 |
| Screen reader: type `30`, then `amma` | The status region gives one message after each pause. The focus stays in the field. | 6l7.72 |
| Screen reader: a row and a synonym link | The name has the parts of section 7, with `lang` on the Telugu parts | 6l7.72 to 6l7.74 |
| Screen reader: the filter control | It gives its label and state. A change announces the new count. | 6l7.75 |
| Keyboard and screen reader: a category list and an entry page | One `h1` with focus, `h2` sections with lists, 50 rows then "Show 50 more" | 6l7.73, 6l7.74 |
| Tap the place "Dictionary" on the landing page, on a real iPhone | The focus is in the search field and the keyboard opens | cdta.73.10. Not tested on a real iPhone for the place |
| Tap the place "Dictionary" from Learn, from an entry page of a phone and from an entry page of desktop | The landing page shows. The focus is on the `h1`, and the field does not have it. One new history entry. | cdta.73.10 |
| On desktop, scroll the word list far down, open a word, then tap the place "Dictionary". Then press Tab. | The `h1` and the first letter heading are in view. After Tab, the focus is in the search field. The test pack has no festival, so the segmented control of the 2 views is not before the field ([festivals.md](festivals.md) section 8, rule 9). | cdta.73.10 |
| Keyboard only, automated: on an entry page of a phone, Tab to the place "Dictionary", press Enter. Go to the place again, press Enter, type `amma`. Bead OtherTongue-6l7.74 adds the same case on a category page. | After the first Enter, the focus is on the `h1`. After the second, it is in the search field, and results show. | cdta.73.10 (6l7.72 built the case for H16) |
| Screen reader: activate the place "Dictionary" from Learn, then again | It reads the `h1`, then the search field with its label and hint | cdta.73.10, cdta.73.11 |
| The place "Dictionary", no pack installed (the pack read ends after the tap) | The message of section 11.3, rule 5 shows, with no field. The focus is on the `h1`. | 6l7.72 |
| "Try again" on an entry page with no pack, when the download now works | The word shows, and the focus is on the `h1` | 6l7.72 |
| Build of the app, then `scripts/check-bundle-size.mjs` | The initial JS is within 64 KiB gzip (section 9) | 6l7.72 |
| `son` with the filter off, the rows తమ్ముడు and కొడుకు | తమ్ముడు shows "Matched:" with its second gloss, also in its accessible name. కొడుకు shows no such line. | 6l7.72 |
| A tool that has not shipped | No link to it on the dictionary page, in the `digits` message or on an entry | 6l7.72, 6l7.73 |
| All of the above with no network | The same results | 6l7.72 to 6l7.75 |
| Index size (full pack, scale fixture) and module size | Within section 9 | 6l7.71 |
| Build of the app, then the chunk check | The dictionary module chunk and screen chunk are within section 9, and the module is not in the initial load | 6l7.72 |
| Rebuild the index from `serializeIndex` | The same hits | 6l7.71 |
| Word list: the words of the full pack in 2 different input orders | The same list, with the letter parts from A to Z. No part is empty. | cdta.73.6 |
| Word list: `naaluka`, `naaku vaddu`, `naa peru` | The order `naa peru`, `naaku vaddu`, `naaluka`, all in N | cdta.73.6 |
| Word list: made-up romanizations `ḍabbu`, `'amma`, `30 rojulu`, `30` | D, A, R and the last part "Other" | cdta.73.6 |
| Word list: 2 entries with the same romanization | They are together, in the order of the lexeme ID | cdta.73.6 |
| Word list: `te-digit-1`, check box on (with a card for it) and off | Not in the list and not in a count. ఒకటి (`te-okati`) is in the list. The query `okati` finds both. | cdta.73.6, cdta.73.7 |
| Word list: an akshara, also with a card for it | Not in the list and not in a count | cdta.73.6 |
| Word list, check box on, a card only for `te-kallu-plural` | కన్ను is in the list. The form is not a row. | cdta.73.6 |
| Word list, scale fixture | The time of the order, the elements for each word and the rows for each step are within section 9 and section 16.3. All 5,000 rows are in the DOM at the end. | cdta.73.6, cdta.73.7 |
| Word list, no network: scroll from the first word to the last, open the last word | Each word is in the list, with no action to load more. The entry page shows. | cdta.73.7 |
| Word list: a tap on a word (H22) | The entry page shows, with no quiz. The event log has no new event, so the review schedule does not change. | cdta.73.7 |
| Word list, an `agent-checked` word that is learned: check box off, then on | Off: the row has "Learned" and "Unverified", and the name of its link has both after the meaning. On: only "Unverified". | cdta.73.7 |
| Word list: 1 learned word, check box on | "1 learned word, A to Z." | cdta.73.7 |
| Word list at 320 px, at 360 px with 200% text, and with the text spacing of WCAG 1.4.12 | No sideways scroll. No text is cut or covered. No Telugu word is on 2 lines. This is also true for the letter headings and the sheet. | cdta.73.7, cdta.73.12 |
| Word list: the word list chunk does not load, then type `amma` | The error with "Try again" shows in place of the list. The search still gives results. | cdta.73.7 |
| Word list: type a letter, then empty the field | The results replace the list. Then the list shows from its first letter, with its message at once. | cdta.73.7 |
| Word list: the page is scrolled down a little and the focus is in the field or on the check box. Type a query with 1 result, empty the field, change the check box. | The control is at the same place in the window after each change | cdta.73.7 |
| Word list, check box on, the learner is in the middle: a sync brings a card for a word above | The word is in the list. The row in view and the focus do not move. The count changes. | cdta.73.7 |
| Word list, no learned words, the focus is on "Show all words": a sync brings the first card | The list shows. The focus is on the check box. | cdta.73.8 |
| Word list: the status message arrives | No row moves | cdta.73.7 |
| "Show all words" in the empty state and at the end of a learned list | The check box is off and saved. The list has all words. The focus is on the first row. | cdta.73.7, cdta.73.8 |
| Word list: a learner with no learned words | The text of H23 and "Show all words". No zero and no letter heading. The check box is on. | cdta.73.8 |
| Word list, check box on, a card only for `te-digit-1` | "No learned words to show here yet. Words that you learn in a lesson come here.", and "Show all words" | cdta.73.8 |
| Word list, check box on, the event log cannot be read | "Your learned words could not be read.", and "Show all words". The text of H23 does not show. | cdta.73.8 |
| Word list: load the page, with reduced motion and without | One loading look, then the list. No flash of the empty state or of words that are not learned. | cdta.73.8 |
| Word list: open a word far down, then "Back", also with no network. Also "Forward" and "Back" of the browser. | The row is at the same place, plus or minus one row, and has the focus | cdta.73.9 |
| Word list: scroll, then reload. Scroll, open the place You, then "Back". | The same part shows. After the reload no focus moves. After "Back" the focus is on a row in view. | cdta.73.9 |
| Word list: reload with no scroll before it | The page is at its top. No focus moves. | cdta.73.9 |
| Word list: open a word, then "Back". Scroll down, then back to the start of the list. Open the place You, then "Back". | The focus is on the `h1`, not on the word that the learner opened. The start of the list is in view. | cdta.73.9 |
| Word list: scroll, and let the scroll rest. Scroll to another part and press the place You in the same task. Then "Back". | The part of the second scroll shows, and a row of it has the focus | cdta.73.9 |
| Word list: scroll, and let the scroll rest. Scroll to another part. Reload in the first task that sees the saved position of the second scroll. | The part of the second scroll shows | cdta.73.9 |
| "Back" and "Forward" of the browser to an entry page | The focus is on the `h1` of the entry | cdta.73.9 |
| Word list, before all rows are in the DOM: "Back" to a word far down, and a press on a far letter | The first task renders only the rows of section 16.3, rule 4. The target does not move when the other rows come. | cdta.73.9, cdta.73.12 |
| Word list, 2 columns: open a word | The list does not move. The row has `aria-current`. The focus is on the `h1` of the entry. | cdta.73.9 |
| Word list, 2 columns: scroll the list beside an entry, then reload. Then open an entry from a direct link. | After the reload, the same part of the list shows. With the direct link, the list starts at its first letter. | cdta.73.9 |
| Word list: "Back" to a word that is not in the list any more | The list starts at its first letter. The focus is on the `h1`. | cdta.73.9 |
| Word list of 20 words, and of 19 words | With 20, each letter heading is a button. With 19, it is plain text. | cdta.73.12 |
| Keyboard only: open the sheet from a letter heading, press a far letter | The sheet closes. The letter part is at the top, and its heading button has the focus. The address and the length of the history do not change. | cdta.73.12 |
| Keyboard only: open the sheet, press Escape | The focus is on the heading button that opened the sheet. The list is at the same place as before. | cdta.73.12 |
| Pointer: open the sheet, press on the scrim. Open it again, start a press in the sheet and end it on the scrim | The first press closes the sheet, and the list is at the same place as before. The second press does not close it. | cdta.73.12 |
| Phone: open the sheet, go back in the history to an entry page, press "Back to results" | The sheet is closed, and the `h1` of the entry has the focus. The press shows the list. | cdta.73.12 |
| Desktop, the list beside an entry: open the sheet, go back in the history. Open the sheet again, make the window narrow | After the move, the sheet is closed, and the focus is on the row that opened the entry. In the narrow window, the sheet is closed, the `h1` of the entry has the focus, and "Back to results" takes a press. | cdta.73.12 |
| Desktop, the list beside an entry: put the focus on a row. Make the window narrow. Make it wide again. Do the same 3 steps for the field, for the check box and for the button of a letter heading. For the check box, the narrow window has the width of a phone. Then make the window narrow. Put the focus on "Back to results". Make the window wide | After each change, the `h1` of the entry has the focus. In the narrow window, it is fully in view. The focus is not on the body element. | cdta.73.13 |
| Desktop, the list beside an entry that is higher than the window, at 100% text and at 200% text: put the focus on the last link of the entry. Make the window 800 px wide. Give it the desktop size again. Do the same 2 steps with the size of a phone, then with 640 by 360 px. Do all these steps again with the focus on "Report a problem". Do them again with the focus in a field of the open report form | The control keeps the focus. After each change, it is fully in view, and no pinned bar covers it. A cut of less than 1% of the height of the control is allowed, because a scroll stops at a whole px. | cdta.73.13 |
| Desktop, the word list with no entry open: put the focus on the `h1`. Scroll the page until the `h1` is out of view. Make the window narrow. Make it wide again. Do the same 4 steps for a row and for "Report a problem" | The control keeps the focus. The page does not scroll to it, and the page does not go to its top: the control stays out of view. | cdta.73.13 |
| Keyboard only, the sheet at 200% text in a window of 740 by 360 px: press Tab after the last letter | "Close" has the focus, and it is fully in view. | cdta.73.12 |
| Keyboard only: Tab and Shift+Tab through the word list | No pinned part covers the control that has the focus, or its focus ring. The list does not move when a pinned heading button gets the focus. "Skip the word list" goes to the first item after the list. | cdta.73.7, cdta.73.12 |
| Word list, a phone on its side, and large text: the pinned parts with the letter heading take more than 50% of the visible height | The letter heading is not pinned. The focus is not covered. | cdta.73.12 |
| Find-in-page of the browser, for a word far down that was never in view | The browser finds the word and shows it, in Chromium, Firefox and WebKit | cdta.73.11 |
| Screen reader: the word list | Each letter is a heading of level 2 with its name and count. Each letter part is a list with the count of its words. | cdta.73.11 |
| Screen reader: open the sheet, go through its letters, press a letter | The dialog has the name "Go to a letter". Each button has its letter and count, for example "Letter M, 28 words". After the press, the reader says the name of the heading button. | cdta.73.11 |
| Screen reader: the status line after the load, after a change of the check box and after a cleared field | It says the new message one time for each. The focus does not move. | cdta.73.11 |
| Build of the app, then the chunk check | The word list chunk is within section 9 and is not in the initial load. No budget of an existing chunk is higher. | cdta.73.7 |

The screen reader rows run in NVDA with Chromium and in TalkBack with Chrome for Android ([building.md](../building.md)).

## 15. Open questions for the human

None. The human answered Q1 to Q7 on 2026-12-13 (section 1):

| Question | Subject | Decision |
|---|---|---|
| Q1 | Where the toggle persists | H8 |
| Q2 | Order of the entries in a category | H9 |
| Q3 | Words with no tag | H10 |
| Q4 | Sources on the entry page | H11 |
| Q5 | Example sentences in search | H12 |
| Q6 | The "Romanization" and "English" switches | H13 |
| Q7 | "Show all words" saves the toggle | H14 |

The human answered the questions about the word list on 2026-12-25, on bead OtherTongue-cdta.73.2 (H19 to H25).

## 16. The word list

The landing page (`/dictionary`) shows the word list when the outcome of the query is `empty` (section 5). The design is option A of [design/OtherTongue-cdta.73.1](../../design/OtherTongue-cdta.73.1/README.md) (H19). Where the design README and this section differ, this section wins.

### 16.1 What is in the list

1. **Entries of the read layer.** The list has the entries of section 2: lexemes that the pack read layer returns, with no akshara. It uses the words that the screen already has in memory. It does not read the pack again.
2. **No digit entries (H24).** The list leaves out each entry whose `script` has only digits (Unicode `Nd`). Today these are the 9 entries `te-digit-1` to `te-digit-9`. The rule reads the data, not the IDs, so a new digit entry is left out too. Search, categories and the entry page do not change. A digit entry does not count as a word of the list, also when the learner has a card for it.
3. **Forms.** A form is not a row. With the check box on, the list has the learned entries. The rule is section 8, rule 2, so a card for a form counts for its lexeme.
4. **Hidden words (H7).** The counts of the status line, of the letter headings and of the sheet count only entries of rule 1, without those of rule 2. No text says that the list leaves something out.
5. **Row.** A row is the row of section 7, with the tag "Unverified" (H25). With the check box off, a learned word also shows "Learned". With the check box on, no row shows it. The row opens the entry page (H22).

On 2026-12-25, `content/te/` has 287 entries that ship. So the list has 278 words, in 22 letters. The largest letter is N, with 35 words.

### 16.2 Order and letter groups

The order is the same on each device. It uses no locale: no `Intl.Collator` and no `localeCompare`.

1. **Sort text.** Take the main display form (the first item of `romanization_casual`, the romanization of the row). Apply the normalization of section 4, rule 3: NFKD, no combining marks, lower case, no apostrophes, and one space for each run of characters that are not `a` to `z`. This is not the normalized Latin string of section 4, rule 2, which has no spaces. Remove a space at the start or the end.
2. **Sort keys,** in this order:
   1. An entry with a sort text before an entry with an empty sort text.
   2. The sort text, in code unit order.
   3. The lexeme ID, in code unit order. This is the last tie-break.
3. **Letter.** The letter of an entry is the first letter of its sort text, as a capital letter. The groups are in the order A to Z. A letter with no word has no group.
4. **Accent or sign at the start.** The mark or the sign does not count: `ḍabbu` is in D, and `'amma` is in A. A digit does not count too. If no letter from `a` to `z` is left, the entry is in the group "Other", after Z. ADR-0008 section 12, rule 6 permits only `a` to `z`, space, hyphen and apostrophe in `romanization_casual`. So this rule only protects the app, and no pack has the group "Other" today.
5. **Phrases.** A phrase is one entry, in the letter of its first word. A space comes before each letter in the order. So the order goes word by word: `naa peru`, then `naaku vaddu`, then `naaluka`. A hyphen counts as a space.
6. **The romanization decides.** ఎనిమిది is in Y, because its main display form is `yenimidhi`. A Telugu letter table is not necessary (H20).

Key 5 of section 7 uses the normalized Latin string, so search results can have a different order.

### 16.3 Rendering

1. **All rows, no paging.** The list has no "Show 50 more" and is not a windowed list. When the render ends, all rows are in the DOM and stay there. So find-in-page, a screen reader and the Tab key get to each word.
2. **Steps.** The first step renders the first 20 rows, or the rows of rule 4. Each next step adds at most 20 of the rows that are not there yet, in the order of the list. Each step is a task of its own, and the browser can paint between two steps. So one long task does not block input. All letter headings with their counts are there from the first step.
3. **`content-visibility: auto`.** Each letter part has it. The browser then does no layout and no paint for a part that is far from view. Each part also has `contain-intrinsic-size: auto <estimate>`. The estimate is a height that comes from the number of words of the part. A script sets that number as a custom property. With `auto`, the browser keeps the real height of a part that was in view. The browser does not use `contain-intrinsic-size` for a part in view. So a part also has the estimate as its `min-height`, until all its rows are in the DOM. An old browser without the property shows the same list, but slower.
4. **A jump or a return before the end.** The target is the first word of the letter (section 16.6, rule 5) or the row of the place (section 16.5). One task renders the rows from the start of the letter part of the target up to 20 rows after the target. It does not render the parts before that part, which keep their estimated height. With 35 words in the largest letter, this is at most 55 rows. The other steps continue after it. When a part above gets its rows, the target stays at the same place in the window (section 16.4, rule 6).
5. **Structure.** Each letter part is a heading of level 2 and a native `ul` with `role="list"`. WebKit drops the role of a list that has no marker, so the role is written. The screen reader then gives the count of the words of the letter. The status line gives the count of all words. In a prototype on 2026-12-25, find-in-page found a word in a part that was never in view, in Chromium, Firefox and WebKit. The accessibility tree had each row.
6. **Limits.** Section 9 has the limits for the time and the DOM size. This design is for a list of 1,000 words or fewer. A Vitest test counts the words of the list in the full pack, and it fails above 1,000. Then `architect-frontend` examines two points: the DOM size, and a second way to get to the heading of a large letter. In v1 there is no second way, because the largest letter has 35 words.

### 16.4 States

| State | What shows | Message of the status line |
|---|---|---|
| Loading | The title, the field, the check box and one loading look. The field and the check box work. | "Loading the dictionary…" |
| List, check box on | The learned words. After the last word: a text that says where learned words come from, and "Show all words". | "54 learned words, A to Z." |
| List, check box off | All words of section 16.1. Learned words have the tag "Learned". | "278 words, A to Z." |
| Check box on, no word in the list (H23) | "Show all words". No letter heading, no zero and no empty box. | "You have no learned words yet. Words that you learn in a lesson come here." If a digit entry (section 16.1, rule 2) is learned: "No learned words to show here yet. Words that you learn in a lesson come here." |
| Check box on, learned words cannot be read (rule 8) | "Show all words". No letter heading, no zero and no empty box. | "Your learned words could not be read." |
| Search (each outcome that is not `empty`) | The results or the message of section 5. The list and its headings are not in the DOM. | Section 5.1 |
| No pack, index error | Section 11.3, rules 5 and 6. No list. | Section 11.3 |
| The word list chunk does not load | The field and the check box stay, and search works. In place of the list: an error and "Try again", which loads the chunk again. After the press, the focus goes to the `h1`, because the button goes away. | None. The error is an alert (section 5.1, rule 4). The alert role ends when the learner types |

A count of 1 has the singular: "1 learned word, A to Z." and "1 word, A to Z."

1. **"Show all words".** In the empty state, and when the learned words cannot be read, the button is below the status line. At the end of a learned list, it is after the last word. Both do what section 8, rule 5 says: the check box goes off and the app saves it (H14).
2. **Ready.** The list shows when the word list chunk, the words, the index, the learned IDs and the filter state are ready. So the screen never shows words that the filter then removes. The limit of 800 ms in section 9 includes the index build. If the list misses it, measure the index build and the render separately. If the index build is too slow, the list does not wait for the index. It then finds the lexeme of a form card with the words in memory. If the render is too slow, the first step renders fewer rows.
3. **Message with the list.** The message and the list come in the same frame: after the load, after a change of the check box, after "Show all words" and when the outcome becomes `empty`. So a message does not move a row. This is the exception to section 5.1, rule 3. The region is still empty first, and then has the message (`await tick()`, with no frame between them).
4. **Check box.** The list changes at once and starts at its first letter. The focus stays on the check box.
5. **No scroll during a change.** The app does not scroll the page while the search field or the check box has the focus and is in view. After each change, that control is at the same place in the window. A control with the focus that is out of view does not stop rule 6. New content can be shorter than the old content, and the browser then moves the page. To prevent this, the part below the status line keeps the height that it needs. That height is not more than the height of the window. It ends at the next change or the next page.
6. **New learned words during a visit** (section 8, rule 7).
   1. With the check box on, the new word goes to its place in the order. With the check box off, its row gets the tag. The message changes after about 1 second. The empty state changes to the list.
   2. The first row in view and the focus stay at the same place in the window, also if the word comes in above them. The app moves the scroll position itself, because some browsers do not do it.
   3. If the control that has the focus goes away, the focus goes to a control near it. From "Show all words" in the empty state, it goes to the check box. From a row, it goes to the next row, or else to the row before it. It goes to the `h1` only if there is no such control.
   4. This rule is for a change of the learned words. After "Try again" of the word list chunk, the focus goes to the `h1` (the table above).
7. **Cleared field.** When the outcome becomes `empty`, the list shows from its first letter. The app does not go back to an earlier place in the list, because the field is above the list and the app does not scroll the page (rule 5). The focus stays in the field.
8. **Learned words that the app cannot read.** The screen does not say that the learner has no learned words. It says that it could not read them, and it offers "Show all words". With the check box off, the list has all words and no tag "Learned". If only a later read fails, the screen keeps the learned words that it has. Bead OtherTongue-cdta.73.8 built this case for the list. Bead OtherTongue-2pjs owns it for search.
9. **Entrance.** The motion of the design plays one time, after the first load of a visit. It does not play after "Back", a change of the check box, a search or a cleared field. A row takes a tap and the focus while it moves. It also does not play when the first learned word comes to an empty list during a visit. When the list first shows, the app sets `otListShown` in `history.state`, and it keeps the other fields. A history entry with this mark has no entrance, also after a reload. The app keeps the mark when it writes the fields of section 11.3, rule 2.

### 16.5 Return to the same place

1. **What the app keeps.** `history.state` keeps the place of the word list: the lexeme ID of one row and the distance in px from the top of the visible part of the scroll box to the top of that row. It is a new field beside the query, the shown rows and the opened row (section 11.3, rule 2): `otListPlace`. The word list writes it. It is not in the URL, and it does not sync.
2. **When.** The app writes the place when the learner opens a word: then it is the row of that word. It also writes it when a scroll stops, not at each scroll event: then it is the first row that is fully in view. A pinned heading does not count as view. A scroll back to the start of the list removes the place. A search, a cleared field and a change of the check box remove it too.
   1. The app writes the place each time it saves the position of the page (rule 5), in the same task. So the place in a history entry is never older than the position in that entry. A scroll stops when no scroll event comes for 150 ms: the app then saves the position. It does not wait when the learner leaves. It also saves the position at a click, before the click does its work, and when the page goes away (`pagehide`). A browser can drop what a page writes while a reload unloads it: Chromium and Firefox do. The history entry then keeps the position and the place that it had, and the 2 still agree.
   2. A row is fully in view only if it also has the room that a focus needs. That room is the scroll margin of the row: the height of the pinned heading and of the focus ring. So the row of the place does not move when it gets the focus.
   3. The list is at its start when its first row is fully in view.
   4. If the learner is below the list, the place is the last row of the list. Its distance is then above the view.
   5. A place stays while its row is at its distance, plus or minus 1 px. So a return to the row of an opened word does not change the place to the first row in view.
   6. The list writes no place while the page goes back to a saved position, and no place while the list is hidden.
   7. "Show all words" changes the check box, so it removes the place too.
3. **"Back" and "Forward".** The app puts the row at the same distance again and gives it the focus, with no motion. This is also the rule after the learner left the list in another way, for example with the place You. With no place, the focus goes to the `h1`. If the word is not in the list any more, the list starts at its first letter and the focus goes to the `h1`. The page is then at its top.
   1. The row gets the focus only on the landing page. On an entry page, section 11.3, rule 10 applies: the `h1` of the entry gets the focus, and the list beside it goes to its place.
   2. The focus moves one time for each "Back" or "Forward". A list that comes again in the same visit moves no focus. Examples are a cleared field and a change of the check box.
   3. The focus does not leave the search field, the check box or a button.
   4. The focus does not move if the learner moved it to another control while the words loaded. An example is a press of the Tab key that moves the focus to another place.
   5. One part of the code gives this focus, for the results and for the word list. In the word list, it is the row of the place and not the row that opened an entry (section 11.3, rule 10).
4. **Reload.** The app restores the place and moves no focus. With no place, the page starts at its top.
5. **One mechanism.** Bead OtherTongue-cdta.64 restores the scroll position of each page. The word list uses it and gives it the place. A number of pixels alone is not sufficient, because the parts out of view have an estimated height (section 16.3, rule 3). Only one part of the code writes the scroll position.
   1. That part is the scroll memory of the page shell (`apps/web/src/lib/layout/scroll-memory.ts`, rule 9). While it goes back to a saved position, it asks the word list in each frame for the position that puts the row at its distance. It moves the page there each time the content changes. The word list writes no scroll position for a return. The scroll memory also tells the word list each time it saved a position, and the word list then writes its place (rule 2.1).
   2. The list renders the rows of the place first (section 16.3, rule 4). When its last rows come, the hold of section 16.4, rule 6 keeps the row at its place. That hold moves the page only by the height that the parts above the row lose in that step. It does not go to a saved position.
   3. If the page cannot scroll as far as the place, the page stops at its end, and the history entry keeps the place.
   4. The visible part of the scroll box can be lower than it was when the app wrote the place. Examples are a phone that the learner turned and a window that got smaller. The whole row must be in view. So the distance of the row is then at most the height of the visible part less the height of the row. This is the only exception to the same distance of rule 3.
6. **Phone.** The list stays in the page, hidden, while an entry is open. "Back" shows it again and applies rule 3.
7. **2 columns.** The list stays in view beside the entry. Opening a word does not move the list.
   1. The start of the entry is in view when the entry opens, by a tap or by the keyboard. This is also true after the learner scrolled the list far down.
   2. While the window is high enough for the whole entry column, the column stays in view while the list scrolls.
   3. A taller column scrolls with the page. It is not a second box that scrolls, and the page reaches its end.
   4. A taller column starts at the top of the visible part. The app sets this place when the column becomes too tall: when the entry opens, when its parts load, or when the window gets lower.
   5. If the learner then scrolls up above that place, the column comes up with the page. So there is no blank space above it.
   6. A change of the field or of the check box puts the column back at the top of the 2 columns.
   7. So that the list does not move when a shorter entry comes, the 2 columns keep the height down to the end of the window. They are never lower than their content. That height ends at the next change of the field or the check box, or at the next page.
   8. A change between 1 and 2 columns with an entry open puts the page at its top. So the start of the entry is in view. The change does not send the focus to the body element:
      - A control that shows on the new layout keeps the focus. If the control is not in view at the top of the page, the page scrolls to it, with the smallest scroll. The page scrolls after the new layout has the places at their new position and the app measured the pinned parts again ([Pinned parts](../design-standard/layout-navigation.md#pinned-parts)). So the control is fully in view, and no pinned bar covers it. Examples are a link of the entry, "Report a problem" and a field of the open report form.
      - A control that does not show on the new layout gives the focus to the `h1` of the entry. From 2 columns to 1, the list is hidden. So each control of the list gives the focus to the `h1`. These controls are the field, the check box, the button of a letter heading and a row. From 1 column to 2, the button that goes back gives the focus to the `h1`. An example of that button is "Back to results".
      - A focus that is not in the content of the page does not move. An example is the focus on a place.
      - With no entry open, the change does not put the page at its top. The page also does not scroll to the control that has the focus. Rule 7.11 says which part of the list shows.
      - In WebKit, a control below the list can go out of view again after a change to 2 columns. An example is "Report a problem". This is a known defect, and bead OtherTongue-hyz6 has the fix.
   9. The row has `aria-current`, and the focus goes to the `h1` of the entry (section 11.3, rule 7).
   10. A scroll of the list beside an entry writes the place to the history entry of that entry page. So a reload of the entry page shows the same part of the list. The open of a word in 2 columns writes the place to the new history entry too. The app saves the first position of that entry 150 ms after the open, and the place comes with it (rule 2.1). An entry page from a direct link shows the list from its first letter.
   11. After a change between 1 and 2 columns with no entry open, the first word that was fully in view is still in view. The rows have new heights, so a position in px is not sufficient. So each time the app writes the place, it also notes the first row that is fully in view. The place can be another row: the row of an opened word (rule 2). After the change, that first row has the same distance. If the app has no such note for the saved position, for example after a reload, it uses the row of the place. The row that it uses has at least the room of rule 2.2, and rule 5.4 applies. With no such row, the list is at its start. The page then keeps its position, and it scrolls down only if the first row is below the view. The scroll memory moves the page (rule 5.1). The change moves no focus.

### 16.6 Focus, letter headings and the sheet

1. **Arrival.** Section 11.3, rule 7: the `h1` gets the focus, and no keyboard opens (H21).
2. **Letter heading.** The name is "Letter M, 28 words", or "Letter F, 1 word". In the group "Other" the name is "Other, 2 words". With 20 words or more in the list, the heading holds a button, and the name goes on: "Letter M, 28 words. Go to a letter". With fewer words, the heading is plain text.
3. **Pin.** The heading of the letter in view stays at the top of the part that scrolls, as the design standard says. The heading counts as a pinned part in the 50% rule of [Pinned parts](../design-standard/layout-navigation.md#pinned-parts). When the pinned parts take more than 50% of the visible height, the heading unpins first. Then the 50% rule applies to the other pinned parts. The pinned heading does not cover the control that has the focus (WCAG 2.4.11). A row that gets the focus stops below the pinned heading, and its focus ring is fully in view. A pinned heading button that gets the focus does not move the list. This rule gives the 2 results, and rule 9 of Pinned parts gives one method. A `scroll-padding-top` on the part that scrolls is not sufficient alone. Reason: the pinned heading is in that padding, and a browser can then move the list when the heading button gets the focus.
4. **The sheet "Go to a letter".** It is a native modal dialog. Its title "Go to a letter" is a heading of level 2 and gives the dialog its name. It has one button for each letter that has words in the list. The name of a button is the letter and the count, as in rule 2: "Letter M, 28 words". The letter that opened it has `aria-current="true"`. Escape, "Close" and a press on the scrim close it, and the focus goes back to the heading button that opened it. A press closes the sheet only if it starts and ends on the scrim. A close does not move the list.
   - **The sheet does not stay open on a page that does not show the list.** An open sheet keeps the page inert. Thus the sheet also closes in these 2 cases, with no action in the sheet:
     1. The page shows another entry, or no entry, after a move in the history. On a phone, the entry page is then there in place of the list. The focus goes where section 11.3 puts it for that page (rules 7 and 10). That is the `h1` of the entry, or the row that opened the entry. The heading button does not take the focus.
     2. The window gets narrow while the list is beside an entry. The page then has 1 column, and the list is not in view. The focus goes to the `h1` of the entry.
5. **Jump.** After a press on a letter, the sheet closes. The start of that letter part goes to the top of the part that scrolls, with no motion. The focus goes to the button of its heading. The address does not change, and the history has no new entry.
6. **Skip link.** The link "Skip the word list" is before the first letter heading. It shows when it has the focus. It moves the focus to the first item after the last word.
7. **"Show all words".** The focus goes to the first word of the list (section 11.3, rule 9).
8. **Language tags.** The letters, the counts and the names are English, so they have no `lang`. The rows have the tags of section 7.

### 16.7 Where the code goes

| Part | Chunk | Bead |
|---|---|---|
| The order and the letter groups, a pure function with no clock, no database and no settings | The dictionary module chunk (4.3 of 7 KiB on 2026-12-25), in a file of its own. It shares the normalization of section 4, rule 3 with `search.ts`. | cdta.73.6 |
| The list, its letter headings and the sheet. The empty state, the end of a learned list, the entrance, the texts of the messages of section 16.4, and the code that finds and restores the place | The word list chunk (section 9, definition 10), a new lazy chunk. The prototype of the list and the sheet was 2.1 KiB. After bead OtherTongue-cdta.73.12 the chunk was 3039 bytes (2026-12-31), and the budget was 3072 bytes then. Bead OtherTongue-cdta.73.9 needs room in this chunk. Definition 6 of section 9 applies to it: a PR does not raise a budget that it misses. So bead OtherTongue-cdta.73.16 raised the budget of this chunk to 4 KiB (4096 bytes) first, in a PR of its own. About 1 KiB was left for bead OtherTongue-cdta.73.9. That bead used 785 bytes: the chunk was 3,013 bytes before it and is 3,798 bytes with it (2027-01-02). | cdta.73.7 to cdta.73.9, cdta.73.12 |
| The row | One component for the results and the list. It stays in the screen chunk. | cdta.73.7 |
| The choice between the results and the list, the `import()` of the word list chunk, the error of that chunk and the status region. The focus after "Back" and "Forward" to the landing page (section 16.5, rule 3): for the word list, this code asks the word list chunk which control gets the focus. The new field of `history.state` is not here: the word list chunk writes it (bead OtherTongue-cdta.73.9) | The screen chunk. It was 9.0 of 9 KiB with bead OtherTongue-cdta.73.8, so no room was left. Bead OtherTongue-cdta.73.9 put its code in the word list chunk, and this chunk got 5 bytes (section 9). | cdta.73.7 to cdta.73.9 |
| The loading look. It is also the look while the screen chunk loads | The initial JS | cdta.73.8 |
| The focus on arrival | The initial JS and the screen chunk | cdta.73.10 |
| The 2 calls to the word list of section 16.5, rule 5: the question for the position of its place, and the call after each saved position | The initial JS: the scroll memory of the page shell is there | cdta.73.9 |

If the screen chunk is too large, first move code that only the word list uses to the word list chunk. If one of the two chunks is still too large after this move, obey section 9, definition 6: stop and report, and do not raise the budget. The initial load has no code of the list.

## Links

- [romanization.md](romanization.md) section 4.6: romanized matching and the search key
- [keyboard.md](keyboard.md) section 6: `normalizeTelugu`, `normalizeLatin`, `aksharas`
- [progress.md](progress.md) section 6: learned words
- [lessons.md](lessons.md) section 3: akshara items and their gloss wording
- [ADR-0008](../adr/0008-content-schema.md): lexeme fields, spelling lists, tags, verification
- [ADR-0010](../adr/0010-lesson-and-quiz-format.md) section 4, rule 13: no akshara in the dictionary
- [ADR-0006](../adr/0006-tts-model-credits-and-clip-replacement.md) D10, D12, Q2 and [ADR-0017](../adr/0017-render-audio-on-a-local-machine.md) section 5: audio and labels
- [design/OtherTongue-uei.42](../../design/OtherTongue-uei.42/README.md): app style (option C layout, search in the masthead, until bead OtherTongue-cdta.12)
- [design/OtherTongue-6l7.34](../../design/OtherTongue-6l7.34/README.md): the dictionary and entry screens (option A)
- [design/OtherTongue-cdta.73.1](../../design/OtherTongue-cdta.73.1/README.md): the word list (option A)
