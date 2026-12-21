# Check of the body entries (BOD-01 to BOD-18)

**Date:** 2026-12-20. **Bead:** OtherTongue-i3w.40. **Checker:** `linguist` agent.

This file records the result of the check. It is not a review batch. No entry is `native-verified`. The questions below go into the body batch (bead OtherTongue-6l7.97).

## Result

| Result | Count | Meaning |
|---|---|---|
| Agent-checked, no change to script, gloss or register | 9 | Script, gloss, register and spellings stay. |
| Agent-checked, casual spelling changed | 10 | A casual spelling is added or removed (see Changes). `te-meesam` also gets the American gloss spelling "mustache". |
| Agent-checked, source note corrected | 1 | `te-velu`. |
| **Total agent-checked** | **20** | The 19 new entries of bead OtherTongue-i3w.39, and the seed entry `te-bugga`. |
| Removed | 0 | No entry and no source record is removed. |

Two seed entries stay `draft`: `te-potta` and `te-chethi-vellu`. Each has an open batch row (B8-05 and B8-14, and B6-29) that asks the register or the choice of word. Bead i3w.39 only added synonym links to `te-potta` and `te-bugga`, and a source and question to `te-chethi-vellu`. `te-bugga` is agent-checked, because the speaker confirmed the spelling in batch 1 (A6) and two dictionary pages agree. It has one question, `pending-body-chempa-bugga`, which asks only which of చెంప and బుగ్గ people say. `te-veyyi` is a number entry. It is not in this check. Its question list also holds `pending-body-velu-thousands`, which only points at the same word వేలు.

All 18 core list rows BOD-01 to BOD-18 have an entry. BOD-11 is `te-velu`.

## How the check ran

- On 2026-12-20 the `linguist` agent read the 30 pinned Wiktionary revisions that the body entries cite (26 on en.wiktionary, 4 on te.wiktionary), through the Wiktionary API. It made two batched requests, one for each site. It paused between them and got no HTTP 429. Each gloss, plural, alternative form and synonym matches its page, with one exception (see Changes: `te-velu`).
- The agent read three of the cited story pages again (Eemaata 45749, 45662 and 45746) and looked for the word. Every word it looked for is on the page, in the form that the source note names. The collector had read the other pages on the same day. No new page and no other source was fetched.
- The agent checked each ISO 15919 form and casual romanization against [`romanization.md`](../../docs/specs/romanization.md). It found no wrong ISO 15919 value. The doubled consonants (గ్గ, ట్ట, త్త, మ్మ, ళ్ళ, డ్డ) and the long vowels follow the rules.
- It removed three casual spellings that break the rules (`cheempa`, `arachey`, `arachei`). It also removed the old-fashioned -amu spellings (`mukhamu`, `mohamu`, `raktamu`, `meesamu`, `gaddamu`), because section 5 rule 4 of the romanization spec keeps them out of `romanization_casual`. It added a few casual spellings that people type (th for త and ట, k for ఖ, chh for ఛ). The old spellings are not in `forms[]` either, because they have no script of their own to list. No other entry of this check has an -amu spelling.
- The region of every entry is empty. No source shows a region for these words. Differences between Telangana and Andhra are unknown, and no question asks about regional use.

## Changes

| ID | Change | Reason |
|---|---|---|
| `te-tala` | Added `thala` (and `thalalu` for the plural). | Rule 4.4.6: people type "th" for త. |
| `te-mukham` | Added `mukam`. Removed `mukhamu`, and `mohamu` from the colloquial form మొహం. | Table 4.3: "k" can stand for ఖ. Section 5 rule 4: no -amu spelling in `romanization_casual`. |
| `te-nuduru` | Added `nuduthi` to the oblique నుదుటి. | Table 4.3 (ṭ row): people type "th" for ట. |
| `te-chempa` | Removed `cheempa`. | Rule 4.4.3: do not list "ee" for a short ఎ. The ISO form is `ceṁpa`. |
| `te-aracheyi` | Removed `arachey` and `arachei`. Added `aracheyyi`. | No rule makes a word-final -y or -ei from యి. `aracheyyi` is the casual form of the accepted spelling అరచెయ్యి. |
| `te-chaati` | Added `chhaati`. | Table 4.3: the preferred form for ఛ is "chh". |
| `te-raktam` | Added `raktham`. Removed `raktamu`. | Rule 4.4.6: people type "th" for త. Section 5 rule 4: no -amu spelling. |
| `te-netturu` | Added `netthuru`. | Rule 4.4.6: people type "th" for త. |
| `te-meesam` | The gloss is now "mustache", with "moustache" second. Removed `meesamu`. | American spelling is first. The British spelling stays for search and typed answers. Section 5 rule 4: no -amu spelling. |
| `te-gaddam` | Removed `gaddamu`. | Section 5 rule 4: no -amu spelling. |
| `te-velu` | The note of the source `te-src-wikt-velu` is corrected, and the source now supports only "existence". | The cited revision says వేలు is a plural of వేయి and an alternative form of వ్రేలు. It gives no plural వేళ్ళు in the text and no form for this entry. The note said "one sense has the plural వేళ్ళు". The finger meaning rests on the batch 1 answer (B6) and on వ్రేలు. |
| `te-chethi-vellu` | The same source note and support are corrected. The entry stays `draft`. | Same reason. |
| `te-bugga`, `te-chempa` | Added the question `pending-body-chempa-bugga` to both. | The pair చెంప and బుగ్గ needs one answer from the speaker. |

The validator showed that `nooru`, as a casual spelling for నోరు, is already the casual spelling of `te-nooru` (the number 100). It is not added.

## Result for each entry

| BOD | ID | Result | Reason |
|---|---|---|---|
| 1 | `te-tala` | Agent-checked, spelling added | The dictionary and three stories support it. The dictionary gives the plural తలలు. |
| 2 | `te-mukham` | Agent-checked, spelling added and removed | The dictionary and two stories support ముఖం. Three more stories use the spoken మొహం. Open question: the headword and the register. |
| 3 | `te-chevi` | Agent-checked | The dictionary and two stories support it. The dictionary gives the plural చెవులు. |
| 4 | `te-noru` | Agent-checked | Two dictionary pages and three stories support it. The stories show the stem నోట్లో. The oblique నోటి is a normal form. Open question: the stem forms. |
| 5 | `te-naaluka` | Agent-checked | Only the dictionary supports it. It also gives the alternative form నాల్క. Open question: which form people use. |
| 6 | `te-gaddam` | Agent-checked, `gaddamu` removed | The dictionary and one story support it. The story shows only the beard. Open question: the chin sense. |
| 7 | `te-meesam` | Agent-checked, gloss spelling changed and `meesamu` removed | The dictionary and one story support it. Open question: the singular. |
| 8 | `te-nuduru` | Agent-checked, spelling added | The dictionary and three stories support it. The oblique నుదుటి is in all three. |
| 9 | `te-kanubomma` | Agent-checked | The dictionary and two stories support it. The dictionary gives the alternative form కనుబొమ. |
| 10 | `te-chempa` | Agent-checked, spelling removed | The dictionary and two stories support it. Open question: చెంప or బుగ్గ. |
| 11 | `te-velu` | Agent-checked, source note corrected | The batch 1 answer B6 gives one finger as వేలు. The dictionary says it is an alternative form of వ్రేలు. Open question: use alone and for a toe. |
| 12 | `te-aracheyi` | Agent-checked, spelling removed and added | Two te.wiktionary pages and two stories (the stem అరచేతి) support it. Open question: which spelling. |
| 13 | `te-chaati` | Agent-checked, spelling added | The dictionary and three stories support it. |
| 14 | `te-gunde` | Agent-checked | The dictionary and four stories support it. The stories also show the figurative uses. Open question: the figurative uses. |
| 15 | `te-veepu` | Agent-checked | Only the dictionary supports it. It marks ఈపు as slang. Open question: ఈపు. |
| 16 | `te-kadupu` | Agent-checked | The dictionary and four stories support it. The dictionary gives abdomen and pregnancy. Open question: the pregnancy sense and the womb sense. |
| 17 | `te-emuka` | Agent-checked | The dictionary and one story (the plural) support it. |
| 18 | `te-raktam` | Agent-checked, spelling added and removed | The dictionary and two stories support it. Open question: the register next to నెత్తురు. |
| 18 | `te-netturu` | Agent-checked, spelling added | Only the dictionary supports it. Open question: the register. |
| seed | `te-bugga` | Agent-checked, question added | Two dictionary pages agree (cheek, plural బుగ్గలు). Batch 1 A6 confirmed the spelling. |
| seed | `te-potta` | Stays `draft` | B8-05 and B8-14 ask the register and the choice with కడుపు. The te.wiktionary page also gives గర్భం as a meaning and a sentence with ఆమె పొట్టతో ఉంది. The linguist did not add a gloss. |
| seed | `te-chethi-vellu` | Stays `draft` | B6-29 asks the singular. Three stories support the plural వేళ్ళు. |

## Sources

Entries that rest on one source type only: `te-naaluka`, `te-veepu` and `te-netturu` (dictionary only, no real use found), and `te-aracheyi` (two te.wiktionary pages, and stories that show only the stem అరచేతి). Each of them has a question below. The two-source rule for high confidence is not met, so they are agent-checked and asked.

The en.wiktionary pages for ముఖం, గడ్డం, మీసం, నోరు, రక్తం and మొహం only say "alternative form of" and give no meaning. Their meaning rests on the headword page (ముఖము, గడ్డము, మీసము, నోఱు, రక్తము). The two pages of one word are one dictionary, not two independent sources. The entries do not count them twice.

## Forms

The new entries have plurals (`te-tala-plural`, `te-chevi-plural` and others). Where a story or the dictionary shows it, they have an oblique stem (నోటి, నుదుటి, అరచేతి, వేలి). The oblique forms of the other nouns (for example గుండెలో, ఎముకలో) follow the regular rules and are not listed. The vocative and other case forms are for the speaker to supply. No curriculum question covers noun forms yet. Bead OtherTongue-i3w.64 keeps them.

**Open decision on `te-velu`.** The plural `vēḷḷu` (వేళ్ళు) has the casual spelling `vellu`. The verb `te-vellu` (వెళ్ళు, "go") has the same casual spelling. The script differs (ేళ్ళు and ెళ్ళు), and the speaker typed "Chethi vellu" in the seed list. Until a native speaker says which spelling people type for fingers, the spelling `vellu` stays in `te-velu` and the validator warning for the pair stays. A quiz that asks for the finger shows the English or the script, so it can tell the two words apart. The list also holds `veellu` and `wellu`. The native speaker decides whether `vellu` stays. The row `pending-body-velu-thousands` does not ask this yet. Bead OtherTongue-6l7.97 should add a row for it.

## Questions for the native speaker

The rows are in order of doubt. The ID is in the `questions` field of each entry. The batch bead changes each ID to a batch row ID, and splits a row that asks more than one thing. There are 12 rows.

| Question ID | BOD | Current value | Question | Your answer |
|---|---|---|---|---|
| `pending-body-mukham-headword` | 2 | ముఖం, మొహం | Which do you say for "face": ముఖం or మొహం? Do you write ముఖం and say మొహం? Is మొహం only casual? | |
| `pending-body-netturu-register` | 18 | రక్తం, నెత్తురు | Do you say నెత్తురు in speech? Do you say it for the blood of an injury, and రక్తం for blood in a test or a hospital? Is నెత్తురు casual, neutral or old-fashioned? | |
| `pending-body-kadupu-pregnancy` | 16 | కడుపు | Do you say కడుపుతో ఉంది for "she is pregnant"? Is it polite, or do you say something else? Does కడుపు also mean "womb"? What does కడుపులో కాయ కాసింది mean in the cow sentence? | |
| `pending-body-velu-thousands` | 11 | వేలు | Is వేలు alone the word for one toe? How do you tell వేలు (finger or toe) from వేలు ("thousands")? (One finger is already answered in batch 1, B6.) | |
| `pending-body-chempa-bugga` | 10 | చెంప, బుగ్గ | Which do you say for "cheek": చెంప or బుగ్గ? Is చెంప only for a slap (చెంప దెబ్బ)? | |
| `pending-body-gaddam-chin` | 6 | గడ్డం | Does గడ్డం mean "chin" for you, or only "beard"? | |
| `pending-body-aracheyi-spelling` | 12 | అరచేయి, అరచెయ్యి | Which spelling do you write: అరచేయి or అరచెయ్యి? Do you say అరచేయి alone, or అరచేతి with another word? | |
| `pending-body-veepu-ipu` | 15 | వీపు | Is వీపు the everyday word for "back"? Do you say ఈపు, and is it slang? | |
| `pending-body-naaluka-nalka` | 5 | నాలుక | Do you say నాలుక or నాల్క? Is one more casual? | |
| `pending-body-gunde-figurative` | 14 | గుండె | Do you use గుండె for courage or feeling (for example in the stories)? Is that use casual or neutral? | |
| `pending-body-meesam-singular` | 7 | మీసం | Do you say the singular మీసం, or only the plural మీసాలు? | |
| `pending-body-noru-stem` | 4 | నోరు | Is the stem నోట్ల (as in నోట్లో) normal speech? Is నోటి normal for the oblique? | |

## Questions for the example sentences

Added by bead OtherTongue-6l7.112 (unit 9 body lessons). These 7 rows come from the example sentences of the lessons. The table above has 12 rows and stays unchanged. The sentences are agent-written and marked `agent-checked`.

| Question ID | Example | Current value | Question | Your answer |
|---|---|---|---|---|
| `pending-body-noppi-phrasing` | `te-ex-body-head-hurts` and 6 more | నాకు తల నొప్పిగా ఉంది. | Do you say నాకు తల నొప్పిగా ఉంది for "my head hurts"? Do you leave out నాకు (for example వేలు నొప్పిగా ఉంది)? Is there a more common way to say it? | |
| `pending-body-blood-coming-phrasing` | `te-ex-body-blood-coming` | రక్తం వస్తోంది. | Do you say రక్తం వస్తోంది for "it is bleeding"? Is there a more common way to say it? | |
| `pending-body-open-mouth-phrasing` | `te-ex-body-open-mouth` | నోరు తెరవండి. | Do you say నోరు తెరవండి for "open your mouth" (polite)? Is there a more common verb or phrase? | |
| `pending-body-whisper-ear-register` | `te-ex-body-whisper-ear` | చెవిలో చెప్పు. | Is చెవిలో చెప్పు casual, neutral or rude? Would you say it to a friend? | |
| `pending-body-whisper-ear-gloss` | `te-ex-body-whisper-ear` | చెవిలో చెప్పు. | Does చెవిలో చెప్పు mean "whisper it in my ear"? Do you use the word "whisper" for it, or is it "tell it in the ear"? | |
| `pending-body-wash-face-register` | `te-ex-body-wash-face` | ముఖం కడుక్కో. | Is ముఖం కడుక్కో casual, neutral or formal? Do you say ముఖం or మొహం in this sentence? | |
| `pending-body-nothing-happened` | `te-ex-body-nothing-happened` | ఏమీ కాలేదు. | Do you say ఏమీ కాలేదు for "nothing happened, I am fine"? Is there a more common way to say it? | |

## Already asked in a batch

These entries have an open batch row, and the entry keeps it.

| Entry | Batch row | Why |
|---|---|---|
| `te-potta` | B8-05 | Asks the register of పొట్ట. |
| `te-potta` | B8-14 | Asks which word people use for "stomach" (పొట్ట or కడుపు). It covers the choice for `te-kadupu`. The new row `pending-body-kadupu-pregnancy` asks only the pregnancy sense. |
| `te-chethi-vellu` | B6-29 | Asks if people say చేతి వేలు for one finger. `pending-body-velu-thousands` asks only about the toe and the word వేలు ("thousands"). |
| `te-kaali-vellu` | B6-30 | A seed entry, not in this check. It asks the same for the toe. |

## Not asked here

These 6 entries have no question. Bead OtherTongue-6l7.97 must add a row for each of these entries that a lesson uses. Bead OtherTongue-i3w.52 (the gate G1 report) also needs a native check of every entry that a lesson uses. Until then, the lessons ship only in an alpha pack as draft lessons.

| Entry | Sources that agree |
|---|---|
| `te-tala` | Wiktionary and three stories (Eemaata) |
| `te-chevi` | Wiktionary and two stories (Eemaata) |
| `te-nuduru` | Wiktionary and three stories (Eemaata) |
| `te-kanubomma` | Wiktionary and two stories (Eemaata) |
| `te-chaati` | Wiktionary and three stories (Eemaata) |
| `te-emuka` | Wiktionary and one story (Eemaata) |

The rows BOD-10 and BOD-11 in [`core-entry-list.md`](core-entry-list.md) still carry their own open questions. That file is unchanged. The rows `pending-body-chempa-bugga` and `pending-body-velu-thousands` above cover the same entries.
