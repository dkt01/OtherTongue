---
name: content-batch
description: Write a native speaker review batch file for the review portal and email. Gives the columns, the categories, the choices, the answer texts and one example row for each category. Use when you make or check a text batch file in content/review/. Argument is the bead id or the topic.
---

# /content-batch <bead-id or topic>

Write one text batch file that the portal and the email tools can use. The `linguist` agent does this work. Audio batch files are not in this skill (ADR-0009).

The rules come from [ADR-0008](../../../docs/adr/0008-content-schema.md) section 10 and section 13 ("Amendment 2: portal batch tables"), and from the [portal spec](../../../docs/specs/review-portal.md) section 3. If this skill and those documents disagree, those documents win. The ranking of doubtful items is in [the linguist agent](../../agents/linguist.md), section "Native-speaker batches".

## Steps

1. Choose the items. Rank them by doubt. Keep the batch to about 30 minutes of the speaker's time.
2. Write `content/review/<local date>-<name>-batch.md`. See "The file".
3. Add the row ID to `questions` of each record that the row asks about. Use the group ID only when each row of the group asks about that record. The new ID replaces a `pending-*` ID (ADR-0008 section 3). The portal takes its context from these records.
4. Run `git fetch origin`, then `npm run content:validate -- --base origin/main`.
5. Run `npm run review:email -- content/review/<file>-batch.md --out review-email-out/check --force`. It must finish with no error. It splits the batch into parts of 30 minutes. If it makes more than one part, move the least doubtful rows to the next batch. The path after `--out` is relative to the repo root. The command writes to the git-ignored folder `review-email-out/check/`. Nobody sends an email from that folder, so `--force` is safe there. The check does not change the map that the human uses for sending, in `review-email-out/`.
6. Make a bead with label `human` for the batch.

## The file

- **Header:** the `#` title, then `**Date:**`, `**Bead:**`, `**Batch:** <n>` and `**Reviewer:** ns-1`, each on its own line. `<n>` is an integer that no other batch file uses.
- **Row ID:** `B<n>-` and two or three digits, for example `B901-02`. A sub-answer adds a lower-case letter: `B901-07a`.
- **Intro:** the prose before the first `##`. Say how to answer. The words must be true on a phone screen and in an email.
- **Parts:** `##` headings, each with short instructions below it. The portal shows them with each row of the part.
- **Question tables:** the columns `#`, your question columns, `Why we ask`, `Category`, `Choices` and `Your answer`. The text `Category` and `Choices` is exact. A table has both or neither. The header of the answer column contains the word "your". No other header of that table contains it. A table with no doubtful row can leave out `Why we ask`.
- **For the team:** the last `##` section. It holds the row map (row, record, current value, your proposal) and the "Not asked" list. No table in it has a header with the word "your".

[content/fixtures/review-portal/example-batch.md](../../../content/fixtures/review-portal/example-batch.md) is a complete example.

## Row rules

1. **One answer for each row.** A question with parts gets one row for each part, with a letter suffix: `B3-107a` to `B3-107d` for four spellings, `B3-107e` for the main spelling. The group ID `B3-107` names all of them. Keep a group in one table, in letter order.
2. **One aspect for each row.** Do not ask about the spelling and the meaning in one row.
3. **Named choices.** Each "or" question names each option as a choice. Do not use `yes; no` for an "or" question.
4. **No default.** In an "or" question, the current value of the record is one choice with no mark. (A `yes; no` row is not an "or" question. Rule 5 covers it.) Do not add a "Current value" or "Our guess" column. Do not name the value that you prefer in a heading, in the instructions or in `Why we ask`. Do not list the current value first. The portal shows choices in random order. The email keeps the file order.
5. **Show what the answer confirms.** Each value that the speaker confirms is in the question cells (rule P3). The context that the portal adds from the records is for display only. Evidence never rests on it.
6. **A row stands alone.** The portal can show one row at a time. Put the Telugu word and the English in the row. Do not write "as above".
7. **Doubtful rows first.** Give the doubtful row, or one row of its group, a short reason in `Why we ask`. The other rows leave the cell empty. The portal shows a group with a reason first. The email keeps the file order, so put doubtful rows first in the file too.
8. **A committed row does not change.** The validator refuses a change to any cell except the answer cell, including `Why we ask`, `Category` and `Choices`. After `review load`, a new question goes in a new batch file.

## Choices cell

- Separate choices with `;`. A choice can have a comma.
- A row has two or more choices. The cell of an `alt-word` or `open-question` row is empty.
- The portal adds Other, Not sure and Skip. Do not write `other`, `not sure`, `skip`, `?` or `-` as a choice.
- A choice is plain NFC text: no `|`, `*`, backtick or `[`. It does not start with `no:` or `other:`. It appears once (case does not count).
- A choice `no` lets the speaker write a reason.

## Answer cells

Only the human writes answer cells. Leave each one empty. In a row with choices, a filled cell holds exactly one of these texts (rule P5):

| The speaker | Cell |
|---|---|
| picks a choice | the choice, as in `Choices` |
| picks `no` and gives a reason | `no: <text>` |
| picks Other | `other: <text>` |
| is not sure | `not sure` |
| skips | `skipped` |
| gives no answer (email) | `-` |

In a row with empty choices, the cell holds free text, `not sure`, `skipped` or `-`. [docs/review-email.md](../../../docs/review-email.md) tells the human how to make an email reply canonical.

## Categories

| `Category` | The row asks | Choices |
|---|---|---|
| `romanization` | Is this one casual spelling right? | `yes; no` |
| `main-spelling` | Which spelling do you type most often? | the spellings |
| `script` | Is this Telugu spelling right? | spellings of ONE word (the right one and a wrong one, not two different words), or `yes; no` |
| `meaning` | Is this English meaning right? | `yes; no`, or the meanings |
| `register` | How formal or casual is this? | `casual; normal; formal; bookish; old-fashioned; slang` |
| `alt-word` | Which Telugu word do you use for this English word? | empty |
| `phrase` | Is this phrase or lesson line natural and common? If not, what do you say? | `yes; no` |
| `confirm-list` | Is this item of a list right? One row for each item, in one group of five items at most, one aspect. | `yes; no` |
| `kin` | One kin term: the term, its use or its path | named choices |
| `forms` | Is this form right? Or which form do you say? | `yes; no`, or the forms when the row or its part instructions ask which form you say |
| `open-question` | A free question | empty |

A `register` row gives all six choices, so the current register of the record is always one of them:

| Choice | `register` in the record |
|---|---|
| casual | `colloquial` |
| normal | `neutral` |
| formal | `formal` |
| bookish | `literary` |
| old-fashioned | `old-fashioned` |
| slang | `slang` |

Do not use `audio` or `vulgar`: the review tools refuse them until epic OtherTongue-kd8s.

## Example rows

At least one row for each category. The spelling rows of one word are one group. The items of one confirm list are one group.

| # | Question | Category | Choices | Your answer |
|---|---|---|---|---|
| B901-01a | Do people type తాతయ్య ("grandfather") as thathayya? | romanization | yes; no | |
| B901-01e | Which spelling of తాతయ్య ("grandfather") do you type most often? | main-spelling | tatayya; thathayya; thaathayya; taatayya | |
| B901-02 | How formal or casual is పర్లేదు ("it is OK")? | register | casual; normal; formal; bookish; old-fashioned; slang | |
| B901-03 | Which spelling of the Telugu word for "son" is right? | script | కోడుకు; కొడుకు | |
| B901-04 | Does this word mean "younger brother"? (Word: తమ్ముడు) | meaning | yes; no | |
| B901-05 | Which Telugu word do you use for "school"? | alt-word | | |
| B901-06 | Is this a natural and common way to say "let's meet again"? (మళ్ళీ కలుద్దాం) | phrase | yes; no | |
| B901-07a | Does అమ్మ mean "mother"? | confirm-list | yes; no | |
| B901-07b | Does నాన్న mean "father"? | confirm-list | yes; no | |
| B901-07c | Does ఇల్లు mean "house"? | confirm-list | yes; no | |
| B901-08 | A woman talks to her older sister's husband. Does she call him బావ? | kin | yes; she uses it only when she talks about him; no | |
| B901-09 | Is this the word for more than one కన్ను ("eye")? (కళ్ళు) | forms | yes; no | |
| B901-10 | Is there a family word that we should add? | open-question | | |

## Open rows of older sheets

A table with no `Category` and `Choices` columns cannot get them. Do not copy its open rows into a new batch: the speaker would get each question twice. The portal shows each such row as an open question, with free text, Not sure and Skip (ADR-0016 section 11). This includes the grouped "confirm" rows and the "or" rows of batches 4 and 5.

When the answer to a grouped row is in the file, add evidence only for the items that the answer confirms. Ask an unclear item again as a portal row in a later batch.
