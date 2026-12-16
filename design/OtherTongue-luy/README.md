# Script quizzes without sight: 3 options

- **Bead:** OtherTongue-luy. The human selects after the `accessibility` review. Nothing is built before that.
- **Status:** The human picked option A on 2026-12-15. The rules are in [ADR-0010](../../docs/adr/0010-lesson-and-quiz-format.md) section 5, rule 13. The `accessibility` review is in the last section.
- **Decision input:** the human chose "design an equivalent exercise, not a skip" on 2026-12-14. Learners must not skip quizzes (2026-12-07).
- **Inputs:** [ADR-0010](../../docs/adr/0010-lesson-and-quiz-format.md) sections 4 and 5, [ADR-0006](../../docs/adr/0006-tts-model-credits-and-clip-replacement.md) D9 and D12, [keyboard spec](../../docs/specs/keyboard.md), `apps/web/src/lib/player/ChoiceItem.svelte`, `MatchingItem.svelte`, `RecallItem.svelte`.
- **Files:** [option-a.html](option-a.html), [option-b.html](option-b.html), [option-c.html](option-c.html). Each shows every screen in light and dark mode, at phone and desktop width. Under each screen, a grey box states what a screen reader, a braille display and a keyboard give. The Telugu in the mockups is draft content from `content/te/lexemes`. It is not native-verified.

## The problem

A script quiz shows a Telugu glyph. A screen reader with a Telugu voice reads the glyph aloud. That speech is the sound, so it gives the answer away. If the glyph is hidden, the learner can only guess or press "Show answer". The learner then gets a wrong or hint outcome with no way to do better. A learner who cannot see a glyph also cannot learn its shape.

## Which quiz types have a script facet

| Type | Script facet | Today for a screen reader |
|---|---|---|
| `recognition` | Prompt or answer is `script`. Akshara use only `script` and `audio`. Words can also use `romanization` or `gloss`. | The Telugu voice reads the prompt and the legend. This gives the answer. |
| `listening` | The answer is `script`. | The Telugu voice reads each choice. This gives the answer. |
| `matching` | A side is `script`. | The Telugu voice reads the tile. This gives the answer. |
| `recall` | Answer is `script`, typed. No script prompt in v1. | No leak. The prompt is meaning or audio. No change needed. |
| `tracing` | A guide letter. Unscored. "Done" works with no drawing. | No score. Needs only a non-visual text: "Drawing step. Press Done." |

All 3 options cover recognition, listening and matching. Each also gives the word case (a decodable word), because a Telugu voice reading a whole word is the same leak.

## What all 3 options share

1. **A mode, not a skip.** A one-time notice appears before the first step of a lesson that shows a script facet. A `present` step counts. A setting keeps the choice. A "Use letters instead" button is on each step. No tutorial. The mode is also open to low-vision learners.
2. **The glyph leaves the accessibility tree before the answer.** No Telugu text is on the page. After the result, the glyph shows with `lang="te"` as a reference, and the result text gives the names beside it with `lang="en"`. The Telugu voice then helps, because the step is over.
3. **No autoplay.** Sound plays only on a button press. "Listen first" (ADR-0010 section 5, rule 12) still applies.
4. **Same score.** Same outcomes (correct, wrong, hint) and the same review records for the item. No penalty and no skip outcome.
5. **A decision for the human, the same for each option.** A review record has a prompt facet and an answer facet. The non-visual step needs a flag so that the stats can show it. Decided: a field `variant: "non-visual"` on `srs.reviewed` version 2, with the authored facets unchanged (ADR-0011 section 4, rules 5 to 7). Does the step count in the `readingScript` skill (progress spec section 3.2)? The human answered on 2026-12-16: "Count it separately". A version 2 event is left out of the `readingScript` total. It schedules the card the same and still counts in the other rows, for example `listening`. The event keeps `variant`, so a later view can show a separate count.
6. **Not tested with real assistive technology.** The mockups are static. Real NVDA, TalkBack, VoiceOver and braille display tests are a build-stage task. keyboard.md says braille displays are advisory in v1.

## Option A: Letter names

**Idea.** Each code point gets a short English name, for example "long aa" for ఆ and "vowel sign long aa" for ా. The learner links names to sounds with the existing pick and match steps. A word is shown as a list of names, one for each code point. For example ఆకు is "long aa, ka, vowel sign u".

**What the learner gets**

- Hears: English names ("long aa", "ka") in an English voice. Sounds come from a clip on a button press.
- Reads (braille): the names, as plain English text.
- Keyboard: no new pattern. Keys 1 to 3, native selects, Space on a play button.

**How it avoids the leak.** The glyph is not on the page. The Telugu voice has nothing to read. A word is never said as one word. It is a list of names, so the learner must assemble the sounds.

**Scoring.** Name to sound, and sound to name. Same outcomes. Letter names keep long and short vowels apart ("short a", "long aa"), unlike a casual spelling.

**Strengths**

1. It reuses `ChoiceItem` and `MatchingItem`. Only the facet text changes.
2. The names are the same as the keyboard key names (keyboard.md section 8.2). So the learner learns the words that they need to type and to hear a screen reader.
3. It works with a screen reader, with a braille display and with no braille at all.

**Weaknesses**

1. The learner never learns the print shape, so a later sighted switch needs more work.
2. It needs a name for each code point that a script item can hold. The key names of keyboard.md section 8.2 give most of them; `letterName` adds the rest. The vowel-name question `pending-scr-vowel-name` is open. A linguist checked the English names on 2026-12-16; they stay draft.
3. It is close to a romanization quiz, which ADR-0010 section 4, rule 9 bans for akshara. ADR-0010 section 5, rule 13 ("Not romanization") explains the difference: a name says which written symbol is on the screen.

**Cost.** Small to medium. About 4 beads: ADR amendment, name table, player facet and word spelling, accessibility tests. The skill match is good for speech and for typing.

**Suits.** Screen reader users, with or without braille. Learners who want the least new thing to learn.

## Option B: Hear it, type it

**Idea.** The learner hears a sound and types its letter with the Telugu keys (or an OS keyboard). The keys have names. A match step becomes a list of "hear, type" rows.

**What the learner gets**

- Hears: a clip on request. After a key, the key name ("long aa"). After the check, the Telugu voice and the English names.
- Reads (braille): the typed letter, if the braille table supports Telugu. If not, the key name in the live region.
- Keyboard: the field, the key panel (6l7.9, 6l7.10) and the live region that exist already.

**How it avoids the leak.** The prompt is only a clip. The Telugu voice reads only what the learner types.

**Scoring.** Exact letter match. A wrong letter is wrong. "Show key name" is a hint. A letter diff in text is shown (keyboard.md section 6.4). This tests sound to letter, so it is harder than picking from 3.

**Strengths**

1. The learner produces the real letter, so it gives the closest skill to reading and writing Telugu.
2. A recall step with an audio prompt and a script answer exists already for words.
3. It also trains the keyboard that the learner needs to use the app.

**Weaknesses**

1. It is harder than the sighted pick step, so it is not equal. Hints and a letter-by-letter diff must carry the learner.
2. Screen reader behavior with the custom key panel is not tested (keyboard.md KB-13a). The Q9 echo question is open.
3. The learner must learn the key layout before the first quiz, so an extra present step is needed.

**Cost.** Medium. About 5 beads: ADR amendment (recall for akshara), typing step for letters, "hear and type" rows for matching, hint and diff, assistive technology tests. It depends on KB-13a.

**Suits.** Learners who already use a screen reader on a phone and want to type. Not for a learner with limited fine motor control, who may prefer to pick.

## Option C: Braille cells

**Idea.** The letter is a Telugu braille cell. The learner links each cell to its sound. With a braille display, they read the cell by touch. Without one, the screen reader gives the dot numbers.

**What the learner gets**

- Hears: dot numbers ("dots 3 4 5") or nothing, if a braille display is in use. Sounds on a button press.
- Reads (braille): the real braille cell. This is the only option where the learner reads the answer by touch.
- Keyboard: no new pattern.

**How it avoids the leak.** No print letter and no Telugu text is on the page.

**Scoring.** Sound to braille cell. Same outcomes. This is the reading skill that a braille reader actually uses for Telugu.

**Strengths**

1. It teaches the script that a blind Telugu reader really uses.
2. A braille display user reads by touch, so it feels like reading.
3. It needs no Telugu voice at all, so it works the same on every device.

**Weaknesses**

1. It teaches braille, not print shape. It is a different skill, and a different thing to learn, for a learner who does not read braille yet.
2. A learner with no display must decode dot numbers in memory. This is slow and tiring for words.
3. It needs a braille specialist and a native speaker to check every cell. The cells in the mockup are examples only.

**Cost.** Large. About 7 beads: braille expert review, cell table, a present step per lesson, SVG cell component, ADR amendment, display tests, a text path for no display.

**Suits.** Learners who read braille and own a display. It is not a good first choice if the learner has no braille.

## Compare

| | A: names | B: type | C: braille |
|---|---|---|---|
| Works with a screen reader alone | Yes | Yes | Weak (dot numbers) |
| Works with a braille display | Yes (English) | Only with a Telugu braille table | Best |
| Skill matches sighted quiz | Name to sound | Sound to letter | Cell to sound |
| Reuses current components | Most | Some | Few |
| New content | Name table | Key-name hints | Cell table, expert |
| Cost | Small to medium | Medium | Large |
| Main risk | Close to romanization | Untested panel with readers | Expert and content |

## Recommendation

Choose **option A for v1**.

1. It meets the acceptance criterion at the lowest cost. A blind learner can finish recognition, listening, matching and word steps.
2. It works for every learner, with a screen reader and with or without braille. Option B depends on untested screen reader behavior. Option C fails for a learner with no display.
3. The names are the keyboard key names. So the skill carries over to typing in a later step. Add option B later as a second step, because the recall step with an audio prompt already exists.
4. Treat C as a later track for braille readers. Do not block v1 on it.

Before a build:

- The human accepts the amendment for ADR-0010 and ADR-0011 (the flag, and the reason that names are not romanization).
- A linguist writes and checks the name table, and answers `pending-scr-vowel-name`.
- The `accessibility` agent reviews the three options (done on 2026-12-15, see the last section).

## Accessibility review

Reviewer: `accessibility` agent, 2026-12-15. Method: read the 3 mockups, the ADR and keyboard spec text, `ChoiceItem`, and calculated contrast with a Node script. I did not render the mockups in a browser. I did not test any screen reader, braille display or real phone. All speech and braille statements below come from the markup and from the specs. They are claims to test (see "Not tested").

### Ranking for accessibility

1. **Option A (letter names).** Best. Works with speech, with braille (plain English text) and with no braille. Lowest risk of a leak. Needs the fewest new screen reader behaviors.
2. **Option B (hear it, type it).** Second. Good skill, but it has a leak through the key caps and depends on the untested custom key panel (KB-13a).
3. **Option C (braille cells).** Third for v1. Best for a learner who reads braille, but a learner with no display gets a heavy memory task. Its mockup hides the cells from a braille display.

I agree with the recommendation of A for v1, with the changes below.

### Checks that are the same for all 3 options

- **Contrast (calculated).** Light: muted text on white 7.56:1, on the soft panel 6.76:1; accent 6.70:1; OK green 7.13:1; border on white 4.83:1. Dark: muted 11.95:1, accent 9.84:1, OK green 12.63:1, border 6.99:1. All pass 4.5:1 for text and 3:1 for borders. The light border on the soft panel is 4.32:1, which passes 3:1. No finding.
- **Color.** A selected choice has a filled radio, a thick border and a soft fill. The result uses the words "Check result" and "Almost". So color is not the only signal. Not run through a CVD matrix, because no pair depends on hue alone. Under `forced-colors`, a CSS-drawn radio and a background fill can vanish. Use native `<input type="radio">` in the build.
- **Touch targets.** Buttons, choices and fields are 44 px or more in the CSS. Pass 2.5.8, and meet 2.5.5.
- **No time limit, no autoplay, no pressure.** Pass. Keep it so.
- **Sound is the only form of the sound.** All 3 options use a clip as the sound side. A deaf-blind learner has no path in any option. No option gives a text form of the sound (romanization is banned for akshara by ADR-0010 section 4, rule 9). The human should either accept this for v1 or ask for an after-answer text hint such as "like the a in far". Only A can carry this hint easily (in its name table).
- **Glyph hidden from assistive technology but a low-vision learner may want it.** The mode is described as open to low-vision learners, but the glyph is removed from the page. A learner who uses magnification and no screen reader loses the shape, which is the thing that they can learn. Fix for all options: keep the visible glyph on screen and mark only the glyph `aria-hidden="true"`, with the name or cell text as the accessible name. Then a screen reader hears no Telugu, and a magnifier user sees the shape. Check 2.5.3 (Label in Name) on any control that shows the glyph.
- **"Use letters instead" is `<a href="#">`.** It does an action, so it must be a `<button>`. Also say where focus goes after the switch (the step heading). MINOR.
- **Choice and sound buttons in A and C.** "Choice 1" and "Sound 1" are 2 separate controls with a separate name. Link them (`aria-describedby`, or one group per choice named "Choice 1") so that a TalkBack user does not need to count swipes. Three clips to compare also load working memory, so keep replay free and allow any order.
- **Mode notice.** It shows once and is a normal step, not a dialog, so no focus trap. Good. The sighted learner also sees it. Keep the "Keep letters" button equal in size and weight to the other button.

### Option A: Letter names

- **Leak.** None. The page has no Telugu text before the result, and the sound is a clip on a button press. English names are read by an English voice. In the word step, the list of names is not a word, so no voice says the answer. One residual risk: if a name equals the romanization (for example "ka"), the word step is close to reading romanization. The skill is still decoding, so it is acceptable. ADR-0010 section 4, rule 9 needs the amendment that the file already proposes.
- **NVDA and TalkBack.** Native radios, fieldset with legend, labelled selects and buttons. This is the least risky structure of the 3. The `lang="en"` on names is right. No Telugu voice is needed.
- **VoiceOver, JAWS, braille display (advisory).** Plain English text. Works. The names must be spelled so that a text-to-speech engine says them well ("short a" can be read as the word "a"). Test the name table with NVDA, TalkBack and VoiceOver, as KB-13a does for key names.
- **Keyboard and motor.** No new pattern. Keys 1 to 3, native selects. Pass.
- **Cognition.** Short sentences. One task per step. The learner links one name to one sound. Easy to learn. The 50-name table needs consistent words. Do not use a different name in the quiz and on the keyboard (they are the same table, as the spec says).
- **Telugu legibility.** Not applicable until the result. After the result, show the glyph with `lang="te"`, at the larger Telugu size and line height, so the sighted-or-low-vision learner sees it.
- **Changes needed.** (1) Keep the glyph visible but `aria-hidden` for users who can see. (2) `<button>` for "Use letters instead". (3) Link each sound button with its choice. (4) Add an after-answer sound hint to the name table (also helps deaf-blind users). (5) Native radios for `forced-colors`.

### Option B: Hear it, type it

- **Leak (MAJOR).** [MAJOR] option-b.html:62 (key panel) — each key has an accessible name of English name plus the Telugu glyph with `lang="te"` (keyboard.md section 7.1, item 3). A Telugu screen reader voice reads each glyph. A learner can arrow through the keys, hear every letter, and pick the key that sounds like the clip. This gives the answer away, and the quiz then tests nothing. WCAG 1.1.1 test exception applies to the letter, but here the leak is in the answer path. Fix: in quiz mode, give the keys the English name only and mark the glyph `aria-hidden`. Then the learner must know the name-to-sound link, which the lesson must teach first. This breaks the keyboard spec rule that the name contains the visible glyph (2.5.3), so the spec needs a quiz variant. The typed field also echoes the Telugu letter. Say the key name, not the glyph, in the live region in this mode.
- **[MAJOR] option-b.html:62 — the key panel is untested with NVDA and TalkBack.** KB-13a and Q9 (does the screen reader read both the field change and the live region) are open. A blind learner cannot finish this quiz if the panel does not work. Fix: do not build B before KB-13a passes on both blocking platforms.
- **Difficulty is not equal.** Typing is harder than picking from 3. Add the hint and the letter diff (keyboard.md section 6.4) and let the learner replay the clip. Keep the diff text in English names, with the glyph shown after the result.
- **Motor.** Keys are 56 x 48 px or more. Good. A learner with tremor makes more wrong keys than in a pick step. Offer undo and no penalty for a delete. The "Show key name" hint is a good idea.
- **Small text.** Key name text is 12 px (`.75rem`). Raise to 14 px or more, or 16 px if space allows. MINOR.
- **Braille.** Typed Telugu in the field depends on the braille table. Without one, the display shows nothing useful. The key name in the live region is the fallback. Test.
- **Cognition.** Needs the key layout first. The "hear, type" rows in the matching step hold 3 clips in memory. Add replay.

### Option C: Braille cells

- **[MAJOR] option-c.html:62 and :104 — Unicode braille is hidden from a braille display.** The paragraph with the cells (`⠜⠅⠥`) and the SVG cells have `aria-hidden="true"`. The screen reader and the display then show only the dots as English text ("dots 3 4 5"). The page says "A braille display shows the cell". As marked up, it does not. This is the main selling point of C. Fix: put real Unicode braille patterns (U+2800 block) as visible text with an accessible name or `aria-label` that does not replace them (the braille is the text), and keep the dot numbers as the speech text. Test with NVDA braille output. Without that, C fails its own purpose.
- **Beyond WCAG, no-display path.** A learner with only speech must hold "dots 1 3 6" in memory and decode it. In word steps this is slow and tiring (fatigue, working memory). That learner gets a harder quiz than the sighted learner, so the equivalence fails for most blind learners, since many blind learners have no display.
- **Content risk.** The cells in the mockup are examples. A wrong cell teaches wrong braille. Needs a braille expert (the README says so). It also uses a different script (Bharati braille), not the print shape.
- **Good points.** No Telugu voice is needed, so no leak. A learner who reads braille gets a real reading skill. The SVG cell has a text equivalent (dots) in the answer, which passes 1.1.1 for sighted learners.
- **Low vision.** SVG dots are 9 px across with a 55 % opacity outline for "off" dots. Enlarge them and use a pattern that survives `forced-colors` (use `currentColor`). MINOR.
- **Word step.** The `lang="te-Latn"` tag on the romanization answers is fine. Romanization answers in a word step are allowed (ADR-0010).

### Open points for the human (accessibility view)

1. Accept that a deaf-blind learner has no path in v1, or add a text sound hint (needs a linguist).
2. Accept the quiz variant of the key names for B, if B is added later.
3. Decide whether the glyph stays visible (`aria-hidden`) in the mode for learners who can see a little. Recommended: yes.

### Not tested

- No rendering. The mockups were read as source, not viewed. The 320 px reflow, 200 % zoom, text spacing and Telugu vowel signs at 200 % were not checked.
- NVDA, TalkBack, VoiceOver, JAWS and braille output were not run. The statements about what is read come from the markup and the specs.
- The Telugu voice behavior with the key names (B) and with English names (A) is an assumption until KB-13a style tests exist.
- Ask `qa` for an automated check at build time (label `accessibility`): in the non-visual mode, the accessibility tree of a script quiz step has no Telugu text before the result (NVDA and TalkBack, plus a Playwright accessibility snapshot).
