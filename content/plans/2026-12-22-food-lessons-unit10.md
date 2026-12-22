# Unit 10 speech lessons: ordering a meal

**Date:** 2026-12-22. **Bead:** OtherTongue-6l7.241 (slice b, unit 10 speech strand). **Author:** `linguist` agent.

This file is not a review batch. No record is `native-verified`. Each lesson uses `agent-checked` items, so alpha mode ships it as a draft lesson (ADR-0012) and strict mode leaves it out. The bead for the group batch (OtherTongue-6l7.91) takes the questions below.

## What was added

- Unit `te-unit-meal-order` ("Ordering a meal") with 5 speech lessons. It sits after `te-unit-body` (curriculum unit 9) and before `te-unit-big-numbers` (curriculum unit 16) in `te-track-core`.
- The curriculum gives unit 10 six lessons. Bead OtherTongue-6l7.120 adds the script lessons to this unit later, so the unit will exceed six lessons. The project manager should count again. The unit title can change when the script lessons join.
- Lessons: `te-lesson-food-sugar-oil-dal`, `-curry-vegetables`, `-flatbread-idli-biryani`, `-pickles`, `-dialogue-order`.
- Notes: `te-note-food-dishes`, `te-note-food-pickles`, `te-note-food-order`.
- 6 example sentences `te-ex-food-order-*`. The dialogue has 6 lines, in 3 pairs of an offer and a reply. Each line is an example record.
- One lexeme change: the `note` of `te-pappu` no longer says that the TV9 page uses పప్పు for the dal dish. The page uses it for the pulse.

## New items for each lesson

| Lesson | New items | FOO rows |
|---|---|---|
| `sugar-oil-dal` | te-panchadara, te-noone, te-pappu | 09, 10, 11 |
| `curry-vegetables` | te-chaaru, te-koora, te-kooragayalu | 12, 13, 14 |
| `flatbread-idli-biryani` | te-rotte, te-idli, te-biryani | 15, 16, 20 |
| `pickles` | te-pachchadi, te-ooragaya | 18, 19 |
| `dialogue-order` | none | none |

FOO-17 (`te-dosha`) is in unit 6, so these lessons only review it.

## Notes on the content

- The lessons use the main spelling of each entry. The food check holds the open spelling questions (ఇడ్లీ or ఇడ్లి, బిర్యానీ or బిర్యాని).
- In `te-lesson-food-pickles`, a recall of "pickle" for ఊరగాయ also accepts పచ్చడి, because the sources give పచ్చడి that meaning too. No listening, recognition or matching step offers both words as choices with an English answer.
- The words ఇడ్లీ and బిర్యానీ have the same form in English. Their quiz steps practise the sound more than the meaning.
- The script lessons of unit 10 will teach learners to read ఇడ్లీ and బిర్యానీ. The speech lessons of this bead teach both words by ear first.
- No page shows these dialogue sentences. The phrases page (`te-src-telugu-daily-phrases`, "Food & eating") shows sentences that end in ఇవ్వండి, and the word చాలు. Each example record says `supports: []`. A story page (`te-src-eemaata-ikkada-em-pani`) uses ఏం to ask "what", and the note cites it.
- The words ఏం, చాలు and the form వద్దండి appear only in example sentences. They have no lexeme. The note `te-note-food-order` explains them. A later bead can add them if the speaker accepts the lines.

## Questions for the native speaker

The example and note records hold these IDs in the `questions` field.

| Question ID | Record | Current value | Question |
|---|---|---|---|
| `pending-food-order-what-want` | `te-ex-food-order-what-want` | మీకు ఏం కావాలి? | A waiter or a host asks what you would like. Do you hear మీకు ఏం కావాలి? Or is it more usual to hear something else, for example ఏం తీసుకుంటారు? |
| `pending-food-order-list` | `te-ex-food-order-rice-dal-curry` | అన్నం, పప్పు, కూర ఇవ్వండి. | Is this a natural way to order rice, dal and curry? |
| `pending-food-order-chutney-word` | `te-ex-food-order-chutney-question` | పచ్చడి కావాలా? | For "Do you want chutney?", do you say పచ్చడి or చట్నీ? |
| `pending-food-order-a-little` | `te-ex-food-order-a-little`, `te-note-food-order` | కొంచెం ఇవ్వండి. | Do you say కొంచెం ఇవ్వండి to accept a small amount? Or do you say కొంచెం వేయండి? |
| `pending-food-order-buttermilk` | `te-ex-food-order-buttermilk-question` | మజ్జిగ కావాలా? | At a meal, does a host ask మజ్జిగ కావాలా? Or is it more usual to hear something else, for example మజ్జిగ వేయమంటారా? |
| `pending-food-order-enough` | `te-ex-food-order-enough`, `te-note-food-order` | వద్దండి, చాలు. | Is వద్దండి, చాలు a polite and natural way to say "No thank you, that is enough"? |

Questions that the food check already holds and that these lessons use: `pending-food-pappu-meaning`, `pending-food-chaaru-meaning` (and batch 3 row B3-12), `pending-food-rotte-meaning`, `pending-food-idli-spelling`, `pending-food-biryani-spelling`, `pending-food-pachchadi-pickle`.

## Before gate G3

Every record that these lessons use is `agent-checked` or `native-verified`. The batch of bead OtherTongue-6l7.91 needs a row for each of them before G3, also for the words that the food check lists under "Not asked here" (for example te-panchadara, te-noone, te-koora, te-kooragayalu and te-ooragaya). Until then the lessons ship only as draft lessons in an alpha pack.
