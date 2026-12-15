# Script quizzes without sight: 3 options

- **Bead:** OtherTongue-luy. The human selects after the `accessibility` review. Nothing is built before that.
- **Status:** 3 options ready. The `accessibility` review is not done yet.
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

1. **A mode, not a skip.** A one-time notice appears before the first script quiz. A setting keeps the choice. A "Use letters instead" link is on each step. No tutorial. The mode is also open to low-vision learners.
2. **The glyph leaves the accessibility tree before the answer.** No Telugu text is on the page. After the result, the glyph shows with `lang="te"` as a reference. The Telugu voice then helps, because the step is over.
3. **No autoplay.** Sound plays only on a button press. "Listen first" (ADR-0010 section 5, rule 12) still applies.
4. **Same score.** Same outcomes (correct, wrong, hint) and the same review records for the item. No penalty and no skip outcome.
5. **A decision for the human, the same for each option.** A review record has a prompt facet and an answer facet. The non-visual step needs a flag so that the stats can show it. Proposed: a field `variant: "non-visual"` on `srs.reviewed`, with the authored facets unchanged. Open question: does the step count in the `readingScript` skill (progress spec section 3.2)? Proposed: yes. It tests the same item. This needs an ADR-0010 and ADR-0011 amendment.
6. **Not tested with real assistive technology.** The mockups are static. Real NVDA, TalkBack, VoiceOver and braille display tests are a build-stage task. keyboard.md says braille displays are advisory in v1.

## Option A: Letter names

**Idea.** Each letter gets a short English name, for example "long a". The learner links names to sounds with the existing pick and match steps. A word is shown as a list of names.

**What the learner gets**

- Hears: English names ("long a", "ka") in an English voice. Sounds come from a clip on a button press.
- Reads (braille): the names, as plain English text.
- Keyboard: no new pattern. Keys 1 to 3, native selects, Space on a play button.

**How it avoids the leak.** The glyph is not on the page. The Telugu voice has nothing to read. A word is never said as one word. It is a list of names, so the learner must assemble the sounds.

**Scoring.** Name to sound, and sound to name. Same outcomes. Letter names keep long and short vowels apart ("short a", "long a"), unlike a casual spelling.

**Strengths**

1. It reuses `ChoiceItem` and `MatchingItem`. Only the facet text changes.
2. The names are the same as the keyboard key names (keyboard.md section 8.2). So the learner learns the words that they need to type and to hear a screen reader.
3. It works with a screen reader, with a braille display and with no braille at all.

**Weaknesses**

1. The learner never learns the print shape, so a later sighted switch needs more work.
2. It needs a new content table of names for about 50 aksharas. The vowel-name question `pending-scr-vowel-name` is open. A linguist must check the table.
3. It is close to a romanization quiz, which ADR-0010 section 4, rule 9 bans for akshara. The ADR needs an amendment that explains the difference (the name is an ISO-based name, not a casual form).

**Cost.** Small to medium. About 4 beads: ADR amendment, name table, player facet and word spelling, accessibility tests. The skill match is good for speech and for typing.

**Suits.** Screen reader users, with or without braille. Learners who want the least new thing to learn.

## Option B: Hear it, type it

**Idea.** The learner hears a sound and types its letter with the Telugu keys (or an OS keyboard). The keys have names. A match step becomes a list of "hear, type" rows.

**What the learner gets**

- Hears: a clip on request. After a key, the key name ("long a"). After the check, the Telugu voice and the English names.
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
| Works with a braille display | Yes (English) | Maybe (Telugu table) | Best |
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
- The `accessibility` agent reviews the three options (not done yet).
