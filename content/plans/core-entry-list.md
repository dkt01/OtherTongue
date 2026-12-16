# Core entry list (Phase 1)

**Bead:** OtherTongue-i3w.34 · **Date:** 2026-12-05 · **Status:** draft list, agent-made, not checked by a native speaker. Nothing here is `native-verified`.

This file lists 255 candidate entries. It is not schema content. The corpus-collector beads (i3w.35, .37, .39, .41, .43, .45, .47, .49) each take one topic. One candidate belongs to one topic only, so two beads do not collect the same word.

## How to read this list

- **ID:** topic code and number (for example `NUM-01`). These are list row labels only. They are not content item IDs and do not match the item ID pattern `^[a-z0-9-]{1,64}$`. The content validator must skip `content/plans/`, or this file must move out of `content/`.
- **One lexeme in a row.** A slash inside an item means other forms of the same lexeme (spelling or register variants). It never joins two different lexemes.
- **Item:** Telugu script of the form to collect first.
- **Romanization:** ISO 15919 working draft. It is not checked. The check beads (i3w.36 and the others) must verify it. A `(?)` marks a doubt. The nasal rule follows `docs/specs/romanization.md` (PR #29): write ం as `ṁ` everywhere, also before a stop. The list uses ళ్ళ (as in the seed) as the standard spelling and records ళ్ల as a variant. The ISO column is the stored canonical form. Learners see the casual form (first item of `romanization_casual[]`, decided 2026-12-06), so each entry also needs a main casual spelling.
- **Register / region:** `col` = colloquial, `neu` = neutral, `frm` = formal, `old` = old-fashioned. Region is stated only where a source or the speaker said it. "Unverified" means the list maker's general knowledge, with no source.
- **Evidence:** a source code, or `Reason:` with a short reason. A reason is not a source. Each row still needs a real source from the collector.

## Evidence codes and sources

All sources were accessed on 2026-12-05. A Wayback copy is a dated copy of the live page, read in place of the live page.

| Code | Source | What it shows |
|---|---|---|
| OS | OPUS OpenSubtitles v2018, Telugu word-frequency file. <https://object.pouta.csc.fi/OPUS-OpenSubtitles/v2018/freq/te.freq.gz> (fetched; 13,060 entries; about 113,000 Telugu-script word tokens). Corpus page: <https://opus.nlpl.eu/OpenSubtitles.php>, Wayback copy of 2023-12-11. | `OS n` is the number of times the exact written form occurs. `OS 0` means the form is not in the file. Limits: the corpus is small, it is translated movie and TV subtitles (it ranks మీరు, నేను, ఒక, మరియు and యొక్క high, which suggests a formal, translated register), and each spelling is counted alone. A low count is weak evidence. The file was not committed. |
| SW | Wiktionary, Telugu Swadesh list. <https://en.wiktionary.org/wiki/Appendix:Telugu_Swadesh_list> | The word matches a core meaning in a standard 207-meaning list. It is not a frequency count. It is the weakest signal for spoken register. |
| OM | Omniglot, useful phrases in Telugu. <https://www.omniglot.com/language/phrases/telugu.php> (Wayback copy of 2026-08-08; the live page gave HTTP 403). Translations by Ramesh Kompella. | A phrase list written for learners lists the phrase. Some phrases are very formal (ధన్యవాదములు, మీ పేరేమండి). Read to check facts only. Do not copy it. |
| ON | Omniglot, Telugu numbers. <https://omniglot.com/language/numbers/telugu.htm> (Wayback copy of 2026-08-08). | Written numbers 0 to 100 and the thousands, with ordinals. It shows ముప్పై, డెబ్బై, తొంభై and the variants of 14, 15, 18 and 19. |
| LE | Ling app, how to say how are you in Telugu. <https://ling-app.com/telugu/how-are-you-in-telugu/> (fetched in full) | Greeting phrases with register notes (polite and informal). |
| LI | Ling app, conversational Telugu phrases. <https://ling-app.com/blog/conversational-telugu-phrases/> | A learner site lists the phrase. It says it uses the Andhra Pradesh dialect. The page does not label register; the labels are inferred. |
| WV | Wikivoyage, Telugu phrasebook. <https://en.wikivoyage.org/wiki/Telugu_phrasebook> | A phrasebook for travellers lists the item. Spelling is not standard. Some entries have errors (for example `nedu` for "today"). Use it as a topic signal only. |
| SEED | The seed files in `content/seed/raw/` | The seed has the item as a pattern or gap. For example, it has 1 to 12 and the tens but not 13 to 19. |
| `Reason:` | The list maker | Not a source. It says why the item is core. No source was found. |

No row cites a film, song, news or social media source. The OS file comes from film and TV subtitles but gives counts only, not a source for a single word.

## Frequency evidence: what was tried

Fetch steps, in order: standard fetch, then public archive (Wayback), then curl with the honest user-agent `OtherTongue-research/1.0`. Nothing was bypassed.

| Source | Result |
|---|---|
| OPUS OpenSubtitles, Telugu | Step 1 failed (HTTP 404 on the corpus page address first tried). The page address `opus.nlpl.eu/OpenSubtitles.php` and the frequency file were read through curl (step 3) and Wayback. Telugu is in the corpus but small: English-Telugu has 22,740 sentence pairs and 0.24 million words (v2018). Terms: the corpus page asks users to link to opensubtitles.org and cite Lison and Tiedemann 2016. The text is from copyright subtitles and is not under an open licence. Only counts were used. |
| IndicCorp v1 (AI4Bharat) | Live page gave HTTP 404. Wayback copy of 2024-07-13 read through curl. Telugu: 3.98 million articles, 47.9 million sentences, 674 million tokens. Licence: AI4Bharat packaging is CC0. AI4Bharat does not own the source text (news, magazines, books). It is news text, not speech. Not downloaded (a very large file). |
| IndicCorp v2 | Hugging Face README read in full: datasets CC-0, code and models MIT. Telugu folder `data/tel_Telu`. Size not stated on the page. Not downloaded. |
| Leipzig Corpora Collection | Fetched (real browser, 2026-12-06; the orchestrator loaded it, step 4). Corpus `tel_community_2017`: a Telugu community corpus based on material from 2017, with 1,019,258 sentences and 12,122,675 tokens. The page does not say which sites the text came from. It links to a download (<https://wortschatz-leipzig.de/en/download/tel>) and to the terms (<https://wortschatz-leipzig.de/en/usage>). **Terms (read in a real browser, 2026-12-06; paraphrased):** the site data and tools are protected by copyright. They are free for private and scientific use under CC BY-NC 4.0. Any use beyond the website query options, automated queries (except through the project's own listed service) and commercial use need written consent from the project management. The text corpora on the download page (<https://wortschatz-leipzig.de/en/download>) are offered under CC BY 4.0, and the project asks to be contacted for larger amounts. For us: do not scrape the website. Use only the downloadable corpus files, with attribution. Whether the `tel_community_2017` download is among the CC BY files is not checked. The human must check <https://wortschatz-leipzig.de/en/download/tel> and give attribution if the data is used. Not downloaded. |
| MSU Basic Telugu | Step 1 and step 3 both gave HTTP 403. The Wayback copy (2026-08-14) was read, but the page is only a chapter introduction with no word lists. Licence: CC BY-NC 4.0. No row uses it. |
| Omniglot | Step 1 gave 403. Wayback copies read through curl (see OM and ON). |
| teTenTen, Telugu Trends (Sketch Engine) | Not opened. They need an account. |
| Scribd "1000 Most Common Telugu Words" | Not opened. Source unclear. |

- **Note for the human: Leipzig versus OpenSubtitles.** The Leipzig corpus is about 107 times larger (12.1 million tokens against about 113,000). It is written web text from 2017, not subtitles, so it is probably less translated and less skewed to film talk, but it is still written text and not speech. Its word-frequency lists would be a better frequency source for ranking these candidates, if the download page confirms CC BY for it. This list did not run it. Next step for the human: check the download page, then decide whether to pull the word list for this corpus (a list of counts only, not the text).
- **What the frequency file gives.** The OS count is a real count, but of translated subtitles. Use it to spot very rare or very common forms. Do not use it to rank spoken Telugu. A count of 0 has several causes: the word is rare, the spelling differs, or the topic did not appear in films.
- **Result:** 123 of 255 rows have an OS count above 0. 32 phrase rows have no count. The other rows have a count of 0, mostly verb citation forms and loans, because subtitles use inflected forms. The criterion "each candidate cites a frequency source or gives a reason" is therefore met only in part: real counts exist for some rows, but they are weak and for translated text. IndicCorp v2 (CC-0) is still the best free route to a larger news-text count.

## Seed items that are not candidates

Do not collect these again. They are in `content/seed/raw/`.

- Numbers 1 to 12, 20, 30, 40, 50, 60, 70, 80, 90, 100.
- Body: hand, leg, hair, eye, eyelash, nose, cheek, neck, throat, fingers, nail, shoulder, thigh, knee, toes, foot, stomach, lower back, lips, tooth, skin.
- Family: mother, father, older and younger sister and brother, grandfather, both grandmothers, the seed's multi-meaning terms (మామయ్య, అత్తయ్య, పెద్దనాన్న, పెద్దమ్మ, పిన్ని, బాబాయ్, వదిన, బావ, మరదలు, మరిది), son, daughter-in-law (seed spelling కోడులు is a typo for కోడలు, which batch 1 A2 confirmed), daughter, అల్లుడు, grandson, granddaughter, wife, husband, girl, boy.
- Other: flower, leaf, thorn, gold, silver, "I like you very much".

Three rows add a form of a seed lexeme and say so: NUM-11 (నూట), BOD-11 (వేలు) and FAM-22 (అత్త).


## Counts

| Topic | Bead (collect) | Bead (check) | Candidates | Limit |
|---|---|---|---|---|
| Numbers 13 to 1000 | i3w.35 | i3w.36 | 31 | 40 |
| Family and people | i3w.37 | i3w.38 | 35 | 40 |
| Body | i3w.39 | i3w.40 | 18 | 40 |
| Food and drink | i3w.41 | i3w.42 | 34 | 40 |
| Greetings and polite phrases | i3w.43 | i3w.44 | 24 | 40 |
| Everyday phrases | i3w.45 | i3w.46 | 33 | 40 |
| Common verbs | i3w.47 | i3w.48 | 40 | 40 |
| Everyday words: time, places, colours, home | i3w.49 | i3w.50 | 40 | 40 |
| **Total** | | | **255** | |

## 1. Numbers 13 to 1000 (NUM)

| ID | Item | Romanization | Gloss | Register / region | Evidence |
|---|---|---|---|---|---|
| NUM-01 | పదమూడు | padamūḍu | 13 | neu | SEED (gap after 12), WV, ON; OS 0 |
| NUM-02 | పద్నాలుగు | padnālugu | 14. ON spells it పధ్నాలుగు | neu | SEED, WV, ON; OS 0 |
| NUM-03 | పదిహేను | padihēnu | 15. ON gives cardinal పదునయిదు and ordinal పదిహేనవ; ask which is spoken | neu | SEED, WV, ON; OS 1 |
| NUM-04 | పదహారు | padahāru | 16 | neu | SEED, WV, ON; OS 0 |
| NUM-05 | పదిహేడు | padihēḍu | 17 | neu | SEED, WV, ON; OS 0 |
| NUM-06 | పద్దెనిమిది | paddenimidi | 18. ON spells it పధ్ధెనిమిది | neu | SEED, WV, ON; OS 1 |
| NUM-07 | పంతొమ్మిది / పందొమ్మిది | paṁtommidi / paṁdommidi | 19. Which spelling is common in speech? Unverified. ON has పందొమ్మిది | neu | SEED, WV, ON; OS 0 / 0 |
| NUM-08 | ఇరవై ఒకటి | iravai okaṭi | 21. Pattern: tens plus units | neu | SEED (20 present), WV, ON; OS: phrase, not counted |
| NUM-09 | ఇరవై ఐదు | iravai aidu | 25. Money and age use | neu | SEED, WV, ON; OS: phrase, not counted |
| NUM-10 | తొంభై తొమ్మిది | toṁbhai tommidi (?) | 99. The seed spells 90 as తొంబై. Collect both spellings. ON has తొంభై | neu | SEED, WV, ON; OS: phrase, not counted |
| NUM-11 | నూట ఒకటి | nūṭa okaṭi | 101. Add as a form of seed వంద/నూరు, not a new lexeme. వంద changes to నూట before a number | neu | SEED. Reason: shows the form change; OS: phrase, not counted |
| NUM-12 | నూట పది | nūṭa padi | 110 | neu | Reason: same pattern as 101; a common money amount; OS: phrase, not counted |
| NUM-13 | నూట యాభై | nūṭa yābhai | 150 | neu | Reason: money amount; OS: phrase, not counted |
| NUM-14 | రెండొందలు | reṁḍoṁdalu | 200. Written form రెండు వందలు is a variant | col / neu | WV (written form only); OS 0 |
| NUM-15 | మూడొందలు | mūḍoṁdalu | 300 | col | WV (written form only); OS 0 |
| NUM-16 | నాలుగొందలు | nālugoṁdalu | 400 | col | Reason: same pattern as 200; OS 0 |
| NUM-17 | ఐదొందలు | aidoṁdalu | 500 | col | Reason: same pattern; common money amount; OS 0 |
| NUM-18 | ఆరొందలు | āroṁdalu | 600 | col | Reason: same pattern; OS 0 |
| NUM-19 | ఏడొందలు | ēḍoṁdalu | 700 | col | Reason: same pattern; OS 0 |
| NUM-20 | ఎనిమిదొందలు | enimidoṁdalu | 800 | col | Reason: same pattern; OS 0 |
| NUM-21 | తొమ్మిదొందలు | tommidoṁdalu | 900 | col | Reason: same pattern; OS 0 |
| NUM-22 | వెయ్యి | veyyi | 1000. వేయి (vēyi) is the written form; mark it as a variant | col / neu (వేయి: frm) | SEED (gap), WV, ON (వెయ్యి); OS 7 |
| NUM-23 | ఇద్దరు | iddaru | two people | neu | Reason: counting people uses its own forms; OS 5 |
| NUM-24 | ముగ్గురు | mugguru | three people | neu | Reason: as ఇద్దరు; OS 3 |
| NUM-25 | నలుగురు | naluguru | four people | neu | Reason: as ఇద్దరు; OS 1 |
| NUM-26 | ఐదుగురు | aiduguru | five people | neu | Reason: as ఇద్దరు; OS 0 |
| NUM-27 | సగం | sagaṁ | half | neu | Reason: needed with measures and time; OS 16 |
| NUM-28 | పావు | pāvu | quarter | neu; used for time and weight | Reason: needed with measures and time; OS 0 |
| NUM-29 | ఒక | oka | one, a (before a noun) | neu | SEED (seed has ఒక్కటి only), SW; OS 2376 |
| NUM-30 | ఎన్ని | enni | how many | neu | Reason: question word that goes with numbers; OS 10 |
| NUM-31 | ఎంత | eṁta | how much | neu | Reason: question word for price; see also PHR ఇది ఎంత; OS 64 |

## 2. Family and people (FAM)

| ID | Item | Romanization | Gloss | Register / region | Evidence |
|---|---|---|---|---|---|
| FAM-01 | తల్లి | talli | mother (written or formal) | neu / frm; అమ్మ is the spoken form (seed) | SW; OS 63 |
| FAM-02 | తండ్రి | taṁḍri | father (written or formal) | neu / frm; నాన్న is the spoken form (seed) | SW; OS 81 |
| FAM-03 | పిల్లలు | pillalu | children | neu | SW (పిల్ల); OS 68 |
| FAM-04 | పిల్లవాడు | pillavāḍu | boy, child (male) | neu | SW; OS 5 |
| FAM-05 | పాప | pāpa | baby girl, little girl; also used to address a girl | col | Reason: very common address word; no source yet; OS 8 |
| FAM-06 | బాబు | bābu | little boy; address to a boy or son | col | Reason: very common address word; no source yet; OS 0 |
| FAM-07 | మనిషి | maniṣi | person, human | neu | SW; OS 201 |
| FAM-08 | మగవాడు | magavāḍu | man (adult male) | neu | SW; OS 0 |
| FAM-09 | ఆడది | āḍadi | woman. Can sound pejorative in some uses; ask the speaker | col | SW; OS 0 |
| FAM-10 | స్త్రీ | strī | woman (formal; news and forms) | frm | SW; OS 15 |
| FAM-11 | మహిళ | mahiḷa | woman, lady (news, formal) | frm | SW; OS 65 |
| FAM-12 | పెళ్ళాం | peḷḷāṁ | wife (casual). Written variant పెళ్లాం | col | SW (seed has భార్య only); OS 0 |
| FAM-13 | పెళ్ళి | peḷḷi | wedding, marriage. Variant పెళ్లి | neu | LI (పెళ్లి యానివర్సరీ); OS 3 |
| FAM-14 | స్నేహితుడు | snēhituḍu | friend (male) | neu | Reason: basic social word; no source yet; OS 69 |
| FAM-15 | స్నేహితురాలు | snēhiturālu | friend (female) | neu | Reason: pair of the row above; OS 6 |
| FAM-16 | ఫ్రెండ్ | phreṁḍ | friend (English loan) | col | Reason: English loans are common in speech (LI shows many); OS 11 |
| FAM-17 | దోస్త్ | dōst (?) | friend, buddy | col; Telangana use is stronger (unverified) | Reason: heard in film speech; no source yet; OS 0 |
| FAM-18 | టీచర్ | ṭīcar | teacher (any gender; English loan) | neu | Reason: school word; no source yet; OS 0 |
| FAM-19 | మాస్టారు | māsṭāru | teacher (male); also address | col / neu | Reason: school word; no source yet; OS 0 |
| FAM-20 | డాక్టర్ | ḍākṭar | doctor | neu | Reason: common loan; no source yet; OS 15 |
| FAM-21 | పక్కింటివాళ్ళు | pakkiṁṭivāḷḷu | neighbours | col | Reason: basic social word; no source yet; OS 0 |
| FAM-22 | బామ్మ | bāmma | grandmother (region and side unknown) | col | Reason: ask whether used in Krishna; the seed has అమ్మమ్మ and నానమ్మ; OS 0 |
| FAM-23 | అత్త | atta | Base noun for F.Z, H.M and M.B.W. Add as a form of seed అత్తయ్య (the address form), unless the schema keeps it separate | neu; అత్తయ్య is the colloquial address form | SEED. Reason: base noun; OS 0 |
| FAM-24 | మేనమామ | mēnamāma | mother's brother (written term; M.B). Spoken: మామయ్య (seed) | neu | SEED. Reason: exact term; OS 0 |
| FAM-25 | మేనత్త | mēnatta | father's sister (F.Z) | neu | SEED. Reason: exact term; OS 0 |
| FAM-26 | మేనల్లుడు | mēnalluḍu | cross-nephew. Man speaker: Z.S. Woman speaker: B.S. A man's brother's son is not a మేనల్లుడు | neu | SEED (seed has అల్లుడు), docs/specs/kinship.md rule P6 (PR #30); OS 0 |
| FAM-27 | మేనకోడలు | mēnakōḍalu | cross-niece. Man speaker: Z.D. Woman speaker: B.D | neu | docs/specs/kinship.md rule P6 (PR #30); OS 5 |
| FAM-28 | తోటికోడలు | tōṭikōḍalu | husband's brother's wife (H.B.W), woman speaker | neu | SEED. Reason: gap in seed; OS 0 |
| FAM-29 | బావమరిది | bāvamaridi | wife's brother (W.B; the spec has W.yB). May also cover other paths: ask the speaker | neu | docs/specs/kinship.md question B2-07 (PR #30); OS 0 |
| FAM-30 | తోడల్లుడు | tōḍalluḍu | wife's sister's husband (W.Z.H), man speaker | neu | Reason: gap in seed; path unverified; OS 0 |
| FAM-31 | మామగారు | māmagāru | father-in-law (W.F, H.F). Respectful form of మామయ్య | neu / respectful | SEED. Reason: gap in seed; OS 0 |
| FAM-32 | అత్తగారు | attagāru | mother-in-law (W.M, H.M). Respectful form | neu / respectful | SEED. Reason: gap in seed; OS 0 |
| FAM-33 | కుటుంబం | kuṭuṁbaṁ | family | neu | LI (ఫ్యామిలీ is the spoken loan: add as variant); OS 40 |
| FAM-34 | బంధువులు | baṁdhuvulu | relatives | neu | Reason: basic word for the kin topic; OS 0 |
| FAM-35 | తోబుట్టువు | tōbuṭṭuvu | sibling (written term) | frm | Reason: gap; the seed has no word for "sibling"; OS 0 |

## 3. Body (BOD)

| ID | Item | Romanization | Gloss | Register / region | Evidence |
|---|---|---|---|---|---|
| BOD-01 | తల | tala | head | neu | SW; OS 45 |
| BOD-02 | ముఖం | mukhaṁ | face. Colloquial variant మొహం (mohaṁ) | neu / col | Reason: basic word; no source yet; OS 41 |
| BOD-03 | చెవి | cevi | ear | neu | SW; OS 5 |
| BOD-04 | నోరు | nōru | mouth | neu | SW; OS 30 |
| BOD-05 | నాలుక | nāluka | tongue | neu | SW; OS 5 |
| BOD-06 | గడ్డం | gaḍḍaṁ | chin; beard | neu | Reason: basic word; OS 2 |
| BOD-07 | మీసం | mīsaṁ | moustache | neu | Reason: basic word; OS 0 |
| BOD-08 | నుదురు | nuduru | forehead | neu | Reason: basic word; OS 0 |
| BOD-09 | కనుబొమ్మ | kanubomma | eyebrow (the seed has eyelash) | neu | Reason: pair of seed కనురెప్ప; OS 0 |
| BOD-10 | చెంప | ceṁpa | cheek (the seed has బుగ్గ). Ask which is more common | neu | Reason: second word for seed concept; OS 6 |
| BOD-11 | వేలు | vēlu | finger (single). Add as the singular form of seed చేతి వేళ్ళు | neu | SEED. Reason: seed has plural only; OS 4 |
| BOD-12 | అరచేయి | aracēyi | palm | neu | Reason: basic word; OS 0 |
| BOD-13 | ఛాతీ | chātī | chest | neu | Reason: basic word; OS 3 |
| BOD-14 | గుండె | guṁḍe | heart | neu | SW; OS 28 |
| BOD-15 | వీపు | vīpu | back (the seed has only the lower back) | neu | SW; OS 0 |
| BOD-16 | కడుపు | kaḍupu | belly, stomach (the seed has పొట్ట) | neu | SW; OS 5 |
| BOD-17 | ఎముక | emuka | bone | neu | SW; OS 6 |
| BOD-18 | రక్తం | raktaṁ | blood. నెత్తురు is also still used in speech | neu; నెత్తురు col / neu | SW; OS 6 |

## 4. Food and drink (FOO)

| ID | Item | Romanization | Gloss | Register / region | Evidence |
|---|---|---|---|---|---|
| FOO-01 | అన్నం | annaṁ | cooked rice; also "food" | neu | WV; OS 0 |
| FOO-02 | నీళ్ళు | nīḷḷu | water (the plural form is the everyday form). Variant నీళ్లు | neu | WV; OS 0 |
| FOO-03 | పాలు | pālu | milk | neu | WV; OS 2 |
| FOO-04 | పెరుగు | perugu | curd, yogurt | neu | Reason: basic food; OS 1 |
| FOO-05 | మజ్జిగ | majjiga | buttermilk | neu | Reason: basic drink; OS 0 |
| FOO-06 | నెయ్యి | neyyi | ghee | neu | Reason: basic food; OS 0 |
| FOO-07 | ఉప్పు | uppu | salt | neu | SW, WV; OS 1 |
| FOO-08 | కారం | kāraṁ | chilli powder; "spicy" | neu | Reason: basic taste word; OS 1 |
| FOO-09 | పంచదార | pañcadāra | sugar. చక్కెర is another word | neu | Reason: basic food; OS 0 |
| FOO-10 | నూనె | nūne | oil | neu | Reason: basic food; OS 1 |
| FOO-11 | పప్పు | pappu | lentils, dal; also the dal dish | neu | Reason: basic food; OS 0 |
| FOO-12 | చారు | cāru | thin tamarind or pepper soup (rasam). రసం is used in other areas; check Krishna | neu | Reason: basic food; OS 1 |
| FOO-13 | కూర | kūra | curry, side dish | neu | Reason: basic food; OS 0 |
| FOO-14 | కూరగాయలు | kūragāyalu | vegetables | neu | WV; OS 0 |
| FOO-15 | రొట్టె | roṭṭe | flatbread, bread | neu | WV; OS 1 |
| FOO-16 | ఇడ్లీ | iḍlī | idli | neu | Reason: common meal word; OS 0 |
| FOO-17 | దోశ | dōśa | dosa | neu | Reason: common meal word; OS 0 |
| FOO-18 | పచ్చడి | paccaḍi | chutney, relish | neu | Reason: basic food; OS 0 |
| FOO-19 | ఊరగాయ | ūragāya | pickle. ఆవకాయ is the mango pickle | neu | Reason: basic food; OS 0 |
| FOO-20 | బిర్యానీ | biryānī | biryani | neu | Reason: common meal word; OS 0 |
| FOO-21 | గుడ్డు | guḍḍu | egg. Variant కోడిగుడ్డు | neu | SW, WV; OS 1 |
| FOO-22 | చేప | cēpa | fish | neu | SW, WV; OS 2 |
| FOO-23 | మాంసం | māṁsaṁ | meat | neu | SW, WV; OS 6 |
| FOO-24 | చికెన్ | cikeṁ (?) | chicken (the meat). Also కోడి మాంసం | col | WV (కోడి మాంసం); OS 12 |
| FOO-25 | ఉల్లిపాయ | ullipāya | onion | neu | Reason: basic vegetable; OS 1 |
| FOO-26 | టమాటా | ṭamāṭā | tomato | neu | Reason: basic vegetable; OS 0 |
| FOO-27 | బంగాళదుంప | baṁgāḷadumpa | potato. Mostly written. ఆలుగడ్డ is mainly Telangana (unverified); ask which is used in Krishna | neu / written | Reason: basic vegetable; OS 0 |
| FOO-28 | మిర్చి | mirci | chilli. పచ్చిమిర్చి is the green chilli; మిరపకాయ is the written form | col / neu | Reason: basic word; OS 1 |
| FOO-29 | పండు | paṁḍu | fruit; ripe | neu | SW, WV; OS 1 |
| FOO-30 | అరటిపండు | araṭipaṁḍu | banana | neu | Reason: basic fruit; OS 0 |
| FOO-31 | మామిడిపండు | māmiḍipaṁḍu | mango | neu | Reason: basic fruit; OS 0 |
| FOO-32 | టీ | ṭī | tea (English loan) | col | Reason: common drink; WV lists a tea word; OS 5 |
| FOO-33 | కాఫీ | kāphī | coffee (English loan) | col | Reason: common drink; OS 21 |
| FOO-34 | భోజనం | bhōjanaṁ | meal, lunch | neu / frm | WV; OS 11 |

## 5. Greetings and polite phrases (GRT)

| ID | Item | Romanization | Gloss | Register / region | Evidence |
|---|---|---|---|---|---|
| GRT-01 | నమస్కారం | namaskāraṁ | hello, greeting with respect | neu / frm | WV, OM; OS 1 |
| GRT-02 | నమస్తే | namastē | hello | neu | WV; OS 0 |
| GRT-03 | హలో | halō | hello (English loan; also on the phone) | col | Reason: common on the phone; OS 64 |
| GRT-04 | ఎలా ఉన్నారు? | elā unnāru? | How are you? (polite) | neu | LI, LE, OM; OS: phrase, not counted |
| GRT-05 | ఎలా ఉన్నావు? | elā unnāvu? | How are you? (to a friend or younger person) | col | LE (informal, for friends and family); OS: phrase, not counted |
| GRT-06 | బాగున్నాను | bāgunnānu | I am well. | neu | LE, OM; OS 0 |
| GRT-07 | ఏంటి సంగతి? | ēṁṭi saṁgati? | What is up? | col | LI, LE; OS: phrase, not counted |
| GRT-08 | ధన్యవాదాలు | dhanyavādālu | thank you (formal). OM spells it ధన్యవాదములు | frm | WV, OM; OS 239 |
| GRT-09 | థాంక్స్ | thāṁks | thanks (English loan) | col | WV, LI; OS 0 |
| GRT-10 | దయచేసి | dayacēsi | please | frm | WV, OM; OS 149 |
| GRT-11 | క్షమించండి | kṣamiṁcaṁḍi | sorry, excuse me (polite) | neu / frm | WV, LI, OM; OS 58 |
| GRT-12 | సారీ | sārī | sorry (English loan) | col | Reason: common in speech; OS 2 |
| GRT-13 | ఏమండీ | ēmaṁḍī | excuse me; to get attention | neu | LI; OS 0 |
| GRT-14 | అండి | aṁḍi | polite particle added to a sentence. "Sir, madam" is సార్ and మేడం (English loans) | neu | LI; OS 0 |
| GRT-15 | గారు | gāru | respect suffix after a name | neu | Reason: very common; no source yet; OS 0 |
| GRT-16 | స్వాగతం | svāgataṁ | welcome. OM has సుస్వాగతం | frm | OM; OS 30 |
| GRT-17 | శుభోదయం | śubhōdayaṁ | good morning | frm (print and TV; unverified in speech) | WV, OM; OS 0 |
| GRT-18 | శుభరాత్రి | śubharātri | good night | frm | WV, OM; OS 0 |
| GRT-19 | వెళ్లొస్తాను | veḷḷostānu | I will go and come back. Common way to say goodbye | col | OM (వెళ్ళొస్తాను); OS 0 |
| GRT-20 | ఉంటాను | uṁṭānu | I will go now (literally "I will stay"); goodbye on the phone | col | LI; OS 0 |
| GRT-21 | మళ్ళీ కలుద్దాం | maḷḷī kaluddāṁ | let us meet again | neu | LI; OS: phrase, not counted |
| GRT-22 | జాగ్రత్త | jāgratta | take care | neu | LI; OS 8 |
| GRT-23 | శుభాకాంక్షలు | śubhākāṁkṣalu | congratulations, best wishes | neu / frm | LI, OM; OS 0 |
| GRT-24 | పర్వాలేదు | parvālēdu | it is OK; no problem. Spoken variants: పర్లేదు, ఫరవాలేదు | col | Reason: very common reply; no source yet; OS 1 |

## 6. Everyday phrases (PHR)

| ID | Item | Romanization | Gloss | Register / region | Evidence |
|---|---|---|---|---|---|
| PHR-01 | నా పేరు ... | nā pēru ... | my name is ... | neu | WV, OM; OS: phrase, not counted |
| PHR-02 | మీ పేరు ఏంటి? | mī pēru ēṁṭi? | What is your name? | neu (polite) | LI, WV; OS: phrase, not counted |
| PHR-03 | నాకు తెలియదు | nāku teliyadu | I do not know. Spoken variant నాకు తెలీదు | neu / col | Reason: basic phrase; no source yet; OS: phrase, not counted |
| PHR-04 | నాకు తెలుసు | nāku telusu | I know | neu | LI (తెలుసా); OS: phrase, not counted |
| PHR-05 | నాకు అర్థం కాలేదు | nāku arthaṁ kālēdu | I did not understand | neu | WV, LI, OM; OS: phrase, not counted |
| PHR-06 | అర్థమైంది | arthamaiṁdi | I understood; it is clear | col | Reason: pair of the row above; OS 0 |
| PHR-07 | మళ్ళీ చెప్పండి | maḷḷī ceppaṁḍi | say it again, please | neu | LI, OM; OS: phrase, not counted |
| PHR-08 | నెమ్మదిగా మాట్లాడండి | nemmadigā māṭlāḍaṁḍi | speak slowly | neu | OM (దయచేసి నెమ్మదిగా మాట్లాడండి); OS: phrase, not counted |
| PHR-09 | తెలుగు వచ్చా? | telugu vaccā? | Do you know Telugu? | col | Reason: learner need; no source yet; OS: phrase, not counted |
| PHR-10 | ఇది ఎంత? | idi eṁta? | How much is this? | neu | LI, OM; OS: phrase, not counted |
| PHR-11 | ఎక్కడ ఉంది? | ekkaḍa uṁdi? | Where is it? | neu | LI; OS: phrase, not counted |
| PHR-12 | ఏంటి? | ēṁṭi? | what? Written variant ఏమిటి? | col / neu | SW; OS: phrase, not counted |
| PHR-13 | ఎందుకు? | eṁduku? | why? | neu | Reason: basic question word; OS: phrase, not counted |
| PHR-14 | ఎప్పుడు? | eppuḍu? | when? | neu | SW; OS: phrase, not counted |
| PHR-15 | ఎవరు? | evaru? | who? | neu | SW; OS: phrase, not counted |
| PHR-16 | ఎలా? | elā? | how? Variant ఎట్లా (region unverified) | neu | SW; OS: phrase, not counted |
| PHR-17 | ఏది? | ēdi? | which one? | neu | LI; OS: phrase, not counted |
| PHR-18 | ఏమైంది? | ēmaiṁdi? | What happened? What is wrong? | col | Reason: very common in film speech; no source yet; OS: phrase, not counted |
| PHR-19 | ఎన్ని గంటలు? | enni gaṁṭalu? | What time is it? (literally "how many hours") | col | LI (టైమ్ ఎంత అయింది is the other form); OS: phrase, not counted |
| PHR-20 | నాకు కావాలి | nāku kāvāli | I want, I need | neu | Reason: basic phrase; LI has కావాలా; OS: phrase, not counted |
| PHR-21 | నాకు వద్దు | nāku vaddu | I do not want | neu | Reason: pair of the row above; OS: phrase, not counted |
| PHR-22 | సరే | sarē | OK, fine, all right | neu | Reason: very common reply; no source yet; OS 321 |
| PHR-23 | అవును | avunu | yes. Variant ఔను; casual "avu" unverified | neu | WV; OS 873 |
| PHR-24 | కాదు | kādu | no, it is not | neu | SW, WV; OS 675 |
| PHR-25 | లేదు | lēdu | no, there is not | neu | SW, WV; OS 1207 |
| PHR-26 | ఆగండి | āgaṁḍi | wait, stop (polite) | neu | Reason: basic command; OS 19 |
| PHR-27 | ఆకలేస్తోంది | ākalēstōṁdi | I am hungry. Other spoken forms: ఆకలి వేస్తోంది, ఆకలవుతోంది. The textbook form ఆకలిగా ఉంది is neu / textbook | col | Reason: spoken forms from list-maker knowledge; ask the speaker; OS 0 |
| PHR-28 | బాగుంది | bāguṁdi | it is good, nice | neu | LI; OS 20 |
| PHR-29 | వెళ్దాం | veḷdāṁ | let us go. Variant వెళదాం | neu | LI; OS 1 |
| PHR-30 | అయిందా? | ayiṁdā? | Is it done? (అయిపోయిందా in LI) | col | LI; OS: phrase, not counted |
| PHR-31 | సహాయం చేయండి | sahāyaṁ cēyaṁḍi | please help. Spoken: సాయం చేయండి | neu / col | LI (సాయం), OM (సహాయం!); OS: phrase, not counted |
| PHR-32 | చాలా | cālā | very, many | neu | SW; OS 541 |
| PHR-33 | కొంచెం | koṁcem | a little | neu | LI; OS 8 |

## 7. Common verbs (VRB)

| ID | Item | Romanization | Gloss | Register / region | Evidence |
|---|---|---|---|---|---|
| VRB-01 | ఉండు | uṁḍu | to be, to stay, to live (place). Spoken: ఉన్నాను, ఉంది | neu | SW, LI; OS 8 |
| VRB-02 | వెళ్ళు | veḷḷu | to go | neu | LI; OS 14 |
| VRB-03 | వచ్చు | vaccu | to come. Imperative: రా | neu | SW; OS 1 |
| VRB-04 | చేయు | cēyu | to do, to make. Spoken stem: చెయ్యి | neu / col | LI; OS 6 |
| VRB-05 | తిను | tinu | to eat | neu | SW; OS 0 |
| VRB-06 | తాగు | tāgu | to drink | neu | SW; OS 0 |
| VRB-07 | చూడు | cūḍu | to see, to look, to watch. SW lists చూచు | neu | SW, LI; OS 6 |
| VRB-08 | విను | vinu | to hear, to listen | neu | SW; OS 0 |
| VRB-09 | చెప్పు | ceppu | to say, to tell | neu | SW; OS 18 |
| VRB-10 | అడుగు | aḍugu | to ask | neu | LI; OS 16 |
| VRB-11 | ఇవ్వు | ivvu | to give. Written: ఇచ్చు | neu | SW; OS 0 |
| VRB-12 | తీసుకొను | tīsukonu | to take. Imperative: తీసుకో | neu | LI (తీసుకుంటారా); OS 0 |
| VRB-13 | పెట్టు | peṭṭu | to put, to place; also "to serve food" | neu | Reason: very common; no source yet; OS 0 |
| VRB-14 | తెచ్చు | teccu | to bring. Spoken: తీసుకురా (come with). తేవు is doubtful | neu | Reason: basic verb; no source yet; OS 0 |
| VRB-15 | కొను | konu | to buy | neu | Reason: basic verb; OS 0 |
| VRB-16 | అమ్ము | ammu | to sell | neu | Reason: pair of the row above; OS 0 |
| VRB-17 | నడుచు | naḍucu | to walk. Spoken stem నడుస్తాను (unverified) | neu | SW; OS 0 |
| VRB-18 | పరిగెత్తు | parigettu | to run | neu | Reason: basic verb; OS 0 |
| VRB-19 | కూర్చొను | kūrconu | to sit. Imperative: కూర్చో | neu | SW; OS 0 |
| VRB-20 | నిలబడు | nilabaḍu | to stand | neu | SW; OS 0 |
| VRB-21 | పడుకొను | paḍukonu | to lie down, to sleep. Imperative: పడుకో | neu | SW; OS 0 |
| VRB-22 | నిద్రపోవు | nidrapōvu | to sleep | neu | SW; OS 0 |
| VRB-23 | లేచు | lēcu | to get up, to rise. Imperative: లే | neu | Reason: basic verb; OS 0 |
| VRB-24 | నవ్వు | navvu | to laugh, to smile | neu | SW; OS 16 |
| VRB-25 | ఏడ్చు | ēḍcu | to cry | neu | Reason: basic verb; OS 3 |
| VRB-26 | మాట్లాడు | māṭlāḍu | to speak, to talk | neu | WV, LI; OS 7 |
| VRB-27 | చదువు | caduvu | to read, to study | neu | Reason: learner need; OS 0 |
| VRB-28 | రాయు | rāyu | to write | neu | Reason: learner need; OS 0 |
| VRB-29 | నేర్చుకొను | nērcukonu | to learn | neu | Reason: learner need; OS 0 |
| VRB-30 | తెలుసు | telusu | to know (a fact, a person). Defective: no ordinary full conjugation | neu | LI (తెలుసా); OS 492 |
| VRB-31 | కావాలి | kāvāli | to need, to want. A modal with a fixed form | neu | LI (కావాలా); OS 9 |
| VRB-32 | నచ్చు | naccu | to please, to be liked (నాకు నచ్చింది) | neu | LI; OS 0 |
| VRB-33 | ఆడు | āḍu | to play | neu | SW; OS 0 |
| VRB-34 | పాడు | pāḍu | to sing | neu | SW; OS 0 |
| VRB-35 | వండు | vaṁḍu | to cook | neu | Reason: basic verb; OS 0 |
| VRB-36 | కడుగు | kaḍugu | to wash | neu | SW; OS 0 |
| VRB-37 | పిలుచు | pilucu | to call. Spoken: పిలుస్తాను | neu | Reason: basic verb; OS 0 |
| VRB-38 | ఆగు | āgu | to stop, to wait | neu | Reason: basic verb; OS 0 |
| VRB-39 | అవ్వు | avvu | to become, to happen (spoken of అగు) | col | Reason: very common helper verb; no source yet; OS 0 |
| VRB-40 | పో | pō | to go away (imperative పో; stem as in పోతాను). Spoken helper in అయిపోయింది | col | Reason: very common helper verb; no source yet; OS 0 |

## 8. Everyday words: time, places, colours, home (WRD)

| ID | Item | Romanization | Gloss | Register / region | Evidence |
|---|---|---|---|---|---|
| WRD-01 | నేను | nēnu | I | neu | SW; OS 4727 |
| WRD-02 | నువ్వు | nuvvu | you (to a friend or younger person) | col / neu | SW; OS 52 |
| WRD-03 | మీరు | mīru | you (polite or plural) | neu | SW; OS 5682 |
| WRD-04 | వాడు | vāḍu | he; that man. Can be rude to an elder. Written: అతను | col / neu | SW; OS 1 |
| WRD-05 | ఆమె | āme | she. ఆవిడ is the more polite form | neu | Reason: basic pronoun; no source yet; OS 560 |
| WRD-06 | వాళ్ళు | vāḷḷu | they (people) | neu | SW; OS 3 |
| WRD-07 | మనం | manaṁ | we, including the listener | neu | SW (మనము); OS 42 |
| WRD-08 | మేము | mēmu | we, not including the listener | neu | SW; OS 1298 |
| WRD-09 | ఇది | idi | this | neu | SW; OS 970 |
| WRD-10 | అది | adi | that | neu | SW; OS 624 |
| WRD-11 | ఇక్కడ | ikkaḍa | here | neu | SW; OS 732 |
| WRD-12 | అక్కడ | akkaḍa | there | neu | SW; OS 306 |
| WRD-13 | ఇల్లు | illu | house, home | neu | Reason: basic word; OS 11 |
| WRD-14 | గది | gadi | room | neu | Reason: basic word; OS 26 |
| WRD-15 | తలుపు | talupu | door | neu | Reason: basic word; OS 47 |
| WRD-16 | మంచం | maṁcaṁ | bed | neu | Reason: basic word; OS 21 |
| WRD-17 | ఊరు | ūru | town, village, home town | neu | Reason: basic word; OS 1 |
| WRD-18 | బడి | baḍi | school. Rural and Telangana use is stronger (unverified); స్కూలు is the urban loan | neu | Reason: basic word; OS 0 |
| WRD-19 | డబ్బు | ḍabbu | money | neu | Reason: basic word; OS 158 |
| WRD-20 | పని | pani | work, task | neu | LI; OS 187 |
| WRD-21 | రోజు | rōju | day | neu | WV; OS 156 |
| WRD-22 | ఉదయం | udayaṁ | morning. Colloquial పొద్దున్న (unverified) | neu | WV; OS 51 |
| WRD-23 | సాయంత్రం | sāyaṁtraṁ | evening | neu | WV, LI; OS 17 |
| WRD-24 | రాత్రి | rātri | night | neu | SW, WV; OS 141 |
| WRD-25 | ఇప్పుడు | ippuḍu | now | neu | WV; OS 502 |
| WRD-26 | ఇవాళ | ivāḷa | today (spoken). Written: ఈ రోజు | col | WV, LI; OS 0 |
| WRD-27 | రేపు | rēpu | tomorrow | neu | WV, LI; OS 35 |
| WRD-28 | నిన్న | ninna | yesterday | neu | WV; OS 7 |
| WRD-29 | ఎరుపు | erupu | red. Adjective form: ఎర్ర | neu | SW, WV; OS 11 |
| WRD-30 | నలుపు | nalupu | black. Adjective form: నల్ల | neu | SW, WV; OS 2 |
| WRD-31 | తెలుపు | telupu | white. Adjective form: తెల్ల | neu | SW, WV; OS 13 |
| WRD-32 | పచ్చ | pacca | green. Also ఆకుపచ్చ | neu | SW, WV; OS 1 |
| WRD-33 | పసుపు | pasupu | yellow (also turmeric) | neu | SW; OS 7 |
| WRD-34 | పెద్ద | pedda | big | neu | SW; OS 99 |
| WRD-35 | చిన్న | cinna | small | neu | SW; OS 91 |
| WRD-36 | కొత్త | kotta | new | neu | SW; OS 54 |
| WRD-37 | పాత | pāta | old (things) | neu | SW; OS 80 |
| WRD-38 | మంచి | maṁci | good | neu | SW; OS 368 |
| WRD-39 | వేడి | vēḍi | hot (to touch); heat | neu | Reason: basic word; LI has వేడిగా; OS 31 |
| WRD-40 | చలి | cali | cold (weather) | neu | Reason: basic word; OS 1 |

## Second pass (not in the 8 topic lists)

These items are known gaps or overflow. They do not count toward the limits. A later bead can take them.

- Body: navel బొడ్డు, armpit చంక, heel మడమ, sole అరికాలు, wrist మణికట్టు, elbow మోచేయి, brain మెదడు.
- Family: bridegroom పెళ్లికొడుకు, bride పెళ్లికూతురు, child బిడ్డ.
- Food: టిఫిన్ (tiffin, breakfast), బియ్యం (uncooked rice), చింతపండు (tamarind), కొబ్బరి (coconut), వంకాయ (brinjal), తేనె (honey).
- Greetings: హాయ్, బై, రండి, కూర్చోండి, అభినందనలు (OM lists it), పుట్టినరోజు శుభాకాంక్షలు (OM).
- Phrases: ఇక చాలు (that is enough).
- Verbs: పడు, ఎక్కు, దిగు, తెరుచు, మూయు, కొట్టు.
- Words: days of the week (ఆదివారం, సోమవారం, and so on), వారం, నెల, సంవత్సరం, కిటికీ, వంటగది, రోడ్డు, బస్సు, ఆసుపత్రి, గుడి, దుకాణం, స్కూలు, టైమ్, నీలం (blue), ఆవిడ.
- Numbers: lakh (లక్ష), crore (కోటి), ordinals (మొదటి, రెండవ); ON lists them, so a collector can take them.

## Gaps and risks

1. Frequency is weak. OS counts come from a small translated-subtitle corpus (about 113,000 words) and cover single words only. Run the list against IndicCorp v2 or teTenTen for a better count. Phrase rows have no count.
2. Rows with `Reason:` have no source yet. The collector must find one for each.
3. No film, news or social media source is cited yet.
4. The list is weak on Krishna District speech. Region is marked only where known.
5. Romanization is a working draft. Doubtful items are marked `(?)`.
6. Wikivoyage has known errors in its Telugu. Do not copy its spelling.
7. Kin paths in the family topic follow `docs/specs/kinship.md` in PR #30. That spec is a draft too.

## Open questions for the native speaker

The list maker did not create a review batch. Beads i3w.20 and i3w.25 handle batches. These questions are ready for them.

1. NUM-14 to NUM-21: do people say రెండొందలు or రెండు వందలు in speech? Is the short form used for money only?
2. Seed spelling errors: ON writes 30 as ముప్పై (seed ముపై), 70 as డెబ్బై (seed డెభై) and 90 as తొంభై (seed తొంబై). Do you agree? Is తొంబై also used in speech?
3. NUM-07: పంతొమ్మిది or పందొమ్మిది in speech?
4. FAM-09: is ఆడది rude, neutral or old-fashioned?
5. FAM-17 and FAM-23: are దోస్త్ and బామ్మ used in Krishna District?
6. FAM-22 (అత్త): is అత్త or అత్తయ్య used in speech, and for which relatives?
7. FAM-26 to FAM-29 and FAM-31, FAM-32: do మేనల్లుడు, మేనకోడలు, తోటికోడలు, బావమరిది and తోడల్లుడు cover the paths given? Does a woman say బావమరిది?
8. FOO-12 and FOO-27: is it చారు or రసం, and బంగాళదుంప or ఆలుగడ్డ, in your speech?
9. GRT-17: do people say శుభోదయం, or only the English phrase?
10. GRT-24: which is the usual form: పర్వాలేదు, పర్లేదు or ఫరవాలేదు?
11. PHR-27: which is normal for "I am hungry": ఆకలేస్తోంది, ఆకలి వేస్తోంది, ఆకలవుతోంది or ఆకలిగా ఉంది?
12. WRD-22: is పొద్దున్న the normal spoken word for "morning"?
13. WRD-18: is బడి or స్కూలు the normal word in Krishna District?
