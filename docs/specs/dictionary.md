# Spec: dictionary search, entry page and the learned-words filter

- **Status:** Proposed (bead OtherTongue-6l7.27). Bead OtherTongue-6l7.71 builds the index and the matching. Beads OtherTongue-6l7.72 (search screen), OtherTongue-6l7.73 (entry page), OtherTongue-6l7.74 (categories) and OtherTongue-6l7.75 (learned-words filter) build the screens. Bead OtherTongue-6l7.34 designs the screens from this spec.
- **Decisions:** [ADR-0008](../adr/0008-content-schema.md) (fields, D3 spelling lists), [ADR-0010](../adr/0010-lesson-and-quiz-format.md) section 4, rule 13 (no akshara), [ADR-0002](../adr/0002-offline-storage-and-sync.md) (packs, local databases), [ADR-0006](../adr/0006-tts-model-credits-and-clip-replacement.md) D10, D12 and Q2, [ADR-0012](../adr/0012-alpha-mode-draft-lessons-and-draft-audio.md) section 2, rule 6, and [ADR-0017](../adr/0017-render-audio-on-a-local-machine.md) section 5. If this spec and an ADR disagree, the ADR wins.
- **Inputs:** [romanization.md](romanization.md) section 4.6 (romanized matching and the search key), [keyboard.md](keyboard.md) section 6 (normalization and the akshara segmenter), [progress.md](progress.md) section 6 (learned words).

This spec gives the entries of the dictionary, the search index, the match rules, the result order, categories, the entry page, the learned-words filter and the budgets. It does not give the layout, the wording of messages or the navigation. Bead OtherTongue-6l7.34 designs them, and the human chooses a design in bead OtherTongue-6l7.35.

## 1. Human decisions that this spec uses

| # | Decision | Source |
|---|---|---|
| H1 | Search for a number word matches only the spelled-out words. Digits (for example `30`) do not match. A separate number module (Phase 4, bead OtherTongue-glz) takes a typed number and shows the Telugu words. | Human, 2026-12-06 (project memory `numbers-decided-human-2026-12-06-dictionary-searches`). ADR-0008 section 12, rule 6 stays as written: Latin `search_spellings` have no digits. |
| H2 | The search key of romanization.md section 4.6 is accepted as written: `w` matches `v`; `h` after `b c d g j k p s t` is dropped; a run of the same letter counts as one letter. | Human, 2026-12-10, on bead OtherTongue-6l7.27: "I accept the search rule proposals". |
| H3 | Search and quizzes accept any listed romanization. The app shows the first casual form (the main display form). | Human, 2026-12-06 (design A, romanization.md section 4.5). |
| H4 | A lexeme is learned if `schedule(events)` has a card for the lexeme ID or for the ID of one of its forms. | Human, 2026-12-08 (progress.md section 6). |
| H5 | The dictionary and search do not show akshara items (`part_of_speech` `akshara`). | ADR-0010 section 4, rule 13 (accepted). |
| H6 | `agent-checked` items show in the dictionary with the "unverified" label. A `screened` clip can ship only on an item with that label. | Plan section 3.4, ADR-0006 Q2 (2026-12-06). ADR-0017 section 5: no `screened` clip ships in v1. |
| H7 | The dictionary, the index and the entry page read content only through the pack read layer. Bead OtherTongue-7yp1.8 adds the vulgar-word filter to that layer. Screens show no count of hidden items. | Epic OtherTongue-7yp1, human answers of 2026-12-11. |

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
2. **What it holds.** For each entry (section 2): the lexeme ID, and the normalized match strings of section 4 for the lexeme and for each of its forms, with the field, the form ID and the list position of each string. It also holds the main display form and the tags of the entry. It holds no example text.
3. **Rebuild.** The app discards the index when the active pack version changes, when the user signs out, and (after bead OtherTongue-7yp1.8) when the vulgar-word setting changes. The next search builds it again.
4. **Pure functions.** `buildIndex(lexemes, lang)` and `search(index, query, options)` are pure. They read no clock, no database and no settings. A Svelte store owns the index and calls them.
5. **Language module.** The index code is language-neutral. The Telugu rules come from `@othertongue/lang-te/text`: `normalizeTelugu`, `normalizeLatin`, `searchKey` and `aksharas`. Bead OtherTongue-6l7.71 adds `searchKey` there, with test 11 of romanization.md section 7. A later language gives the same functions.
6. **Why not at pack install or at build time.** A stored index must change when the normalization code changes. Then the app must find and rebuild old indexes, and the pack format must change. A stored index would also hold rows that the vulgar-word setting hides. An in-memory index has none of these problems, and section 9 limits its cost.

## 4. Match strings and normalization

| Holder | Script strings | Latin strings | English strings |
|---|---|---|---|
| Lexeme | `script`, `accepted_spellings`, Telugu items of `search_spellings` | `romanization_casual`, `romanization_iso15919`, Latin items of `search_spellings` | `gloss_en` |
| Form | The same fields of the form | The same fields of the form | `gloss_en` of the form, if any |

Normalization:

1. **Script.** `normalizeTelugu` ([keyboard.md](keyboard.md) section 6.1), on the query and on each script string.
2. **Latin.** `normalizeLatin` (romanization.md section 4.2). The index also stores `searchKey` of each Latin string (romanization.md section 4.6, H2).
3. **English.** NFKD, remove combining marks, lower case, remove apostrophes. Then change each character that is not `a` to `z` into a space, and split into words. So `mother's brother` gives the words `mothers` and `brother`.
4. **Digits are not indexed.** Rule 3 changes each digit into a space, so no English word has a digit. A Latin string has no digit (ADR-0008 section 12, rule 6). A script string can have a Telugu digit, because ADR-0008 section 12, rule 5 allows the Telugu block (Telugu digits are taught, curriculum A6). The index leaves out each script string that has a digit (Unicode `Nd`). So an entry with a digit `script` is found by its romanization and its meaning only.

## 5. Query rules

The `search` function first gives the query one of these outcomes. Only `hits` has results.

| Outcome | When | Screen shows |
|---|---|---|
| `empty` | Nothing is left after trimming and normalization | The start state (design) |
| `digits` | The query has a digit (Unicode `Nd`: `0`-`9`, `౦`-`౯` and others) | A message: type the number as a word, for example "thirty" or "muppai" (H1). No results. |
| `mixed` | The query has Telugu letters and Latin letters | A message: use one kind of letters. No results. |
| `short` | A Latin query with fewer than 2 letters (`a` to `z`) after `normalizeLatin` | A message: type 2 or more letters. No results. |
| `hits` | Any other query. The list can be empty. | Results, or the "no words found" state |

1. **Order of checks.** `empty`, then `digits`, then `mixed`, then `short`. So `30`, `౩౦`, `thirty 30` and `30s` give `digits` and no result. [keyboard.md](keyboard.md) question Q16 says that Telugu and ASCII digits compare as equal in search. That stays true, but it has no effect: no query with a digit matches. The interactive number module is not part of this spec (bead OtherTongue-glz).
2. **Kind of query.** A query with a Telugu letter (U+0C00 to U+0C7F) is a script query. Any other query is a Latin query. A Latin query is matched as romanized Telugu and as English at the same time.
3. **Minimum length.** A script query needs 1 character after `normalizeTelugu`. A Latin query needs 2 letters after `normalizeLatin`.
4. **Search as you type.** The screen searches on each change of the field. It can wait up to 150 ms after the last change. It does not need a submit button.
5. **Same functions.** The screen passes the raw field text to `search`. It does not change the text in the field (keyboard.md section 6.1).

## 6. Match ranks

Each entry gets the best (lowest) rank of all its strings. An entry shows once.

| Rank | Script query | Latin query: romanized | Latin query: English |
|---|---|---|---|
| 1 Exact | The query equals a script string | The query equals a Latin string after `normalizeLatin` | The query words equal the words of one `gloss_en` item, in the same order |
| 2 Whole words | - | - | Each query word equals a word of one `gloss_en` item |
| 3 Prefix | A script string starts with the query | A Latin string starts with the query, after `normalizeLatin` | Each query word is the start of a word of one `gloss_en` item |
| 4 Search key | - | `searchKey(query)` equals the key of a Latin string | - |
| 5 Search key prefix | - | The key of a Latin string starts with `searchKey(query)` | - |

Rules:

1. **Whole or prefix.** Both. An exact match ranks above a prefix match.
2. **Romanization.md 4.6.** Ranks 1 and 3 are the first group of romanization.md section 4.6. Ranks 4 and 5 are its second group. So every word that matches after `normalizeLatin` comes before every word that matches only by the search key.
3. **English with romanized.** A Latin query runs both columns. The ranks merge into one list. An exact English match and an exact romanized match are both rank 1.
4. **Script prefix.** A script prefix compares code points of the normalized strings, so `క` finds `కాలు` while the learner types. A screen that marks the matched part marks whole aksharas. It uses `aksharas()` (keyboard.md section 6.2), not `Intl.Segmenter`, and never cuts a Telugu string by code unit.
5. **Multi-word English.** All query words must match in the same `gloss_en` item. For ranks 2 and 3, the order of the words does not matter. So `brother older` is rank 2 for అన్న.

## 7. Order of results

Sort the hits by these keys, in this order:

1. The rank (section 6).
2. A match on the lexeme fields before a match on a form only.
3. The length of the matched string in code points after normalization, shortest first. For English, the length of the normalized `gloss_en` item. So `son-in-law` comes before `younger male cousin (son of ...)`.
4. The position of the matched string in its list, first item first (the main display form, the main gloss).
5. The main display form after `normalizeLatin`, in code unit order.
6. The lexeme ID, in code unit order.

The order is the same on every device and does not depend on locale. The learned state does not change the order.

**Hit data.** Each hit gives `lexemeId`, `rank`, `learned` (section 8) and `matched`: the field, the form ID if the match is on a form, and the matched text. A screen can show the matched form when it is not the main display form. A screen never shows a `search_spellings` item, also when it matched (romanization.md section 5, rule 2). For such a match, the screen shows only the entry.

**Size of the list.** `search` returns all hits. The screen renders at most 50 hits, then gives an action that shows 50 more. This limits the DOM on low-end phones.

## 8. The learned-words filter

1. **Default on.** "Only learned words" is the default in search results and in each category list. A toggle shows all words.
2. **Learned.** The rule of progress.md section 6 (H4). The filter maps a form card to its lexeme with the index. A card for an ID that is not in the index does not count.
3. **Entry types.** The filter acts only on entries (section 2). An akshara is never in a list, with the filter on or off, also when the learner has a card for it (H5).
4. **What the filter acts on.** Search results and category lists. It does not act on the entry page. An entry page shows all forms, examples and synonym links, learned or not. A direct link opens any entry.
5. **Count of other matches.** With the filter on, `search` also returns the number of hits that the filter removed. The screen can offer "Show all words" with this number. The number counts only rows that the read layer returns, so it never counts a hidden vulgar row (H7).
6. **No learned words.** With the filter on and no learned word, the screen says that the learner has not learned words yet and offers the toggle.
7. **Live update.** The learned set comes from the schedule fold of the local event log. It changes after a lesson and after a sync pull brings new events. The filter works offline. A word learned on another device shows after the next pull.
8. **Persist.** The toggle state persists (bead OtherTongue-6l7.75). Question Q1 asks where.

## 9. Budgets

| Item | Budget | Check |
|---|---|---|
| Index size, full pack | At most 50 % of the size of the lexeme rows that it indexes, and at most 1 MiB | Vitest, bead OtherTongue-6l7.71 |
| Index size, scale fixture | At most 50 % of the size of its lexeme rows | Vitest, bead OtherTongue-6l7.71 |
| Dictionary code (index, search, English words) | 4 KiB JS gzip, in a lazy chunk. The initial app shell does not import it. | `scripts/check-bundle-size.mjs` |
| `lang-te/text` with `searchKey` | The existing 3 KiB JS gzip budget (keyboard.md section 9) | Existing lang-te size test |
| Build, scale fixture (CI guard) | Median of 5 runs at most 300 ms | Vitest, Node, no throttle |
| Query, scale fixture (CI guard) | The 2-letter Latin query `ka`: median of 20 runs at most 20 ms | Vitest, Node, no throttle |
| Build, full pack, reference phone | At most 300 ms | Measured once (section 12, rule 3) |
| Key change to updated results, reference phone | At most 100 ms | Measured once (section 12, rule 3) |

Definitions:

1. **Size.** The index size is the UTF-8 byte count of `JSON.stringify(serializeIndex(index))`. `serializeIndex` gives all the data that the index holds. The row size is the UTF-8 byte count of `JSON.stringify` of the lexeme rows that the read layer gave to `buildIndex`.
2. **Full pack.** The packs that `npm run content:pack` builds from `content/` at test time, in strict mode and in alpha mode. The test uses the larger of the two.
3. **Scale fixture.** The lexemes of the full pack, copied with new IDs until there are 5,000 lexemes. It tests growth. A content pack of that size needs more than one pack file (ADR-0002, content packs, rule 16).
4. **Estimate.** A rough index of the 182 non-akshara lexemes in `content/te/` on 2026-12-13 (all states, also `draft`) was 31 KB, against 87 KB of rows (36 %). Of these lexemes, 93 are `agent-checked` and ship. At that rate, 5,000 lexemes give about 860 KB.
5. **A miss.** If a budget fails, the builder stops and reports to `architect-frontend`. Do not raise a budget in the same PR.
6. **Memory.** The index is the only new long-lived structure. Its heap use is not a CI gate. Bead OtherTongue-6l7.71 reports the heap growth after a build of the scale fixture in its PR.
7. **Reference phone.** The low-end Android phone of Gate G3 (ADR-0002, context).

## 10. Categories

1. **Source.** The tags of `content/tags.json` (ADR-0008 section 1, rule 8). The pack ships the `tags` of each lexeme, but not the tag list with `label_en`. Bead OtherTongue-6l7.74 needs the tag list in the pack (section 13, item 2).
2. **Which categories show.** A tag shows if one or more entries have it. The learned-words filter does not hide a category. It acts on the list inside the category.
3. **Order of categories.** By `label_en`, in code unit order of the lower-case label.
4. **Order of entries.** Question Q2. The recommendation is course order: first the entries that a lesson of the Core track introduces, in the order of the first lesson that has the lexeme ID or one of its form IDs in `new_items`. Then the other entries, by the main display form.
5. **Words with no tag.** Question Q3. Search finds them in every case.
6. **No akshara.** No category lists an akshara, also when an akshara has a tag.

## 11. The entry page

The entry page shows one lexeme. It reads the lexeme, its examples and its synonyms through the read layer in one read transaction.

| Part | Rule |
|---|---|
| Script | `script`, with `lang="te"`. The Telugu font stack of ADR-0003. Do not cut it by code unit. |
| Main romanization | The first item of `romanization_casual` (H3). No `lang="te"`: it is Latin text. |
| Other romanizations | The other items of `romanization_casual`, main form first, as romanization.md section 1 says. Never a `search_spellings` item. |
| ISO 15919 | Not shown by default. One action shows it (romanization.md section 1). |
| Other script spellings | `accepted_spellings`, with `lang="te"`. |
| Meaning | All `gloss_en` items, the main gloss first. |
| Part of speech, register, regions | English labels. `region_notes` as text. An unknown value gets no label (section 2, rule 7). |
| Forms | Each form in stored order: kind label, script (`lang="te"`), main romanization, `gloss_en` if any, register if it differs, audio. |
| Examples | Each ID of `examples` that the read layer returns, in stored order: script (`lang="te"`), main romanization, `translation_en`, `literal_en` if any, audio. An ID that the layer does not return is left out, with no message. |
| Synonyms | A link to the entry page of each ID of `synonyms` that the read layer returns and that is not an akshara. |
| Unverified label | Section 11.1 |
| Audio | Section 11.2 |

### 11.1 The "unverified" label

1. A lexeme in state `agent-checked` shows the visible text "Unverified" near its script. Its accessible description says that a native speaker has not checked it yet. Search results and category lists show the same label for the entry.
2. An example has its own state. An `agent-checked` example shows the label on that example, also on a `native-verified` lexeme.
3. A form has no state of its own (ADR-0008 section 4). The lexeme label covers its forms.
4. The label covers the audio of the item too (ADR-0006 Q2).
5. The label is visible text, not color alone and not only a tooltip (ADR-0006 D10, rule 6).
6. The label shows in alpha packs and in strict packs (ADR-0012 section 2, rule 6). `draft` items never ship.

### 11.2 Audio

1. **Clips.** The lexeme, each form and each example can have a clip. In v1 only `approved` clips ship (ADR-0017 section 5). The pack does not ship `audio` yet. Bead OtherTongue-6l7.73 shows clips when the pack has them (bead OtherTongue-6l7.53 plays them).
2. **Screened clips.** A `screened` clip plays only on an item that shows the "unverified" label (H6). No `screened` clip ships in v1. A later ADR that lets them ship must also give the pack a clip state. Until then the app needs none.
3. **No clip.** An item with no clip shows the text "No audio for this word" (ADR-0006 D12, rule 3). The device voice does not speak a dictionary item until bead OtherTongue-a2gs is accepted. Then its rules apply.
4. **Control.** No autoplay. The name of the play control is visible text with the word in a `lang="te"` span and the romanization, for example "Play అమ్మ (amma)" (ADR-0006 D12, rule 5). The slow toggle of ADR-0006 D12, rule 6 applies.

### 11.3 Routes and states

1. **Paths (proposal).** `/dictionary` for search and categories, `/dictionary/category/<tag id>` for one category and `/dictionary/<lexeme id>` for an entry. The design can change the paths.
2. **The query is not in the URL.** The screen keeps the query in `history.state`, so "Back" gives the results again. A query in the URL goes to the server in a reload and can show in the server logs.
3. **Alias.** An entry path with the ID of an alias stub (ADR-0008 section 2, retired items rule 8) replaces the path with the target lexeme. A form ID opens its lexeme.
4. **Not found.** An ID that the read layer does not return, or an akshara ID, shows "not found" with a way back to search. It does not say why.
5. **No pack.** If no pack is installed yet, the dictionary says that it needs a first download, and shows the sync state.
6. **Index error.** If the build fails, the screen shows an error with "Try again". The entry page does not need the index.

### 11.4 Links into reference tools

The placement of links from the dictionary into the family tree, the numbers guide and the script combiner is not decided. Bead OtherTongue-6l7.34 proposes it in the design options, and the human chooses in bead OtherTongue-6l7.35. This spec gives no rule for it.

## 12. Offline, state and service worker

1. **Offline.** Search, categories, the filter and the entry page need no network. They read only the installed pack and the local event log.
2. **Service worker.** No new cache rule. The dictionary chunk is in the precache (the existing `**/*.js` pattern). Clips come from the pack caches (ADR-0002, content packs, rule 7).
3. **Reference-phone check.** Bead OtherTongue-6l7.147 measures the two reference-phone rows of section 9 with the full pack.

State owners:

| State | Owner | Persisted |
|---|---|---|
| Query text | The search screen, with `history.state` | No |
| Index | One store in `apps/web/src/lib/dictionary/` | No (section 3) |
| Learned set | Derived from the existing schedule fold | No |
| Filter toggle | The store of question Q1 | Yes |
| Entry rows | The read layer | In the pack |

## 13. Changes to other documents and beads

1. **romanization.md section 4.6.** The search key status changes from "proposed" to "accepted" (H2), and the list of open points links here. **keyboard.md section 6.4, rule 5** loses the word "proposed". **progress.md section 6, rule 5** links to section 8 of this spec. This PR makes these three changes.
2. **Pack tag list.** The pack ships the tag list (`id` and `label_en`, in `content/tags.json` order) as an additive pack field. Bead OtherTongue-6l7.74 needs it. The `pm` agent decides if bead 6l7.74 adds it or if a new bead does.
3. **Bead OtherTongue-6l7.147.** The `pm` agent adds the two reference-phone rows of section 9 to its scope.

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
| `k` | Outcome `short` | 6l7.71 |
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
| All of the above with no network | The same results | 6l7.72 to 6l7.75 |
| Index size, full pack and scale fixture | Within section 9 | 6l7.71 |

## 15. Open questions for the human

Each question has a recommendation. Until the human answers, the builder uses the recommendation only where the column "Until answered" says so.

| # | Question | Recommendation | Until answered |
|---|---|---|---|
| Q1 | Where does the "only learned words" toggle persist? Bead OtherTongue-6l7.75 says the settings store of bead OtherTongue-uei.11 (`ot-settings`). ADR-0002 limits `ot-settings` to the listed device and keyboard preferences, so that needs an ADR-0002 amendment. The other place is `kv` of `ot-user-<userId>` ("personal app settings"), with no amendment. | `kv` of `ot-user-<userId>`. Learned words belong to one user, so the toggle does too. It goes away at sign-out with the user database. It does not sync. | Bead 6l7.75 waits for the answer. |
| Q2 | Order of the entries in a category. | Course order (section 10, rule 4). Numbers then come in taught order, not as "eight, eighty, eleven". Alphabetic order by gloss is the alternative. | The design uses course order. |
| Q3 | Words with no tag. Some lexemes have no tag. | Search finds them; no category shows them. Add a validator warning for a lexeme with no tag (a new bead). The alternative is an "Other words" category. | Search only. |
| Q4 | Sources on the entry page. The pack does not ship `sources`, and ADR-0007 section 3 gives a one-line display format "in the dictionary and in credits". | Not in v1. The pack credits cover the corpus licence. `legal-privacy` checks if a source licence (for example CC BY-SA from Wiktionary) needs a line on each entry. If yes, a new bead ships and shows it. | Not shown. |
| Q5 | Example sentences in search. | Not in v1. The index stays small, and a sentence match would push words down. A later bead can add a rank below rank 5. | Not indexed. |

## Links

- [romanization.md](romanization.md) section 4.6: romanized matching and the search key
- [keyboard.md](keyboard.md) section 6: `normalizeTelugu`, `normalizeLatin`, `aksharas`
- [progress.md](progress.md) section 6: learned words
- [lessons.md](lessons.md) section 3: akshara items and their gloss wording
- [ADR-0008](../adr/0008-content-schema.md): lexeme fields, spelling lists, tags, verification
- [ADR-0010](../adr/0010-lesson-and-quiz-format.md) section 4, rule 13: no akshara in the dictionary
- [ADR-0006](../adr/0006-tts-model-credits-and-clip-replacement.md) D10, D12, Q2 and [ADR-0017](../adr/0017-render-audio-on-a-local-machine.md) section 5: audio and labels
- [design/OtherTongue-uei.42](../../design/OtherTongue-uei.42/README.md): app style (option C layout, search in the masthead)
