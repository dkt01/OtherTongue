# Telugu romanization rules

**Status:** draft by the Telugu linguist agent, 2026-12-05. Bead: OtherTongue-i3w.2.
**Verification:** `agent-checked` at most. No rule here is `native-verified`. Open questions are in section 9. They go to the native speaker in batch 3 (bead OtherTongue-i3w.25).

This document defines two things:

1. The canonical romanization of Telugu script: ISO 15919 (`romanization_iso15919`).
2. The casual romanizations that people type (`romanization_casual[]`), and which of them a learner may type and still be correct.

The content model is in [plan.md](plan.md) section 2. The answer comparison code is in [keyboard.md](keyboard.md) section 6. Users of these rules: the lexeme data (beads i3w.23, i3w.24), the validator (i3w.14), search and quizzes (Q2), and the optional romanized keyboard features (6l7.21, 6l7.22).

## 1. Why two kinds of romanization

The native speaker says that most people type Telugu in English letters. Telugu keyboards are not common (batch 1, answer to E3 and the general comment on keyboards). People type త and ద as "th" or "t", and "dh" or "d" (E3). So the app needs both:

| Field | Purpose | Rule |
|---|---|---|
| `romanization_iso15919` | One exact, reversible spelling. Used for display, the validator and the audit trail. | Section 2. One value. Made from the script by rule. |
| `romanization_casual[]` | The spellings people really type. Used for search and for typed quiz answers. | Section 4. A list. The first item is the preferred form. |

The ISO form is not "what people type". Do not show the ISO form alone to a beginner. Show the preferred casual form first and the ISO form on request.

## 2. Canonical form: ISO 15919

Source: ISO 15919:2001 "Transliteration of Devanagari and related Indic scripts into Latin characters". The standard text is paid. The tables below match the open summaries at [Wikipedia: ISO 15919](https://en.wikipedia.org/wiki/ISO_15919), [Wikipedia: Telugu script](https://en.wikipedia.org/wiki/Telugu_script) and [Wikipedia: Romanisation of Telugu](https://en.wikipedia.org/wiki/Romanisation_of_Telugu) (all read 2026-12-05). The standard itself was not read. Treat the points marked "unverified" as open.

### 2.1 General rules

1. Input is Telugu text in NFC, as in [keyboard.md](keyboard.md) section 6.1 (steps 1 to 3: NFC, remove ZWNJ/ZWJ and invisible format characters). Spaces stay as spaces.
2. Output is NFC. Write each letter as one code point where one exists (for example `ā` U+0101). Write `r̥` as `r` + U+0325 and `m̐` as `m` + U+0310.
3. Transliterate the script, not the sound. Do not drop a vowel because speakers drop it. Do not add a vowel that the script lacks.
4. A consonant letter has the inherent vowel `a`. A vowel sign replaces it. A virama (్) removes it. The virama itself has no symbol.
5. A conjunct is the letters one after the other. Example: మ్మ is `mma`. క్ష is `kṣa`. జ్ఞ is `jña`.
6. A word that ends in a virama ends in a consonant. Example: బాబాయ్ is `bābāy`.
7. Lower case only. A proper name may use an initial capital in prose, not in the data field.
8. Use `ṁ` for every anusvara (ం), also before a nasal-class consonant. Do not change it to `n` or `m` by position. Reason: the validator (i3w.14) can then check the script against the romanization with a table. A position-dependent rule would need a second pass. See question R7.
9. The middle dot rule (unverified): ISO 15919 uses `·` to split two letters that would read as one, for example `a·i` (independent అ then ఇ) against `ai` (ఐ). No seed word needs it. Add it only if a word needs it, after reading the standard.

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
| ఏ | ే | ē | Long. ISO 15919 calls `ē` optional where length does not contrast. Telugu contrasts it, so write it. |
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
3. Archaic and obsolete letters: ౘ `ĉ`, ౙ `ẑ`, ఴ `ḻ`, ౚ `ḏ` (marks as in the Wikipedia table). Do not use them in new data.
4. క్ష (`kṣa`) and జ్ఞ (`jña`) are conjuncts. They are not letters.

### 2.4 Signs

| Sign | Name | ISO | Note |
|---|---|---|---|
| ం | anusvara (సున్న) | ṁ | Always `ṁ`, also at word end. Example: పాదం is `pādaṁ`. |
| ః | visarga | ḥ | Sanskrit words only. |
| ఁ | candrabindu (arasunna) | m̐ | Old books. See question Q-N4 in batch 1: the native speaker does not know it. Do not require it in answers. |
| ్ | virama | (none) | Removes the inherent vowel. |
| ౕ ౖ | length marks | (part of ే ై) | NFC joins them to the vowel sign. Do not write them alone. |

### 2.5 Checking that a form is canonical

A romanization is canonical if a table-driven transliteration of the NFC script gives the same string. The validator bead (i3w.14) does this check. The test table in section 6 is its first fixture. The linguist built the table with a throw-away script that follows sections 2.1 to 2.4. The script is not part of this PR.

## 3. Registers of romanization

| Kind | Example for తమ్ముడు | Where used |
|---|---|---|
| ISO 15919 | `tammuḍu` | Data field `romanization_iso15919`. |
| Casual, English-like | `thammudu`, `tammudu` | `romanization_casual[]`. Search and quiz answers. |
| Source spelling | what the native speaker wrote in the seed list | Always keep it as a casual form, even if wrong (it may still be a common spelling). Mark a spelling that is plainly wrong in `questions`. |

## 4. Casual romanization rules

The rules below describe what people type. They are agent knowledge, built from the seed lists, the native speaker's answers (E3, C7, A8 to A10) and public descriptions. No public survey of Telugu chat spelling was found (section 8). The rules are `agent-checked` at best. The native speaker confirms them in batch 3.

### 4.1 Principle

Casual spelling is not a code. Many spellings stand for one word. The app must accept any spelling that a Telugu speaker could reasonably type for that word. The app must not accept a spelling for a different word.

So the rule for the learner is: the typed answer is correct if it matches the **accept set** of the word. The accept set is every spelling that the unit table (section 4.3) allows for the ISO form, plus every spelling in `romanization_casual[]`.

### 4.2 Normalization before the compare

The compare uses `normalizeLatin` from [keyboard.md](keyboard.md) section 6.4: NFKD, remove combining marks, lower case, remove spaces, hyphens and apostrophes. Three results follow.

1. Case does not matter. A typed `T` and `t` are the same. The capital-letter habit of some systems (`T` for ట) gives no extra information. Do not list capital forms.
2. Spaces do not matter. `chethi vellu` and `chethivellu` are the same.
3. A diacritic does not matter. A learner may type the ISO form with macrons, or without them (`pādaṁ` or `padam`). Note that stripping the marks turns `ā` into `a`, `ē` into `e`, `ṭ` into `t` and `ṁ` into `m`. The stripped ISO form is therefore always one accepted spelling.

### 4.3 Unit table: what may stand for each ISO unit

"Preferred" is the form to show first. "Also accepted" are other forms that people type. A form in square brackets is rare or uncertain (see the question in the last column). The table applies to the learner's answer and to the content author's list.

**Vowels**

| ISO | Preferred | Also accepted | Note |
|---|---|---|---|
| a | a | | |
| ā | aa | a | "aa" and "a" both common. A word-final ā (బావా) may also end in `aa`. |
| i | i | | |
| ī | ee | i, ii | |
| u | u | | |
| ū | oo | u, uu | |
| r̥ | ru | ri, [ruu] | R14 |
| e | e | ye (word start) | ఎనిమిది is `enimidi` and `yenimidi` (source). See R4. |
| ē | e | ee | ఏడు is `edu`. The source wrote `eedhu`. |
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
| ṁ at word end | m | mu | `padam`, `pādam`. `bangaramu` is old-fashioned (section 5). |
| ṁ before a consonant | n | m, ng (before k or g) | `rendu`, `bangaram`, `gontu`. |
| ḥ | h | | |
| m̐ | m | n | Not required. |

### 4.4 Structure rules

1. **Double letters.** A written double consonant (క్క, మ్మ, ళ్ళ) may be typed as one letter or two. `thammudu` and `thamudu` both count. `kallu` and `kalu` both count. Do not accept three or more of the same letter in a row.
2. **Long and short vowels.** A learner may leave out vowel length (`aa` as `a`, `oo` as `u` or `o`). A learner may add length (`ee`, `oo`, `aa`) to any vowel that is long in the ISO form. The app does not accept a doubled letter for a vowel that is short in the ISO form. Example: `kaalu` is right for కాలు. `kaalu` is wrong for కలు. Reason: the short and the long form can be two words (పది `padi` and పాది `paadi`).
3. **e and o.** ఎ and ఏ both type as `e`. ఒ and ఓ both type as `o`. The long form may use `ee` and `oo`. Do not use `ee` for a short ఎ.
4. **ai and ei.** ఐ and ై type as `ai`, `ei`, or (at word end) `ay` or `ayi`. Example: ఇరవై `iravai`.
5. **aa and a.** See the vowel table. This is the most common difference between two people's spelling.
6. **th, t, dh, d.** Both dental and retroflex sounds are typed with `t` and `d`. The "h" forms mark either aspirated sounds (థ ధ) or only a habit for the dental sounds త ద (E3). The app does not guess. Both `tammudu` and `thammudu` are listed. The ISO form keeps all four classes apart (`ṭ`, `t`, `ḍ`, `d`).
7. **Word breaks.** Spaces and hyphens are ignored in the compare. A compound that the script writes as one word may be typed as one or two words.
8. **Apostrophe and dot.** Ignored in the compare (for example `ammay'i`).
9. **Final -u.** The script keeps the final -ు. A learner may type it. The casual list does not include forms without it, because the sound is there in careful speech. See R8.
10. **Regional spelling.** Do not make a separate list for Telangana, coastal Andhra or Rayalaseema. Where the word is different, make a different lexeme or a `forms[]` item with `region_notes`. The native speaker speaks the Krishna district dialect (E2). Other regions need another speaker.

### 4.5 The two ways to apply the rules

The content author writes `romanization_casual[]`. There are two designs.

**Design A: listed forms only.** This is what [keyboard.md](keyboard.md) section 6.4 says today (rule 4 and rule 5: "Only listed romanizations count"). The author must list every accepted form. A word with three doubled consonants and two vowels can need 20 or more forms.

**Design B: listed forms plus the unit table (recommended).** The compare also builds a pattern from the ISO form and the unit table in section 4.3. A typed answer is correct if it matches the pattern or equals a listed form. The pattern is part of `lang-te`. The list `romanization_casual[]` then holds only the forms that the pattern cannot give: source spellings, odd spellings, and the preferred forms for display.

The agent recommends design B. It is more work in code. It gives learners the behaviour that plan.md section 2 asks for ("learners are not punished for th vs t"). It needs a change to keyboard.md section 6.4 (rule 5 would become "Latin-to-Telugu transliteration is not done, but the pattern match is"). That change is outside this bead. A follow-up bead is made for the human to decide (label `human`).

Even with design A, the list must follow section 5.

## 5. Contents of `romanization_casual[]` for a lexeme

1. Put the preferred display form first. It uses the "Preferred" column of 4.3 with the speaker's choice for the doubtful units.
2. Add the spelling that the native speaker wrote in the seed list. Mark it `source` in the content file. Keep it even when it looks wrong. Put a wrong-looking one in `questions`.
3. Add at most three more forms. Choose the ones people most likely type: the "t" and the "th" form of త, the short-vowel form of ā, ī, ū, and the form without doubled letters.
4. Do not add an old-fashioned form here. A form such as `bangaramu` (బంగారము) belongs in `forms[]` with `register: old-fashioned`, with its own script. A learner who types the old-fashioned romanization for the modern word is not correct (it is another form).
5. Do not "repair" a living colloquial form into a textbook form. Example: ఒక్కటి and ఒకటి are two forms of the word for "one" (C1: personal preference or pronunciation). Keep both. Each has its own romanization.

## 6. Test table

The columns are:

- **Telugu**: the NFC script, as the native speaker confirmed it in batch 1 (answers A1 to A12) or as found in the seed.
- **ISO 15919**: the canonical form from the rules in section 2.
- **Casual**: the list for `romanization_casual[]`. The first item is the preferred form. `(s)` marks the spelling that the native speaker wrote in the seed list.
- **Q**: a question number from section 9, if the row has a doubt.

All rows are `agent-checked` for the ISO column. The casual column is a proposal until batch 3. The tests in section 7 use this table.

| # | Telugu | ISO 15919 | Casual | Gloss | Q |
|---|---|---|---|---|---|
| 1 | కొడుకు | koḍuku | koduku (s) | son | |
| 2 | కోడలు | kōḍalu | kodalu, koodalu | daughter-in-law | |
| 3 | మనవడు | manavaḍu | manavadu (s) | grandson | |
| 4 | చెయ్యి | ceyyi | cheyyi (s), cheyi | hand | R13 |
| 5 | చేయి | cēyi | cheyi, cheeyi | hand (other spelling) | R13 |
| 6 | ముప్పై | muppai | muppai, muppayi | 30 | R3 |
| 7 | బుగ్గ | bugga | bugga (s) | cheek | |
| 8 | బావ | bāva | bava, baava | brother-in-law | |
| 9 | బావా | bāvā | bavaa, baavaa, bava | brother-in-law (vocative) | |
| 10 | చర్మం | carmaṁ | charmam, carmam, carman (s) | skin | |
| 11 | అన్నయ్య | annayya | annayya, annaya (s), anayya | older brother | |
| 12 | ఏడు | ēḍu | edu, eedu, eedhu (s) | seven | R2 |
| 13 | గోరు | gōru | goru, gooru | nail (one) | |
| 14 | గోర్లు | gōrlu | gorlu, goorlu, gorllu (s) | nails | |
| 15 | కన్ను | kannu | kannu, kanu | eye | |
| 16 | కళ్ళు | kaḷḷu | kallu (s), kalu | eyes | |
| 17 | పన్ను | pannu | pannu, panu | tooth | |
| 18 | పళ్ళు | paḷḷu | pallu (s), palu | teeth | |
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
| 55 | మామయ్య | māmayya | mamayya (s), maamayya | mother's brother, father-in-law | |
| 56 | అత్తయ్య | attayya | athayya (s), attayya | father's sister, mother-in-law | |
| 57 | పెద్దనాన్న | peddanānna | peddananna, pedhanana (s) | father's older brother | |
| 58 | బాబాయ్ | bābāy | babai (s), babay, baabai | father's younger brother | R3 |
| 59 | మరదలు | maradalu | maradalu, maradhalu (s) | wife's younger sister | |
| 60 | ఇష్టం | iṣṭaṁ | ishtam, istam (s) | liking | R6 |
| 61 | నువ్వు | nuvvu | nuvvu (s), nuvu | you (informal) | |
| 62 | భార్య | bhārya | bhaarya, bharya (s) | wife | |
| 63 | మొగుడు | moguḍu | mogudu | husband (informal) | R10 |
| 64 | ఆడపడుచు | āḍapaḍucu | aadapaduchu, adapaduchu | husband's sister | |

Rows 13 to 14, 19 to 24 and 47 hold the singular and plural pairs that the native speaker confirmed (B1 to B6). Row 47 uses భుజం, not the seed spelling బుజం (R5).

The seed list also has these items. They need no new row: అమ్మ `amma`, నాన్న `nānna`, అక్క `akka`, చెల్లి `celli`, అమ్మమ్మ `ammamma`, నానమ్మ `nānamma`, పెద్దమ్మ `peddamma`, పిన్ని `pinni`, వదిన `vadina`, మరిది `maridi`, అల్లుడు `alluḍu`, కూతురు `kūturu`, భర్త `bharta`.

## 7. Tests for the code (for the builder of `lang-te`)

The code is not part of this bead. These tests belong with it (beads i3w.14, 6l7.1, 6l7.22).

1. **Canonical:** for each row of section 6, `toIso15919(telugu)` equals the ISO column.
2. **Idempotent and total:** `toIso15919` of NFC text with ZWNJ or ZWJ gives the same string as without them. It returns an error, not a guess, for a Latin letter or a digit inside a word.
3. **Accepted:** for each row and each item in the Casual column, `matchRomanized(item, row)` is true. The ISO form with marks, and the ISO form without marks, are also true.
4. **Same word, other spellings** (design B only): `thammudu`, `tammudu`, `thamudu`, `tamudu` all match row 53. `bavaa` matches rows 8 and 9.
5. **Rejected:** `kaalu` does not match కలు (short a). `thammudu` does not match తమ్ముళ్ళు. `padi` does not match పాది. `gorlu` does not match `gorru`. An empty string does not match.
6. **Normalization:** `Thammudu`, ` thammudu `, `tham-mudu` and `tham'mudu` match row 53.
7. **Source spelling kept:** every `(s)` item is in the data, even when the native speaker corrected the script.
8. **Typo detector:** the pair మెుగుడు (U+0C46 U+0C41) is not NFC-equal to మొగుడు (U+0C4A). The validator warns on the first and suggests the second. See R10.

## 8. Sources

Access date for every URL: 2026-12-05.

| Source | Used for | Notes |
|---|---|---|
| [Wikipedia: ISO 15919](https://en.wikipedia.org/wiki/ISO_15919) | Vowel, consonant, anusvara, visarga, candrabindu marks. | The page has no Telugu prose. The page says `ē` is optional. The mapping for signs was inferred from the table. |
| [Wikipedia: Telugu script](https://en.wikipedia.org/wiki/Telugu_script) | Vowel signs, archaic letters, sign table. | The page was read to character 100000 of about 118000. |
| [Wikipedia: Romanisation of Telugu](https://en.wikipedia.org/wiki/Romanisation_of_Telugu) | ISO 15919 and other schemes (UN, ITRANS, Rice). | No section on chat spelling. |
| [Google Input Tools: transliteration](https://www.google.com/inputtools/services/features/transliteration.html) | Fuzzy phonetic input: people type a best guess, the tool shows candidates. | Official page. The Telugu examples ("nenu", "miru") come from two third-party typing sites, not from Google. |
| `content/review/2026-12-05-seed-batch.md` | Native speaker answers A8 to A12, C1, C7, E2, E3, and the keyboard comment. | Primary source for casual forms. |
| `content/seed/raw/*.md` | Source spellings for the test table. | |

**Not verified:**

- The full text of ISO 15919:2001 was not read (paid standard). Section 2.1 rule 9 (middle dot) and the rule for `ṁ` are from memory and the Wikipedia tables.
- No public study of Telugu chat romanization was found. The accept sets in 4.3 are the agent's proposal, based on the seed lists and the native speaker's answer to E3. A corpus check is open work (for example a sample of public Telugu social media posts, with consent and privacy review). This is not a task for this bead.
- The Google Input Tools help page for Telugu did not give a vowel table. The `ee`, `oo`, `aa` forms are not confirmed by an official source.

## 9. Questions for the native speaker (batch 3, bead OtherTongue-i3w.25)

The native speaker answers these in batch 3. Nothing here is `native-verified`. The sheet needs about 15 minutes for these items. The "Current value" column is what this document says now.

| # | Question | Current value | Proposal | Your answer |
|---|---|---|---|---|
| R1 | How do people type ట in ఒకటి: "okati" or "okathi"? Is "th" used for ట as well as త? | Both in the list | Keep both | |
| R2 | Is the ఏ in ఏడు typed "edu", "eedu" or "yedu"? Does anyone type "ye" for ఏ? | edu, eedu | Keep the first two | |
| R3 | Word-final ై (ఇరవై, నలభై, బాబాయ్): do people type "ai", "ayi" or "ay"? Example: "iravai", "iravayi". | ai, ayi, ay | Keep all three | |
| R4 | Do people type "ye" for a word-initial ఎ (ఎనిమిది: "yenimidi")? Is the source "Yanabai" for ఎనభై a real spelling? | ye, e | Keep "ye" as an accepted form. Treat "yanabai" as a source spelling only. | |
| R5 | బుజం (seed) or భుజం (shoulder)? Which do people write? Is the "bh" sound used? | భుజం | భుజం, with బుజం as a casual form | |
| R6 | ఇష్టం: do people type "ishtam" or "istam"? (C7 asked this and the answer did not say.) | both | Keep both, "ishtam" first | |
| R7 | Before a consonant, do people type the anusvara (ం) as "n" or "m"? Example: రెండు "rendu" or "remdu"; బంగారం "bangaram" or "bamgaram". | n first, m also | Keep both | |
| R8 | Do people drop the final "u" when they type (తమ్ముడు as "thammud", నువ్వు as "nuvv")? | not accepted | Do not accept | |
| R9 | Is "w" used for వ ("nuwwu", "wanda")? | accepted | Keep, rare | |
| R10 | The seed has మెుగుడు (ె + ు). We think it is మొగుడు (ొ). Correct? Is the word "moguḍu" or "mogudu" in speech? | మొగుడు | మొగుడు | |
| R11 | Long vowels: do people type "aa" "ee" "oo", or single letters, or both? Examples: "moodu" or "mudu"; "paadam" or "padam". | both | Both | |
| R12 | Is "kanureppa" one word or two ("kanu reppa")? | one word | one word | |
| R13 | చెయ్యి and చేయి: the same hand word, or two forms? Do people type "cheyyi", "cheyi", "cheeyi"? (A4 said "correct" without the choice.) | both lexemes | Keep both | |
| R14 | Do you type words from Sanskrit with ఋ (like ఋతువు "rutuvu" or "ritu")? Is it needed? | ru, ri | Low priority | |

Notes for the sheet writer: R1 to R4 and R7 take about 5 minutes together if the speaker reads each example aloud. Add these 14 rows to the batch 3 sheet (`content/review/<date>-batch.md`). Add the C7 question once, as R6.
