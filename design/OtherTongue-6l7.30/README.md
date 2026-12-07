# Lesson player and quiz screens: 3 options

- **Bead:** OtherTongue-6l7.30. The human selects in bead OtherTongue-6l7.31.
- **Status:** Proposed. Date: 2026-12-07. The accessibility review is not done yet.
- **Inputs:** [ADR-0010](../../docs/adr/0010-lesson-and-quiz-format.md), [lessons spec](../../docs/specs/lessons.md), [ADR-0006](../../docs/adr/0006-tts-model-credits-and-clip-replacement.md) D9 and D12, [romanization spec](../../docs/specs/romanization.md) section 4.5. The draft labels and the "No sound" path also use PR #78, which is not accepted.
- **Visual style:** the overall style is not chosen yet (bead OtherTongue-uei.43). All 3 options use the current app style: system font, plain surfaces and one blue accent.

## How to open

Open a file in a browser. Each file is static and self-contained. Each screen shows 4 frames: phone light, phone dark, desktop light and desktop dark. Use the links at the top to go to a screen. A wide window helps. Nothing works when you press it.

| Option | File | Model |
|---|---|---|
| A: One card | [option-a.html](option-a.html) | One step on the screen, action bar at the bottom |
| B: Lesson page | [option-b.html](option-b.html) | One growing page, done steps stay above, outline on desktop |
| C: Split desk | [option-c.html](option-c.html) | Question pane and answer pane, helper switches always visible |

## What the 3 options share

- The banner "Draft lesson, not yet checked by a native speaker" shows on the start, each step and the end. It is plain text with an icon and a border. It does not show on the loading screen, because the draft flag is not known yet.
- "Draft audio" is visible text next to the play controls, with "device voice (synthetic)". One label covers a step.
- Play button names follow ADR-0006 D12 rule 5. In a lesson step: "Play అమ్మ (amma)". In a quiz: "Play audio, item 5". The voice starts only on a press.
- A step that needs sound has "Skip this step" and "Turn sound steps off". The first-use sound check also has "No sound".
- A voice failure shows "Audio is not available on this device".
- Recall accepts English letters or the system Telugu keyboard. There is no on-screen keyboard. A listed spelling that is not the main one is correct, and the app says so.
- Right and wrong use text, an icon and a border style, not only color.
- Exit asks first. The place is not saved, and the lesson starts again (ADR-0010 section 10, rule 4). So there is no resume screen.
- Telugu text has `lang="te"`, a larger size and more line height.
- Controls are at least 44 by 44 CSS px.

**Screens in each file:** start with a short first-run tip, sound check, new words, hidden romanization, note, recognition (2), listening, voice failure, "No sound" path, matching (2), recall (3), tracing, exit, end, and loading with content error. The app needs no network, so there is no separate offline screen.

**Not shown:** typing and order quizzes (not in v1, ADR-0010 section 5). A right answer in recognition and listening. The "ask again" cases of recall (`ambiguous`, `wrong-script`). The dialog after "No, that was not Telugu". The settings panel. Real-world fonts.

**Mock data:** the words come from `content/te/lexemes`. All of them are `draft` records, and no native speaker checked them. The lesson "Family: first words" is invented for the mockup. The note text is a placeholder. The kin description on the recall screen is sample wording. The tracing letter అ is the first letter of అమ్మ.

## Option A: One card

**Idea:** one step, one task, one main button at the bottom. Feedback opens above that button.

**How it differs:** you choose, then press Check. Matching uses 2 columns of buttons. With sound off, one notice shows, and later sound steps are passed over.

**Strengths**

1. The learner sees one thing. The Telugu word is large.
2. The main button stays in the thumb zone. The same layout works on a phone and on desktop.
3. It is the smallest build: one step maps to one engine state (ADR-0010 section 10).

**Weaknesses**

1. The learner cannot look back at an earlier step.
2. Desktop has much empty space.
3. Tall feedback pushes the question up on a small phone. Check at 320 px and with large text.

**Who it suits:** a learner on a phone, in short sessions.

## Option B: Lesson page

**Idea:** the lesson is a page that grows. Done steps fold into rows that the learner can open.

**How it differs:** a tap on a choice is the answer (no Check button). Matching uses one native select for each word. Desktop has a step outline. A left-out sound step stays as a row with "Turn sound on".

**Strengths**

1. The learner can read an earlier word or note again with one tap.
2. Native selects work well with a keyboard and a screen reader, and need no drag or pair state.
3. The skip is visible and easy to undo.

**Weaknesses**

1. A mis-tap counts as an answer.
2. It needs the most work: scroll position, focus moves and folded rows. An old step can give away a quiz answer, so an opened row must be limited during a quiz.
3. The page is long on a phone. The banner, progress and header use much of the height.

**Who it suits:** an adult who reads and reviews, often on a tablet or computer.

## Option C: Split desk

**Idea:** the question stays in one pane and the answer in the other. Switches for romanization, English and sound are always on screen.

**How it differs:** dense layout. New words are a list with a detail view. Matching puts words into meaning slots. Desktop shows number keys for choices. With sound off, a listening step becomes an unscored reading step.

**Strengths**

1. The helpers and sound take one press to change, with no menu.
2. Desktop uses the width well, and number keys make quiz work fast.
3. A learner with no sound still sees the word of each sound step.

**Weaknesses**

1. The phone screen is crowded. The switch labels are small, and they can wrap with large text.
2. It looks like a tool, not a calm lesson. New learners have more to understand.
3. Number keys must work only when focus is in the answer group (WCAG 2.1.4). Slots need more instructions for a screen reader.

**Who it suits:** a frequent learner with a computer who wants control.

## Recommendation

**Option A.** It fits the Alpha 0 audience: friends and family on phones, in lessons of about 15 minutes. It gives the Telugu text the most room, it has the lowest risk with large text and screen readers, and it needs the least code. If you miss a part of another option, ask for it. Two parts move easily into A: the native-select matching of B, and the reading view of C for a left-out sound step.

## Questions for the human

1. **"No sound" path.** Which behavior: one notice and pass over (A), a row that stays (B), or an unscored reading step (C)? This depends on bead OtherTongue-6l7.157, which is not accepted.
2. **Helper switches.** ADR-0010 section 3, rule 9 gives a romanization reveal on `present` steps. A saved "hide English" switch is not in an ADR. Do you want it? Before an answer, quizzes never show the romanization.
3. **Slow speech.** Is the "Slow" switch useful with the device voice? A builder must test it on both test phones.

## Focus order (for builders)

1. On a new step, move focus to the step heading or task line.
2. Then: the question (and play button), the choices, the main button, then the skip links.
3. On the tracing step, "Done" is the first control after the heading. The canvas is hidden from assistive technology.
4. Announce feedback in a polite status region. Do not rely on color.
5. A dialog traps focus and returns it on close.

## Accessibility notes

Pending. The orchestrator runs the `accessibility` agent and adds its notes here.

The designer ran only an automatic check (axe: color contrast, names, labels and target size) on the 3 files. It found no violations. This check is not a review.
