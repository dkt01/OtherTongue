# Lesson player and quiz screens: 3 options

- **Bead:** OtherTongue-6l7.30. The human selects in bead OtherTongue-6l7.31.
- **Status:** Proposed. Date: 2026-12-07. The accessibility notes are at the end.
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

**Option A.** It fits the Alpha 0 audience: friends and family on phones, in lessons of about 15 minutes. It gives the Telugu text the most room, it needs the least code, and the accessibility review ranks it first. As drawn, A does not yet have low risk with large text or screen readers: see the MAJOR findings in "Accessibility notes". If you miss a part of another option, ask for it. Two parts move easily into A: the native-select matching of B, and the reading view of C for a left-out sound step.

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
- [MINOR] option-a.html:760 — "Draft audio" is not connected to the play button. Proposed ADR-0012 section 5, rule 6 requires an accessible description. B and C also use one label for several buttons, which differs from rule 4. Fix: add `aria-describedby` to each play button.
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
