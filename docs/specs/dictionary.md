# Spec: dictionary search, entry page and the learned-words filter

- **Status:** Proposed (bead OtherTongue-6l7.27). Bead OtherTongue-6l7.71 builds the index and the matching. Beads OtherTongue-6l7.72 (search screen), OtherTongue-6l7.73 (entry page), OtherTongue-6l7.74 (categories) and OtherTongue-6l7.75 (learned-words filter) build the screens. Bead OtherTongue-6l7.34 designs the screens from this spec.
- **Decisions:** [ADR-0008](../adr/0008-content-schema.md) (fields, D3 spelling lists), [ADR-0010](../adr/0010-lesson-and-quiz-format.md) section 4, rule 13 (no akshara), [ADR-0002](../adr/0002-offline-storage-and-sync.md) (packs, local databases), [ADR-0006](../adr/0006-tts-model-credits-and-clip-replacement.md) D10, D12 and Q2, [ADR-0012](../adr/0012-alpha-mode-draft-lessons-and-draft-audio.md) section 2, rule 6, and [ADR-0017](../adr/0017-render-audio-on-a-local-machine.md) section 5. If this spec and an ADR disagree, the ADR wins.
- **Inputs:** [romanization.md](romanization.md) section 4.6 (romanized matching and the search key), [keyboard.md](keyboard.md) section 6 (normalization and the akshara segmenter), [progress.md](progress.md) section 6 (learned words).

This spec gives the dictionary entries, the search index, the match rules and the result order. It also gives categories, the entry page, the learned-words filter and the budgets. It does not give the layout, the wording of messages or the navigation, except where H15 to H17 decide them. Bead OtherTongue-6l7.34 designs them. The human chose option A of its [design options](../../design/OtherTongue-6l7.34/README.md) (H15).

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
| H16 | From the masthead dictionary search link, the focus goes to the search field (section 11.3, rule 7). Since bead OtherTongue-cdta.12, the place "Dictionary" takes the role of that link. | Human, 2026-12-13, on bead OtherTongue-6l7.34: "Yes, focus field (Recommended)". |
| H17 | A search result row shows a "Matched:" line for an English meaning that is not the main one (section 7). | Human, 2026-12-13, on bead OtherTongue-6l7.34: "Yes, add it (Recommended)". |

For H8 to H14, the human accepted the recommendation for each open question of this spec, on 2026-12-13, on bead OtherTongue-6l7.27: "I agree with all open question recommendations in the dictionary spec".

## 2. Entries

1. **An entry is a lexeme.** Each lexeme that the read layer returns is one entry, except an akshara lexeme. Examples, notes, kin rules, lessons and alias stubs are not entries.
2. **No akshara.** Search results, the index, category lists, both states of the learned-words filter and synonym links never show an akshara lexeme. `buildIndex` leaves akshara out (section 3, rule 2). The category list and the entry page check `part_of_speech` themselves, because they do not use the index for every row. The tests of each screen check this rule.
3. **Akshara gloss wording.** The `gloss_en` wording of an akshara (for example "the letter ka") is the convention of [lessons.md](lessons.md) section 3, "Kinds". The dictionary does not index it. So an English query such as `letter` finds no akshara.
4. **Forms belong to their lexeme.** A form is not an entry. A match on a form gives its lexeme (sections 6 and 7).
5. **Read layer only.** The index, the categories and the entry page get rows from the pack read layer (`apps/web/src/lib/packs` and the filter of bead OtherTongue-7yp1.8). They never open raw pack rows. A row that the layer hides is absent. No screen counts it or says that it exists.
6. **One pack version.** The index reads all rows in one read transaction through the active-pack pointer (ADR-0002, content packs, rule 9).
7. **Unknown values.** An unknown `register`, `part_of_speech`, form `kind` or tag gets no label (ADR-0008 section 13, rule 7). The entry still shows.

## 3. The search index

The index is an in-memory structure. The app builds it from the read layer when it needs it. It is not stored and it does not ship in the pack.

1. **When.** The app builds the index the first time that a session needs it: the dictionary screen opens, or the search field gets focus. The build does not run at app start.
2. **What it holds.** For each entry (section 2), it holds the lexeme ID, the main display form and the tags. It holds the normalized match strings of section 4 for the lexeme and for each of its forms. Each string has its field, form ID and list position (section 7). The index holds no example text, so search does not find example sentences in v1 (H12). This keeps the index small, and a sentence match cannot push words down. A later bead can add a rank below rank 5.
3. **Rebuild.** The app discards the index when the active pack version changes, when the user signs out, and (after bead OtherTongue-7yp1.8) when the vulgar-word setting changes. The next search builds it again. One gap: a list that is on the screen keeps its index when a new pack installs. The next visit of the dictionary builds it again (bead OtherTongue-6l7.214 closes the gap).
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
| `empty` | Nothing is left after trimming and normalization, or the query has no letter and no digit (for example `-`) | The start state (design) |
| `digits` | The query has a digit (Unicode `Nd`: `0`-`9`, `౦`-`౯` and others) | A message that asks for the number as a word (H1). No results. |
| `other-script` | The query has a letter that is not Latin and not Telugu (for example Devanagari) | A message: use Telugu or Latin letters. No results. |
| `mixed` | The query has Telugu letters and Latin letters | A message: use one kind of letters. No results. |
| `hits` | Any other query. The list can be empty. | Results, or the "no words found" state |

1. **Order of checks.** An empty query (nothing left) gives `empty`. Then `digits`. Then a query with no letter also gives `empty`. Then `other-script`, then `mixed`. So `30`, `౩౦`, `thirty 30` and `30s` give `digits` and no result. [keyboard.md](keyboard.md) question Q16 says that Telugu and ASCII digits compare as equal in search. That stays true, but it has no effect: no query with a digit matches. The interactive number module is not part of this spec (bead OtherTongue-glz).
2. **Kind of query.** After the `empty`, `digits`, `other-script` and `mixed` checks, a query with a Telugu letter (U+0C00 to U+0C7F) is a script query. Each other query is a Latin query. A Latin query is matched as romanized Telugu and as English at the same time.
3. **Minimum length.** One letter is enough, in Latin or in Telugu (human, 2026-12-24, bead OtherTongue-cdta.73.5). A vowel sign alone is not a letter, so it gives `empty`. A short query matches many words. The ranks (section 6), the order and the size of the list (section 7) do not change. Latin case does not change the results.
4. **Search as you type.** The screen searches on each change of the field. It can wait up to 150 ms after the last change. It does not need a submit button.
5. **Same functions.** The screen passes the raw field text to `search`. It does not change the text in the field (keyboard.md section 6.1).

### 5.1 Status messages

These rules apply to search and to category lists (WCAG 4.1.3).

1. **One status region.** The screen has one `role="status"` region. It is in the page before its text changes.
2. **What it announces.** The result count and the shown count, the outcome messages of the table, "no words found" and the messages of section 8, rules 5 and 6. It announces after "Show 50 more" and after each settled change (typing that stopped, or a filter change).
3. **When.** A change that typing causes is announced after about 1 second with no change of the field, not at each key. So a count or a message is not announced while the user still types. A screen reader can ignore text that did not change. So for each announcement the screen empties the region and then writes the message. The empty region must reach the page before the screen writes the message (`await tick()` or a short delay). This also applies to a message that repeats, for example a clip failure. The region keeps the old message until the new one is due, so that the results below it do not move at each key.
4. **Index error.** It uses `role="alert"`.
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

**Size of the list.** `search` returns all hits. The screen renders at most 50 hits, then gives an action that shows 50 more. This limits the DOM on low-end phones.

**Rows.** A result row, a category row and a synonym link each show these parts. All of them are in the accessible name of the link (WCAG 2.4.4, 3.1.2).

1. The script, with `lang="te"`.
2. The main romanization, with `lang="te-Latn"`.
3. The main gloss.
4. "Unverified", when section 11.1 applies.

**Matched line (H17).** A search result row can also show the line `Matched: <meaning>`. It shows when the matched string is an English meaning that is not the main gloss. The main gloss is the first `gloss_en` item of the lexeme. This includes a `gloss_en` item of a form. `<meaning>` is the whole matched item as the content writes it, not the normalized string of section 4. The line is visible text and part of the accessible name of the link. A Latin or script match gives no such line, so it never shows a `search_spellings` item. Category rows and synonym links do not have it.

A screen that shows the learned state shows it as visible text. Lists and the entry page do not follow the "Romanization" and "English" switches (`showRomanization`, `showEnglish`) of the lessons. They show both (H13). The dictionary is a reference, and a Telugu-only row is not usable for a learner who cannot read the script yet.

## 8. The learned-words filter

1. **Default on.** "Only learned words" is the default in search results and in each category list. A toggle shows all words.
2. **Learned.** The rule of progress.md section 6 (H4). The filter maps a form card to its lexeme with the index. A card for an ID that is not in the index does not count.
3. **Entry types.** The filter acts only on entries (section 2). An akshara is never in a list, with the filter on or off, also when the learner has a card for it (H5).
4. **What the filter acts on.** Search results and category lists. It does not act on the entry page. An entry page shows all forms, examples and synonym links, learned or not. A direct link opens any entry.
5. **Count of other matches.** With the filter on, search and each category list give the number of entries that the filter removed. When it is more than 0, the screen shows a message with the number and the action "Show all words". The action is above the status region. So the message, which arrives later (section 5.1, rule 3), does not move the action during a tap. The action turns the toggle off, so the new state is saved (rule 8, H14). Later searches then show all words too. The checkbox agrees with the list, and one press sets it back. The number counts only rows that the read layer returns, so it never counts a hidden vulgar row (H7).
6. **No learned words.** With the filter on and no learned word, the screen says that the learner has not learned words yet and offers the toggle.
7. **Live update.** The learned set comes from the schedule fold of the local event log. It changes after a lesson and after a sync pull brings new events. The filter works offline. A word learned on another device shows after the next pull.
8. **Persist.** The toggle state persists in `kv` of `ot-user-<userId>` (H8, bead OtherTongue-6l7.75). Learned words belong to one user, so the toggle does too. It goes away at sign-out with the user database. It does not sync. It is a personal app setting (ADR-0002), so ADR-0002 needs no amendment.
9. **Control.** The toggle is a native checkbox, with or without `role="switch"`, with a visible label. So its role and state reach a screen reader.

## 9. Budgets

| Item | Budget | Check |
|---|---|---|
| Index size, full pack | At most 50 % of the size of the lexeme rows that it indexes, and at most 1 MiB | Vitest, bead OtherTongue-6l7.71 |
| Index size, scale fixture | At most 50 % of the size of its lexeme rows | Vitest, bead OtherTongue-6l7.71 |
| Dictionary module (index, search, English words) | 4 KiB JS gzip, without `lang-te` | Vitest size test, bead OtherTongue-6l7.71 (definition 2) |
| Dictionary module chunk, as shipped | At most 7 KiB JS gzip (the 4 KiB and 3 KiB budgets together). The initial app shell does not hold the module. | Build check, bead OtherTongue-6l7.72 (definition 2) |
| Dictionary screen chunk, as shipped | At most 8 KiB JS gzip, without the module chunk. Proposed by bead OtherTongue-6l7.72; `architect-frontend` owns the number. The chunk was 5.7 KiB when that bead added the first entry page. Bead OtherTongue-6l7.73 moves the entry body and the audio buttons to lazy chunks of their own (the next two rows). The screens preload the entry body. The screen chunk was 7.5 KiB after that. | Build check, bead OtherTongue-6l7.72 |
| Dictionary entry body chunk, as shipped | At most 4 KiB JS gzip. The chunk is `EntryBody.svelte` with its static imports that the initial load and the screen chunk do not have. It was 3.2 KiB in bead OtherTongue-6l7.73. | Build check, bead OtherTongue-6l7.73 |
| Dictionary audio chunks, as shipped | At most 2 KiB JS gzip. The chunks are `ClipButton.svelte` and `SlowSwitch.svelte` with their static imports that the initial load, the screen chunk, the entry body chunk and `LessonPlayer.svelte` do not have. They were 1.3 KiB in bead OtherTongue-6l7.73. | Build check, bead OtherTongue-6l7.73 |
| `lang-te/text` with `searchKey` | The existing 3 KiB JS gzip budget (keyboard.md section 9) | Existing lang-te size test |
| Initial JS, with the focus rule of section 11.3, rule 7 | The existing 64 KiB JS gzip budget | `scripts/check-bundle-size.mjs`, bead OtherTongue-6l7.72 |
| Build, scale fixture (CI guard) | Median of 5 runs at most 300 ms | Vitest, Node thread CPU time, no throttle |
| Query, scale fixture (CI guard) | The 2-letter Latin query `ka` and the 1-letter Latin query `t`, each: median of 20 batches, at most 20 ms per query | Vitest, Node thread CPU time, 10 queries per batch, no throttle |
| Build, full pack, reference phone | At most 300 ms | Measured once (section 12, rule 3) |
| Key change to updated results, reference phone | At most 100 ms | Measured once (section 12, rule 3) |

Definitions:

1. **Size.** The index size is the UTF-8 byte count of `JSON.stringify(serializeIndex(index))`. `serializeIndex` gives all the data that the index holds. The row size is the UTF-8 byte count of `JSON.stringify` of the lexeme rows that the read layer gave to `buildIndex`. A test rebuilds an index from the output of `serializeIndex` and gets the same hits. So the size leaves out no data.
2. **Code size.** The Vitest test bundles and minifies the dictionary module without `lang-te`, as `packages/lang-te/test/size.test.ts` does. It is a module size test only. Bead OtherTongue-6l7.72 loads the module only with `import()`. It also extends `scripts/check-bundle-size.mjs`, which does not count lazy chunks today. The new check reads the Vite manifest of the build. It takes the chunk of the module and the static imports of that chunk that the initial load does not have. It fails if their gzip size is more than 7 KiB, or if the initial load holds the module. The screens are a second lazy chunk, so the 7 KiB do not count them. The check measures that chunk in the same way, against the 8 KiB of its own row. It measures the entry body chunk and the audio chunks in the same way, against their own rows. It fails if `EntryBody.svelte`, `ClipButton.svelte` or `SlowSwitch.svelte` is not a lazy chunk of its own.
3. **Full pack.** The packs that `npm run content:pack` builds from `content/` at test time, in strict mode and in alpha mode. The test uses the larger of the two.
4. **Scale fixture.** The lexemes of the full pack, copied with new IDs until there are 5,000 lexemes. It tests growth. A content pack of that size needs more than one pack file (ADR-0002, content packs, rule 16).
5. **Estimate.** A rough index of the 182 non-akshara lexemes in `content/te/` on 2026-12-13 (all states, also `draft`) was 31 KB, against 87 KB of rows (36 %). Of these lexemes, 93 are `agent-checked` and ship. At that rate, 5,000 lexemes give about 860 KB.
6. **A miss.** If a budget fails, the builder stops and reports to `architect-frontend`. Do not raise a budget in the same PR.
7. **Memory.** The index is the only new long-lived structure. Its heap use is not a CI gate. Bead OtherTongue-6l7.71 reports the heap growth after a build of the scale fixture in its PR.
8. **Reference phone.** The low-end Android phone of Gate G3 (ADR-0002, context).
9. **CI timing.** Both Node CI rows are loose guards against growth. The reference-phone rows are the real budget, and they measure elapsed time. The Node checks measure CPU time of the test thread. This time excludes the time that the thread waits for the CPU. Load from other processes can still raise it somewhat. It does not count GC work on V8 helper threads. On Windows it moves in steps of about 15.6 ms. So the query check divides each batch time of 10 queries by 10 before it finds the median. Baseline, on a Windows dev machine on 2026-12-16: the scale build took about 80-125 ms of thread CPU time against about 190-275 ms elapsed. One query took about 2-8 ms of CPU time. On this basis `architect-frontend` accepted 300 ms and 20 ms (bead OtherTongue-drzw). On such a machine on 2026-12-25, the query `a` (814 hits) took about 8-10 ms of CPU time. The letter with the most hits, `t` (1,513 hits), took about 13-14 ms (bead OtherTongue-cdta.73.5). So the query check uses `t` as its 1-letter query.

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

1. **Paths (proposal).** `/dictionary` for search and categories, `/dictionary/category/<tag id>` for one category and `/dictionary/<lexeme id>` for an entry. The design can change the paths.
2. **The query is not in the URL.** The screen keeps the query, the number of shown rows and the opened row in `history.state`. A query in the URL goes to the server in a reload and can show in the server logs.
3. **Alias.** An entry path with the ID of an alias stub (ADR-0008 section 2, retired items rule 8) replaces the path with the target lexeme. A form ID opens its lexeme.
4. **Not found.** An ID is not found if the read layer does not return it and it is not an alias or a form ID. An akshara ID is not found too. The page says "not found" and has a way back to search. It does not say why.
5. **No pack.** If no pack is installed yet, the dictionary says that it needs a first download. It shows the sync state. "Try again" starts a new download try, on the search page and on an entry page. On a wide screen, one press serves the list and the entry.
6. **Index error.** If the build fails, the screen shows an error with "Try again". The entry page does not need the index.
7. **Title and heading.** Each route sets the page title (`<page> - Other Tongue`) and has one `h1`. On a new route, the focus moves to the `h1`, but never out of a search field that has the focus. The entry `h1` is the script, with `lang="te"`. Its page title uses the main romanization.

   **Exception: the place "Dictionary" (H16).** The place "Dictionary" is a link in the place bar of a phone and in the rail of desktop ([design standard](../design-standard/layout-navigation.md#places)). When the learner activates it, the focus goes to the search field, not to the `h1`. Before bead OtherTongue-cdta.12, this control was the search link of the masthead.

   - **Requirement.** The `click` handler of the link puts the field in the DOM and focuses it before the handler returns. A tap, Enter, a switch and a screen reader each fire `click`, so each of them moves the focus. iOS opens the keyboard only for a focus inside the handler of a tap. So the handler cannot wait for `import()`, a fetch or a timer. In Svelte, call `flushSync()` before `focus()`.
   - **Method.** Bead OtherTongue-6l7.72 uses a preload of a lazy screen chunk. The app loads the chunk after the first route renders, at idle time or after 5 seconds, and keeps it. A dictionary path loads it at once. The chunk then imports the module chunk of section 9. So an update of the app cannot remove that file from under an open page. It does not build the index (section 3, rule 1). So the handler renders the field with no wait. `import()` returns a promise also for a loaded chunk, so the handler does not call it. The module of section 9 stays a lazy chunk of its own, and the screen chunk has its own budget (section 9). The initial JS stays within the existing 64 KiB budget. To make room, the same bead loads the email and recovery code pages of a signed-in person on demand. Bead OtherTongue-cdta.12 also loads Settings and the page "You" on demand.
   - **No field.** The field can be missing from the DOM when the handler returns. For example, the screen chunk has not loaded yet. Then the focus goes to the `h1`. If the `h1` is not in the DOM then, the screen focuses it when it renders, unless the learner moved the focus first. If the field goes away after the tap and the field has the focus, the focus also moves to the `h1`. For example, the screen learns after an async read that no pack is installed. Then it hides the field and shows the message of rule 5.
   - **The place on a dictionary page.** Each dictionary page has the place navigation, and "Dictionary" is the current place. This replaces a rule of design option A ("One search control", H15). That rule gave a page with the search field no search link. The place is not a second search control, because it is the navigation of each main page. On a page that shows the search field, the place moves the focus to the field and adds no history entry. Some states have no field: loading of the screen chunk, no pack and index error. In these states, the place moves the focus to the `h1`. The button "Try again" is the action. On an entry page, also on desktop, the place opens the search page and moves the focus to the field.
   - **Tests.** Section 14. Bead OtherTongue-6l7.72 tests the keyboard on a real iPhone.

8. **Entry structure.** Forms, Examples and Synonyms each have an `h2` and a list. A part with no items has no heading.
9. **Focus in lists.** After "Show 50 more", the focus moves to the first new row. After "Show all words", it moves to the first row of the list.
10. **Back.** "Back" from an entry restores the query and the number of shown rows. It puts the focus on the row that opened the entry. If that row is gone, the focus goes to the `h1`. This rule wins over rule 7.

### 11.4 Links into reference tools

The reference tools are the family tree, the numbers guide and the script combiner. These rules come from design option A (H15).

1. **Dictionary page.** With no query, the links to the tools are under the search field.
2. **Entry page.** An entry links to a tool that fits the word. The tag `family` gives the family tree. The tag `numbers` gives the numbers guide. The script combiner has no entry link.
3. **Digits.** With the `digits` outcome (section 5), a link to the numbers guide follows the status region. The link is not part of the region (section 5.1), so the region announces only the message.
4. **Hidden until the tool ships.** No link to a tool shows before the tool exists. So Alpha 1 has no tool links.
5. **Same view.** A tool does not open a new browser tab or window. "Back" returns to the word or to the list with its query.

### 11.5 Sources

1. **Not shown in v1** (H11). The pack does not ship `sources`. The pack credits cover the corpus licence.
2. **Licence check.** `legal-privacy` checks if a source licence (for example CC BY-SA from Wiktionary) needs a line on each entry. If yes, a new bead ships `sources` and shows the line.
3. **ADR-0007 section 3.** Bead OtherTongue-vjtr.4 amends it. Its display line is now for credits only, and it says that the entry page shows no sources in v1. So it agrees with rule 1.

## 12. Offline, state and service worker

1. **Offline.** Search, categories, the filter and the entry page need no network. They read only the installed pack and the local event log.
2. **Service worker.** No new cache rule. The dictionary chunks are in the precache (the existing `**/*.{js,css,html,svg,woff2}` pattern). This includes a lazy screen chunk of section 11.3, rule 7, so a preload of it works offline. Clips come from the pack caches (ADR-0002, content packs, rule 7).
3. **Reference-phone check.** Bead OtherTongue-6l7.255 measures the two reference-phone rows of section 9 with the full pack.

State owners:

| State | Owner | Persisted |
|---|---|---|
| Query text, shown rows, opened row | The list screen, with `history.state` | No |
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
| `-` | Outcome `empty`, no message | cdta.73.5 |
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
| Tap the place "Dictionary", on a real iPhone, also as the first tap after a cold start | The focus is in the search field and the keyboard opens | 6l7.72 for the masthead link. Not tested on a real iPhone for the place (bead OtherTongue-cdta.12) |
| Keyboard only, automated: on an entry page of a phone, Tab to the place "Dictionary", press Enter, type `amma`. Bead OtherTongue-6l7.74 adds the same case on a category page. | The focus is in the search field, and results show | 6l7.72 |
| Screen reader: activate the place "Dictionary" | It reads the search field with its label and hint | 6l7.72 |
| The place "Dictionary", no pack installed (the pack read ends after the tap) | The message of section 11.3, rule 5 shows, with no field. The focus is on the `h1`. | 6l7.72 |
| "Try again" on an entry page with no pack, when the download now works | The word shows, and the focus is on the `h1` | 6l7.72 |
| Build of the app, then `scripts/check-bundle-size.mjs` | The initial JS is within 64 KiB gzip (section 9) | 6l7.72 |
| `son` with the filter off, the rows తమ్ముడు and కొడుకు | తమ్ముడు shows "Matched:" with its second gloss, also in its accessible name. కొడుకు shows no such line. | 6l7.72 |
| A tool that has not shipped | No link to it on the dictionary page, in the `digits` message or on an entry | 6l7.72, 6l7.73 |
| All of the above with no network | The same results | 6l7.72 to 6l7.75 |
| Index size (full pack, scale fixture) and module size | Within section 9 | 6l7.71 |
| Build of the app, then the chunk check | The dictionary module chunk and screen chunk are within section 9, and the module is not in the initial load | 6l7.72 |
| Rebuild the index from `serializeIndex` | The same hits | 6l7.71 |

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
