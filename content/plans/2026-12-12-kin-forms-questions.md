# Seed kin entries: open questions for review batch 3

**Date:** 2026-12-12. **Bead:** OtherTongue-i3w.23. **For:** bead OtherTongue-i3w.25, which makes the batch 3 sheet.

This file is not a review batch. Bead i3w.25 moves these rows into a batch file in `content/review/`.

## What the data holds now

The 29 kin words of the seed list have `forms[]` (plural, call form, and the stem before an ending). The linguist agent wrote the forms and the casual spellings. No form is verified. All 29 records stay `draft`.

A record names its question in `questions` with the ID in the first column.

## Questions, most doubtful first

| ID | Question | Current value | Proposal | Your answer |
|---|---|---|---|---|
| pending-kin-plural-maridi | How do you say "my husband's younger brothers" (more than one మరిది)? | మరుదులు | మరుదులు. Also మరిదిలు? | |
| pending-kin-plural-pinni | More than one పిన్ని: పిన్నులు or పిన్నిలు? | both | పిన్నిలు in speech (guess) | |
| pending-kin-plural-babai | More than one బాబాయ్: బాబాయిలు or బాబాయులు? | both | బాబాయిలు in speech (guess) | |
| pending-kin-plural-chelli | More than one చెల్లి: what do you say? | చెల్లెళ్ళు | చెల్లెళ్ళు. Also చెల్లిళ్ళు or చెల్లులు? | |
| pending-kin-plural-kuthuru | More than one కూతురు: కూతుళ్ళు or కూతుర్లు? Is one of them casual? | కూతుళ్ళు neutral, కూతుర్లు casual | Keep both | |
| pending-kin-call-no-form | Do you call these people by the family word, and how does it sound: కొడుకు, కూతురు, కోడలు, మనవడు, మనమరాలు, మరదలు, మరిది, భర్త, మొగుడు, భార్య? Write "name only" if you use the name. | no call form in the data | name only, except in jokes or songs (guess) | |
| pending-kin-call-long | When you call out, do you say తమ్ముడూ, అల్లుడూ, చెల్లీ, పిన్నీ? Is బాబాయ్ the same when you call him? | the four long forms; no call form for బాబాయ్ | All four are used | |
| pending-kin-address-nonrelative | Do you say అన్న, అక్క and అమ్మ to people who are not family (for example a shop worker)? | the meanings give family only | Yes, add this meaning | |
| pending-kin-main-maradalu | What do you type first: "maradhalu" (as in your list) or "maradalu"? | maradhalu | maradhalu | |
| pending-kin-retroflex-dh | Does anyone type "dh" for డ, for example "kodhuku" or "alludhu"? | not accepted | Do not accept | |
| pending-kin-bh-b | Is "barya" or "bartha" (no h) normal typing for భార్య and భర్త? | accepted | Keep | |

## Questions that other places already hold

Do not add a second row for these.

| Topic | Where it is asked |
|---|---|
| "th" or "t", double letters, long vowels, and the main spelling of తాతయ్య, అత్తయ్య, పెద్దనాన్న | R17a to R17d in [`romanization.md`](../../docs/specs/romanization.md) section 9 |
| Spelling of మొగుడు (the list has a different vowel sign) | R10, and `pending-mogudu-spelling` |
| "babai" or "babayi", and which of బాబాయ్ and బాబాయి is standard | R3 |
| Is బావా the word, or the call form of బావ? | Batch 2 row B2-16a |
| Is మరిది also a man's younger sister's husband? (Telugu Wiktionary says so) | Batch 2 row B2-02a |
| Register of మొగుడు, and use of భర్త in speech | Batch 2 row B2-11 |
| Which of మనవరాలు and మనమరాలు is more common | Batch 2 row B2-10b |

## Batch 3 must also ask

Batch 3 must ask for each kin word whether people say it to the person, or only about the person (`kin-use`). See ADR-0008 section 10.

## Not asked (confirm list)

These forms follow the regular pattern. Ask only if there is time, as one "ok" row for each group.

- Plural with లు (17 words): అమ్మలు, నాన్నలు, అక్కలు, అన్నలు, అన్నయ్యలు, తాతయ్యలు, అమ్మమ్మలు, నానమ్మలు, మామయ్యలు, అత్తయ్యలు, పెద్దనాన్నలు, పెద్దమ్మలు, వదినలు, బావలు, కొడుకులు, భార్యలు, భర్తలు.
- Plural with ళ్ళు (7 words): తమ్ముళ్ళు, అల్లుళ్ళు, మొగుళ్ళు, మనవళ్ళు, మనమరాళ్ళు, కోడళ్ళు, మరదళ్ళు.
- The stem before an ending (8 words): తమ్ముడి, అల్లుడి, మొగుడి, మనవడి, మనమరాలి, కోడలి, మరదలి, కూతురి.
- Call form with a long last vowel: అమ్మా, నాన్నా, అక్కా, అన్నా, అన్నయ్యా, తాతయ్యా, అమ్మమ్మా, నానమ్మా, మామయ్యా, అత్తయ్యా, పెద్దనాన్నా, పెద్దమ్మా, వదినా, బావా.

## Not in this pass

The data has 4 kin words that are not in the seed list: బావమరిది, ఆడపడుచు, మనవరాలు and తాత. They have no forms yet (bead OtherTongue-y2i3). Batch 3 must not leave them out.

## Sources

The records cite Wiktionary and Telugu Wiktionary pages (read on 2026-12-12), in `content/te/sources/`. Some Wiktionary plurals look machine-made (for example అల్లులు, చెల్లులు, మొగులు). The data does not use them.
