# Seed entries that are not family words: open questions for review batch 3

**Date:** 2026-12-12. **Bead:** OtherTongue-i3w.24. **For:** bead OtherTongue-i3w.25, which makes the batch 3 sheet.

This file is not a review batch. Bead i3w.25 moves these rows into a batch file in `content/review/`. The family words have their own file, [`2026-12-12-kin-forms-questions.md`](2026-12-12-kin-forms-questions.md).

## What the data holds now

This pass covers 52 records: the 51 seed words and phrase that are not family words, and ఒకటి. The speaker named ఒకటి in batch 1 C1 with the seed word ఒక్కటి. The 52 records have 41 `forms[]` items. There are 28 plurals, 10 oblique forms (used before another noun or an ending) and 3 short forms. Batch 1 confirmed 7 of the plurals. The linguist agent wrote the other 34 forms and the casual spellings. This pass added a second Telugu spelling to 5 of the 7 confirmed plurals. So their answers no longer cover them ([ADR-0008](../../docs/adr/0008-content-schema.md) section 10, change rule 4). `pending-other-ok-plural` asks them again. All 52 records stay `draft`.

Batch 3 must ask about every seed word, form and register ([ADR-0008](../../docs/adr/0008-content-schema.md) section 10). So all rows in the two tables below are required. A row that does not fit in one batch goes to the next batch. That batch is required too.

Some rows ask 2 or 3 things. Bead i3w.25 splits each of them when it makes the batch. It writes one row for each aspect, and it follows the row rules of the [`content-batch`](../../.claude/skills/content-batch/SKILL.md) skill. So it adds the `Category` and `Choices` columns, and it does not copy the "Current value" and "Proposal" columns.

Brackets show the main casual spelling in the data. The R numbers are rows of [`romanization.md`](../../docs/specs/romanization.md) section 9. A **spelling check** asks only this: is something in the spelling in brackets wrong for you? It does not ask a point that another row asks. These points are:

- th or t, and d or dh (R17a)
- double letters (R17b)
- long vowels (R17c)
- ai or ayi (R3)
- w or v (R9)
- b or bh (`pending-te-casual-dh-bh`)

If an answer to one of these changes a main spelling, the data and the brackets change too.

R4 proposes that "yanabai" (80) is a source spelling only. The data has "yanabai" as the main spelling. Where R4 and this file differ, bead i3w.25 uses the proposal of this file: "yanabai" stays the main spelling until the speaker answers. This file does not change `romanization.md`.

## Questions about one point each, most doubtful first

A record names its row in `questions` with the ID in the first column.

| ID | Question | Current value | Proposal | Your answer |
|---|---|---|---|---|
| pending-te-casual-dh-bh | The first word list typed these with "b" where the Telugu has భ: నలభై "nalabai", యాభై "yaabai", ఎనభై "yanabai". Do you type "b" or "bh"? This row is about "b" and "bh" only. | nalabai, yaabai, yanabai are the main spellings. The "bh" spellings are accepted. | Keep "b" as the main spelling and accept "bh" | |
| pending-te-thombai-variant | 90: do you write తొంబై, తొంభై or both? | తొంబై (thombai). తొంభై is accepted. The dictionary that we read has only తొంభై. | తొంబై, with తొంభై also accepted | |
| pending-other-plural-hand | How do you say more than one చెయ్యి: చేతులు or చెయ్యులు? | చేతులు (chethulu). One dictionary page gives చెయ్యులు. Two give చేతులు. | చేతులు only | |
| pending-other-plural-eye | For "eyes", do you say anything other than కళ్ళు, for example కండ్లు or కనులు? If you do, say who uses it, or if it is for songs and books. | కళ్ళు (kallu). Dictionaries also give కండ్లు, కనులు and కన్నులు. | Add no other form unless you use it | |
| pending-eyelash-eyelid | Does కనురెప్ప (kanu reppa) mean the eyelash, the eyelid or both? | "eyelash" (the word list). Telugu Wiktionary describes the eyelid. | The eyelid. An eyelash has another word (no source). | |
| pending-nadumu-gloss | Does నడుము (nadumu) mean the lower back, the waist or both? | "lower back", "waist" | Both | |
| pending-bujam-arm | Does బుజం (bujam) mean only "shoulder", or also "arm"? | "shoulder". One dictionary page gives a word for "arm" as a synonym. | Only "shoulder" | |
| pending-other-nadumu-short | Do you say నడుం (nadum) in speech for నడుము? | నడుం is in the data as a short form. No cited page gives it. | Yes | |
| pending-potta-kadupu | When do you say పొట్ట (potta) and when కడుపు? Is పొట్ట casual? | పొట్ట, neutral: "stomach", "belly". One dictionary marks it informal. | పొట్ట is neutral everyday speech, mostly for the outside of the belly | |
| pending-paadham-register | Is పాదం (paadham) the everyday word for "foot", or a formal one? Do you say కాలు for the foot? | పాదం, neutral. The data keeps this value until you answer. | కాలు in daily talk. పాదం is more formal. This agrees with `pending-other-gloss-wide`. | |
| pending-pallu-fruits | Can పళ్ళు (pallu) also mean "fruits"? Do you say పండ్లు for "teeth"? | పళ్ళు = teeth. Batch 1 B2 asked about fruits. The answer "correct" may not cover that part. English Wiktionary also gives పండ్లు for teeth. | Yes, పళ్ళు can mean fruits. పండ్లు for teeth is not used in your speech. | |
| pending-other-plural-thorn | More than one ముల్లు: ముళ్ళు or ముండ్లు? | ముళ్ళు (mullu). Telugu Wiktionary gives ముళ్లు. English Wiktionary gives ముండ్లు. | ముళ్ళు only | |
| pending-mullu-typing | Do you type both ముల్లు (one thorn) and ముళ్ళు (thorns) as "mullu"? | "mullu" for both. Quizzes accept it for both. | Yes | |
| pending-kaalu-kallu | Do you type కాళ్ళు ("legs") as "kallu", the same letters as కళ్ళు ("eyes")? | కాళ్ళు is "kaallu" only. "kallu" is not accepted for "legs". | No, "kaallu" | |
| pending-chethi-velu-singular | For one finger, do you say చేతి వేలు (chethi velu)? | చేతి వేలు: "finger" | Yes. వేలు alone is also said. | |
| pending-kaali-velu-singular | For one toe, do you say కాలి వేలు (kaali velu)? | కాలి వేలు: "toe" | Yes | |
| pending-te-nuvvu-ante-gloss | Is నువ్వు అంటే నాకు చాలా ఇష్టం (nuvvu ante naku chala istam) right in Telugu? What is the best English: "I like you very much", "I really love you" or another? Also do the spelling check. | "I like you very much (romantic)" | The Telugu is right. Keep the English. | |
| pending-te-nuvvu-register | Who can you say నువ్వు అంటే నాకు చాలా ఇష్టం to? Is it casual talk? | neutral (no source for the register). The data keeps this value until you answer. | Casual, because it uses నువ్వు | |
| pending-te-ammayi-abbayi-meaning | Do అమ్మాయి (ammayi) and అబ్బాయి (abbayi) also mean a young woman and a young man, or a daughter and a son? | "girl", "boy" | Yes, all of these | |
| pending-other-call-boy-girl | What do you call out to a girl or a boy, for example అమ్మాయ్ or అబ్బాయ్? | No call form in the data | అమ్మాయ్ and అబ్బాయ్ (no source) | |
| pending-other-plural-boy-girl | More than one: అమ్మాయిలు or అమ్మాయులు? అబ్బాయిలు or అబ్బాయులు? | అమ్మాయిలు (ammayilu), అబ్బాయిలు (abbayilu). One dictionary gives the forms with యు. | The forms with యి only | |
| pending-other-no-plural | Do you ever use a plural of జుట్టు (hair on the head), బంగారం (gold), వెండి (silver) or చర్మం (skin), for example జుట్లు? | No plural in the data | No | |
| pending-te-aidu-ayidu | 5: do you write ఐదు or అయిదు? | ఐదు (aidu). అయిదు is accepted. | ఐదు. అయిదు is also written. | |
| pending-other-plural-lips | For "lips", do you say పెదాలు, పెదవులు or both? | పెదాలు (pedaalu, batch 1 B5), పెదవులు (pedavulu) | Both | |
| pending-other-gloss-wide | Do these words mean both things: చెయ్యి (cheyyi) "hand" and "arm"; కాలు (kaalu) "leg" and "foot"; గొంతు (gonthu) "throat" and "voice"? | Both meanings are in the data | Yes for all three | |
| pending-other-before-noun | Before a noun, do you say ఒక (oka) for "a" or "one", and ఒక్క (okka) for "only one"? If a lesson asks "one", is ఒక also a right answer? | The data holds ఒక as a form of ఒకటి and ఒక్క as a form of ఒక్కటి. One dictionary gives ఒక్క as another form of ఒక. | Yes to both | |
| pending-other-nuta | Before another number, do you say నూట for 100, as in నూట ఒకటి (101)? | నూట (noota) is a form of నూరు. No cited page gives it. | Yes, also when you say వంద for 100 alone | |

## Rows that cover many words

No record names these rows. Each row names every word or form that it covers. Write "ok", or write the fix next to each wrong item.

| ID | Question | Current value | Proposal | Your answer |
|---|---|---|---|---|
| pending-other-ok-body | Is the Telugu of each word right, is the English right, and is each word normal everyday speech (not casual, formal or old-fashioned)? Also do the spelling check. Other rows ask these points, so do not answer them here: the English of కనురెప్ప (`pending-eyelash-eyelid`) and of నడుము (`pending-nadumu-gloss`), "arm" for బుజం (`pending-bujam-arm`), భ or బ in బుజం (R5), and how formal పాదం (`pending-paadham-register`) and పొట్ట (`pending-potta-kadupu`) are. | చెయ్యి (cheyyi) hand, arm; కాలు (kaalu) leg, foot; జుట్టు (juttu) hair on the head; కన్ను (kannu) eye; కనురెప్ప (kanu reppa) eyelash; ముక్కు (mukku) nose; బుగ్గ (bugga) cheek; మెడ (meda) neck; గొంతు (gonthu) throat, voice; చేతి వేలు (chethi velu) finger; గోరు (goru) nail; బుజం (bujam) shoulder; తొడ (thoda) thigh; మోకాలు (mokalu) knee; కాలి వేలు (kaali velu) toe; పాదం (paadham) foot; పొట్ట (potta) stomach, belly; నడుము (nadumu) lower back, waist; పెదవి (pedavi) lip; పన్ను (pannu) tooth; చర్మం (charmam) skin | Yes. Each word that this row asks about is neutral. | |
| pending-other-ok-numbers | Is each Telugu number word right for its number, and is it normal everyday speech? Also do the spelling check. For తొంబై, do not answer about the Telugu spelling (`pending-te-thombai-variant`). For ఒకటి, ఒక్కటి, వంద and నూరు, you already said what they mean (batch 1 C1 and C3), so do not answer about the English. | ఒకటి (okati) 1, ఒక్కటి (okkati) 1, రెండు (rendu) 2, మూడు (moodu) 3, నాలుగు (nalugu) 4, ఐదు (aidu) 5, ఆరు (aaru) 6, ఏడు (edu) 7, ఎనిమిది (yenimidhi) 8, తొమ్మిది (thommidhi) 9, పది (padhi) 10, పదకొండు (padakondu) 11, పన్నెండు (pannendu) 12, ఇరవై (iravai) 20, ముప్పై (muppai) 30, నలభై (nalabai) 40, యాభై (yaabai) 50, అరవై (aravai) 60, డెబ్బై (debbai) 70, ఎనభై (yanabai) 80, తొంబై (thombai) 90, వంద (vanda) 100, నూరు (nooru) 100. | Yes | |
| pending-other-ok-things | Is the Telugu and the English of each word right, and is each word normal everyday speech? Also do the spelling check. | అబ్బాయి (abbayi) boy, అమ్మాయి (ammayi) girl, ఆకు (aaku) leaf, పువ్వు (puvvu) flower, ముల్లు (mullu) thorn, బంగారం (bangaram) gold, వెండి (vendi) silver | Yes, all neutral | |
| pending-other-ok-plural | Is each plural and its English right, and is it normal everyday speech? Also do the spelling check. You confirmed కళ్ళు, పళ్ళు, మోకాళ్ళు, చేతి వేళ్ళు and కాలి వేళ్ళు in batch 1. For these five, say only if something is wrong. | ఆకులు (aakulu) leaves, బుగ్గలు (buggalu) cheeks, బుజాలు (bujalu) shoulders, గొంతులు (gonthulu) throats or voices, కాళ్ళు (kaallu) legs or feet, కనురెప్పలు (kanu reppalu) eyelashes, మెడలు (medalu) necks, ముక్కులు (mukkulu) noses, నడుములు (nadumulu) waists, పాదాలు (paadaalu) feet, పొట్టలు (pottalu) stomachs, పువ్వులు (puvvulu) flowers, పూలు (poolu) flowers, తొడలు (thodalu) thighs, వందలు (vandalu) hundreds, కళ్ళు (kallu) eyes, పళ్ళు (pallu) teeth, మోకాళ్ళు (mokallu) knees, చేతి వేళ్ళు (chethi vellu) fingers, కాలి వేళ్ళు (kaali vellu) toes | Yes. For కనురెప్పలు, the English follows `pending-eyelash-eyelid`. | |
| pending-other-ok-oblique | Is each form right before another noun or an ending, as in "కంటి డాక్టర్" ("eye doctor")? Is the English right, and is it normal everyday speech? Also do the spelling check. | చేతి (chethi) hand, కాలి (kaali) leg, మోకాలి (mokali) knee, కంటి (kanti) eye, పంటి (panti) tooth, గోటి (goti) nail, చేతి వేలి (chethi veli) finger, కాలి వేలి (kaali veli) toe, బంగారు (bangaru) gold | Yes | |
| pending-other-ok-forms | Other rows ask which of these forms you use. For each one that you use: is the Telugu right, is the English right, and is it normal everyday speech or casual, formal or old-fashioned? Also do the spelling check. | చేతులు (chethulu) hands or arms, ముళ్ళు (mullu) thorns, అమ్మాయిలు (ammayilu) girls, అబ్బాయిలు (abbayilu) boys, పెదాలు (pedaalu) lips, పెదవులు (pedavulu) lips, గోర్లు (gorlu) nails, గోళ్ళు (gollu) nails, నూట (noota) "a hundred and" before another number, నడుం (nadum) lower back or waist, ఒక (oka) "one" or "a" before a noun, ఒక్క (okka) "only one" before a noun | Yes. గోర్లు is casual. All the others are normal everyday speech. | |
| pending-other-ok-alt-script | Do people also write each of these? | డెబ్భై (70), నాల్గు (4), భుజాలు (shoulders), కళ్లు, పళ్లు, కాళ్లు, మోకాళ్లు, ముళ్లు, గోళ్లు, చేతి వేళ్లు, కాలి వేళ్లు | Yes. The app accepts them and does not show them first. | |

## Questions that other places already hold

Do not add a second row for these. Some records name an ID of the first column. Bead i3w.25 changes each such ID to the batch row ID of the place in the third column.

| ID on a record | Topic | Where it is asked |
|---|---|---|
| `spec-rom-R5` | బుజం or భుజం | R5 |
| `spec-rom-R13` | చెయ్యి and చేయి, and how to type each | R13 |
| `spec-rom-R16` | గోర్లు or గోళ్ళు for "nails" | R16. `pending-other-ok-forms` has the spelling check of both. |
| `pending-te-ishtam-spelling` | "istam" or "ishtam" | R6 (batch 1 C7) |
| `pending-te-mupai-rom` | "mupai" with one p | R17b |
| `pending-te-yanabai-rom` | "yanabai" for ఎనభై | R4. The "b" is in `pending-te-casual-dh-bh`. See the note on R4 above. |
| `spec-rom-R17a` | "th" or "t", "d" or "dh" (for example "gonthu", "padhi") | R17a |
| none | double letters, long vowels | R17b and R17c |
| none | "okathi" for ఒకటి | R1 |
| none | "edu", "eedu" or "yedu" for ఏడు | R2 |
| none | ai, ayi or ay at the end of a number | R3 |
| none | "remdu" for రెండు | R7 |
| none | "w" for వ (for example "wendi") | R9 |
| none | Is కనురెప్ప one word or two? | R12 |
| none | 30 ముప్పై and 70 డెబ్బై in the core entry list, question 2 | Batch 1 A5 and A12 answered them. Its third part (90) is `pending-te-thombai-variant`. |

## Not asked

| Left out | Count | Why |
|---|---|---|
| The English of ఒకటి, ఒక్కటి, వంద and నూరు | 4 words | Batch 1 C1 and C3 confirmed it. The records hold that evidence. |
| The casual spellings that are not the main one | all lists | R3, R9, R17a to R17c and `pending-te-casual-dh-bh` ask the rules that make them. |

`pending-other-ok-body`, `pending-other-ok-numbers` and `pending-other-ok-things` name the 51 words. With the phrase, they are the 52 records. The 41 forms are in three rows: 20 in `pending-other-ok-plural`, 9 in `pending-other-ok-oblique` and 12 in `pending-other-ok-forms`. So each word and each form has a row for its Telugu, its English, its register and its main casual spelling, except for the rows of the table above. Where one of these points has its own row, the long row says so.

## Not in this pass

- The words ఇద్దరు, ముగ్గురు, నలుగురు and ఐదుగురు (people counts) are separate entries of the core entry list (NUM-23 to NUM-26). Bead i3w.35 collects them.
- The list rows NUM-29 (ఒక) and NUM-11 (నూట) are forms in this data now. Bead i3w.35 should not make new lexemes for them.
- వంద has no "w" spelling ("wanda"), because [`romanization.md`](../../docs/specs/romanization.md) section 4.6 uses it as an example of a spelling that is not listed. If the answer to R9 is yes, add it and change that example.
- No record has a region claim. No page that we read for these words names a region.

## Sources

The records cite Wiktionary and Telugu Wiktionary pages (read on 2026-12-12), in `content/te/sources/`. Some pages give a plural that the data does not use (అబ్బాయులు, అమ్మాయులు, చెయ్యులు, ముండ్లు, జుట్లు). No cited page gives these forms: the plurals అమ్మాయిలు and బుజాలు, the short form నడుం, the oblique forms పంటి, గోటి, చేతి వేలి and కాలి వేలి, and నూట.
