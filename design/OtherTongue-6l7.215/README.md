# Telugu on-screen keyboard: 2 alternatives to the current design

- **Bead:** OtherTongue-6l7.215. The choice is in OtherTongue-6l7.216. No design is selected here.
- **Current design:** [design/keyboard/](../keyboard/README.md). It does not change.
- **Spec:** [docs/specs/keyboard.md](../../docs/specs/keyboard.md).
- **Number of options:** 2, not 3. The human asked for this on 2026-12-15: "I'd like 2 alternatives instead of the normal 3 unique designs when we finalize the keyboard design".

## How to try them

Open [option-a.html](option-a.html) or [option-b.html](option-b.html) from disk. No server is necessary.

1. Set **Theme** to Light or Dark.
2. Set **Size** to a phone or desktop frame.
3. Press a practice word, type it, then press Enter (the check mark).

The **Sound and English helpers** box hides the romanized captions on the keys.

To compare with the current design, serve `design/keyboard/` with a static server (see its README).

## Summary

| | Current | A: sound groups | B: sound keys |
|---|---|---|---|
| How you find a letter | 2 pages, alphabet grid | 8 group buttons, then a letter | An English sound, then a related letter if needed |
| Key rows on a phone | 10 | 6 | 6 |
| Key width at 320 px | about 40 px | 49 px or more | 49 px or more |
| Presses for the 5 practice words | 38 | 50 | 39 |

The presses are in this order: అమ్మ, ఇల్లు, తమ్ముడు, నమస్కారం, ధన్యవాదాలు. Current: 6, 7, 7, 8, 10. A: 6, 7, 10, 13, 14. B: 4, 5, 8, 9, 13. The counts for the current design and the current row count come from its layout and the spec. They were not measured. Five words are a small sample.

## Current design

**Idea:** All consonants show in alphabet rows, and vowel signs show in a row above them.

Strengths:

1. A learner who knows the alphabet finds a consonant with 1 press. There is no page change for consonants.
2. The full alphabet is visible, so the keyboard also works as a chart.
3. The human approved it, and the engine and panel code already follow it.

Weaknesses:

1. It is tall. On a small phone, the height cap makes the key area scroll, and part of the alphabet is out of view.
2. Keys are about 40 px wide at 320 px.
3. A learner must know the alphabet order, or must search 35 consonants.

**Suits:** learners who already know the script and type often.

## Option A: sound groups

**Idea:** The alphabet's own groups (క చ ట త ప and more) are buttons. Only one group of letters shows. Its vowel signs are above it, and the group buttons are below it.

Strengths:

1. The keyboard has 6 rows instead of 10. It covers much less of the screen.
2. Keys are 49 px wide or more at 320 px.
3. It teaches the alphabet structure. The vowel signs show on the current letter (తా తి తీ), not on a dotted circle.

Weaknesses:

1. It needs more presses: about 30% more for the practice words. Telugu words move between groups often.
2. A learner must know which group holds a letter.
3. A beginner can confuse ట and త. The group buttons say "hard ta" and "soft ta", but the learner must still learn the difference.

**Suits:** learners who study the script, mostly on small phones, and type short answers.

## Option B: sound keys

**Idea:** A key types the most usual letter for an English sound. The row above then offers the related letters (t gives త; then థ ట ఠ).

Strengths:

1. An English speaker can start at once. No alphabet order is necessary.
2. There are no pages or groups. The keyboard has 6 rows, and keys are 49 px wide or more.
3. It shows related sounds side by side, so the learner sees the difference between త and ట, or క and ఖ. The vowel choices show the full syllable (కా కై కౌ).

Weaknesses:

1. The less usual letters need 2 presses, and the learner must know which key holds them (ట is under t, శ is under s).
2. It depends on a romanization. It can make the learner think in Latin letters. With the helpers off, the key order is hard to learn.
3. The sound map is new content. A native speaker must review it. The related-letter row is also a new rule to build and to test with screen readers. Its rule: the row clears after every edit or caret change that the row did not make, whatever has focus.

**Suits:** beginners, and people who type Telugu in Roman letters today.

## What changes against the current design

Both options keep these binding behaviours: the composition rules, one code point for each backspace with hold to repeat, sign and vowel keys that send the independent vowel, and no focus move on a key press. Both include the spec's "Required changes": a fixed-height slot, Enter and hide keys, dashed unavailable keys, and the contrast colours of spec section 7.4.

A choice of A or B needs the human's approval for these changes and an update of the spec.

| Binding behaviour (design/keyboard/README.md) | Option A | Option B |
|---|---|---|
| Layout pages (2 tabs, consonants first) | 8 groups. Group క opens first. | No pages. One grid of 24 keys. |
| Vowels page rows | 3 rows of 6. ం is not in this grid. ZWNJ and ZWJ are here. | 6 vowel keys in the grid. The other vowels are related letters. |
| Consonants page rows | One group of 4 to 6 letters. ం and virama are always visible next to the group buttons. | Sound order, not alphabet order. ZWNJ and ZWJ are under the virama key. |
| Sign row (auto-hide, above the letters, order) | Keeps auto-hide, order and the place above the letters. 2 rows of 6 at all widths, in a reserved slot. Virama is not in it. | Replaced by the related-letter row. It depends on the last key, not on the character before the caret. It stays in view when the keys scroll. It clears after every edit or caret change that it did not make. |
| Bottom row | Space, backspace, Enter, hide. | Same as A. |

| Spec item | Option A | Option B |
|---|---|---|
| 3.2 engine, 4.2 key to field | No change. | New: a related letter replaces the last press (`insertReplacementText`). |
| 3.3 layout data, 12.1 layout fixture | 8 pages instead of 2. | New layout data with related letters for each key. |
| 7.1 item 6, unavailable keys | No change. | A key stays available if a related letter is possible (అ after a consonant). |
| 7.1 items 7 and 8 | 8 page buttons with `aria-pressed`, below the letters. ం and virama are a separate "Marks" group. | No page buttons. The "Vowel signs" group becomes "Related letters". A live region says the related letters and each replacement. |
| 7.2 items 2, 4, 11 (focus) | When the signs hide, focus goes to the first letter of the group. | When the related row clears and it held focus, focus goes to the first key of the grid. |
| 7.5 sizes and sign-row layout | New table. No 480 px rule. Keys with captions use line height 1.2, not 1.8. | New table. No 480 px rule. Keys with captions use line height 1.2, not 1.8. |
| 8 labels and names | New group button names. Speakable names ("hard ta"). | New captions ("hard t"), a message and announcements. |
| 12.3 groups 6, 14, 16 and beads KB-2, KB-6, KB-12 | Rework. | Rework, and a native review of the sound map. |

## Sizes and limits

- With no height cap, keys are 46 px high (44 px or more).
- **At phone sizes the 44 px target is not met for height.** The spec caps the panel at 50% of the screen and shrinks keys to 40 px first (sections 5.3 and 7.5). The mockups shrink them only as far as necessary: 40 px at 320 x 568 and 43 px at 360 x 640. Both are above the WCAG 2.2 AA minimum of 24 px.
- When keys at 40 px do not fit, the mockups also reduce the gaps from 5 px to 3 px. At 320 x 568 the key area then scrolls by 1 to 3 px.
- Key glyphs are 1.5 rem, or 55% of the key height if that is smaller (spec section 7.5). Thus they do not double at 200% text. Keys grow to hold larger captions.
- Short landscape was not checked. Both options will scroll there.

## What was checked (2026-12-16)

Playwright with Chromium, from `file://`, in light and dark, at 320 x 568 and 360 x 640 (touch) and 1280 x 800, at 100% and at 200% text (a 200% root font size):

- All 5 practice words type correctly in both options at 320 x 568, with the press counts above. No script errors. No sideways page scroll.
- Smallest key: 49.5 x 40 px at 320, 53.8 x 43 px at 360, 64 x 44 px at 1280 (the 44 px one is the Hide button).
- Contrast from computed colours, light and dark: letter 18.88 and 7.88, function key 12.97 and 12.09, sign or related letter 4.56 and 4.75, unavailable function key 4.33 and 4.84, key border 3.46 and 3.94.
- Hide moves focus to the "Telugu keys" button, and that button opens the panel again.
- A: after a vowel sign, focus goes to the first letter of the group.
- B: the related row clears after Backspace and Space (keyboard and pointer) and after a caret move.
- B: Tab focus on a grid key is not hidden under the related row.

Not checked: Firefox, Safari, real phones, a screen reader, forced colours.

The mockups do not include the arrow-key grid, the touch scroll rules or the Alt+Down shortcut. Only B has live-region announcements, and only for the related letters. Keys act on `click`. The captions, group names and sound map are drafts that no native speaker verified.

## Recommendation

**Keep the current design for v1.** A consonant takes 1 press, the alphabet stays visible, and the code already follows it. Its real weakness is its height on small phones. Check that on a real phone (KB-14) before the choice if you can.

If the height or the start for beginners matters more, choose **B**, not A. B gets the same 6 rows as A with fewer presses. Ask the native speaker to review the sound map before the build. A costs more presses for each word and its benefit is mostly the size. The accessibility order below puts A before B, because B has a hidden state.

## Accessibility notes

Checked in Chromium by code and render (2026-12-16). No screen reader or real phone was used.

Order for accessibility: 1. current (with the spec fixes), 2. A, 3. B.

### Current

- Good: one press for each consonant, no hidden state, the whole alphabet in view on larger screens.
- Weak: tall. On a small phone much of it needs scrolling. Keys are about 40 px wide. No sound captions for sighted beginners.
- To change: put the Telugu glyphs in the names of the two page buttons. Build the spec fixes (contrast, borders, unavailable keys). Test the height on a real phone.

### A: sound groups

- Good: shorter panel, keys 49 px wide or more, no surprise text changes.
- Weak: more presses.
- Fixed in the mockup: vowel signs fell out of view on short screens and at high zoom. They are now above the letters. A consonant or group key scrolls the key area to the top. The build must keep the signs and letters in view. At 200% text on 320 x 568, the learner must still scroll to see all of the group buttons.
- Fixed in the mockup: ం and virama are a separate group from the group buttons. The build must give each group a name.

### B: sound keys

- Good: few presses, an easy start for English speakers, related sounds side by side.
- Weak: a hidden "last key" state, and it depends on Latin spelling.
- Fixed in the mockup (was a blocker): the related row stayed after Backspace or Space, and a press on it then rewrote old text. The row now clears after every edit or caret change that the row did not make, whatever has focus. The build must do the same and test it.
- Fixed in the mockup: the related row stays in view when the keys scroll, and a live region says the related letters and replacements. The build must test this with NVDA and TalkBack.

### A and B

- Keys are 40 px high on small phones: above the 24 px minimum, below the 44 px aim.
- Fixed in the mockup: at 200% text, captions vanished, glyphs were cut and the hint overlapped keys. Keys now grow, and glyph size has a limit from the key height. Captions on narrow keys have a limit from the key width, so they grow less than 200%. The build must test text resize (WCAG 1.4.4) and clipping with the shipped font.
- Fixed in the mockup: key names now include the visible caption or syllable ("ka long aa కా"), with speakable words ("hard ta") and Telugu marked `lang="te"`. The build must take these names from the names table.
- Fixed in the mockup: the focus ring has 4 px of space in the key area, the message can use two lines, and keys shrink only as far as necessary. The build must keep these.

### Not tested

- NVDA, TalkBack, real phones, Firefox, Safari, browser zoom itself. The mockups have no arrow-key grid or roving tab stop. The current design was rendered from the prototype only.
