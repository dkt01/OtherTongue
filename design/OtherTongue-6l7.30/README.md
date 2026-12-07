# Lesson player and quiz screens: 3 options

- **Bead:** OtherTongue-6l7.30. The human selects in bead OtherTongue-6l7.31.
- **Status:** Option C selected by the human, 2026-12-07. The `accessibility` agent re-checked the changes from source. The accessibility notes are at the end.
- **Inputs:** [ADR-0010](../../docs/adr/0010-lesson-and-quiz-format.md), [lessons spec](../../docs/specs/lessons.md), [ADR-0006](../../docs/adr/0006-tts-model-credits-and-clip-replacement.md) D9 and D12, [romanization spec](../../docs/specs/romanization.md) section 4.5. The draft labels and the sound-off behavior also use [ADR-0012](../../docs/adr/0012-alpha-mode-draft-lessons-and-draft-audio.md).
- **Visual style:** the overall style is not chosen yet (bead OtherTongue-uei.43). All 3 options use the current app style: system font, plain surfaces and one blue accent.

## Selected: option C

The human chose option C on 2026-12-07. The exact words:

> "I like UI option C best, but I would like the "back" to be to the left of "continue""

Then, in a second message:

> "Reorder only the start screen, but I also want a way to go back to previous pages within a lesson"

[option-c.html](option-c.html) now holds the selected design with the changes below. [option-a.html](option-a.html) and [option-b.html](option-b.html) did not change. They stay as a record.

### Start screen

"Back" is left of "Start lesson". No other screen outside a lesson step changed its button order.

### Back inside a lesson

The orchestrator read the second message as follows. The human confirmed this reading on 2026-12-07 with the answer in "Looking back counts as a hint".

1. Every step after the first has "Back" left of the main button ("Continue", "Check", "Done" or "Skip this step"). Step 1 has no "Back".
2. "Back" opens the earlier step as a read-only view. The view shows the learner's answer and the right answer. The learner cannot answer that step again. The score and the review records of that step do not change.
3. A notice says "Earlier step. Read only. Your answer stays as scored."
4. To go forward, the learner presses "Return to step N" (the main button, to the current step) or "Next step" (one step). "Next step" is hidden when the next step is the current step.
5. The header count ("Step 4 of 8") shows the step on screen. The progress bar keeps the step that the learner reached, and its name says so.

Design details that the builder also needs (proposed by the designer):

- A choice or a typed text on the current step stays when the learner goes back and returns.
- An answered current step shows its feedback again on return.
- A skipped step shows "You skipped this step", with no answer controls. A matching step shows each word, the chosen meaning and "Right" or "Wrong". These two views are not drawn.
- A read-only word step or note step still plays audio.
- The read-only view is view state in the player. Bead OtherTongue-6l7.55 must include it. The hint outcome needs the lesson engine (see below).
- For bead OtherTongue-6l7.55: the system or browser back gesture goes one step back, like "Back". On step 1 it opens the exit dialog, which says that the place is not saved.

Drawn: screens 16 (recognition) and 17 (recall) of option C. Screen 18 shows the return to a step after "Back".

## Decision: looking back counts as a hint

The human answered on 2026-12-07:

> "Count it as a hint"

- "Back" stays. If the learner uses it while the current scored step has no answer, that step gets the outcome `hint`, as with "Show answer".
- On such a step, a line above the buttons says "Back before you answer counts as a hint." It is the accessible description of "Back".
- The earlier view then says "You looked back before you answered step 7. Step 7 now counts as a hint." The line is after the heading.
- After the return, the step says "This step now counts as a hint. You can still answer." It replaces the first line, and "Back" has no description (screen 18).
- After an answer, remove the hint line and the `aria-describedby` of "Back".
- The back gesture is the same as "Back", so it also counts.
- **Risk, for bead OtherTongue-6l7.55:** a learner can make the back gesture by accident, for example with an edge swipe. On an unanswered scored step, this gives `hint` with no warning at that moment, and there is no undo. The behavior does not change in this design.
- New words, notes, reading versions and tracing are not scored. They have no such line.

Proposed by the designer, for the builders:

- The step stays open on return, and the learner can still answer. The outcome stays `hint`.
- In a matching step, each pair gets `hint`.
- On a voice failure, the learner cannot answer, so "Back" does not count. The screen has no line.
- ADR-0010 section 10 has no action that marks a step as `hint` and keeps it open. The engine and its spec need this before the build.

## Decision: tracing button order

The human answered on 2026-12-07:

> "Done should be the first button keyboard navigation reaches, but back should be physically located to the left of done"

"Done" comes before "Back" in the DOM and in the keyboard order. "Back" shows to the left of "Done". The [lessons spec](../../docs/specs/lessons.md) does not change. This is the only step where the visual order differs from the keyboard order.

The accessibility re-check of c93ed63 finds this order acceptable under WCAG 2.4.3, with these build notes:

- Do not use a positive `tabindex`.
- Put "Done" first in the DOM, and move "Back" with `order: -1`.
- Use this on the tracing step only.

## Decision: keep the "hide English" switch

The human answered on 2026-12-07:

> "Keep it"

The switch never hides the question text of a quiz. Proposed by the designer: it also never hides the answer choices, because the learner could not answer.

## Decision: no skip on quizzes without sound

The human decided on 2026-12-07 for PR #80:

> "Learners shouldn't be able to skip quizes"

When asked about sound quizzes:

> "Keep the audio skip"

So in option C, recognition, matching and recall have no "Skip this step". Sound quizzes keep the skip, and the reading step when sound is off. "Show answer" is not changed: it counts as a hint (ADR-0010 section 10, rule 5). Tracing is not a quiz, and "Done" still works with no tracing. The accessibility MAJOR on script quizzes is deferred to bug bead OtherTongue-luy.

## Decision: sound off shows the reading version

The human decided on 2026-12-07 that sound off shows the "Reading version" of option C. The exact words:

> "Reading version (Recommended)"

- The "Sound" button in the lesson header changes the saved "Sound steps" setting of [ADR-0012](../../docs/adr/0012-alpha-mode-draft-lessons-and-draft-audio.md). It is one setting, not a second one for the lesson.
- The switches have fixed names: "Romanization", "English" and "Sound". `aria-pressed` gives the state. A visible mark (check or cross) shows it, and the mark is not part of the name. "Slow, 0.75×" works in the same way.
- ADR-0012 section 6, rule 6 names the header button "Sound on" or "Sound off". This design uses the fixed name. Builders follow the design. A later ADR must record the change.
- With the setting off, a step with sound shows the reading version. It is not scored.
- The sound check answer "I cannot hear audio" (ADR-0006 D9 rule 3) sets the setting to off. The mockup said "No sound" before.
- ADR-0012 (accepted 2026-12-07) has the reading version and the header button (section 6). The mockup uses its heading "Reading version: sound is off". The case with no Telugu voice is not drawn.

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
- A step that needs sound has "Skip this step" and "Turn sound steps off". The first-use sound check also has "No sound" (option C now says "I cannot hear audio").
- A voice failure shows "Audio is not available on this device".
- Recall accepts English letters or the system Telugu keyboard. There is no on-screen keyboard. A listed spelling that is not the main one is correct, and the app says so.
- Right and wrong use text, an icon and a border style, not only color.
- Exit asks first. The place is not saved, and the lesson starts again (ADR-0010 section 10, rule 4). So there is no resume screen.
- Telugu text has `lang="te"`, a larger size and more line height.
- Controls are at least 44 by 44 CSS px.

**Screens in each file:** start with a short first-run tip, sound check, new words, hidden romanization and note. Then recognition (2), listening, voice failure, sound off, matching (2) and recall (3). Last: tracing, exit, end, and loading with content error. The app needs no network, so there is no separate offline screen. Option C has 3 more screens after the choice: 2 read-only views of an earlier step, and the return to a step after "Back".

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

**How it differs:** dense layout. New words are a list with a detail view. Matching has one native select for each word (changed after the review; it was word-to-slot). Desktop shows number keys for choices. With sound off, a listening step becomes an unscored reading step.

**Strengths**

1. The helpers and sound take one press to change, with no menu.
2. Desktop uses the width well, and number keys make quiz work fast.
3. A learner with no sound still sees the word of each sound step.

**Weaknesses**

1. The phone screen is crowded. The switch labels are small, and they can wrap with large text.
2. It looks like a tool, not a calm lesson. New learners have more to understand.
3. Number keys must work only when focus is in the answer group (WCAG 2.1.4). The question and the answer are far apart for a screen magnifier user.

**Who it suits:** a frequent learner with a computer who wants control.

## Recommendation

This was the designer's advice before the choice. The human chose option C.

**Option A.** It fits the Alpha 0 audience: friends and family on phones, in lessons of about 15 minutes. It gives the Telugu text the most room, it needs the least code, and the accessibility review ranks it first. As drawn, A does not yet have low risk with large text or screen readers: see the MAJOR findings in "Accessibility notes". If you miss a part of another option, ask for it. Two parts move easily into A: the native-select matching of B, and the reading view of C for a left-out sound step.

## Questions for the human

All questions to the human are closed on 2026-12-07.

| # | Question | Answer |
|---|---|---|
| 1 | Is the read-only view what you meant by "Back"? | Closed. The answer to question 2 confirms the reading. |
| 2 | "Back" lets a learner look up an answer before a quiz. Is that acceptable? | "Count it as a hint" |
| 3 | Tracing: "Back" or "Done" first? | "Done should be the first button keyboard navigation reaches, but back should be physically located to the left of done" |
| 4 | What shows when sound is off? | "Reading version (Recommended)" |
| 5 | Keep the "hide English" switch? | "Keep it". It never hides the question text of a quiz. |

**Open builder test, not a question for the human:** is the "Slow" switch useful with the device voice? A builder tests it on both test phones.

## Focus order (for builders, option C)

1. On a new step, move focus to the step heading (`h1`, `tabindex="-1"`). "Back", "Next step" and "Return to step N" also move focus to the `h1` of the step that shows. The end screen heading gets focus in the same way. For these controls, ignore key repeat and a double press. The heading of an earlier step says its state, for example "Step 4, earlier, read only: Choose the meaning". The first part can be visually hidden, but it must stay in the heading text.
2. Then: the question (and play button), the choices, "Back", the main button, then the links below. On the tracing step, "Done" comes before "Back" (see "Decision: tracing button order").
3. "Check" and "Continue" are one button node. Only the name changes, so focus stays on it. Ignore key repeat and a double press.
4. The empty status region is in the page before the answer. The feedback text goes into it. Do not rely on color.
5. After "Show answer", move focus to the main button.
6. The tracing canvas is hidden from assistive technology.
7. A dialog traps focus and returns it on close.
8. The hint line comes after the heading, in the DOM and on screen. Focus moves to the heading, so the line is also announced once. Use a status region that is already in the page, and fill it after focus moves. This applies to the earlier view and to the return to the step.
9. When the "Sound" switch changes the current step to the reading version, focus stays on the switch. Announce "Reading version: sound is off" in a polite status region.
10. On a load error, move focus to the error heading (`h1`). "Try again" is the first button.

## Status of the MAJOR findings in option C

The line numbers in the accessibility notes refer to the files before this change (commit ab03c3a). Re-check of 89fbc4f, 2026-12-07, from source: the option C MAJORs and the shared heading MAJOR are fixed; the read-only views added 2 MAJORs, fixed after. A re-check of df69036 found both fixed. Not rendered and not tried with a screen reader.

| Finding | Change in the mockup |
|---|---|
| Shared: focus is lost after an answer | The main button keeps its place. A status region is present before the answer. The one-node rule is in "Focus order". A static file cannot show it. |
| Shared: no skip on script quizzes | Not changed. The human decided that learners cannot skip quizzes without sound. Deferred to bug bead OtherTongue-luy. |
| Shared: no step heading | Each lesson step has an `h1` task line with `tabindex="-1"`. |
| C: selected choice is only visual | Native radios in a `fieldset` with a `legend`. |
| C: false region names | The "Question" and "Answer" region names are removed. |
| C: word-to-slot matching | One native select for each word. "Right" and "Wrong" are outside the label. |

The MINOR and NIT findings stay open for the builders, except `scope="col"` on the table headers, which is done.

## Accessibility notes: first review, before the changes to option C

Reviewed from the HTML source on 2026-12-07. No screen was rendered or tried with assistive technology.

### Ranking

| Rank | Option | MAJOR findings (shared + own) | Main reason |
|---|---|---|---|
| 1 | A | 3 + 2 | One task on each screen. The fixes are local. |
| 2 | B | 2 + 2 | Good headings and matching. The growing page needs much focus and scroll work. |
| 3 | C | 3 + 3 | Dense on a phone. State and region names are wrong or missing. |

If you select A:

1. Use the native selects of B for matching.
2. Make the task line a heading.
3. Do not fix the action bar over the content.
4. Consider the reading view of C for sound steps.

### What passes (all 3 options)

- **Contrast, calculated, both themes.** The lowest text pair is 4.82:1 (dark, muted on the "right" background). The lowest border or focus pair is 3.76:1 (dark, line on the selected background). The focus outline is 6.09:1 or more on the page, surface and selected backgrounds.
- **Color vision (Machado, severity 1.0).** The "right" and "wrong" backgrounds become hard to tell apart: light theme, deuteranopia ΔE 3.1 and achromatopsia 4.1. The "right" and "wrong" text colors: light theme, achromatopsia ΔE 2.6. Dark theme "right" and "wrong" backgrounds: achromatopsia 2.6. This is acceptable, because words, icons and a solid or dashed border give the same information.
- All Telugu text has `lang="te"`. No English text is inside it. Telugu is larger, with line height 1.7 to 1.8.
- Quiz play buttons do not give the answer away. No autoplay. No time limit. No streak or loss message.
- Listening steps have a skip. Tracing has "Done" with no drag. Buttons are 44 px or more.

### Hearing: the "No sound" path

| Option | Behavior | For deaf and hard of hearing learners |
|---|---|---|
| A | One notice, then later sound steps are passed over | Meets "no penalty". The step counter then jumps with no reason. The learner gets no practice from those steps. |
| B | A row stays, with "Turn sound on" | Clear and easy to undo. The row is above the new step heading, so a screen reader user can miss it. |
| C | An unscored reading view | Best. The learner still gets the word, romanization and meaning. |

Recommendation: A or B with the reading view of C.

### Findings for all options

- [MAJOR] README.md:107 — After an answer, "Check" and "Show answer" are removed and "Continue" appears. Focus can go to the page body. The focus order does not cover this (WCAG 2.4.3; keyboard, switch and screen reader users). In B, this applies to recall and matching. Fix: keep one button node and change its name from "Check" to "Continue". Ignore key repeat and a double press. Keep an empty `role="status"` region in the page before the feedback text goes into it.
- [MAJOR] option-a.html:1598 — Script quizzes (recognition from script, matching) have no skip with no penalty. "Show answer" counts as a hint. Matching has no exit at all (WCAG 1.1.1, test exception; screen reader users with no Telugu voice, braille users). The same is true in B and C. Fix: add "Skip this step" with no penalty. ADR-0010 section 5, rule 8 gives a skip only to audio steps, so this needs an ADR change.
- [MAJOR] option-a.html:1598 — In A and C, most quiz and word steps have no heading. The task line is a styled paragraph (also option-c.html:1795). The focus order says to move focus to it (WCAG 1.3.1, 2.4.6; screen reader users). Fix: make the task line the `h1` of the step, with `tabindex="-1"`.
- [MINOR] option-a.html:769 — Dialogs have `role="dialog"` but no name and no `aria-modal`. Fix: use native `<dialog>` with `showModal()` and `aria-labelledby`.
- [MINOR] option-a.html:771 — The sound check differs from ADR-0006 D9 rule 3. It asks "Did you hear Telugu?" before a play press. "No sound" and "No, that was not Telugu" are easy to confuse. Fix: ask after the first press, use "I cannot hear audio", and move focus to the question and back.
- [MINOR] option-a.html:1028 — Toggle names change with the state and also use `aria-pressed` ("Romanization: shown", "Slow, 0.75×: off"). A screen reader says the state twice, or "Sound off, not pressed". Fix: use a fixed name, `aria-pressed`, and a visible check mark.
- [MINOR] option-a.html:1601 — Single-answer choices are separate toggle buttons. Fix: use native radios in a `fieldset` with the task as `legend`. This gives the group name and "2 of 4".
- [MINOR] option-a.html:760 — "Draft audio" is not connected to the play button. ADR-0012 section 5, rule 6 requires an accessible description. B and C also use one label for several buttons, which differs from rule 4. Fix: add `aria-describedby` to each play button.
- [MINOR] option-a.html:594 — The draft banner is outside `main` and before the step heading. A screen reader user who starts at the heading does not hear it. Fix: on the start screen, include the banner text in the heading description.
- [MINOR] option-a.html:3049 — The recall field is not in a form, and the prompt and hint are not connected to it. Fix: use `<form>` so that Enter checks. Do not submit during IME composition. Add `aria-describedby` for the prompt, kin text and hint.
- [MINOR] option-a.html:3687 — Tracing shows అ with no romanization (beyond WCAG; learners and screen reader users with no Telugu voice). Fix: show "అ (a)".
- [MINOR] option-a.html:1235 — The play button name uses the romanization or the meaning. The name is not defined when both helpers are hidden. Fix: keep the meaning or the romanization in the accessible description.
- [MINOR] option-a.html:3869 — Exit loses the place. A phone that reloads the page also loses it (beyond WCAG; memory, fatigue, attention, old phones). ADR-0010 section 10, rule 4 decided this. Fix: plan resume after v1.
- [MINOR] option-a.html:4231 — The load failure is not announced as an error, and each page title is not specified. Fix: use `role="alert"` for the error. Set a unique `title` for each lesson (WCAG 2.4.2).
- [NIT] option-a.html:482 — No `prefers-contrast` rule. In `forced-colors`, set the tracing stroke to a system color, such as `CanvasText`.

### Option A: One card

- [MAJOR] option-a.html:569 — The design says "A fixed action bar", and feedback opens in it. With tall feedback, 200 % text, 400 % zoom or the phone keyboard, the bar can cover the question and the focused control (WCAG 2.4.11, 1.4.10; low vision, keyboard, small phones). Fix: put the bar in the normal page flow. Make it sticky only when the viewport is tall enough, and never for feedback.
- [MAJOR] option-a.html:2604 — Matching is 8 buttons in one grid. The reading and Tab order goes word, meaning, word, meaning. No group says which is which. No state or announcement tells that a pair was made. No instruction tells how to remove a pair. The result says "Missed" but never "Right" (WCAG 1.3.1, 4.1.2, 4.1.3; screen reader, switch, memory). Fix: use the native selects of B. Put "Right" or "Wrong" outside each label.
- [MINOR] option-a.html:2446 — Later sound steps are "passed over" and the counter jumps. Fix: show and announce one short line on the next step, for example "Step 7 needed sound. It was left out."
- [MINOR] option-a.html:1028 — The helper switches show on the first word step only. Fix: tell where they are ("Settings") on the other word steps.

Good: one task, a stable main button, and the shortest keyboard path.

### Option B: Lesson page

- [MAJOR] option-b.html:494 — The banner is sticky. When focus moves up the page, the banner can cover the focused control, and more at 200 % text (WCAG 2.4.11; keyboard, switch, magnification). Fix: do not make it sticky. If it stays sticky, set `scroll-padding-top` to its real height and test it.
- [MAJOR] option-b.html:1943 — A tap or Enter is the answer, with no undo. A mis-press makes a review record (beyond WCAG; tremor, switch, one hand, attention, magnification). Fix: select, then "Check", as in A and C.
- [MINOR] option-b.html:1945 — Choices use `aria-pressed` but never stay pressed. Fix: after the change above, use radios.
- [MINOR] option-b.html:1446 — Done rows and the "Outline" button (line 812) have no `aria-expanded`. Fix: add it. On desktop, add `aria-current="step"` to the current outline item (line 965).
- [MINOR] option-b.html:597 — The matching word column is fixed at 90 px. Long Telugu words can overlap the select with larger text. Not rendered. Fix: use `minmax(max-content, ...)` or stack at narrow widths.
- [MINOR] option-b.html:3604 — "Right" and "Wrong" are inside the `label` of the select, so they can become part of its name. Fix: move them outside and use `aria-describedby`.
- [MINOR] option-b.html:1461 — Two buttons have the same name "Show romanization". Fix: add hidden item context, for example "for older brother".
- [MINOR] option-b.html:5240 — On the end screen, a check icon marks "Review" and "Skipped" rows. Fix: use a different icon for each state.
- [MINOR] option-b.html:1446 — A long page needs managed focus and scroll. Fix: move focus to the new heading, and use no smooth scroll with `prefers-reduced-motion`.

Good: a heading on each step, native selects, and earlier words can be read again (memory).

### Option C: Split desk

- [MAJOR] option-c.html:1803 — The selected choice is only visual. Recognition and listening choices have no `aria-pressed` or checked state (WCAG 4.1.2; screen reader and braille users). Fix: use native radios.
- [MAJOR] option-c.html:657 — The panes are always named "Question" and "Answer". On start, new words, note, end and loading screens, these names are false (also lines 1155, 1170 and 4324) (WCAG 1.3.1, 2.4.6; screen reader users). Fix: name regions by their content, or use no region name and use headings.
- [MAJOR] option-c.html:2822 — Matching with word-to-slot does not say which word a slot gets. A placed word disappears with no announcement and no visible way to take it back (WCAG 1.3.1, 4.1.3; screen reader, memory, attention). Fix: use the native selects of B.
- [MINOR] option-c.html:501 — The header has 3 helper switches in a row that cannot wrap, with 12.5 px text. At 320 px or 200 % text it can overflow or clip. Not rendered. Fix: let it wrap, or move the switches to a menu on narrow screens. Use 14 px or more.
- [MINOR] option-c.html:827 — "Roman on" is unclear (cognition, voice control). Fix: use "Romanization".
- [MINOR] option-c.html:825 — "1/8" does not say what it counts. Fix: use "Step 1 of 8".
- [MINOR] option-c.html:1801 — Number keys must act only when focus is in the answer group (WCAG 2.1.4). NVDA browse mode uses number keys for headings, so they must stay optional. Do not hide the hints by frame width; use input capability.
- [MINOR] option-c.html:839 — New words need a press for each word, and the details change in another region. Visited words are not marked (switch users, attention). Fix: mark viewed words, or show a list.
- [MINOR] option-c.html:98 — The sound check says "lesson settings", but C has no "Settings" button. Fix: name the "Sound" switch.
- [MINOR] option-c.html:4325 — Table headers have no `scope`. Fix: add `scope="col"`.

Good: the reading view for no sound, and sound is one press away.

### Not shown in the mockups (the build must cover these)

- Script-strand quizzes on single letters. The accessible name or the spoken glyph must not give the answer. Offer a non-visual equivalent or a skip.
- Recall "ask again" (`ambiguous`, `wrong-script`): announce politely and keep focus in the field.
- Right answers in recognition and listening, the settings panel, the "not Telugu" dialog, and real-world fonts.

### Not tested

- 320 px reflow, 200 % and 400 % zoom, text spacing, `forced-colors`, both orientations, Telugu glyph rendering and clipping. All layout risks above come from the source only.
- NVDA, TalkBack, keyboard use, VoiceOver, JAWS, braille. The mockups are static.
- I did not run axe again. The designer's axe result is not part of this review.

### Automated tests to request from `qa` (bead label `accessibility`)

1. Playwright, Chrome and Firefox: finish a lesson with the keyboard only. Check focus after each answer and dialog, and that no focused control is hidden.
2. Playwright: 320 px, 200 % text, text spacing, `forced-colors`, and axe on each step in both themes.
3. NVDA and TalkBack (ADB): finish each quiz type and the "No sound" path. Check the feedback announcement and that quiz names do not give the answer.
