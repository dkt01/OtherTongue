# Family reading words in the unit 5 script lessons

**Date:** 2026-12-21. **Bead:** OtherTongue-6l7.220. **Checker:** `linguist` agent.

This file records what changed. It is not a review batch. No entry is `native-verified`. No new source was added, and no Ling page was read.

## Check of the draft entries

| ID | Result | Reason |
|---|---|---|
| `te-amma` | Now `agent-checked` (revision 5) | The cited Wiktionary page (read again through the raw page on 2026-12-21) gives "mother" as the first meaning, and also "madam, lady" and "woman". The seed row gives the same form. The form is simple. The open question `pending-kin-address-nonrelative` stays. |
| `te-nanna` | Now `agent-checked` (revision 3, no content change) | The cited Wiktionary page gives "father" and marks the word as male. The seed row gives the same form. The form is simple. |
| `te-emandi` | Stays `draft`. Not used in a lesson. | The two sources that were read show a wife who calls her husband (an Eemaata story, read again on 2026-12-21) and ఏమండి as a respectful word of address to a plural "you" (Telugu Wiktionary). Neither shows the gloss "excuse me" to a stranger. The Ling page is the only source for that gloss, and it was not read. The question `pending-grt-emandi-use` stays. |

The Wiktionary page of `te-nanna` lists నాన్నమ్మ (not నానమ్మ) as the paternal grandmother. `te-nanamma` is already `agent-checked`, with the open question `pending-fam-nanamma-spelling`. The lesson uses the spelling of the entry, and the question stays for the speaker.

## New items

- `te-akshara-mma` (మ్మ) and `te-akshara-nna` (న్న). They are `doubled` items, copied from `te-akshara-kka`. They have no `tts_text`, like the other doubled items (a validator warning, same as for kka).

## New lessons (unit `te-unit-vowel-signs`, after `te-lesson-doubled-consonants`)

| Lesson | Items | Letters used |
|---|---|---|
| `te-lesson-doubled-mma-nna` | మ్మ, న్న; అమ్మ, నాన్న | Letters and signs met in unit 5 and the doubled lesson |
| `te-lesson-family-script-reading-1` | అక్క, అన్న, చెల్లి | క్క, న్న, ల్ల, signs e and i |
| `te-lesson-family-script-reading-2` | తమ్ముడు, అమ్మమ్మ, నానమ్మ; ద and డ drill | మ్మ, sign u, డ |

The two reading lessons have no new items: the words are `new_items` of the speech lessons `te-lesson-family-1` to `te-lesson-family-3`. Each lesson has present steps with say-aloud, recognition (script to gloss), listening (answer script), recognition (audio to script, in the first two) and a matching step. No step pairs a word with its romanization, so the Letter names warning does not apply.

## Changes to `te-lesson-doubled-consonants`

The doubled item has no quiz step, so the lesson now scores the new shapes through words: two listening steps for the words అక్క (not shown, but decodable) and ఇల్లు, one for అక్కడ, and a matching step for అక్క, ఇల్లు and అక్కడ.

## Not done

- ఏమండీ is not in a lesson (see above).
- Sign practice on consonants other than క, and a script-to-romanization step for each sign, were not added. A romanization step on a word would raise the Letter names warning.
- The sign names "long i" and "long u" were not changed to "ee" and "oo". The gloss is in the lexeme files of the audio work, and the change needs a revision bump of two items.
- Script prompts were not added to the earlier unit 5 lessons, to leave lessons that already ship untouched.

## Effect on the pack

`te-lesson-family-1` (unit 3) ships for the first time in this pack. Its items `te-amma` and `te-nanna` are no longer `draft`. The letter order of the new lessons was checked by hand against the track order: the validator does not test whether a word shown in a script lesson is decodable.
