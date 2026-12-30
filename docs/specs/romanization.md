# Telugu romanization rules

**Status:** draft by the Telugu linguist agent, 2026-12-05. Bead: OtherTongue-i3w.2. Revised 2026-12-06 (bead OtherTongue-aev): design A is decided, see 4.5.
**Verification:** `agent-checked` at most. No rule here is `native-verified`. Open questions are in section 9. They go to the native speaker in batch 3 (bead OtherTongue-i3w.25).

This document defines two things:

1. The canonical romanization of Telugu script: ISO 15919 (`romanization_iso15919`).
2. The casual romanizations that people type (`romanization_casual[]`), and which of them a learner may type and still be correct.

The content model is in [plan.md](../plan.md) section 2. The answer comparison code is in [keyboard.md](keyboard.md) section 6. Users of these rules: the lexeme data (beads i3w.23, i3w.24), the validator (i3w.14), search and quizzes (Q2), and the optional romanized keyboard features (6l7.21, 6l7.22).

## 1. Why two kinds of romanization

The native speaker says that most people type Telugu in English letters. Telugu keyboards are not common (batch 1, answer to E3 and the general comment on keyboards). People type త and ద as "th" or "t", and "dh" or "d" (E3). So the app needs both:

| Field | Purpose | Rule |
|---|---|---|
| `romanization_iso15919` | One exact, reversible spelling. Stored and canonical. Used for the validator, search and the audit trail. It is not the default display form. | Section 2. One value. Made from the script by rule. |
| `romanization_casual[]` | The spellings people really type. Used for search and for typed quiz answers. | Section 4. A list. The first item is the main display form. |

The ISO form is not "what people type". Human decision 2026-12-06: macrons and dots are not common in messaging. The ISO form looks like machine translator output. So:

- **Main display form.** The first item of `romanization_casual[]`. The app shows this form to learners by default, in lessons, the dictionary and quiz feedback.
- **ISO form.** Stored and canonical for data, the validator and search. The app does not show it by default. It may show it on request (for example in a detail view).
- **Other listed forms.** When a learner types a valid listed form that is not the main form, the app accepts it. The app also shows the other listed forms, main form first. Example: the learner types `tammudu` for తమ్ముడు and the main form is `thammudu`. The app marks the answer correct and shows `thammudu` and the other listed forms. The learner then sees how other people write the word.
- **Which spelling is the main one** for each word is a question for the native speaker (R17a to R17d, batch 3).
- **No empty list.** Every lexeme that has a Telugu form must have at least one item in `romanization_casual[]` (section 5, rule 6). Without it the app has no main display form.

## 2. Canonical form: ISO 15919

Source: ISO 15919:2001 "Transliteration of Devanagari and related Indic scripts into Latin characters". The tables below match open summaries on [Wikipedia: ISO 15919](https://en.wikipedia.org/wiki/ISO_15919), [Wikipedia: Telugu script](https://en.wikipedia.org/wiki/Telugu_script) and [Wikipedia: Romanisation of Telugu](https://en.wikipedia.org/wiki/Romanisation_of_Telugu) (all read 2026-12-05). The standard text is paid and was not read. Treat the points marked "unverified" as open.

### 2.1 General rules

1. Input is Telugu text in NFC, as in [keyboard.md](keyboard.md) section 6.1 (steps 1 to 3: NFC, remove ZWNJ/ZWJ and invisible format characters). Spaces stay as spaces.
2. Output is NFC. Write each letter as one code point where one exists (for example `ā` U+0101). Write `r̥` as `r` + U+0325 and `m̐` as `m` + U+0310.
3. Transliterate the script, not the sound. Do not drop a vowel because speakers drop it. Do not add a vowel that the script lacks.
4. A consonant letter has the inherent vowel `a`. A vowel sign replaces it. A virama (్) removes it. The virama itself has no symbol.
5. A conjunct is the letters one after the other. Example: మ్మ is `mma`. క్ష is `kṣa`. జ్ఞ is `jña`.
6. A word that ends in a virama ends in a consonant. Example: బాబాయ్ is `bābāy`.
7. Lower case only. A proper name may use an initial capital in prose, not in the data field.
8. Use `ṁ` for every anusvara (ం), also before a nasal-class consonant. Do not change it to `n` or `m` by position. This is the "simplified nasalization option" of ISO 15919. The standard also has a "strict option" that writes the class nasal (`ṅ ñ ṇ n m`) before a stop. The project does not use the strict option. Reason: the validator (i3w.14) can then check the script against the romanization with a table. A position-dependent rule would need a second pass. See question R7.
9. Separator rule: ISO 15919 uses a colon to resolve ambiguity, for example `ba:i` against `bai`. The UNGEGN notes on ISO 15919 give this rule (fetched 2026-12-05, source list in section 8). Use `a:i` for independent అ then ఇ against ఐ (`ai`), and `k:h` for క్హ against ఖ (`kh`). The middle dot is not the ISO mark. No seed word needs the colon, but the synthetic row S9 does. The Telugu text of the standard was not read, so the Telugu cases are applied by analogy (unverified).

### 2.2 Vowels

| Independent | Sign | ISO | Note |
|---|---|---|---|
| అ | (inherent) | a | |
| ఆ | ా | ā | |
| ఇ | ి | i | |
| ఈ | ీ | ī | |
| ఉ | ు | u | |
| ఊ | ూ | ū | |
| ఋ | ృ | r̥ | Rare. Sanskrit words only. |
| ౠ | ౄ | r̥̄ | Very rare. |
| ఎ | ె | e | Short. |
| ఏ | ే | ē | Long. ISO 15919 has a "uniform vowel option" that marks long e and o, and a "non-uniform option" that does not. Telugu has short and long e and o, so use the uniform option and write `ē` and `ō`. The UN system differs (`ĕ`/`e`, `ŏ`/`o`). |
| ఐ | ై | ai | |
| ఒ | ొ | o | Short. |
| ఓ | ో | ō | Long. Write the macron for the same reason. |
| ఔ | ౌ | au | |

The letters ఌ ౡ (and signs ౢ ౣ) are archaic: `l̥`, `l̥̄`. The native speaker says learners do not need the rare letters (Q-N1). The validator still accepts them.

### 2.3 Consonants

| | Unaspirated | | Aspirated | | Nasal | |
|---|---|---|---|---|---|---|
| Velar | క k | గ g | ఖ kh | ఘ gh | ఙ ṅ | |
| Palatal | చ c | జ j | ఛ ch | ఝ jh | ఞ ñ | |
| Retroflex | ట ṭ | డ ḍ | ఠ ṭh | ఢ ḍh | ణ ṇ | |
| Dental | త t | ద d | థ th | ధ dh | న n | |
| Labial | ప p | బ b | ఫ ph | భ bh | మ m | |

| Letter | ISO | Letter | ISO |
|---|---|---|---|
| య | y | శ | ś |
| ర | r | ష | ṣ |
| ల | l | స | s |
| వ | v | హ | h |
| ళ | ḷ | ఱ | ṟ |

Notes:

1. చ is `c`, not `ch`. ఛ is `ch`. This is the most common error in hand-made romanizations ("chelli" for చెల్లి is the casual form, `celli` is the ISO form).
2. ఱ (ṟ, old "bandi ra") is in old books only. The native speaker says do not teach it (Q-N1). The validator accepts it.
3. Archaic and obsolete letters: ౘ `ĉ`, ౙ `ẑ`, ఴ `ḻ`, ౚ `ḏ` (marks from the Wikipedia Telugu script page, fetched as raw wikitext 2026-12-05; the standard's own table was not read, so these marks are unverified against ISO 15919). The Unicode chart (version 18.0) names them: U+0C58 TSA, U+0C59 DZA, U+0C34 LLLA, U+0C5A RRRA. U+0C58, U+0C59 and U+0C5A are listed under "historic phonetic variants". The chart says the exact sound of U+0C5A (ౚ) is not known. Do not use them in new data.
4. క్ష (`kṣa`) and జ్ఞ (`jña`) are conjuncts. They are not letters.

### 2.4 Signs

| Sign | Name | ISO | Note |
|---|---|---|---|
| ం | anusvara (సున్న) | ṁ | Always `ṁ`, also at word end. Example: పాదం is `pādaṁ`. |
| ః | visarga | ḥ | Sanskrit words only. |
| ఁ | candrabindu (arasunna) | m̐ | Old books. The Unicode chart calls it arasunna. UNGEGN says it marked a historic nasal sound, now obsolete. The native speaker does not know it (Q-N4 in batch 1). Do not require it in answers. |
| ్ | virama | (none) | Removes the inherent vowel. |
| ౖ | AI length mark | (part of ై) | NFC joins ె + ౖ (U+0C46 U+0C56) into ై (U+0C48). Do not write it alone. |
| ౕ | length mark | (part of ే ో) | NFC joins ే + ౕ into ో (U+0C4B). NFC does not join ె + ౕ (U+0C46 U+0C55) into ే (U+0C47): it stays two code points. The validator maps U+0C46 U+0C55 to `ē` and warns that U+0C47 is the right form. |

### 2.5 Checking that a form is canonical

A romanization is canonical if a table-driven transliteration of the NFC script gives the same string. The validator bead (i3w.14) does this check. The test table in section 6 is its first fixture. The linguist built the table with a throw-away script that follows sections 2.1 to 2.4. The script is not part of this PR.

## 3. Registers of romanization

| Kind | Example for తమ్ముడు | Where used |
|---|---|---|
| ISO 15919 | `tammuḍu` | Data field `romanization_iso15919`. |
| Casual, English-like | `thammudu`, `tammudu` | `romanization_casual[]`. Search and quiz answers. The first item is the main display form. |
| Source spelling | what the native speaker wrote in the seed list | Keep it in the data for search (listed in `sources[]` with the note "seed spelling"). A spelling that the native speaker marked wrong (A8, A10, A11) is search-only: it is not in the quiz accept set (section 5, rule 2). Put any doubt in `questions`. The field `questions` comes from the linguist agent rules. Plan section 2 does not list it yet (see bead mny). |

## 4. Casual romanization rules

The rules below describe what people type. They are agent knowledge, built from the seed lists, the native speaker's answers (E3, C7, A8 to A10) and public descriptions. No public survey of Telugu chat spelling was found (section 8). The rules are `agent-checked` at best. The native speaker confirms them in batch 3.

### 4.1 Principle

Casual spelling is not a code. Many spellings stand for one word. The app must accept any spelling that a Telugu speaker could reasonably type for that word. The app must not accept a spelling for a different word.

So the rule for the learner is: the typed answer is correct if it matches the **accept set** of the word. The accept set is every spelling in `romanization_casual[]` that is not search-only, plus the ISO form (with or without marks, see 4.2). The app does not make other spellings from the unit table (design A, decided 2026-12-06, see 4.5).

**Collision rule (the pool rule).** Accept sets of different lexemes can overlap. An author can list a form that fits two words. The compare also removes marks (4.2). Two cases are tested:

- **(a) Fits another word, not the target.** The typed form is in the accept set of another lexeme in the pool, but not in the target's set. The result is a hint, not `wrong` and not correct. Example: a learner types `kalu` for the target కళ్ళు while కాలు is in the pool. `kalu` is in the set of కాలు, not in the set of కళ్ళు. The same holds for `velu` typed for వేళ్ళు while వేలు is in the pool.
- **(b) Fits the target.** The typed form is in the target's own set and in no other set in the pool. It is correct. Example: `velu` for వేలు and `mokalu` for మోకాలు are correct (rows 23 and 19 list them).
- **(c) True collision.** The typed form is in the target's set and also in the set of another lexeme in the pool. It is not correct. The result is a hint. Examples: `padam` for పదం or పాదం when both are in the pool, and `bava` for బావ or బావా when both are in the pool.

`kalu` is a spelling of కాలు (row 70), not of కళ్ళు (row 16). The author does not list it for కళ్ళు (section 5, rule 3).

**Pool.** The pool is the set of lexemes in the current quiz session. The quiz passes the accept sets of the other lexemes to `compareAnswer` as `otherAcceptSets`. A match returns the `ambiguous` result ([keyboard.md](keyboard.md) 6.3 and 6.4, rule 8). Human decision, 2026-12-06 (bead OtherTongue-4nt). A refresher quiz combines past lessons. It is a quiz session too, so its pool is the lexemes in that refresher. Refresher quizzes are not designed yet. The pool holds the lexemes that the session asks for, not the wrong options that it shows. Script answers skip the pool check, because they are not romanized. A sibling word (section 5, rule 3) is any other lexeme in the corpus, because a refresher can combine any lessons. A true-collision pair that an author lists on purpose (section 4.4, rule 2) is the exception.

### 4.2 Normalization before the compare

The compare uses `normalizeLatin` from [keyboard.md](keyboard.md) section 6.4: NFKD, remove combining marks, lower case, remove spaces, hyphens and apostrophes. Three results follow.

1. Case does not matter. A typed `T` and `t` are the same. The capital-letter habit of some systems (`T` for ట) gives no extra information. Do not list capital forms.
2. Spaces do not matter. `chethi vellu` and `chethivellu` are the same.
3. A diacritic does not matter. A learner may type the ISO form with macrons, or without them (`pādaṁ` or `padam`). Note that stripping the marks turns `ā` into `a`, `ē` into `e`, `ṭ` into `t` and `ṁ` into `m`. The stripped ISO form is therefore always one accepted spelling.

### 4.3 Unit table: what may stand for each ISO unit

**Use of this table (design A).** The app does not use this table to accept answers. The table helps the content author and the validator (i3w.14). The author uses it to write the list `romanization_casual[]`. A tool may suggest candidate forms. It may also warn about a listed form that no unit of the table can make from the ISO form. Only the forms that are in the list, and the ISO form, are correct answers.

"Preferred" is the form that the author puts first, as the main display form, unless the native speaker says otherwise (R17a to R17d). "Also accepted" are other forms that people type, and that the author may list. A form in square brackets is rare or uncertain (see the question in the last column).

**Vowels**

| ISO | Preferred | Also accepted | Note |
|---|---|---|---|
| a | a | | |
| ā | aa | a | "aa" and "a" both common. Shortening is allowed, subject to the collision rule (4.1). |
| i | i | | |
| ī | ee | i, ii | |
| u | u | | |
| ū | oo | u, uu | |
| r̥ | ru | ri, [ruu] | R14 |
| e | e | ye (word start) | ఎనిమిది is `enimidi` and `yenimidi` (source). See R4. |
| ē | e | ee, ye (word start) | ఏడు is `edu`. `yedu` is common (pending R2). The source wrote `eedhu` (search-only). |
| ai | ai | ei, ay (word end), ayi (word end) | `iravai`, `iravay`, `iravayi`. See R3. |
| o | o | wo (word start) | ఒకటి `okati`. |
| ō | o | oo | |
| au | au | ou, ow | |

**Consonants**

| ISO | Preferred | Also accepted | Note |
|---|---|---|---|
| k, g | k, g | | |
| kh, gh | kh, gh | k, g | |
| ṅ, ñ | n | ng, ny | Only in Sanskrit-origin words. |
| jñ (జ్ఞ) | gn | gny, jn, gna | జ్ఞాపకం is typed `gnapakam` (pending R15). |
| kṣ (క్ష) | ksh | x, ksha, ks | Pending R15. |
| c | ch | c | `charmam`, `carmam`. |
| ch | chh | ch | |
| j | j | | |
| jh | jh | j | |
| ṭ | t | th | E3: people type ట as "t". Some type "th" too. |
| ṭh | th | t | |
| ḍ | d | dh | |
| ḍh | dh | d | |
| ṇ | n | | |
| t | th | t | E3: త as "th" or "t". Both common. |
| th | th | t | |
| d | d | dh | E3: ద as "d" or "dh". |
| dh | dh | d | |
| n | n | | |
| p, b, m | p, b, m | | |
| ph | ph | p, f | |
| bh | bh | b | |
| y, r, l | y, r, l | | |
| v | v | w | `nuvvu`, `nuwwu`. |
| ś, ṣ | sh | s | `ishtam`, `istam` (C7). |
| s | s | | |
| h | h | | |
| ḷ | l | ll (before a geminate: see 4.4) | `kallu`. |
| ṟ | r | rr | Not taught. |

**Signs and structure**

| ISO | Preferred | Also accepted | Note |
|---|---|---|---|
| ṁ at word end | m | | `padam`, `pādam`. |
| ṁ before a labial (ప ఫ బ భ మ) | m | n | `sampada` (సంపద). |
| ṁ before a dental or retroflex (త థ ద ధ న ట ఠ డ ఢ ణ) | n | m | `rendu`, `gontu`. |
| ṁ before a velar (క ఖ గ ఘ) | ng | n, m | `bangaram` or `bamgaram`. |
| ṁ before other consonants | n | m | |
| ḥ | h | | |
| m̐ | m | n | Not required. |

### 4.4 Structure rules

1. **Double letters.** A written double consonant (క్క, మ్మ, ళ్ళ) may be typed as one letter or two. The author lists the forms that people type, for example `thammudu` and `tammudu` (or a form with one `m`, if people type it). A single-letter form can collide with another word (4.1), for example `kalu`. Do not list three or more of the same letter in a row.
2. **Long and short vowels.** The author may list a shortened long vowel (`aa` as `a`, `oo` as `u` or `o`). Do not list it when the shortened form is in the accept set of another lexeme (4.1), except for a true-collision pair that you list on purpose. The author may list added length (`ee`, `oo`, `aa`) for a vowel that is long in the ISO form. The author does not list a doubled letter for a vowel that is short in the ISO form. Example: `kaalu` is right for కాలు and wrong for కలు. The word-final ā of బావా (`bāvā`) may be listed as `aa`. The short word-final a of బావ (`bāva`) is not listed with `aa`. Example pair: పదం `padam` and పాదం `paadam`. Both can take the spelling `padam`. So `padam` is not correct for either in a pool that has both. `paadam` is correct only for పాదం.
3. **e and o.** ఎ and ఏ both type as `e`. ఒ and ఓ both type as `o`. The long form may be listed with `ee` and `oo`. Do not list `ee` for a short ఎ.
4. **ai and ei.** ఐ and ై type as `ai`, `ei`, or (at word end) `ay` or `ayi`. Example: ఇరవై `iravai`.
5. **aa and a.** See the vowel table. This is the most common difference between two people's spelling.
6. **th, t, dh, d.** Both dental and retroflex sounds are typed with `t` and `d`. The h forms stand for the aspirated sounds థ and ధ. Some people also type h for త and ద (E3). The app does not guess. The author lists both `tammudu` and `thammudu`. The ISO form keeps all four classes apart (`ṭ`, `t`, `ḍ`, `d`).
7. **Word breaks.** Spaces and hyphens are ignored in the compare. A compound that the script writes as one word may be typed as one or two words.
8. **Apostrophe.** Ignored in the compare (for example `ammay'i`). A dot is not ignored: `normalizeLatin` (keyboard.md 6.4 rule 3) does not remove it. A change to ignore dots is a proposal for keyboard.md, not part of this PR.
9. **Final -u.** The script keeps the final -ు. The casual list does not include forms without it, because the sound is there in careful speech. See R8.
10. **Regional spelling.** Do not make a separate list for Telangana, coastal Andhra or Rayalaseema. Where the word is different, make a different lexeme or a `forms[]` item with `region_notes`. The native speaker speaks the Krishna district dialect (E2). Other regions need another speaker.

### 4.5 How the rules apply: design A (decided 2026-12-06)

The content author writes `romanization_casual[]`. The app accepts only the listed forms (and the ISO form). This is design A, and it is what [keyboard.md](keyboard.md) section 6.4 says (rule 4 and rule 5: "Only listed romanizations count"). The author must list every form that the app accepts. A word with three doubled consonants and two vowels can need 20 or more forms. Use section 5 for the list. A tool can suggest forms from the unit table (4.3).

**Decision.** Human, 2026-12-06: "Follow design A, but show other forms if the user gives an alternative rather than the main." The earlier design B (the app builds an accept pattern from the unit table) is dropped. It is not in the code plan, and no test needs it.

**Display.** The first item of the list is the main display form (section 1). When the learner types a listed form that is not the main form, the answer is correct and the app shows the other listed forms.

### 4.6 Matching in typed answers and in search

Telugu script is always a way to answer and to search. Romanized input is an extra. It does not replace the on-screen Telugu keyboard ([keyboard.md](keyboard.md)), which stays in scope (human decision, 2026-12-06).

The two uses match in different ways. A quiz marks the learner, so a loose match would accept a different word. Search only shows a list, and the learner picks from it. So an unwanted result does little harm.

| | Typed answer | Dictionary search |
|---|---|---|
| Spellings compared | `romanization_casual[]` and the ISO form | The same, and the Latin items of `search_spellings[]` |
| Normalization | `normalizeLatin` (4.2) | `normalizeLatin`, then also the search key (below) |
| A spelling that no list holds | Not correct | Found, if its search key matches |
| Rules | 4.1, 4.5 and [keyboard.md](keyboard.md) 6.4 | This section |

Each quiz type sets the `allowRomanized` flag. When it is false, a romanized answer gives `wrong-script` (keyboard.md 6.4, rule 2). Recall quizzes in the Core track allow romanized answers. Typing quizzes in the digital-writing track require script (keyboard.md section 13, Q2).

**Search key.** Status: accepted. The human accepted the key as written on 2026-12-10 (bead OtherTongue-6l7.27): "I accept the search rule proposals". [dictionary.md](dictionary.md) section 1, H2 records the answer.

The search key applies to a query in Latin letters. Apply these steps in this order, to the query and to each stored Latin spelling:

1. Apply `normalizeLatin`.
2. Change each `w` to `v`.
3. Remove each run of `h` after `b`, `c`, `d`, `g`, `j`, `k`, `p`, `s` or `t`. So `th` matches `t`, `dh` matches `d`, and `sh` matches `s`.
4. Change each run of the same letter to one letter. So a double consonant matches a single one, and `aa`, `ee` and `oo` match `a`, `e` and `o`.

The table shows the source of each rule. E3, A9 and A11 are native speaker answers in the [seed batch review](../../content/review/2026-12-05-seed-batch.md). They are about how people type, not about search. All the rules are `agent-checked` at best (section 4).

| Rule | Source |
|---|---|
| `th` and `t`, `dh` and `d`, for త and ద (step 3) | E3, which asked about త and ద only |
| The same pairs for other letters (step 3) | Agent proposal |
| A double consonant and a single one (step 4) | Agent proposal. A9 says that both `Annayya` and `Annaya` are common, for that one word. A11 corrects `Gorllu` to `Gorlu`, so some double letters are wrong spellings. |
| `w` and `v` (step 2) | Agent proposal |
| The other `h` pairs, for example `bh` and `b` (step 3) | Agent proposal |
| A repeated vowel letter and a single one, for example `aa` and `a` (step 4) | Agent proposal |

The search key does not change one vowel into another. `ee` does not match `i`, and `oo` does not match `u`. The key also does not match `f` with `ph`, or `z` with `j`. It does not add or remove a `y` at the start of a word. A search for such a spelling works when a spelling list holds it.

**Result order.**

1. First, the words with a spelling that matches the query after `normalizeLatin`.
2. Then, the words that match only by the search key.

An empty query or an empty key matches nothing.

The [dictionary spec](dictionary.md) decides these points (sections 5 to 7):

- Whether a query must match a whole word or only a prefix.
- The order of the words inside each group.
- How results for English and Telugu-script queries combine with these results.
- Whether a query needs a minimum length.

A quiz must never use the search key. Example: `kalu` and `kallu` have the same search key, but they are different words.

| Query | Word | Typed answer | Search |
|---|---|---|---|
| `tammudu` (listed) | తమ్ముడు | Correct | First group |
| `thamudu` (not listed) | తమ్ముడు | Not correct | Second group |
| `kalu` | కాలు (listed) | Not correct (`ambiguous` hint) if another word in the pool also lists `kalu`. Otherwise correct | First group |
| `kalu` | కళ్ళు (lists `kallu`) | `ambiguous` hint if కాలు is in the pool. If not, not correct | Second group |
| `carman` (search-only) | చర్మం | Not correct | First group |
| `wanda` (not listed) | వంద | Not correct | Second group |
| `mudu` (listed) | మూడు | Correct | First group |
| `midu` | మూడు | Not correct | Not found |

## 5. Contents of `romanization_casual[]` for a lexeme

1. Put the main display form first. It is a casual spelling, not the ISO form. Start from the Preferred column of 4.3. The native speaker chooses the main form (R17a to R17d).
2. Add the spelling that the native speaker wrote in the seed list. Record it in `sources[]` as "seed spelling". Keep it in the data for search. If the native speaker marked it wrong (carman, eedhu, gorllu), it is search-only and is not in the quiz accept set. Put a wrong-looking form in `questions`.
3. Do not list a spelling that is in a sibling word's accept set. Example: do not list `kalu` for కళ్ళు, because of కాలు. Put the most likely forms first. Examples: the 't' and 'th' forms of త, the short-vowel forms of ā, ī and ū, and the forms without doubled letters. The app shows the other listed forms when a learner types one of them.
4. Do not add an old-fashioned form here. A form such as `bangaramu` (బంగారము) belongs in `forms[]` with `register: old-fashioned`, with its own script. A learner who types the old-fashioned romanization for the modern word is not correct (it is another form).
5. Do not "repair" a living colloquial form into a textbook form. Example: ఒక్కటి and ఒకటి are two forms of the word for "one" (C1: personal preference or pronunciation). Keep both. Each has its own romanization.
6. Every lexeme that has a Telugu form must have at least one item in `romanization_casual[]`. The first item is the main display form, so an empty list leaves the display form undefined. The validator (bead i3w.14) rejects an empty list. A synthetic row with no casual form (S9) is a test of the rules, not a lexeme. This field depends on ADR-0008 (PR #39) being merged. Until then the model in plan.md section 2 is the reference.

### 5.1 Loan words with an English spelling (proposed)

**Status: proposed** (bead OtherTongue-cdta.32, 2026-12-26). The human has not accepted this rule. No native speaker has confirmed one of its spellings. Examples: `christmas` for క్రిస్మస్ and `ramzan` for రంజాన్.

Here, a loan word is a Telugu word that comes from another language. People often type it with an English spelling. The unit table (4.3) cannot make that spelling from the ISO form.

This rule applies to a new record and to a record that a bead changes. It does not ask for a change to other records. For such a loan word:

1. List the English spelling in `romanization_casual[]`. It is correct in a quiz. Put it first, as the main display form, unless the native speaker says another form is the main one. This is an exception to rule 1 of section 5.
2. Also list 1 or more forms that the unit table makes from the script, for example `krismas`. These forms follow rule 3 of section 5.
3. List an English spelling only if the English word and the Telugu word are the same word. Their sounds must also be the same, as far as Telugu letters can show them. A spelling of another word goes into `search_spellings`, not into the accept set. Examples: `diwali` (దీపావళి), `dussehra` (దసరా) and `ramadan` (రంజాన్). A written short form, for example `xmas`, also goes into `search_spellings`.
4. An English spelling does not follow the unit table. Thus a letter that the table does not have (`z` for జ) and a doubled vowel letter for a short vowel (`good` in `good friday`, for గుడ్) are correct in it. A warning of the tools about such a form is expected (4.3). Rule 2 of section 4.4 applies to the other forms.
5. If the rule does not decide a spelling, do not list it in `romanization_casual[]`. Put it in `search_spellings` and add an item to `questions`.

## 6. Test table

The columns are:

- **Telugu**: the NFC script, as the native speaker confirmed it in batch 1 (answers A1 to A12) or as found in the seed.
- **ISO 15919**: the canonical form from the rules in section 2.
- **Casual**: the list for `romanization_casual[]`. The first item is the preferred form. `(s)` marks the spelling that the native speaker wrote in the seed list.
- **Q**: a question number from section 9, if the row has a doubt.

All rows are `agent-checked` for the ISO column. The casual column is a proposal until batch 3. The tests in section 7 use this table.

The Casual lists are partial samples. They are not the full accept sets that a real lexeme needs (section 5). The tests use only the listed items. Rows 4 and 5, 25 and 26, 48 and 69, and 58 and 65 are forms of one lexeme each. A shared spelling in such a pair is not a collision. Rows 8 and 9 are separate rows in the seed. They share `bava` on purpose. This is an intended collision and is used as a test (section 7, test 6).

| # | Telugu | ISO 15919 | Casual | Gloss | Q |
|---|---|---|---|---|---|
| 1 | కొడుకు | koḍuku | koduku (s) | son | |
| 2 | కోడలు | kōḍalu | kodalu, koodalu | daughter-in-law | |
| 3 | మనవడు | manavaḍu | manavadu (s) | grandson | |
| 4 | చెయ్యి | ceyyi | cheyyi (s), cheyi | hand (spoken form; one lexeme with row 5) | R13 |
| 5 | చేయి | cēyi | cheyi, cheeyi | hand (written, neutral form; one lexeme with row 4) | R13 |
| 6 | ముప్పై | muppai | muppai, muppayi | 30 | R3 |
| 7 | బుగ్గ | bugga | bugga (s) | cheek | |
| 8 | బావ | bāva | bava, baava | brother-in-law (provisional gloss, see note) | |
| 9 | బావా | bāvā | bavaa, baavaa, bava | brother-in-law (vocative) | |
| 10 | చర్మం | carmaṁ | charmam, carmam; carman (s, search-only) | skin | |
| 11 | అన్నయ్య | annayya | annayya, annaya (s), anayya | older brother | |
| 12 | ఏడు | ēḍu | edu, eedu, yedu; eedhu (s, search-only) | seven | R2 |
| 13 | గోరు | gōru | goru, gooru | nail (one) | |
| 14 | గోర్లు | gōrlu | gorlu, goorlu; gorllu (s, search-only) | nails (colloquial plural) | |
| 15 | కన్ను | kannu | kannu, kanu | eye | |
| 16 | కళ్ళు | kaḷḷu | kallu (s) | eyes | |
| 17 | పన్ను | pannu | pannu, panu | tooth | |
| 18 | పళ్ళు | paḷḷu | pallu (s) | teeth | |
| 19 | మోకాలు | mōkālu | mokalu, mokaalu | knee | |
| 20 | మోకాళ్ళు | mōkāḷḷu | mokallu (s), mokaallu | knees | |
| 21 | పెదవి | pedavi | pedavi | lip | |
| 22 | పెదాలు | pedālu | pedalu, pedaalu (s) | lips | |
| 23 | వేలు | vēlu | velu, veelu | finger | |
| 24 | వేళ్ళు | vēḷḷu | vellu (s), veellu | fingers | |
| 25 | ఒకటి | okaṭi | okati, okathi | one | R1 |
| 26 | ఒక్కటి | okkaṭi | okkati (s), okati, okkathi | one (emphatic or casual) | R1 |
| 27 | రెండు | reṁḍu | rendu (s), remdu | two | R7 |
| 28 | మూడు | mūḍu | moodu (s), mudu | three | |
| 29 | నాలుగు | nālugu | nalugu (s), naalugu | four | |
| 30 | ఐదు | aidu | aidu (s), eidu | five | R3 |
| 31 | ఆరు | āru | aaru (s), aru | six | |
| 32 | ఎనిమిది | enimidi | enimidi, yenimidi (s), enimidhi | eight | R4 |
| 33 | తొమ్మిది | tommidi | thommidi (s), tommidi, thommidhi | nine | |
| 34 | పది | padi | padi, padhi (s) | ten | |
| 35 | పదకొండు | padakoṁḍu | padakondu (s), padhakondu | eleven | R7 |
| 36 | పన్నెండు | panneṁḍu | pannendu (s) | twelve | R7 |
| 37 | ఇరవై | iravai | iravai (s), iravayi, iravay | 20 | R3 |
| 38 | నలభై | nalabhai | nalabai (s), nalabhai | 40 | R3 |
| 39 | యాభై | yābhai | yaabai (s), yabhai | 50 | R3 |
| 40 | డెబ్బై | ḍebbai | debbai, debai (s) | 70 | R3 |
| 41 | ఎనభై | enabhai | enabai, yanabai (s) | 80 | R3, R4 |
| 42 | తొంబై | toṁbai | thombai (s), tombai | 90 | R3 |
| 43 | వంద | vaṁda | vanda (s) | 100 | |
| 44 | నూరు | nūru | nooru (s), nuru | 100 (other word) | |
| 45 | జుట్టు | juṭṭu | juttu (s) | hair | |
| 46 | గొంతు | goṁtu | gontu, gonthu (s) | throat | |
| 47 | భుజం | bhujaṁ | bhujam, bujam (s) | shoulder | R5 |
| 48 | పాదం | pādaṁ | paadam, padam, paadham (s) | foot | |
| 49 | పొట్ట | poṭṭa | potta (s) | stomach | |
| 50 | అమ్మాయి | ammāyi | ammayi (s), ammaayi | girl | |
| 51 | బంగారం | baṁgāraṁ | bangaram (s), bangaaram | gold | R7 |
| 52 | వెండి | veṁḍi | vendi (s) | silver | |
| 53 | తమ్ముడు | tammuḍu | thammudu (s), tammudu | younger brother | |
| 54 | తాతయ్య | tātayya | thathayya (s), tatayya, taatayya | grandfather | |
| 55 | మామయ్య | māmayya | mamayya (s), maamayya | mother's brother, father-in-law (provisional gloss) | |
| 56 | అత్తయ్య | attayya | attayya, athayya (s) | father's sister, mother-in-law (provisional gloss) | |
| 57 | పెద్దనాన్న | peddanānna | peddananna, pedhanana (s) | father's older brother | |
| 58 | బాబాయ్ | bābāy | babai (s), babay, baabai | father's younger brother (colloquial short form of row 65) | R3 |
| 59 | మరదలు | maradalu | maradalu, maradhalu (s) | wife's younger sister (provisional gloss) | |
| 60 | ఇష్టం | iṣṭaṁ | ishtam, istam (s) | liking | R6 |
| 61 | నువ్వు | nuvvu | nuvvu (s), nuvu | you (informal) | |
| 62 | భార్య | bhārya | bhaarya, bharya (s) | wife | |
| 63 | మొగుడు | moguḍu | mogudu | husband (informal) | R10 |
| 64 | ఆడపడుచు | āḍapaḍucu | aadapaduchu, adapaduchu | husband's sister | |
| 65 | బాబాయి | bābāyi | babayi, babai | father's younger brother (standard spelling) | R3 |
| 66 | గోళ్ళు | gōḷḷu | gollu, goollu | nails (neutral plural) | R16 |
| 67 | సంపద | saṁpada | sampada, sanpada | wealth (labial anusvara) | |
| 68 | పదం | padaṁ | padam | word | |
| 69 | పాదం | pādaṁ | paadam, padam (see 4.1) | foot (same row as 48) | |
| 70 | కాలు | kālu | kalu, kaalu | leg, foot (everyday word; పాదం is the formal or literary foot; register to confirm) | |
| 71 | పాలు | pālu | palu, paalu | milk (second sense "share, part": add it when the lexeme is built) | |
| S1 | దుఃఖం | duḥkhaṁ | dukham, duhkham | sorrow (visarga; synthetic) | |
| S2 | ఆఁ | ām̐ | aam | candrabindu (synthetic) | |
| S3 | ఋతువు | r̥tuvu | rutuvu, rituvu | season (vocalic r; synthetic) | R14 |
| S4 | ఔషధం | auṣadhaṁ | aushadham, oushadham | medicine (au, ṣ, dh; synthetic) | |
| S5 | వాఙ్మయం | vāṅmayaṁ | vaangmayam, vanmayam | literature (ṅ; synthetic) | |
| S6 | పఞ్చ | pañca | pancha, panca | five (ñ; synthetic) | |
| S7 | లక్ష | lakṣa | laksha, laksa | 100,000 (conjunct kṣ; synthetic) | R15 |
| S8 | జ్ఞాపకం | jñāpakaṁ | gnapakam, jnapakam | memory (conjunct jñ; synthetic) | R15 |
| S9 | అి (independent అ + ి) | a:i (by analogy, unverified for Telugu) | none | vowel sign after an independent vowel; colon separator, 2.1 rule 9 | |
| S10 | ఘనం | ghanaṁ | ghanam, ganam | solid (gh; synthetic) | |
| S11 | క్‌ష (ZWNJ after virama) | kṣa | ksha | ZWNJ is removed first (keyboard.md 6.1) | |

Rows 70 and 71 (కాలు and పాలు) are the pool partners of rows 16 and 18 for the collision tests (section 7, test 6). Rows 16 and 18 do not list `kalu` or `palu`.

Rows S1 to S11 are synthetic. They test the rules. They are not for teaching. No native speaker is needed for them, but the casual forms are still proposals.

Note on rows 4 and 5: చేయి and చెయ్యి are one word, "hand". చేయి is the written and neutral form. చెయ్యి is the spoken form (shortened vowel, doubled య). The data has one lexeme with two `forms[]` items and a register on each. The agent guesses the registers. R13 asks the speaker.

Note on rows 8, 55, 56 and 59: the kin glosses are provisional and too narrow. బావ is also an older male cross-cousin and a sister's husband. మామయ్య is also the husband of father's sister. అత్తయ్య is also the wife of mother's brother. మరదలు is also a younger female cross-cousin and wife's younger sister. The kin paths are in `docs/specs/kinship.md` (PR #30).

Note on rows 14 and 66: గోర్లు is the colloquial plural of గోరు. గోళ్ళు is the neutral plural. Keep both (R16).

Rows 13 to 14 and 19 to 24 hold the singular and plural pairs that the native speaker confirmed (B1 to B6). Row 47 uses భుజం, not the seed spelling బుజం (R5).

The seed list also has these items. They need no new row: అమ్మ `amma`, నాన్న `nānna`, అక్క `akka`, చెల్లి `celli`, అమ్మమ్మ `ammamma`, నానమ్మ `nānamma`, పెద్దమ్మ `peddamma`, పిన్ని `pinni`, వదిన `vadina`, మరిది `maridi`, అల్లుడు `alluḍu`, కూతురు `kūturu`, భర్త `bharta`.

## 7. Tests for the code (for the builder of `lang-te`)

The code is not part of this bead. These tests belong with it (beads i3w.14, 6l7.1, 6l7.22).

1. **Canonical:** for each row of section 6, `toIso15919(telugu)` equals the ISO column.
2. **Idempotent and total:** `toIso15919` of NFC text with ZWNJ or ZWJ gives the same string as without them. It returns an error, not a guess, for a Latin letter or a digit inside a word.
3. **Accepted:** for each row alone (no pool) and each item in the Casual column that is not search-only, `matchRomanized(item, row)` is true. The ISO form with marks, and the ISO form without marks, are also true.
4. **Listed forms only (design A):** a spelling that is not in the Casual column of the row, and is not the ISO form, does not match. Example: if row 53 lists `thammudu` and `tammudu` only, then `thamudu` does not match. `bavaa` matches row 9 (బావా) only, not row 8 (బావ).
5. **Main form and alternatives:** the main display form is the first item of the Casual column. When the typed form is a listed item but not the first, the result is correct and carries the other listed forms (main form first). When the typed form is the first item, the result is correct and carries no extra forms. The test builds `romanizations` in stored order, with the main form first. It passes the ISO form as `iso`. It never passes a search-only form (keyboard.md 6.4, rule 4). One more case: `goṁtu` typed for row 46 is a non-main match, and `otherForms` shows the listed forms.
6. **Rejected:**
   - `kaalu` does not match కలు (short a).
   - `thammudu` does not match తమ్ముళ్ళు.
   - An empty string does not match.
   - Hint case (a), both lexemes in the pool. Typing `kalu` for కళ్ళు (row 16) gives `ambiguous`, with sibling కాలు (row 70). The other pairs follow the same rule. `velu` for వేళ్ళు (row 24) gives `ambiguous` with వేలు (row 23). `palu` for పళ్ళు (row 18) gives `ambiguous` with పాలు (row 71). `mokalu` for మోకాళ్ళు (row 20) gives `ambiguous` with మోకాలు (row 19).
   - Correct case (b): `velu` for వేలు, `mokalu` for మోకాలు, `kalu` for కాలు and `palu` for పాలు are correct. Each is listed only for its own word.
   - True collisions (c): `padam` typed for పదం or పాదం gives `ambiguous` when both are in the pool. `paadam` is correct for పాదం only. `bava` typed for బావ or బావా gives `ambiguous` when both are in the pool. `bavaa` is correct for బావా only.
   - A search-only spelling (`carman`, `eedhu`, `gorllu`) finds the word in search and is not correct in a quiz.
7. **Normalization:** `Thammudu`, ` thammudu `, `tham-mudu` and `tham'mudu` match row 53.
8. **Source spelling kept:** every `(s)` item is in the data, even when the native speaker corrected the script.
9. **Anusvara by position:** `sampada` and `sanpada` match row 67 because both are listed. `rendu` and `remdu` match row 27 because both are listed.
10. **Typo detector:** the pair మెుగుడు (U+0C46 U+0C41) is not NFC-equal to మొగుడు (U+0C4A). The validator warns on the first and suggests the second. See R10.

11. **Search key (4.6):** each row of the example table in 4.6 gives the stated search result. A second pass changes nothing: `searchKey(searchKey(s))` equals `searchKey(s)`. `compareAnswer` does not use the search key.

## 8. Sources

Access date for every URL: 2026-12-05.

| Source | Used for | Notes |
|---|---|---|
| [Wikipedia: ISO 15919](https://en.wikipedia.org/wiki/ISO_15919) | Vowel, consonant, anusvara, visarga, candrabindu marks. | The page has no Telugu prose. The page says `ē` is optional. The mapping for signs was inferred from the table. |
| [Wikipedia: Telugu script](https://en.wikipedia.org/wiki/Telugu_script) | Vowel signs, archaic letters, sign table. | Fetched 2026-12-05 as raw wikitext (full text). Gives the ISO marks for ౘ ౙ ఴ ౚ and ఱ, and the "dantya ca" names. |
| [Wikipedia: Romanisation of Telugu](https://en.wikipedia.org/wiki/Romanisation_of_Telugu) | ISO 15919 and other schemes (UN, ITRANS, Rice). | No section on chat spelling. |
| [Google Input Tools: transliteration](https://www.google.com/inputtools/services/features/transliteration.html) | Fuzzy phonetic input: people type a best guess, the tool shows candidates. | Official page. The Telugu examples ("nenu", "miru") come from two third-party typing sites, not from Google. |
| `content/review/2026-12-05-seed-batch.md` | Native speaker answers A8 to A12, C1, C7, E2, E3, and the keyboard comment. | Primary source for casual forms. |
| `content/seed/raw/*.md` | Source spellings for the test table. | |

**Fetched 2026-12-05 (this PR, second source check):**

- [Wikipedia ISO 15919, raw wikitext](https://en.wikipedia.org/w/index.php?title=ISO_15919&action=raw) and [Telugu script, raw wikitext](https://en.wikipedia.org/w/index.php?title=Telugu_script&action=raw) and [Romanisation of Telugu, raw wikitext](https://en.wikipedia.org/w/index.php?title=Romanisation_of_Telugu&action=raw): step 3 of the fetch fallback, curl with a project user-agent. They confirm `ṁ`, `m̐`, `ṟ`, `ḷ`, and the simplified and strict nasalization options.
- [Unicode chart U+0C00 to U+0C7F](https://www.unicode.org/charts/PDF/U0C00.pdf) (Unicode 18.0): code points and names. U+0C48 is U+0C46 U+0C56. The chart names arasunna and sunna.
- [UNGEGN: Telugu](https://arhiiv.eki.ee/wgrs/rom1_te.htm): the UN system table. It marks the candrabindu "now obsolete" and uses `ĕ`, `ŏ`, `chha`.
- [UNGEGN: Hindi, Marathi and Nepali, ISO 15919 notes (PDF)](https://transliteration.eki.ee/pdf/Hindi-Marathi-Nepali.pdf): the colon separator, the vowel options and the nasalization options. This is a Devanagari document. The rules are general to ISO 15919.

**Still not verified:**

- The full text of ISO 15919:2001 was not read (paid standard). The Telugu-specific marks for ౘ ౙ ఴ ౚ come from Wikipedia only. The colon rule is confirmed for Devanagari only.
- No public study of Telugu chat romanization was found. The accept sets in 4.3 are the agent's proposal, based on the seed lists and the native speaker's answer to E3. A corpus check is open work (for example a sample of public Telugu social media posts, with consent and privacy review). This is not a task for this bead.
- The Google Input Tools help page for Telugu did not give a vowel table. The `ee`, `oo`, `aa` forms are not confirmed by an official source.

## 9. Questions for the native speaker (batch 3, bead OtherTongue-i3w.25)

The native speaker answers these in batch 3. Nothing here is `native-verified`. The sheet needs about 19 minutes for these 19 items. R17a to R17d take about 5 minutes of that. Rows are ranked by doubt: R17a to R17c first, then the doubtful rows, then the rows with little doubt. R17d last. R11 was retired; its examples are in R17c. The "Current value" column is what this document says now.

| # | Question | Current value | Proposal | Your answer |
|---|---|---|---|---|
| R17a | **What you would type.** Two lines. Line 1, త/థ: "th" or "t"? (తమ్ముడు: "thammudu" or "tammudu") Line 2, ద/ధ: "d" or "dh"? (ఔషధం: "aushadham" or "aushadam") Give one answer for each line. | th for త and థ, d for ద (Preferred column of 4.3) | Use your answers for every word with these letters. | |
| R17b | **What you would type.** Do you double the consonant: "kallu" or "kalu"; "annayya" or "anayya"? One answer for all double letters. | double first | Use your answer for every word. | |
| R17c | **What you would type.** Long vowels: "aa", "ee", "oo" or one letter ("baavaa" or "bava"; "moodu" or "mudu"; "paadam" or "padam")? One answer for all long vowels. | aa, ee, oo first (Preferred column of 4.3); the lists in section 6 are mixed | Use your answer for every word. | |
| R10 | The seed has మెుగుడు (ె + ు). We think it is మొగుడు (ొ). Correct? Is the word "moguḍu" or "mogudu" in speech? Does మొగుడు mean only "husband", or also "male"? | మొగుడు | మొగుడు | |
| R4 | Do people type "ye" for a word-initial ఎ (ఎనిమిది: "yenimidi")? Is the source "Yanabai" for ఎనభై a real spelling? | ye, e | Keep "ye" as an accepted form. Treat "yanabai" as a source spelling only. | |
| R5 | బుజం (seed) or భుజం (shoulder)? Which do people write? Is the "bh" sound used? | భుజం | భుజం, with బుజం as a casual form. Also: which spelling do you type first, "bhujam" or "bujam"? (main form) | |
| R3 | Word-final ై (ఇరవై, నలభై): do people type "ai", "ayi" or "ay"? Example: "iravai", "iravayi". Separate question: for బాబాయ్ and బాబాయి, which spelling is standard in script, and how do people type it ("babai", "babayi")? | ai, ayi, ay; babai, babay, babayi | Keep all; బాబాయి standard, బాబాయ్ colloquial | |
| R13 | చేయి and చెయ్యి: we think they are one word "hand": చేయి written and neutral, చెయ్యి spoken. Correct? How do people type each ("cheyyi", "cheyi", "cheeyi")? | one lexeme, two forms | One lexeme. Also: which spelling do you type first for each form (main form of rows 4 and 5)? | |
| R2 | Is the ఏ in ఏడు typed "edu", "eedu" or "yedu"? Does anyone type "ye" for ఏ? | edu, eedu, yedu | Keep all three. Also: which one do you type first? (main form of ఏడు) | |
| R16 | Nails: గోర్లు or గోళ్ళు? Which do people say? Is one of them rough or old? | గోర్లు colloquial, గోళ్ళు neutral | Keep both | |
| R1 | How do people type ట in ఒకటి: "okati" or "okathi"? Is "th" used for ట as well as త? (R17a covers త and ద. R1 covers ట in ఒకటి.) | Both in the list | Keep both | |
| R6 | ఇష్టం: do people type "ishtam" or "istam"? (C7 asked this and the answer did not say.) | both | Keep both, "ishtam" first | |
| R7 | Before a consonant, do people type the anusvara (ం) as "n" or "m"? Example: రెండు "rendu" or "remdu"; బంగారం "bangaram" or "bamgaram". | n first, m also | Keep both | |
| R8 | Do people drop the final "u" when they type (తమ్ముడు as "thammud", నువ్వు as "nuvv")? | not accepted | Do not accept | |
| R9 | Is "w" used for వ ("nuwwu", "wanda")? | accepted | Keep, rare | |
| R12 | Is "kanureppa" one word or two ("kanu reppa")? | one word | one word | |
| R15 | How do people type జ్ఞ (జ్ఞాపకం: "gnapakam", "jnapakam") and క్ష (లక్ష: "laksha", "laksa")? | gn, gny, jn; ksh, ks | Keep these | |
| R14 | Do you type words from Sanskrit with ఋ (like ఋతువు "rutuvu" or "ritu")? Is it needed? | ru, ri | Low priority | |
| R17d | **What you would type.** Three words where the seed spelling is one of the two spellings and may be poor (seed spelling / alternative): తాతయ్య ("thathayya" / "tatayya"), అత్తయ్య ("athayya" / "attayya"), పెద్దనాన్న ("pedhanana" / "peddananna"). Which one do you type first? | thathayya, attayya, peddananna | Your choice. | |

Notes for the sheet writer: R1 to R4 and R7 take about 5 minutes together if the speaker reads each example aloud. Add these 19 rows to the batch 3 sheet (`content/review/<date>-batch.md`). Add the C7 question once, as R6.

**How R17a to R17d work (human decision 2026-12-06: show the main form, keep speaker time low).** Do not ask the speaker for each row of section 6. The speaker answers R17a to R17c once, as "what you would type". We apply the answers to all words and use them to choose the main form (first item of each list). R17d and the "also" words in R2, R5 and R13 need one answer each. Every other row has this default: the first item of the list is the main form, and there is no question. Rows 53, 59 and 62 follow R17a and R17c, so they have no separate question. The speaker may flag any word that looks wrong in the sheet. Put R17a to R17c at the top of the sheet, because their answers change many words.
