# Seed entries that are not family words: open questions for review batch 3

**Date:** 2026-12-12. **Bead:** OtherTongue-i3w.24. **For:** bead OtherTongue-i3w.25, which makes the batch 3 sheet.

This file is not a review batch. Bead i3w.25 moves these rows into a batch file in `content/review/`. The family words have their own file, [`2026-12-12-kin-forms-questions.md`](2026-12-12-kin-forms-questions.md).

## What the data holds now

This pass covers 52 records: the 51 seed words and phrase that are not family words, and ఒకటి. The speaker named ఒకటి in batch 1 C1 with the seed word ఒక్కటి. The 52 records have 41 `forms[]` items: 28 plurals, 10 stems before an ending and 3 short forms. Batch 1 confirmed 7 of the plurals. The linguist agent wrote the other 34 forms and the casual spellings. This pass added a second Telugu spelling to 5 of the 7 confirmed plurals, so their answers no longer cover them ([ADR-0008](../../docs/adr/0008-content-schema.md) section 10, change rule 4). `pending-other-ok-plural` asks them again. All 52 records stay `draft`.

Batch 3 must ask about every seed word, form and register ([ADR-0008](../../docs/adr/0008-content-schema.md) section 10). So all rows in the two tables below are required. A row that does not fit in one batch goes to the next batch, and that batch is required too.

Brackets show the main casual spelling in the data. The R numbers are rows of [`romanization.md`](../../docs/specs/romanization.md) section 9. A **spelling check** asks only this: is something in the spelling in brackets wrong for you? It does not ask a point that another row asks: th or t and d or dh (R17a), double letters (R17b), long vowels (R17c), ai or ayi (R3), w or v (R9) and b or bh (`pending-te-casual-dh-bh`). If an answer to one of these changes a main spelling, the data and the brackets change too.

## Questions about one point each, most doubtful first

A record names its row in `questions` with the ID in the first column.

| ID | Question | Current value | Proposal | Your answer |
|---|---|---|---|---|
| pending-te-casual-dh-bh | The first word list typed these with "b" where the Telugu has భ: నలభై "nalabai", యాభై "yaabai", ఎనభై "yanabai". Do you type "b" or "bh"? This row is about "b" and "bh" only. | nalabai, yaabai, yanabai are the main spellings. The "bh" spellings are accepted. | Keep "b" as the main spelling and accept "bh" | |
| pending-te-thombai-variant | 90: do you write తొంబై, తొంభై or both? | తొంబై (thombai). తొంభై is accepted. The dictionary that we read has only తొంభై. | తొంబై, with తొంభై also accepted | |
| pending-other-plural-hand | How do you say more than one చెయ్యి: చేతులు or చెయ్యులు? | చేతులు (chethulu). One dictionary page gives చెయ్యులు. Two give చేతులు. | చేతులు only | |
| pending-other-plural-eye | For "eyes", do you say anything other than కళ్ళు, for example కండ్లు or కనులు? If you do, say who uses it, or if it is for songs and books. | కళ్ళు (kallu). Dictionaries also give కండ్లు, కనులు and కన్నులు. | Add no other form unless you use it | |
| pending-eyelash-eyelid | Does కనురెప్ప (kanu reppa) mean the eyelash, the eyelid or both? | "eyelash" (the word list). One dictionary describes the eyelid. | The eyelid. An eyelash has another word (no source). | |
| pending-nadumu-gloss | Does నడుము (nadumu) mean the lower back, the waist or both? | "lower back", "waist" | Both | |
| pending-other-nadumu-short | Do you say నడుం (nadum) in speech for నడుము? | నడుం is in the data as a short form. No cited page gives it. | Yes | |
| pending-potta-kadupu | When do you say పొట్ట (potta) and when కడుపు? Is పొట్ట casual? | పొట్ట, neutral: "stomach", "belly". One dictionary marks it informal. | పొట్ట is neutral everyday speech, mostly for the outside of the belly | |
| pending-paadham-register | Is పాదం (paadham) the everyday word for "foot", or a formal one? Do you say కాలు for the foot? | పాదం, neutral | కాలు in daily talk. పాదం is more formal. This row and `pending-other-gloss-wide` agree on కాలు. | |
| pending-pallu-fruits | Can పళ్ళు (pallu) also mean "fruits"? Do you say పండ్లు for "teeth"? | పళ్ళు = teeth | Yes, పళ్ళు can mean fruits. పండ్లు for teeth is not used in your speech (no source). | |
| pending-other-plural-thorn | More than one ముల్లు: ముళ్ళు or ముండ్లు? | ముళ్ళు (mullu). Telugu Wiktionary gives ముళ్లు. English Wiktionary gives ముండ్లు. | ముళ్ళు only | |
| pending-chethi-velu-singular | For one finger, do you say చేతి వేలు (chethi velu)? | చేతి వేలు: "finger" | Yes. వేలు alone is also said. | |
| pending-kaali-velu-singular | For one toe, do you say కాలి వేలు (kaali velu)? | కాలి వేలు: "toe" | Yes | |
| pending-te-nuvvu-ante-gloss | Is నువ్వు అంటే నాకు చాలా ఇష్టం (nuvvu ante naku chala istam) right in Telugu? What is the best English: "I like you very much", "I really love you" or another? Also do the spelling check. | "I like you very much (romantic)" | The Telugu is right. Keep the English. | |
| pending-te-nuvvu-register | Who can you say నువ్వు అంటే నాకు చాలా ఇష్టం to? Is it casual talk? | neutral (no source for the register) | Casual, because it uses నువ్వు | |
| pending-te-ammayi-abbayi-meaning | Do అమ్మాయి (ammayi) and అబ్బాయి (abbayi) also mean a young woman and a young man, or a daughter and a son? | "girl", "boy" | Yes, all of these | |
| pending-other-call-boy-girl | What do you call out to a girl or a boy, for example అమ్మాయ్ or అబ్బాయ్? | No call form in the data | అమ్మాయ్ and అబ్బాయ్ (no source) | |
| pending-other-plural-boy-girl | More than one: అమ్మాయిలు or అమ్మాయులు? అబ్బాయిలు or అబ్బాయులు? | అమ్మాయిలు (ammayilu), అబ్బాయిలు (abbayilu). One dictionary gives the forms with యు. | The forms with యి only | |
| pending-other-no-plural | Do you ever use a plural of జుట్టు (hair on the head), బంగారం (gold), వెండి (silver) or చర్మం (skin), for example జుట్లు? | No plural in the data | No | |
| pending-te-aidu-ayidu | 5: do you write ఐదు or అయిదు? | ఐదు (aidu). అయిదు is accepted. | ఐదు. అయిదు is also written. | |
| pending-other-plural-lips | For "lips", do you say పెదాలు, పెదవులు or both? | పెదాలు (pedaalu, batch 1 B5), పెదవులు (pedavulu) | Both | |
| pending-other-gloss-wide | Do these words mean both things: చెయ్యి (cheyyi) "hand" and "arm"; కాలు (kaalu) "leg" and "foot"; గొంతు (gonthu) "throat" and "voice"? | Both meanings are in the data | Yes for all three | |
| pending-other-before-noun | Before a noun, do you say ఒక (oka) for "a" or "one", and ఒక్క (okka) for "only one"? If a lesson asks "one", is ఒక also a right answer? | ఒక is a form of ఒకటి. ఒక్క is a form of ఒక్కటి. | Yes to both | |
| pending-other-nuta | Before another number, do you say నూట for 100, as in నూట ఒకటి (101)? | నూట (noota) is a form of నూరు. No cited page gives it. | Yes, also when you say వంద for 100 alone | |

## Rows that cover many words

No record names these rows. Each row names every word or form that it covers. Write "ok", or write the fix next to each wrong item.

| ID | Question | Current value | Proposal | Your answer |
|---|---|---|---|---|
| pending-other-ok-body | Is the Telugu and the English of each word right, and is each word normal everyday speech (not casual, formal or old-fashioned)? Also do the spelling check. For చెయ్యి, బుజం, పాదం, పొట్ట, నడుము and కనురెప్ప, answer here only for the spelling check. Other rows ask the rest. | చెయ్యి (cheyyi) hand, కాలు (kaalu) leg, జుట్టు (juttu) hair on the head, కన్ను (kannu) eye, కనురెప్ప (kanu reppa) eyelash, ముక్కు (mukku) nose, బుగ్గ (bugga) cheek, మెడ (meda) neck, గొంతు (gonthu) throat, చేతి వేలు (chethi velu) finger, గోరు (goru) nail, బుజం (bujam) shoulder, తొడ (thoda) thigh, మోకాలు (mokalu) knee, కాలి వేలు (kaali velu) toe, పాదం (paadham) foot, పొట్ట (potta) stomach, నడుము (nadumu) lower back, పెదవి (pedavi) lip, పన్ను (pannu) tooth, చర్మం (charmam) skin | Yes. Each word that this row asks about is neutral. | |
| pending-other-ok-numbers | Is each number word right, and is it normal everyday speech? Also do the spelling check. For తొంబై, do not answer about the Telugu spelling (`pending-te-thombai-variant`). For 1 and 100, do only the spelling check. | ఒకటి (okati) 1, ఒక్కటి (okkati) 1, రెండు (rendu) 2, మూడు (moodu) 3, నాలుగు (nalugu) 4, ఐదు (aidu) 5, ఆరు (aaru) 6, ఏడు (edu) 7, ఎనిమిది (yenimidhi) 8, తొమ్మిది (thommidhi) 9, పది (padhi) 10, పదకొండు (padakondu) 11, పన్నెండు (pannendu) 12, ఇరవై (iravai) 20, ముప్పై (muppai) 30, నలభై (nalabai) 40, యాభై (yaabai) 50, అరవై (aravai) 60, డెబ్బై (debbai) 70, ఎనభై (yanabai) 80, తొంబై (thombai) 90, వంద (vanda) 100, నూరు (nooru) 100. | Yes | |
| pending-other-ok-things | Is the Telugu and the English of each word right, and is each word normal everyday speech? Also do the spelling check. | అబ్బాయి (abbayi) boy, అమ్మాయి (ammayi) girl, ఆకు (aaku) leaf, పువ్వు (puvvu) flower, ముల్లు (mullu) thorn, బంగారం (bangaram) gold, వెండి (vendi) silver | Yes, all neutral | |
| pending-other-ok-plural | Is each plural right and normal speech? Also do the spelling check. You confirmed కళ్ళు, పళ్ళు, మోకాళ్ళు, చేతి వేళ్ళు and కాలి వేళ్ళు in batch 1. Say only if something is wrong. | ఆకులు (aakulu), బుగ్గలు (buggalu), బుజాలు (bujalu), గొంతులు (gonthulu), కాళ్ళు (kaallu, legs), కనురెప్పలు (kanu reppalu), మెడలు (medalu), ముక్కులు (mukkulu), నడుములు (nadumulu), పాదాలు (paadaalu), పొట్టలు (pottalu), పువ్వులు (puvvulu), పూలు (poolu), తొడలు (thodalu), వందలు (vandalu), కళ్ళు (kallu), పళ్ళు (pallu), మోకాళ్ళు (mokallu), చేతి వేళ్ళు (chethi vellu), కాలి వేళ్ళు (kaali vellu) | Yes | |
| pending-other-ok-stem | Is each form right before another noun or an ending, as in "కంటి డాక్టర్"? Also do the spelling check. | చేతి (chethi), కాలి (kaali), మోకాలి (mokali), కంటి (kanti), పంటి (panti), గోటి (goti), చేతి వేలి (chethi veli), కాలి వేలి (kaali veli), బంగారు (bangaru) | Yes | |
| pending-other-ok-alt-script | Do people also write each of these? | డెబ్భై (70), నాల్గు (4), కళ్లు, పళ్లు, కాళ్లు, మోకాళ్లు, ముళ్లు, గోళ్లు, చేతి వేళ్లు, కాలి వేళ్లు | Yes. The app accepts them and does not show them first. | |

## Questions that other places already hold

Do not add a second row for these. Where a record names an ID in the first column, bead i3w.25 changes that ID to the batch row ID of the place in the third column.

| ID on a record | Topic | Where it is asked |
|---|---|---|
| `spec-rom-R5` | బుజం or భుజం | R5 |
| `spec-rom-R13` | చెయ్యి and చేయి, and how to type each | R13 |
| `spec-rom-R16` | గోర్లు or గోళ్ళు for "nails" | R16 |
| `pending-te-ishtam-spelling` | "istam" or "ishtam" | R6 (batch 1 C7) |
| `pending-te-mupai-rom` | "mupai" with one p | R17b |
| `pending-te-yanabai-rom` | "yanabai" for ఎనభై | R4. The "b" is in `pending-te-casual-dh-bh`. |
| none | "th" or "t", "d" or "dh" (for example "gonthu", "padhi"), double letters, long vowels | R17a to R17c |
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
| Is ఒకటి, ఒక్కటి, వంద and నూరు normal everyday speech? | 4 words | Batch 1 C1 says that ఒకటి and ఒక్కటి differ only by preference or pronunciation. C3 says that వంద and నూరు are both common. `pending-other-ok-numbers` asks only their spelling check. |

No seed word and no form is left out. The 52 records are the 51 words in the three `ok` rows for words, and the phrase. The 41 forms are: 20 in `pending-other-ok-plural`, 9 in `pending-other-ok-stem`, and 12 with a row of their own or an R row (చేతులు, అబ్బాయిలు, అమ్మాయిలు, ముళ్ళు, పెదాలు, పెదవులు, గోర్లు, గోళ్ళు, నూట, నడుం, ఒక, ఒక్క).

## Not in this pass

- The words ఇద్దరు, ముగ్గురు, నలుగురు and ఐదుగురు (people counts) are separate entries of the core entry list (NUM-23 to NUM-26). Bead i3w.35 collects them.
- The list rows NUM-29 (ఒక) and NUM-11 (నూట) are now forms here. Bead i3w.35 should not make new lexemes for them.
- వంద has no "w" spelling ("wanda"), because [`romanization.md`](../../docs/specs/romanization.md) section 4.6 uses it as an example of a spelling that is not listed. If the answer to R9 is yes, add it and change that example.
- No record has a region claim. No page that we read for these words names a region.

## Sources

The records cite Wiktionary and Telugu Wiktionary pages (read on 2026-12-12), in `content/te/sources/`. Some pages give a plural that the data does not use (అబ్బాయులు, అమ్మాయులు, చెయ్యులు, ముండ్లు, జుట్లు). No cited page gives the plurals అమ్మాయిలు and బుజాలు, the short form నడుం, the stems పంటి, గోటి, చేతి వేలి and కాలి వేలి, or the form నూట.
