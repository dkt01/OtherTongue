# Unit 6 speech lessons: food and drink

**Date:** 2026-12-21. **Bead:** OtherTongue-6l7.109 (slice a, unit 6 speech strand). **Author:** `linguist` agent.

This file is not a review batch. No record is `native-verified`. Each lesson uses `agent-checked` items, so alpha mode ships it as a draft lesson (ADR-0012) and strict mode leaves it out. The bead for the group batch (OtherTongue-6l7.91) takes the questions below.

## What was added

- Unit `te-unit-food` ("Food and drink") with 7 speech lessons. It sits after `te-unit-vowel-signs` and before `te-unit-numbers` in `te-track-core`. Bead OtherTongue-6l7.118 adds the script lessons to the unit file later.
- The unit has 7 speech lessons. With the script lessons added, the unit will exceed the 8 lessons that the curriculum gives it. This is a deliberate choice (one lesson for each small group of words). The project manager should re-count.
- Lessons: `te-lesson-food-rice-water-milk`, `-curd-buttermilk-ghee`, `-salt-chili-dosa`, `-meat-tea-coffee`, `-want`, `-meal`, `-dialogue-water-tea`.
- Notes: `te-note-food-water`, `te-note-food-want`, `te-note-food-meal`.
- 10 example sentences `te-ex-food-*`. The last lesson is a dialogue of 5 lines, and each line is an example record.

## New items for each lesson

| Lesson | New items |
|---|---|
| `rice-water-milk` | te-annam, te-neellu, te-paalu |
| `curd-buttermilk-ghee` | te-perugu, te-majjiga, te-neyyi |
| `salt-chili-dosa` | te-uppu, te-kaaram, te-dosha |
| `meat-tea-coffee` | te-maamsam, te-tee, te-coffee |
| `want` | te-naaku-kaavaali, te-naaku-vaddu |
| `meal` | te-bhojanam |
| `dialogue-water-tea` | none |

All 13 food words and both phrases of the bead are covered. Each lesson has at most 3 new items. The speech lessons are small (7 to 11 quiz steps), so each fits in 15 minutes with the due reviews.

## Notes on the content

- The word lessons use the main spelling of each entry. The food check (`2026-12-21-food-check.md`) holds the open spelling questions (నీళ్ళు or నీళ్లు, దోశ or దోసె). The lessons do not ask the learner to choose.
- The listening contrast ళ and ల is left to the script lessons (curriculum unit 6). `te-note-food-water` only says that the sound is made with the tongue curled back and is not the same as ల. This is the standard description of ళ.
- Casual spellings of coffee and tea in the examples follow the `romanization_casual` of the lexemes (`te-coffee`, `te-tee`), not the unit table of `docs/specs/romanization.md` section 4.3.
- The daily phrases page shows నాకు ఇది కావాలి and నాకు ఇది వద్దు ("Shopping & money"). The examples put a food word in place of ఇది. No page shows these exact sentences, so the sources say `supports: []` and "agent-written".

## Questions for the native speaker

Four question IDs come from the example sentences. They are in the `questions` field of the examples. Other IDs are the existing food-check IDs of the items.

| Question ID | Example | Current value | Question |
|---|---|---|---|
| `pending-food-ex-want-phrasing` | `te-ex-food-want-water` and 3 more, `te-ex-food-yes-tea` | నాకు నీళ్ళు కావాలి. | Do you say నాకు నీళ్ళు కావాలి for "I want water"? Is there a more common way, for example నీళ్ళు కావాలి with no నాకు, or నాకు నీళ్ళు కావాలండి? |
| `pending-food-ex-no-phrasing` | `te-ex-food-no-milk` and 3 more | నాకు పాలు వద్దు. | Do you say నాకు పాలు వద్దు for "I do not want milk"? Is పాలు వద్దు alone also normal? Is there a more polite way to refuse a drink at someone's house? |
| `pending-food-ex-want-tea-question` | `te-ex-food-tea-question` | మీకు టీ కావాలా? | Do you say మీకు టీ కావాలా? for "Do you want tea?" Do you say టీ కావాలా? or టీ తాగుతారా? instead? |
| `pending-food-ex-want-milk-question` | `te-ex-food-milk-question` | మీకు పాలు కావాలా? | Do you say మీకు పాలు కావాలా? for "Do you want milk?" Do you say పాలు కావాలా? or పాలు తాగుతారా? instead? |

Questions that the food check already holds and that these lessons use: `pending-food-neellu-spelling`, `pending-food-neellu-neeru`, `pending-food-annam-meal`, `pending-food-kaaram-powder` (also on `te-ex-food-no-spice`), `pending-food-bhojanam-register` (also on `te-ex-food-no-meal`), `pending-food-dosha-spelling`.

## Before gate G3

Every record that these lessons use is `agent-checked`. Each food item has a row in the batch of bead OtherTongue-6l7.91 or must get one before G3. The "Not asked here" list of the food check names 19 food items that have no question yet (for example te-paalu, te-perugu, te-majjiga, te-neyyi and te-uppu). Until then the lessons ship only as draft lessons in an alpha pack.

The curriculum goal "refuse politely" waits for the answer to `pending-food-ex-no-phrasing`. Until then the lessons teach only the plain vaddu sentences. There is also a doubt that `te-ex-food-no-meal` (I do not want a meal) sounds stiff in daily talk. It stays as a draft for the speaker to judge.

## For the unit 6 script session

The script lessons teach the letters in these words (ళ in నీళ్ళు, జ in మజ్జిగ, య in నెయ్యి, ట in టీ, ఫ in కాఫీ, శ in దోశ, భ in భోజనం, స in మాంసం). The speech lessons here present each of these words first, in order `rice-water-milk` to `meal`. Put the script lessons after the speech lessons that met the word.
