# Spike 0003: On-screen Telugu keyboard

- **Bead:** OtherTongue-iq3.9
- **Status:** Desk research and a working prototype. No device test.
- **Date:** 2026-12-05

## Goal

Some learners have no Telugu keyboard installed. The app needs its own on-screen keyboard. It must work like the iOS Telugu keyboard, so iOS users already know it.

## Method and limits

- This spike had no web access and no iOS device. The layout notes come from memory. **All claims about iOS behaviour are unverified.**
- Verify them on a real iPhone before a production build. See "Open questions".
- The composition rules come from the Unicode Telugu block (U+0C00 to U+0C7F). They are not in doubt.

## Sources

| Source | Use | Status |
|---|---|---|
| Unicode Standard, chapter 12 (South and Central Asia-I), Telugu section | Code points, virama, vowel signs | Known, not re-read in this spike |
| Unicode UAX #29 (grapheme clusters), rule GB9c from Unicode 15.1 | Conjunct clusters | Checked by test: Node 24 keeps `మ్ము` as one cluster |
| Apple iOS Telugu keyboard | Layout | **Unverified.** Memory only. Check on a device |
| Apple Support page "Use international keyboards" | Layout | **Not read.** Find the link and add it |

## Layout (modelled on iOS, unverified)

The iOS Telugu keyboard, as recalled:

1. It has a letter layout with consonants and vowels on separate pages.
2. A key for a consonant shows the base letter. A long press shows variants (**unverified**).
3. A row of vowel signs appears after you type a consonant (**unverified**). If this is wrong, the prototype still works as a design of its own.

The prototype uses this layout:

| Part | Content |
|---|---|
| Tabs | Vowels page, consonants page |
| Vowels page | అ ఆ ఇ ఈ ఉ ఊ ఋ / ఎ ఏ ఐ ఒ ఓ ఔ ౠ, then ం ః ఁ |
| Consonants page | Five rows in the order of the Telugu alphabet (క-ఛ, జ-ఢ, ణ-ప, ఫ-ల, వ-ఱ), then virama, ZWNJ, ZWJ, ం ః ఁ |
| Sign row | Shows only after a consonant or a virama. Keys show the sign on a dotted circle (◌ా ◌ి ...). |
| Bottom row | Space, backspace (hold to repeat) |

Each sign key sends the independent vowel. The composition module turns it into a sign. The UI has no vowel-sign logic.

Not in the prototype: ఀ (U+0C00), ౘ ౙ ౚ, ఌ ౡ, Telugu digits, punctuation, long-press variants, a shift or number page.

## Composition rules (implemented in `spikes/keyboard/compose.mjs`)

The module is pure. It takes the text and a key, and it returns the new text. The cursor is at the end.

| Key | Context | Result |
|---|---|---|
| Independent vowel | Start, after a space, after a vowel, after a sign, after a modifier | Add the independent vowel |
| Independent vowel | After a consonant | Add the vowel sign. `అ` adds nothing (inherent vowel). |
| Independent vowel | After consonant + virama | The sign replaces the virama |
| Consonant | Any | Add the consonant |
| Virama ్ | After a consonant | Add the virama. The next consonant forms a conjunct. |
| Virama ్ | Any other place | Ignore |
| ం ః ఁ | After a consonant, a sign or a vowel | Add the modifier |
| ం ః ఁ | Any other place | Ignore |
| ZWNJ, ZWJ | After a virama | Add the joiner. ZWNJ shows the virama. ZWJ asks for the conjunct form (**rendering unverified per font**). |
| ZWNJ, ZWJ | Any other place | Ignore |
| Other (space, digit, punctuation) | Any | Add the character |

Decision: a sign after a sign adds an independent vowel. The user can press backspace and retype to change a sign.

## Backspace decision

**Choice: delete one code point.** Backspace undoes one key press.

| Option | Example: `తమ్ముడు` (7 code points, 3 clusters in Node 24) | Result |
|---|---|---|
| Code point | 7 presses to clear. `ము` becomes `మ్మ`, then `మ్`. | Learner can fix one key. |
| Grapheme cluster | 3 presses. `డు` goes in one press. | Fast, but a typo in a sign costs the whole letter. |

Reasons:

- The keyboard serves learners. They make sign errors. A press that removes only the sign is easier to correct.
- The behaviour is the same on every engine. Cluster rules for conjuncts changed in Unicode 15.1, so older browsers split `మ్ము` in two.
- I recall that iOS removes one code point (the sign first) in Indic scripts. **Unverified.** Check on a device. If iOS removes a whole cluster, change one line.

`backspaceCluster` uses `Intl.Segmenter` and stays in the module for comparison.

## Test result

Run: `node --test spikes/keyboard/compose.test.mjs`. The tests type అమ్మ, తమ్ముడు, ముక్కు, నువ్వు, నాకు, చాలా, అంటే, ఇష్టం and the seed sentence. They also test the guards, ZWJ/ZWNJ and backspace. All 10 tests pass.

## Open questions

1. **iOS behaviour.** Check the sign row, long-press variants and backspace on a real iPhone.
2. **Predictive row.** iOS shows word suggestions. The app has no Telugu word list yet. Option: suggest from the content pack. Needs a bead.
3. **Telugu digits (౦-౯).** Learners must read them. Add a digits page, or use long press on the ASCII digits. Needs a design decision.
4. **Caret position.** The spike appends at the end. A production keyboard must insert at the caret and in a selection. Use the grapheme cluster before the caret as the context.
5. **ZWJ/ZWNJ.** Check the rendering on Android, iOS and desktop fonts.
6. **Native keyboard conflict.** On a phone, the `<input>` must not open the system keyboard. Use `inputmode="none"` or a non-editable element. Needs a test. Users with a system Telugu keyboard may want the choice.
7. **Accessibility.** Screen readers need the right names for sign keys. The spike has basic `aria-label` values only.
8. **Rare letters.** Decide on ఌ ౡ ౘ ౙ ౚ and ఀ. A native speaker must say if learners need them.

## Effort estimate (production, Svelte)

| Item | Estimate |
|---|---|
| `compose` module in TypeScript, caret and selection support, more tests | 1.5 days |
| `Keyboard.svelte` and key components, pages, sign row, themes | 2 days |
| Input binding (`inputmode="none"`, focus, caret, paste, hold-repeat) | 1.5 days |
| Accessibility and screen-reader pass | 1 day |
| Playwright flows on phone and desktop, offline case | 1 day |
| Device test on iOS and Android, fixes | 1 day |
| **Total** | **about 8 days** |

Add 2 to 3 days for digits and predictive suggestions.

## Recommendation

Build the keyboard. The composition rules are small and the tests pass. Keep the logic in one plain module, as in this spike.

1. Verify the iOS layout and backspace on a device first. This takes about 1 hour.
2. Make a production bead with the effort above.
3. Make a separate bead for digits and suggestions.
4. Ask a native speaker to check the key set (open question 8).

## How to run the prototype

A module import does not work from `file://`. Start any static server in `spikes/keyboard/` and open `index.html`. Example: `python -m http.server 8765`.
