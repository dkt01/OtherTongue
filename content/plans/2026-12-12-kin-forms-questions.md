# Seed kin entries: open questions for review batch 3

**Date:** 2026-12-12. **Bead:** OtherTongue-i3w.23. **For:** bead OtherTongue-i3w.25, which makes the batch 3 sheet.

This file is not a review batch. Bead i3w.25 moves these rows into a batch file in `content/review/`.

## What the data holds now

The 29 kin words of the seed list have 58 `forms[]` items of the kinds `plural`, `vocative` (call form) and `oblique` (stem before an ending). The linguist agent wrote the forms and the casual spellings. No form is verified. All 29 records stay `draft`.

Batch 3 must ask about every seed word, form and register ([ADR-0008](../../docs/adr/0008-content-schema.md) section 10). So all rows in the two tables below are required. A row that does not fit in one batch goes to the next batch, and that batch is required too.

Brackets show the main casual spelling in the data. The R numbers are rows of [`romanization.md`](../../docs/specs/romanization.md) section 9. A **spelling check** asks only this: is something in the spelling in brackets wrong for you? It does not ask a point that another row asks: th or t, d or dh, double letters and long vowels (R17a to R17c), the spelling of తాతయ్య, అత్తయ్య and పెద్దనాన్న (R17d), ai or ayi (R3), w or v (R9), the spelling of మొగుడు (R10) and bh or b (`pending-kin-bh-b`). If an answer to one of these changes a main spelling, the data and the brackets change too. Batch 3 does not ask the spelling check of the seven `pending-kin-plural-*` rows and of `pending-kin-call-long`. Bead OtherTongue-i3w.64 keeps it. The rows of the second table that need it say so.

The record of మొగుడు has the seed spelling మెుగుడు (R10). This file writes మొగుడు.

## Questions about one point each, most doubtful first

A record names its row in `questions` with the ID in the first column.

| ID | Question | Current value | Proposal | Your answer |
|---|---|---|---|---|
| pending-kin-plural-maridi | How do you say "my husband's younger brothers" (more than one మరిది)? | మరుదులు (marudulu) | మరుదులు. Also మరిదిలు? | |
| pending-kin-plural-alludu | How do you say more than one అల్లుడు? | అల్లుళ్ళు (allullu). English Wiktionary gives అల్లులు. | అల్లుళ్ళు | |
| pending-kin-plural-mogudu | How do you say more than one మొగుడు? | మొగుళ్ళు (mogullu). English Wiktionary gives మొగులు. | మొగుళ్ళు | |
| pending-kin-plural-pinni | More than one పిన్ని: పిన్నిలు or పిన్నులు? | పిన్నిలు (pinnilu), పిన్నులు (pinnulu) | పిన్నిలు in speech (guess) | |
| pending-kin-plural-babai | More than one బాబాయ్: బాబాయిలు or బాబాయులు? | బాబాయిలు (babailu), బాబాయులు (babayulu) | బాబాయిలు in speech (guess) | |
| pending-kin-plural-chelli | More than one చెల్లి: what do you say? | చెల్లెళ్ళు (chellellu) | చెల్లెళ్ళు. Also చెల్లిళ్ళు? | |
| pending-kin-plural-kuthuru | More than one కూతురు: కూతుళ్ళు or కూతుర్లు? Is one of them casual? | కూతుళ్ళు (kuthullu) neutral, కూతుర్లు (kuthurlu) casual | Keep both | |
| pending-kin-call-no-form | Do you call these people with the family word? The words are కొడుకు, కూతురు, కోడలు, మనవడు, మనమరాలు, మరదలు, మరిది, భర్త, మొగుడు and భార్య. For each, write what you call out. Write "not used" if you do not call the person with this word (you say the name or another word). You can still use it to talk about the person. | No call form in the data | కొడుకా, కూతురా, కోడలా, మనవడా, మనమరాలా, మరదలా, మరిదీ. "Not used" for భర్త, మొగుడు and భార్య (all guesses). | |
| pending-kin-call-long | When you call out, which of these do you say? | తమ్ముడూ (thammudoo), అల్లుడూ (alludoo), చెల్లీ (chellee), పిన్నీ (pinnee) | All four | |
| pending-kin-call-babai | When you call out to your బాబాయ్, what do you say: బాబాయ్ or బాబాయ్యా? | No call form in the data | బాబాయ్, with no change (guess) | |
| pending-kin-address-nonrelative | Do you say అన్న, అక్క and అమ్మ to people who are not family (for example a shop worker)? | The meanings give family only | Yes, add this meaning | |
| pending-kin-retroflex-dh | Does anyone type "dh" for the hard d sound డ, for example "kodhuku" or "alludhu"? | Not accepted | Do not accept | |
| pending-kin-bh-b | Is "barya" or "bartha" (no h) normal typing for భార్య and భర్త? | Accepted | Keep | |

## Rows that cover many words

No record names these rows. Each row names every word or form that it covers. Write "ok", or write the fix next to each wrong item. In the "Current value" column, "Dictionary" means that a cited dictionary page gives the form. "No source" means that no cited page gives it.

| ID | Question | Current value | Proposal | Your answer |
|---|---|---|---|---|
| pending-kin-ok-words | Is each of these words, with its forms, normal everyday speech (not casual, formal or old-fashioned)? Also do the spelling check. For భర్త, do only the spelling check. Do not answer here about the two plurals of కూతురు. | అమ్మ (amma), నాన్న (nanna), అక్క (akka), అన్న (anna), అన్నయ్య (annayya), చెల్లి (chelli), తమ్ముడు (thammudu), కొడుకు (koduku), కూతురు (kuthuru), మామయ్య (mamayya), అత్తయ్య (athayya), పెద్దనాన్న (peddananna), పెద్దమ్మ (peddamma), బాబాయ్ (babai), పిన్ని (pinni), వదిన (vadina), బావా (bava), మరిది (maridi), మరదలు (maradhalu), కోడలు (kodalu), అల్లుడు (alludu), మనవడు (manavadu), మనమరాలు (manamaralu), తాతయ్య (thathayya), అమ్మమ్మ (ammamma), నానమ్మ (nanamma), భర్త (bhartha), భార్య (bharya) | Yes. Each word except భర్త is neutral. For బాబాయ్, this is about the spoken word: R3 asks which written spelling, బాబాయ్ or బాబాయి, is standard. This row proposes no register for భర్త (batch 2 row B2-11). మొగుడు is not in this row: B2-11 asks its register and R10 its spelling. | |
| pending-kin-use | For each of these words, do you say the word to the person, or only about the person? Name the words that you use only about the person. | అమ్మ, అక్క, అన్న, అన్నయ్య, చెల్లి, తమ్ముడు, అల్లుడు, నాన్న, మామయ్య, అత్తయ్య, పెద్దనాన్న, పెద్దమ్మ, బాబాయ్, పిన్ని, వదిన, బావా, తాతయ్య, అమ్మమ్మ, నానమ్మ | All are used to the person and about the person. The other 10 words are in `pending-kin-call-no-form`. | |
| pending-kin-ok-plural-lu | Is each plural with లు correct? Also do the spelling check. | Dictionary: అమ్మలు (ammalu), నాన్నలు (nannalu), అక్కలు (akkalu), అన్నలు (annalu), అమ్మమ్మలు (ammammalu), అత్తయ్యలు (athayyalu), పెద్దమ్మలు (peddammalu), వదినలు (vadinalu), బావలు (bavalu), కొడుకులు (kodukulu), భార్యలు (bharyalu), భర్తలు (bharthalu). No source: అన్నయ్యలు (annayyalu), తాతయ్యలు (thathayyalu), నానమ్మలు (nanammalu), మామయ్యలు (mamayyalu), పెద్దనాన్నలు (peddanannalu) | Yes | |
| pending-kin-ok-plural-llu | Is each plural with ళ్ళు correct? Also do the spelling check. Other plurals with ళ్ళు have their own rows: `pending-kin-plural-alludu`, `pending-kin-plural-mogudu`, `pending-kin-plural-chelli` and `pending-kin-plural-kuthuru`. | Dictionary: తమ్ముళ్ళు (thammullu; one of two dictionaries gives only తమ్ములు), కోడళ్ళు (kodallu), మరదళ్ళు (maradhallu), మనమరాళ్ళు (manamarallu). No source: మనవళ్ళు (manavallu) | Yes | |
| pending-kin-ok-oblique | Is each stem before an ending correct, as in "తమ్ముడి ఇల్లు"? Also do the spelling check. | No source: తమ్ముడి (thammudi), అల్లుడి (alludi), మొగుడి (mogudi), మనవడి (manavadi), మనమరాలి (manamarali), కోడలి (kodali), మరదలి (maradhali), కూతురి (kuthuri) | Yes | |
| pending-kin-ok-vocative | Is each call form with a long last vowel what you say? Also do the spelling check. | No source: అమ్మా (ammaa), నాన్నా (nannaa), అక్కా (akkaa), అన్నా (annaa), అన్నయ్యా (annayyaa), తాతయ్యా (thathayyaa), అమ్మమ్మా (ammammaa), నానమ్మా (nanammaa), మామయ్యా (mamayyaa), అత్తయ్యా (athayyaa), పెద్దనాన్నా (peddanannaa), పెద్దమ్మా (peddammaa), వదినా (vadinaa), బావా (bavaa) | Yes | |

## Questions that other places already hold

Do not add a second row for these.

| Topic | Where it is asked |
|---|---|
| "th" or "t", "d" or "dh" (for example మరదలు, "maradhalu" or "maradalu"), double letters, long vowels, and the main spelling of తాతయ్య, అత్తయ్య, పెద్దనాన్న | R17a to R17d in [`romanization.md`](../../docs/specs/romanization.md) section 9 |
| Spelling of మొగుడు (the list has a different vowel sign) | R10, and batch 3 row B3-02 |
| "babai" or "babayi", and which of బాబాయ్ and బాబాయి is standard | R3 |
| Is బావా the word, or the call form of బావ? | Batch 2 row B2-16a |
| Whether family words change when you call the person (general question) | Batch 2 row B2-16b. The `pending-kin-call-*` rows and `pending-kin-ok-vocative` ask about each exact form. Bead i3w.25 leaves out a form that a B2-16b answer already confirms. |
| Is మరిది also a man's younger sister's husband? (Telugu Wiktionary says so) | Batch 2 row B2-02a |
| Register of భర్త and మొగుడు, and when people say them | Batch 2 row B2-11. About their use, this file asks only if you call a person with them (`pending-kin-call-no-form`). |
| Do people say అత్త or అత్తయ్య, and for which relatives? | Batch 2 row B2-19. `pending-kin-ok-words` does not ask which of the two people say, or for which relatives. |
| Which of మనవరాలు and మనమరాలు is more common | Batch 2 row B2-10b |

## Not in this pass

The data has 4 kin words that are not in the seed list: బావమరిది, ఆడపడుచు, మనవరాలు and తాత. They have no forms yet (bead OtherTongue-y2i3). Batch 3 must not leave them out.

## Sources

The records cite Wiktionary and Telugu Wiktionary pages (read on 2026-12-12), in `content/te/sources/`. Some Wiktionary plurals differ from the data (అల్లులు, చెల్లులు, మొగులు). The data does not use them.
