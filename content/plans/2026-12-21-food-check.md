# Check of the food and drink entries (FOO-01 to FOO-34)

**Date:** 2026-12-21. **Bead:** OtherTongue-i3w.42. **Checker:** `linguist` agent.

This file records the result of the check. It is not a review batch. No entry is `native-verified`. The questions below go into the food and eating batch (bead OtherTongue-6l7.91).

## Result

| Result | Count | Meaning |
|---|---|---|
| Agent-checked, spelling or main spelling changed | 10 | The main script of one entry changes, and an accepted spelling is added to nine (see Changes). The gloss of three of these entries also changes. |
| Agent-checked, gloss changed | 7 | The gloss list changes. Script stays. |
| Agent-checked, casual spelling added | 3 | Only the list of typed spellings grows. |
| Agent-checked, no change to script, gloss or romanization | 14 | The note and the sources are new or longer. |
| **Total agent-checked** | **34** | All entries of bead OtherTongue-i3w.41. |
| Removed | 0 | No entry and no source record is removed. |

Every entry except మిర్చి (`te-mirchi`) cites two pages: one TV9 Telugu page that shows the word in use, and one Wiktionary page. The entry `te-kooragayalu` cites two TV9 pages and one Wiktionary page. మిర్చి has no dictionary page, so it rests on one TV9 page. The Telugu Wiktionary pages of చికెన్ and రొట్టె give English translations and no Telugu definition.

## How the check ran

- On 2026-12-21 the `linguist` agent read `robots.txt` of tv9telugu.com. It does not block the article paths. The agent then read the 14 cited TV9 pages again with curl (step 3 of the `fetch-source` skill) and looked for each word in the form of its entry. Every page has the word. Two pages have only an inflected form: the page of `te-kooragayalu` (కూరగాయలతో) and the page of `te-chepa` (చేపల). For `te-kooragayalu`, the agent added a second TV9 page, the chili price article, which has the plain plural.
- The agent read the pinned English Wiktionary revision of నీళ్లు again (the one cited source). It then read 28 other English Wiktionary pages and 8 Telugu Wiktionary pages through the Wiktionary API. Each page is now a source record with its revision number. English Wiktionary has no page for ఇడ్లీ, దోశ, రొట్టె, చికెన్, బిర్యానీ, మిర్చి or టమాటా. Telugu Wiktionary fills the gap for all of these except మిర్చి and టమాటా. English Wiktionary has the spelling టమోటా.
- No Ling page was fetched, and no new Ling citation is made.
- The agent checked each ISO 15919 value and each casual romanization against the rules of [`romanization.md`](../../docs/specs/romanization.md). No ISO value was wrong. The one ISO value that changes (`te-neellu`) changes because its main script changes.
- The agent added no spelling with one letter for a double consonant. A few added spellings write a long vowel with one letter or drop an aspirate: `nillu`, `kaphi`, `tamota`, `bojanam`, `mansam`. They follow the typing habits in the rules. Batch questions R17b and R17c ask the speaker about such spellings once for all words, and the answer can remove them. Other added spellings use different letters (for example `idly`, `biriyani`, `tomato`).
- The old note "Meaning and romanization need review" is replaced on every entry by a note about what the sources say.

## Changes

| ID | Change | Reason |
|---|---|---|
| `te-neellu` | Main script is now నీళ్ళు (ISO `nīḷḷu`). నీళ్లు (ISO `nīḷlu`) is an accepted spelling. Casual list is `neellu`, `nillu`. | The core list and the other ళ్ళ words (కళ్ళు, గోళ్ళు) use ళ్ళ. The example sentence `te-ex-request-give-water` already uses నీళ్ళు with `neellu` and `nillu`. TV9 and English Wiktionary use నీళ్లు, so that spelling stays accepted. Both spellings are one word. |
| `te-annam` | Gloss is "cooked rice" and "food". Accepted spelling అన్నము added. | Wiktionary gives food and boiled rice for అన్నము. |
| `te-bhojanam` | Gloss is "meal" and "food". Accepted spelling భోజనము and casual spelling `bojanam` added. | Wiktionary gives food, meal and eating. The core gloss "lunch" is not in Wiktionary. |
| `te-kaaram` | Gloss is "chili powder" and "spiciness". Accepted spelling కారము added. | Wiktionary gives pungent taste, spiciness and spice. Only the TV9 recipe page uses it for chili powder, so `pending-food-kaaram-powder` asks. |
| `te-bangaladumpa` | Accepted spelling బంగాళాదుంప and casual spelling `bangaaladumpa` added. Region note added. | English Wiktionary has the long spelling and labels the word as mainly North Andhra. Telugu Wiktionary has the headword spelling. |
| `te-biryani` | Accepted spelling బిర్యాని and casual spelling `biriyani` added. | Telugu Wiktionary has the short-vowel spelling. |
| `te-idli` | Accepted spelling ఇడ్లి and casual spelling `idly` added. | Telugu Wiktionary has pages for both spellings. |
| `te-dosha` | Accepted spelling దోసె and casual spelling `dosha` added. | Telugu Wiktionary has a page for దోసె that gives దోశ as the meaning. |
| `te-maamsam` | Accepted spelling మాంసము and casual spellings `maamsam`, `mansam` added. | Wiktionary marks మాంసం as an alternative form of మాంసము. People type the anusvara as m or n (rule 4.3). |
| `te-tamata` | Accepted spelling టమోటా and casual spellings `tomato`, `tamota` added. | English Wiktionary has టమోటా. People type the English spelling, as for `te-doctor`. |
| `te-chaaru` | Gloss adds "thin spiced soup". Casual spelling `chaaru` added. The region note cites the TV9 మజ్జిగ చారు page (Andhra style) and the title of the TV9 పప్పుచారు page (Andhra Pappu Charu). | Wiktionary gives soup and rasam. TV9 uses the word for a buttermilk soup and for a dal dish. |
| `te-koora` | Gloss adds "vegetable". | Wiktionary gives herb, vegetables in general and curry. |
| `te-mirchi` | Gloss is "chili", "chili pepper". | The gloss adds "chili pepper". One TV9 page uses మిర్చి in పచ్చి మిర్చి (green chili). |
| `te-pachchadi` | Gloss is "chutney", "pickle". Casual spelling `pachchadi` added. | Wiktionary gives both. The TV9 page uses the word for a stored onion pickle. |
| `te-pappu` | Gloss is "dal", "lentils", "split pulses". Region note added. | Wiktionary gives a split pulse of any kind. |
| `te-perugu` | Gloss is "curd", "yogurt". | Wiktionary gives curd and yogurt. |
| `te-rotte` | Gloss is "flatbread", "bread". | Telugu Wiktionary gives the English translations bread and loaf. TV9 uses it in జొన్న రొట్టె (jowar flatbread). The spelling `roti` is not added, because రోటీ is a different word. `pending-food-rotte-meaning` asks. |
| `te-chicken` | Casual spelling `chiken` added. | The ISO form is `ciken`. |
| `te-coffee` | Casual spellings `kaphi`, `kaafi` added. | They follow the unit table for ఫ and ā. |
| `te-tee` | Casual spelling `tee` added. | It follows the unit table for ī. |

## Result for each entry

| FOO | ID | Result | Reason |
|---|---|---|---|
| 01 | `te-annam` | Agent-checked, gloss and spelling | TV9 and Wiktionary support it. Open question: does it mean a meal. |
| 02 | `te-neellu` | Agent-checked, main spelling | TV9 and two Wiktionary pages support it. Two spellings, one word. Open questions: the main spelling, and నీళ్ళు or నీరు. |
| 03 | `te-paalu` | Agent-checked | TV9 shows the form in use. Wiktionary gives the meaning. |
| 04 | `te-perugu` | Agent-checked, gloss | TV9 and Wiktionary support it. The same spelling is also a verb, which is not covered. |
| 05 | `te-majjiga` | Agent-checked | TV9 and Wiktionary support it. |
| 06 | `te-neyyi` | Agent-checked | TV9 and Wiktionary support it. |
| 07 | `te-uppu` | Agent-checked | TV9 shows the form in use. Wiktionary gives the meaning. |
| 08 | `te-kaaram` | Agent-checked, gloss and spelling | TV9 and Wiktionary support it. Open question: does it mean chili powder. |
| 09 | `te-panchadara` | Agent-checked | TV9 and Wiktionary support it. చక్కెర is another word, and is not collected. |
| 10 | `te-noone` | Agent-checked | TV9 and Wiktionary support it. |
| 11 | `te-pappu` | Agent-checked, gloss | TV9 and Wiktionary support it. Open question: raw pulse or cooked dish. |
| 12 | `te-chaaru` | Agent-checked, gloss | TV9 and Wiktionary support it. Open questions: the word for rasam (B3-12), and the dishes it names. |
| 13 | `te-koora` | Agent-checked, gloss | TV9 shows the form in use. Wiktionary gives the meaning. |
| 14 | `te-kooragayalu` | Agent-checked | Two TV9 pages and Wiktionary support it. The source of the first check had only a form with a case ending. |
| 15 | `te-rotte` | Agent-checked, gloss | TV9 shows the form in use. Telugu Wiktionary gives English translations only. Open question: the meaning and the word roti. |
| 16 | `te-idli` | Agent-checked, spelling | TV9 and Telugu Wiktionary support it. Open question: the spelling. |
| 17 | `te-dosha` | Agent-checked, spelling | TV9 and Telugu Wiktionary support it. Open question: the spelling. |
| 18 | `te-pachchadi` | Agent-checked, gloss | TV9 and Wiktionary support it. Open question: the difference from ఊరగాయ. |
| 19 | `te-ooragaya` | Agent-checked | TV9 and Wiktionary support it. Wiktionary lemma uses the old letter ఱ, which the course does not use. |
| 20 | `te-biryani` | Agent-checked, spelling | TV9 and Telugu Wiktionary support it. The sources differ on the final vowel. Open question: the spelling. |
| 21 | `te-guddu` | Agent-checked | TV9 and Wiktionary support it. Wiktionary also gives eyeball and (North Andhra) coconut. |
| 22 | `te-chepa` | Agent-checked | TV9 and Wiktionary support it. |
| 23 | `te-maamsam` | Agent-checked, spelling | TV9 and Wiktionary support it. |
| 24 | `te-chicken` | Agent-checked, casual spelling | TV9 and a Telugu Wiktionary page (no definition) support the form. Open question: the word people use. |
| 25 | `te-ullipaya` | Agent-checked | TV9 and Wiktionary support it. |
| 26 | `te-tamata` | Agent-checked, spelling | TV9 and English Wiktionary (with ో) support it. Open question: the spelling. |
| 27 | `te-bangaladumpa` | Agent-checked, spelling | TV9, English Wiktionary and Telugu Wiktionary support it. Region words differ. B3-11 asks the word. |
| 28 | `te-mirchi` | Agent-checked, gloss | Only TV9 supports it. No dictionary page. Open question: the words for chili. |
| 29 | `te-pandu` | Agent-checked | TV9 and Wiktionary support it. The plural is పండ్లు. |
| 30 | `te-aratipandu` | Agent-checked | TV9 and Wiktionary support it. |
| 31 | `te-mamidipandu` | Agent-checked | TV9 and Wiktionary support it. |
| 32 | `te-tee` | Agent-checked, casual spelling | TV9 and Wiktionary support it. |
| 33 | `te-coffee` | Agent-checked, casual spelling | TV9 and Wiktionary support it. |
| 34 | `te-bhojanam` | Agent-checked, gloss and spelling | TV9 and Wiktionary support it. Open question: the register. |

## Register and region

All 34 entries keep the register `neutral`. The core list marks చికెన్, టీ, కాఫీ and మిర్చి as colloquial. The news pages use all four in plain text and headlines, so the agent kept `neutral`. The question `pending-food-chicken-word` asks if people say చికెన్ or కోడి మాంసం. భోజనం is the only word that may be more formal than its everyday partner (అన్నం), and `pending-food-bhojanam-register` asks it.

Three entries have region notes: `te-bangaladumpa` (the three potato words), `te-pappu` (the Rayalaseema meaning of the plural) and `te-chaaru` (Andhra style). The first two come from Wiktionary. The third comes from the TV9 మజ్జిగ చారు page and the title of the TV9 పప్పుచారు page. The regions list stays empty, because the region values of the schema do not have North Andhra. The seed speaker speaks the Krishna District dialect, so a Rayalaseema question or a North Andhra question needs another speaker.

## Forms

No entry has `forms[]`. Most words here are nouns with a regular plural (పండు, పండ్లు; చేప, చేపలు; గుడ్డు, గుడ్లు; టీ, టీలు; రొట్టె, రొట్టెలు). The pages show the plurals, but the check does not add them.

## Questions for the native speaker

The rows are in order of doubt. The ID is in the `questions` field of each entry. The batch bead changes each ID to a batch row ID. It also splits a row that asks more than one thing. There are 15 rows here and 2 rows that batch 3 already asks.

| Question ID | FOO | Current value | Question | Your answer |
|---|---|---|---|---|
| `pending-food-neellu-spelling` | 02 | నీళ్ళు (main), నీళ్లు (accepted) | Which spelling of "water" do you write: నీళ్ళు or నీళ్లు? | |
| `pending-food-neellu-neeru` | 02 | నీళ్ళు | Do you say నీళ్ళు or నీరు in speech? Is నీరు only written? | |
| `pending-food-chaaru-meaning` | 12 | చారు = rasam, thin spiced soup | Does చారు mean only the thin soup, or also a thicker dal dish such as పప్పుచారు? | |
| `pending-food-annam-meal` | 01 | cooked rice, food | Does అన్నం also mean a meal or food? For example, do you ask "అన్నం తిన్నావా?" to mean "Have you eaten?" | |
| `pending-food-kaaram-powder` | 08 | కారం = chili powder, spiciness | Does కారం mean chili powder, the spicy taste, or both? Do you say కారం for the powder? | |
| `pending-food-rotte-meaning` | 15 | రొట్టె = flatbread, bread | Does రొట్టె mean a flatbread, a loaf of bread, or both? Do you say రొట్టె or రోటీ for a flatbread? | |
| `pending-food-pappu-meaning` | 11 | dal, lentils, split pulses | Does పప్పు mean the raw split pulse, the cooked dal dish, or both? | |
| `pending-food-pachchadi-pickle` | 18 | chutney, pickle | What is the difference between పచ్చడి and ఊరగాయ? Can పచ్చడి mean a pickle that you store? | |
| `pending-food-mirchi-words` | 28 | మిర్చి = chili | Which word do you say for a chili: మిర్చి, మిరపకాయ or something else? Which word for a green chili? | |
| `pending-food-dosha-spelling` | 17 | దోశ (main), దోసె (accepted) | Which spelling of "dosa" do you write: దోశ or దోసె? | |
| `pending-food-idli-spelling` | 16 | ఇడ్లీ (main), ఇడ్లి (accepted) | Which spelling of "idli" do you write: ఇడ్లీ or ఇడ్లి? | |
| `pending-food-biryani-spelling` | 20 | బిర్యానీ (main), బిర్యాని (accepted) | Which spelling of "biryani" do you write: బిర్యానీ, బిర్యాని or బిరియానీ? | |
| `pending-food-tamata-spelling` | 26 | టమాటా (main), టమోటా (accepted) | Which spelling of "tomato" do you write: టమాటా or టమోటా? | |
| `pending-food-bhojanam-register` | 34 | భోజనం = meal, food | Do you say భోజనం in everyday speech, or is it more polite or formal than అన్నం? | |
| `pending-food-chicken-word` | 24 | చికెన్ = chicken | For chicken meat, do you say చికెన్ or కోడి మాంసం? For the curry, do you say చికెన్ కూర or కోడి కూర? | |

### Already asked in batch 3

Batch 3 ([`2026-12-15-batch3.md`](../review/2026-12-15-batch3.md)) already asks these two points. No native speaker has answered them yet. The `questions` field of each entry holds the batch 3 row ID.

| Entry | Batch 3 row | Why |
|---|---|---|
| `te-bangaladumpa` | B3-11 | Asks which Telugu word the speaker uses for "potato". It covers బంగాళదుంప, ఆలుగడ్డ and ఉర్లగడ్డ. |
| `te-chaaru` | B3-12 | Asks which Telugu word the speaker uses for a thin, peppery tamarind soup. It covers చారు and రసం. `pending-food-chaaru-meaning` asks the other point, the dishes that the word names. |

No review sheet was changed.

## Not asked here

These 19 entries have no question. For each of them, a TV9 page shows the form in use, and a Wiktionary page gives the meaning. A lesson that uses one of these entries still needs a row in the batch before gate G3 (bead OtherTongue-6l7.91). Until then the lesson ships only in an alpha pack, as a draft lesson.

| Entry | Form in use, and meaning |
|---|---|
| `te-paalu` | Form: TV9. Meaning: English Wiktionary. |
| `te-perugu` | Form: TV9. Meaning: English Wiktionary. |
| `te-majjiga` | Form: TV9. Meaning: English Wiktionary. |
| `te-neyyi` | Form: TV9. Meaning: English Wiktionary. |
| `te-uppu` | Form: TV9. Meaning: English Wiktionary. |
| `te-panchadara` | Form: TV9. Meaning: English Wiktionary. |
| `te-noone` | Form: TV9. Meaning: English Wiktionary. |
| `te-koora` | Form: TV9. Meaning: English Wiktionary. |
| `te-kooragayalu` | Form: two TV9 pages. Meaning: English Wiktionary. |
| `te-ooragaya` | Form: TV9. Meaning: English Wiktionary. |
| `te-guddu` | Form: TV9. Meaning: English Wiktionary. |
| `te-chepa` | Form: TV9. Meaning: English Wiktionary. |
| `te-maamsam` | Form: TV9. Meaning: English Wiktionary. |
| `te-ullipaya` | Form: TV9. Meaning: English Wiktionary. |
| `te-pandu` | Form: TV9. Meaning: English Wiktionary. |
| `te-aratipandu` | Form: TV9. Meaning: English Wiktionary. |
| `te-mamidipandu` | Form: TV9. Meaning: English Wiktionary. |
| `te-tee` | Form: TV9. Meaning: English Wiktionary. |
| `te-coffee` | Form: TV9. Meaning: English Wiktionary. |

Deferred: none. Every doubtful row fits in the 15 rows above.
