# Check of the letter ha and the digits 1 to 9

**Date:** 2026-12-20. **Bead:** OtherTongue-6l7.233. **Checker:** `linguist` agent.

This file records the check of the new items for the unit 7 script lessons: the letter హ and the Telugu digits ౧ to ౯. It is not a review batch. No item is `native-verified`, so the app shows these lessons as draft lessons in an alpha pack.

## Method

On 2026-12-20 the agent read these pages (plain HTTP requests):

- [Wikibooks, Telugu numbers](https://en.wikibooks.org/wiki/Telugu/Numbers). The Number Chart lists ౧ to ౯ beside the number words.
- [The Telugu Calendar, numbers 1 to 100](https://thetelugucalendar.com/telugu-numbers/). The chart lists the same digits and words. It says that it follows Unicode CLDR and Wiktionary, so it is not independent of them.

The code points come from the Unicode Telugu chart (U+0C67 to U+0C6F for ౧ to ౯, U+0C39 for హ).

The model for a digit, with its limits:

- ADR-0010 section 4, rule 13 says "Telugu digits use `numeral`". So each digit is its own lexeme with `part_of_speech` `numeral`, the ID `te-digit-<n>`, and the digit as `script`. There is no digit `akshara_kind` (ADR-0010) and no digit form kind (ADR-0008).
- The romanization of a digit is the romanization of its number word. The validator gives a warning for the shared spelling with the word. It is not an error.
- A digit has no `tts_text` and no clip. The clip is the clip of the number word.
- Quizzes use only types that the validator accepts for a non-akshara item: recognition (script to gloss, gloss to script) and matching (script to gloss). Tracing does not apply. Listening on a digit and matching a word to a digit need a digit form kind.
- The gloss is "the digit 5 (five)", so it differs from the gloss of the word.
- ౦ (zero) is not taught. Its word, సున్న, has no lexeme. This is a follow-up.

## Result for each entry

| ID | Script | Result | Open point |
|---|---|---|---|
| `te-akshara-ha` | హ | agent-checked (new). Same shape as `te-akshara-ka`. Sources: the Unicode chart and the Wikipedia script page. | `pending-scr-consonant-name`, `pending-scr-consonant-clip-word` (as for every consonant). No `tts_text`, so the validator gives the same warning as for the other consonants. |
| `te-digit-1` | ౧ | agent-checked (new). Read okati. Both pages agree. | |
| `te-digit-2` | ౨ | agent-checked (new). Read rendu. Both pages agree. | |
| `te-digit-3` | ౩ | agent-checked (new). Read moodu. Both pages agree. | |
| `te-digit-4` | ౪ | agent-checked (new). Read nalugu. Both pages agree. | |
| `te-digit-5` | ౫ | agent-checked (new). Read aidu. Both pages agree. | |
| `te-digit-6` | ౬ | agent-checked (new). Read aaru. Both pages agree. | |
| `te-digit-7` | ౭ | agent-checked (new). Read edu. Both pages agree. | |
| `te-digit-8` | ౮ | agent-checked (new). Read enimidi. Both pages agree. | |
| `te-digit-9` | ౯ | agent-checked (new). Read tommidi. Both pages agree. | |

The lesson on ha uses `te-padihenu`, `te-padahaaru` and `te-padihedu` as words that it shows, not as new items. They were agent-checked before this bead (see the [check of the numbers 13 to 20](2026-12-20-num-13-20-check.md)). Wikibooks writes 1 as ఒక్కటి. The record `te-okati` keeps ఒకటి, and `te-okkati` holds the other spelling. The digit lesson shows ఒకటి.

The three notes (`te-note-digits-1-3`, `te-note-digits-4-6`, `te-note-digits-7-9`) say that a Telugu digit is read as its number word. They carry the question `pending-scr-digits-common`.

## Questions for the native speaker

This check adds no new question. These points are open. Do not ask them again in a second form.

| Point | Where it is asked or recorded |
|---|---|
| Are Telugu digits common in signs, films and phones? | Curriculum A6 and S3, open. The digit lessons are recognition only until the speaker answers. |
| The letter name and the clip word of హ | `pending-scr-consonant-name` and `pending-scr-consonant-clip-word`, as for the other consonants |
| The spoken forms of 15 | `pending-num-15-spoken` in the [NUM check](2026-12-19-num-check.md) |

## Follow-ups

- The digit ౦ needs a lexeme for సున్న. Add the lexeme first, then the digit.
- Matching a word to a digit and listening on a digit need a digit form kind (a schema change).
