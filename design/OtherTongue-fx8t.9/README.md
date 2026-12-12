# Native speaker review portal on a phone: 3 options

- **Bead:** OtherTongue-fx8t.9. The choice bead is OtherTongue-fx8t.10.
- **Date:** 2026-12-11
- **Status:** Options ready for the human to choose. The `accessibility` agent added its notes. See [Accessibility notes](#accessibility-notes).
- **Inputs:** bead fx8t (epic), fx8t.2 (scope), the [app style](../OtherTongue-uei.42/README.md) chosen in uei.43 (layout of option C, colors of option A), [ADR-0003](../../docs/adr/0003-telugu-fonts.md).
- **No real data.** All items are invented samples. Their IDs start with `SAMPLE-`. The Telugu words come from `content/seed/raw/`. The reviewer ID `ns-0` is fake.

## What the reviewer needs

The human's first goal is that the portal is easy for the reviewer. These rules apply to all 3 options:

- Phone first, one hand. Visits last 1 to 5 minutes.
- The portal opens straight at the next item. There is no start screen.
- No message says she stopped too early. Progress counts what she did.
- No choice is selected at the start. The order of the choices is random each time.
- Not sure and Skip are always in view.
- All touch targets are 48 by 48 px or more.
- Telugu is large. Romanization, English, register and one example sit near it. She can hide romanization and English.

## How to open

Open a file in a browser. Each file is static and self-contained. The Telugu font is inside it. Each screen shows 4 frames: phone light, phone dark (360 by 780 px), desktop light and desktop dark (960 px). The controls do nothing. The screens have the same numbers in all 3 files.

| File | Option |
|---|---|
| [option-a.html](option-a.html) | A: One card, thumb bar |
| [option-b.html](option-b.html) | B: Queue list, items open in place |
| [option-c.html](option-c.html) | C: Card stack, tap to answer |

## Screen list

| # | Screen |
|---|---|
| 1 | First sign-in notice, with the agree tap |
| 2 | Queue home: progress, time left, resume |
| 3 | Item: spelling in English letters (a row for each spelling, then the main spelling) |
| 4 | Item: word (spelling, meaning, register, alternate word) |
| 5 | Item: phrase or lesson line (natural and common) |
| 6 | Item: confirm list |
| 7 | Item: open question |
| 8 | The Other field (Telugu or English letters) |
| 9 | Not sure and Skip: after the tap, with Undo |
| 10 | Save states (Saved on phone, Sent, Not sent with retry) and the offline banner |
| 11 | My answers: change before export |
| 12 | My answers: read-only after export, with a note field |
| 13 | End of the visit |
| 14 | Queue empty |
| 15 | Loading |
| 16 | Load error |

The audio card and the vulgar warning are not in this round (milestone 2).

## Comparison

| | [A: One card, thumb bar](option-a.html) | [B: Queue list, open in place](option-b.html) | [C: Card stack](option-c.html) |
|---|---|---|---|
| Idea | One item fills the screen. A fixed bar at the bottom holds the actions. | The queue is a list. An item opens in place. | Cards come one by one. Big tiles. The card flies away on a tap. |
| How an answer is saved | Tap choices, then tap **Save and next** | Answer the last part: the item closes, the next opens | Tap a tile: it saves, and the next part or card shows |
| Where Not sure and Skip are | In the fixed bottom bar | At the top of the open item | At the foot of the card, and by swipe as a shortcut |
| Multi-part items (word, spelling) | All parts on one page, in order | All parts open in the item | One part for each card face, with dots |
| Sense of progress | A bar of 17 segments | A bar, and a list with Done marks | Dots, and "3 done this visit" |
| Navigation | 3 tabs at the bottom (Queue, My answers, Help) on non-item screens | 3 tabs under the masthead | One menu in the masthead |
| Desktop | Side rail with the queue and keys | Two panes: list and open item | Centered card, with key hints |
| Taps for one answer in a one-part item | 2 | 1 | 1 |
| Risk of a wrong tap | Low (a save step) | Medium (Undo is on the collapsed row) | Medium (Undo is a message) |

## Option A: One card, thumb bar

**Idea:** One item fills the screen, and the bottom bar holds Not sure, Skip and Save and next.

**Strengths:**

- The thumb never moves. The actions are always at the bottom of the screen.
- A save step stops a wrong tap from saving. The reviewer can change her mind before she saves.
- It is the simplest model to learn and to build. Every item type uses the same page.

**Weaknesses:**

- It needs 2 taps for each answer.
- The bottom bar takes about 120 px of 780. Choices scroll in the part above it, and a word item (4 parts) is a long page.
- It feels like a form, with less sense of small steps than B or C.

**Suits:** A reviewer who wants to be sure of each answer, and who answers in a calm place.

## Option B: Queue list, items open in place

**Idea:** The queue is the page. An item opens where it is, and closes when she answers.

**Strengths:**

- She sees what is done and what comes next. Progress is easy to see.
- She can pick any item, so she can choose a short one for a short visit.
- On desktop, the list and the open item sit side by side.

**Weaknesses:**

- A word item opens as a tall block. Not sure and Skip are at the top of the block, and they may be far from her thumb.
- The page changes size when an item closes and the next opens. Some people lose their place.
- It opens at a list, not at one item, so it is the farthest from "straight to the next item" (the next item is open at the start, but the list is around it).

**Suits:** A reviewer who wants to see the whole queue and choose.

## Option C: Card stack, tap to answer

**Idea:** One card at a time, with big tiles. A tap answers and the card goes away.

**Strengths:**

- It is the fastest: 1 tap for an answer, with big tiles.
- Each part of a long item is one small question. This suits a short visit.
- The stack and the dots show small steps. "3 done this visit" rewards small work.

**Weaknesses:**

- A tap saves at once. A wrong tap needs Undo. This risk is the highest of the 3.
- Swipe is a shortcut that some people do not find. It must never be the only way. The mockup keeps the buttons in view for that reason.
- It needs more build work (animation, gestures, undo, motion settings for people who do not want motion).

**Suits:** A reviewer who answers often, in small bursts, on a phone.

## Recommendation

Choose **option A**, with the tap-to-save step of A and the dots of C for progress.

Why:

- The human's top goal is ease for the reviewer. A wrong answer is the main cost, because the export is final. A has a save step, so it is the safest.
- The thumb bar keeps Not sure and Skip in view at all times. This is the rule with the highest value. B and C keep them in view only for a short item.
- A is the cheapest to build and to test with TalkBack and a keyboard. All items share one page.
- The extra tap is small. If the pilot shows it slows people, C is a later change. The item data is the same.

If the human values speed over safety, choose C. If the reviewer likes to see the queue, choose B.

## Open points for the human

- The consent text on screen 1 is a sample. The legal and privacy agent writes the final text.
- The time estimate ("about 9 min left") assumes about 45 seconds for each item. The pilot gives the real number.
- "Done for now" in the menu leads to screen 13. The same screen shows when the queue is empty.
- Screen 12 follows the decision of fx8t.2 (d): a short note, no full correction.

## Accessibility notes

Reviewer: `accessibility` agent, 2026-12-11. Method: I read the code of the 3 files (HTML, CSS, ARIA), and I computed contrast and color-vision numbers with a Node script (Machado matrices, WCAG 2.x ratios). I did not see the pages in a browser, so nothing below is a rendering result. See "Not tested".

**BLOCKER: none.** These are mockups, and every problem below has a fix that fits the design. The MAJOR items must be fixed in the build. Items marked **(all)** are the same in A, B and C: they come from the shared header, the shared choice buttons and the shared CSS.

### What is good in all 3 options

- All touch targets are 48 px or more in the CSS (`.b` has `min-height:48px;min-width:48px`). Choices are 56 px, tiles in C are 72 px, rows and tabs are 56 px. Gaps are 8 px.
- Save state, offline and error use an icon and words, not only color (Saved on phone, Sent, Not sent, retry).
- Telugu is large: 22 px in the body, 30 px for a phrase, 44 px for a word, with line height 1.7 to 1.8. Telugu text has `lang="te"`. Romanization has `lang="te-Latn"`. English is not marked as Telugu.
- Romanization and English can be hidden with 48 px chips. No choice is chosen at the start. Not sure and Skip are plain buttons, and they have Undo.
- The error and offline texts say what happened and that nothing is lost. There is no streak, no loss message and no time limit.
- A visible focus ring exists on buttons: 3 px, `--acc`, offset 2 px (6.7:1 on light, 9.8:1 on dark).

### Measured contrast (all 3 options use the same colors)

Ratios of the pairs that the CSS really uses. Need: 4.5 for text, 3 for borders, focus and icons.

| Pair | Light | Dark |
|---|---|---|
| Text on page (`--fg` on `--bg`) | 17.7 | 17.0 |
| Text on gray card (`--fg` on `--surf`) | 16.1 | 14.1 |
| Muted text on page (`--mut` on `--bg`) | 7.6 | 9.4 |
| Muted text on gray card (`--mut` on `--surf`; also the disabled Save button) | 6.9 | 7.8 |
| Link, ghost button, current tab (`--acc` on `--bg`) | 6.7 | 9.8 |
| Primary button (`--onacc` on `--acc`) | 6.7 | 9.8 |
| Text on a chosen choice (`--fg` on `--sel`) | 14.5 | 11.0 |
| Warning banner text | 7.8 | 10.3 |
| OK banner and tag text | 8.3 | 8.3 |
| Error banner text | 8.2 | 8.2 |
| "Not sent" text in the header (`--badtext` on `--bg`) | 8.3 | 9.4 |
| "Not sent" text on an error banner | 6.8 | 5.3 |
| Border on page (`--line` on `--bg`) | 4.8 | 5.8 |
| Border on gray card | 4.4 | 4.8 |
| Border on a chosen choice | 4.0 | 3.8 |
| Border on error banner | 4.0 | 3.3 |
| Border on OK banner | 4.4 | **3.0 (2.98)** |
| Focus ring and 3 px chosen border (`--acc` on `--bg`) | 6.7 | 9.8 |

Result: every text pair passes in both themes. One border pair is just under 3:1: the 1 px border of the OK banner and OK tag in dark (2.98). The border is not the only sign (the text says OK), so this is MINOR. Fix: use `--fg` for the banner border, or make the dark `--line` a little lighter (#9aa3b2 gives 3.4 on that pair and still passes elsewhere).

### Color vision

Pairs tested with the protan, deutan and tritan matrices. Color is never the only sign in the mockups, so no pair is a failure. These pairs become hard to tell apart by color alone, and the builder must keep the word and the icon next to them:

- OK (green) and error (red) banners: in light, protan/deutan color difference falls from 24 to 9 and 3. In dark, the text colors fall from 24 to 9 and 3. The words (Sent, Not sent, retry) and the icons (check, alert) carry the meaning. Keep them. Do not shorten them to an icon.
- Warning (yellow) and OK (green) backgrounds: ratio about 1.0 to 1.1 in light for all three types. They look the same to many people. The tag text and icon decide. Keep them.
- A chosen choice (`--sel` blue-gray fill) against the page: ratio 1.2 in light for all types. The fill alone does not show the choice. The 3 px accent border and the bold text do. This is enough, but add a check icon (see A-3, C-3, B-3), because the border can be lost in `forced-colors` mode.
- Done and not-done segments or dots: color difference holds (done is a solid fill, not done is an outline). The current item has a thicker dark border. In protan and deutan its contrast to the done color is 2.7 to 3.3 in light and 1.6 to 1.8 in dark, so the current mark is weak in dark. The text "Item 6 of 17" or "3 done this visit" already says it. Keep that text.

### Findings for all 3 options

| ID | Severity | Finding | WCAG | Who | Fix the builder must apply |
|---|---|---|---|---|---|
| X-1 | MAJOR | No live region for save state, Undo, Skip, offline or errors. Only the Loading text has `role="status"`. | 4.1.3 | TalkBack, NVDA, low vision | One polite `role="status"` region in the page shell. Write short text into it: "Saved on phone", "Sent", "Skipped. Item 7 of 17 is open", "No connection. Answers are safe on this phone". Use `role="alert"` only for "Not sent". The region must exist before the text changes. Do not move focus. Announce state changes only, not every save. |
| X-2 | MAJOR | After an answer, Skip or Not sure, the focused button can leave the page (C and B remove it, A reloads the item). Focus falls to the top of the page or is lost. | 2.4.3, 3.2.2 | TalkBack, NVDA, keyboard, switch | After the action, move focus to the heading of the next item (`tabindex="-1"`), or to the Undo button when the item stays. Say the new item in the live region. Never leave focus on a removed element. |
| X-3 | MAJOR | Choices are plain `aria-pressed` buttons. The question (`h3`) is not tied to them. TalkBack and NVDA read "Yes, it is right, toggle button" with no question. A single choice is not a group. | 1.3.1, 4.1.2 | TalkBack, NVDA | Use native radio inputs in a `fieldset` with a `legend` (the question), styled as the same big buttons. This gives "1 of 3", arrow keys, and "selected". If a tap must save at once (C), use `role="group"` with `aria-labelledby` the question, and keep `aria-pressed`. Add a check icon to the chosen choice. |
| X-4 | MAJOR | The spelling rows (screen 3) have a pair of buttons "OK" and "Not OK" in each row. The row name is in a separate `span`. TalkBack reads "OK, toggle button" three times. | 1.3.1, 2.5.3, 4.1.2 | TalkBack, NVDA, voice control | Name each button with the spelling: `aria-label="koduku: OK"` (the label must start with the visible text for voice control: use visually hidden text after "OK"). Put the pair in `role="group"` named by the spelling. |
| X-5 | MAJOR | The header status "Not sent, retry" is a `span`. It looks like a call to act, but it is not a button. The only Try again button is on screen 10. | 4.1.2, 3.3.1 | All; TalkBack, keyboard | Make the status a button when the state is "Not sent": it retries, and its name is "Not sent. Try again". Show "Saved on phone" and "Sent" as plain text in the live region. |
| X-6 | MAJOR | Single-letter shortcuts in the desktop rail (A: 1-5, N, S, Enter; C: 1-5, N, S, U). | 2.1.4 | NVDA users (N and 1-5 are NVDA browse-mode keys), voice control, people who type in the Other field | Do not ship them on by default. Use a modifier (Alt+N), or turn them on in Help. Never act on a key while focus is in a text field. B has none. |
| X-7 | MAJOR | The header row is `white-space:nowrap` and holds the brand, the save status and a 48 px button in about 330 px. In the CSS this leaves almost no spare room at 100 %. At 200 % text or 320 px width it can clip or push out the Menu button. The frame has `overflow:hidden`. | 1.4.4, 1.4.10 | Low vision | Let the header wrap: brand and menu on row 1, save status on row 2 (or icon plus a short word, with the full text in the accessible name). Remove `nowrap`. Test at 320 px and 200 % (see Not tested). |
| X-8 | MAJOR | No item screen has a heading level 1 or 2 (only `h3` for questions). The page has no name for a screen reader to jump to, and screens 1, 2, 10, 13-16 do have `h1`. | 1.3.1, 2.4.6, 2.4.2 | TalkBack, NVDA | Add an `h1` to each item: "Item 6 of 17: word" (the Telugu word can follow in a `span lang="te"`). Use `h2` for the questions. Give each route its own `<title>`. |
| X-9 | MINOR | The disabled Save button (A) is `disabled`, so keyboard and TalkBack users cannot reach it and get no reason. Same risk in C for "Save this answer". | 4.1.2, 3.3.2 | TalkBack, NVDA, keyboard | Use `aria-disabled="true"` and a visible line: "Answer all 4 parts, or tap Not sure". Let the user press it and then say what is missing. |
| X-10 | MAJOR | There is no `prefers-reduced-motion`, `prefers-contrast` or `forced-colors` rule. Several states use only `box-shadow` or `background`, and `forced-colors` removes them: the current tab (`inset box-shadow`), the open item in B (`inset box-shadow`), done segments and dots (background fill only). | 1.4.11, 2.3.3, 1.4.1 | High-contrast mode users, vestibular | Add `@media (forced-colors:active)` rules: use a real `border-bottom` or outline for the current tab and the open item, and `forced-color-adjust` with `Highlight` for done segments. Add a check icon to chosen choices and the word "Done" near the segments. Add `@media (prefers-reduced-motion:reduce)` that switches off every animation. |
| X-11 | MINOR | Tabs and the menu are links and buttons with no state: the current tab is only bold plus a bar. The Menu button has no `aria-expanded`. | 4.1.2, 1.3.1 | TalkBack, NVDA | `aria-current="page"` on the current tab. `aria-expanded` and `aria-controls` on the Menu button. |
| X-12 | MINOR | Focus ring is defined only for `button`. Links (tabs) and the text fields use the browser default. | 2.4.7, 2.4.13 | Keyboard | Use `:focus-visible` for `a, button, input, textarea, select`. Keep 3 px and the 3:1 color. |
| X-13 | MINOR | Example sentences use 19 px Telugu (`.ex [lang=te]` is 1.2rem). The rest is 22 px or more. Small Telugu conjuncts lose detail. | beyond WCAG (1.4.8) | Low vision, dyslexia | Use `var(--te)` (22 px) for the example. Do not set a negative `letter-spacing` on any element that may hold Telugu (the `h1` rule has `-0.02em`). Keep line height at 1.7 or more. |
| X-14 | MINOR | The Other field has `lang="te"` but it also takes English letters. Phone keyboards may autocorrect romanization. | 3.3.2, beyond WCAG | Reviewers who type | Remove `lang` from the field. Set `autocapitalize="none" autocorrect="off" spellcheck="false"`. Normalize the saved text to NFC before saving. Tag the stored text with its script. |
| X-15 | MINOR | Romanization and English chips ("Romanization", "English") show a state but do not say what they do. If a blind reviewer hides romanization, the Telugu word has no readable form when the screen reader has no Telugu voice. | 1.1.1, 2.5.3 | NVDA (Windows has no Telugu voice by default), braille | Name them "Show romanization" and "Show English". Keep the choice for all items and for the next visit. Keep hidden text out of the page with `hidden`, not with a small font. Default is on when a screen reader is in use. |
| X-16 | MINOR | "about 9 min left" is shown on every item. For people with anxiety it can feel like a clock. | beyond WCAG (cognition) | Anxiety, ADHD | Keep it, but put a "Hide time" switch in Help. Use the word "about". Do not change the number while she works. |
| X-17 | MINOR | The word "Register" (screen 4, 5, 12) is a linguistic term. | beyond WCAG (3.1.5) | Cognition | Use "How formal" in the label. Keep "Casual, Neutral, Formal" as the choices. |

### Option A: One card, thumb bar

Rank for accessibility: **1 (best).**

Strengths for accessibility:

- The save step is the best protection against a wrong tap, and for tremor, one-handed use and a switch.
- The scrolling part and the bottom bar are separate boxes. The bar does not lie on top of the content, so a focused choice is not hidden (2.4.11 holds by design).
- Not sure and Skip always have the same place. Reading order is simple: item, questions, then the actions.

| ID | Severity | Finding | WCAG | Fix the builder must apply |
|---|---|---|---|---|
| A-1 | MAJOR | The bottom bar is about 120 px (two rows of 48 px) and fixed. With 200 % text, a landscape phone, or the on-screen keyboard open on the Other field, the bar can use most of the visible height. The reviewer then sees only a slice of the item. | 1.4.10, 1.4.4, 1.3.4 | Let the bar be one row when the screen is short: Not sure and Skip as a 2-column row, with Save and next above it only when there is room. Under `max-height: 500px` or when the keyboard is open, change the bar to `position: static` at the end of the scroll area. Add `scroll-padding-bottom` for the bar height. |
| A-2 | MAJOR | A word item has 4 parts on one page. Parts 3 and 4 are below the fold. The Save button stays off until the work is done. A reader who sees only the bar does not know that more parts exist. | 3.3.2, 2.4.6 | Show "Parts answered: 2 of 4" next to Save. Keep the `Part n of m` text as `h2`, not a `p`. State what happens if she answers 2 of 4 and taps Save (record the 2 and mark the rest Not sure?). Decide this with the human. |
| A-3 | MINOR | The chosen choice is shown by fill, 3 px border and bold. | 1.4.1 | Add a check icon (with `aria-hidden`) so the state survives `forced-colors` and color-vision loss. |
| A-4 | MINOR | The Skipped / Undo banner sits at the top of the scroll area. If she scrolled down, she cannot see Undo and nobody announces it. | 3.3.4, 4.1.3 | Put the Undo banner just above the bottom bar, or keep it in the live region with an Undo button that is always reachable. Keep it until the next action. Do not use a timeout. |

### Option B: Queue list, items open in place

Rank for accessibility: **2.**

Strengths for accessibility:

- No gestures, no shortcuts, no auto-advance on a tap. The list is a clear map for a low-vision or memory-limited reader: she can see what is done.
- Tabs sit at the top, so the on-screen keyboard does not hide them.

| ID | Severity | Finding | WCAG | Fix the builder must apply |
|---|---|---|---|---|
| B-1 | MAJOR | The open item is a `div` next to its list row button. The row has no `aria-expanded`, and the open block is not linked to it. TalkBack cannot tell that a row is open or closed. | 4.1.2, 1.3.1 | Use a disclosure: a row `button` with `aria-expanded` and `aria-controls`. Make the item header an `h2` that holds the button. Only one item is open. When it opens, move focus to its heading. |
| B-2 | MAJOR | Not sure and Skip are at the top of the open block. After the reader scrolls to question 4, they are out of view. This breaks the rule "always in view" in the bead, and a one-hand reader must scroll up. | 2.5.8 (effect), beyond WCAG | Repeat the pair at the end of the block, or make a sticky bar inside the open item (like A). Do not remove the top pair (reading order). |
| B-3 | MAJOR | When the last answer is given, the item closes and the next one opens. The page height changes under the finger, the focus point is removed, and TalkBack users lose their place. A list that moves also confuses people with ADHD or memory problems. | 2.4.3, 3.2.2, 1.3.2 | Do not close at once. Show "Saved. Next item" with a Next button, or close only after a Next tap. If it must auto-close, scroll the next item into view, move focus to its heading, and announce it (X-1, X-2). |
| B-4 | MINOR | The Undo button is on a collapsed row. It is a second `button` in a `div` row, and the row is a different control from the `li` buttons. | 2.4.3 | Put Undo in the same position for every state, and name it "Undo skip: Phrase". |
| B-5 | MINOR | The list has no list semantics (buttons inside plain `div`s). | 1.3.1 | Use `ul` and `li`. Put the "Done" tag text into the accessible name. |

### Option C: Card stack, tap to answer

Rank for accessibility: **3.** C has the lightest load for each screen and the best fit for 1 to 5 minute visits. It also has the most risk, and it needs the most fixes.

Strengths for accessibility:

- One small question for each card. This is the lowest cognitive load, which helps ADHD, fatigue and anxiety.
- "3 done this visit" is a positive progress message. There is no shame message.
- The buttons for Not sure and Skip are in view in the mockup (the swipe is only a shortcut).

| ID | Severity | Finding | WCAG | Fix the builder must apply |
|---|---|---|---|---|
| C-1 | MAJOR | A tap on a tile saves and changes the card at once. TalkBack users who touch to explore, people with tremor and switch users can save a wrong answer. The Undo banner is the only safety. | 3.2.2, 3.3.4, 2.5.2 | Keep Undo on screen until the next answer, with no timeout. Announce "Saved. Undo is available" in the live region. Add a setting "Ask me to confirm" that adds a Save step like A. Make that setting easy to find in Help. |
| C-2 | MAJOR | Swipe left or right for Skip and Not sure. A swipe from the left edge triggers the Android 13 Back gesture. TalkBack uses its own swipe gestures, so a custom swipe does not work for its users, and the text "swipe left: Skip" is read to them as an instruction that does not work. A tremor or a scroll can skip by mistake. | 2.5.1, 2.5.7, 2.5.2, 1.3.3 | Buttons already exist (good). Remove the swipe in the first release, or make it a setting that is off by default. If it stays: it must not start within 24 px of the screen edge, it must need a 100 px move, and it must not be the only way. Hide the swipe hint from TalkBack users (`aria-hidden="true"`), because it does not work for them. |
| C-3 | MAJOR | The page has no `main` and no `nav`. There are no landmarks on any screen (`<main>` 0, `<nav>` 0 in the file). Menu is one icon button named "My answers and help". | 1.3.1, 2.4.1 | Add `header`, `main` and `nav`. Name the Menu button "Menu". Open it as a dialog or disclosure with `aria-expanded`, keep focus inside, close it with Escape, and return focus to the button. |
| C-4 | MAJOR | The card "flies away" (animation). The mockup has no reduced-motion rule. | 2.3.3, beyond WCAG | Put the animation in a `prefers-reduced-motion: no-preference` block. In reduced motion, change the card with no movement. Nothing may flash. Keep the change under 200 ms. |
| C-5 | MAJOR | The single-letter shortcuts (1-5, N, S, U) on the desktop key line. | 2.1.4 | See X-6. |
| C-6 | MINOR | "Part 1 of 4" is in `p.cat` and the dots are `aria-hidden`. A listener hears no step count when the card changes. | 1.3.1, 4.1.3 | Announce "Part 2 of 4: ..." in the live region and move focus to the new question heading. |
| C-7 | MINOR | The tile grid is 2 columns. At 200 % text or at 320 px, two tiles with long labels ("Right, but not common") may wrap inside 72 px. | 1.4.10 | Switch to 1 column under 360 px or when the text is zoomed. Do not clip the label. |
| C-8 | MINOR | The Save this answer button appears only for the Other field. The change from "tap saves" to "type, then save" is a new rule on the same card. | 3.2.4 (consistency) | Show the same one-line help ("Type, then tap Save") and keep the button in the same place on every card with a field. |

### Cognitive load for a 1 to 5 minute visit

| | A | B | C |
|---|---|---|---|
| Items on the screen | 1 item, up to 4 parts in one scroll | The list plus 1 open item with up to 4 parts | 1 part at a time |
| Taps for one answer | 2 | 1 | 1 |
| Cost of a wrong tap | Low | Medium | Medium to high |
| Risk of losing place | Low | High (page moves) | Medium (card changes) |
| Best fit | Careful, calm | Planner | Fast, short bursts |

All 3 open straight at the next item or list. All 3 show the next step in words. A and C hold the load best. B asks the reader to look at the whole queue, which is a task she did not choose.

### Overall comparison and order

1. **Option A: best.** It has the fewest new risks. The fixes are small: X-1 to X-8, A-1, A-2. It is the easiest to make work with TalkBack and NVDA on the first build, and the save step protects people with tremor or a switch. I agree with the recommendation of the design choice.
2. **Option B.** No gestures and no shortcuts, but the page moves when an item closes (B-3), the disclosure is not exposed (B-1), and Not sure and Skip may be out of reach (B-2).
3. **Option C.** Best for a light screen, but it has the most work to make safe: C-1 to C-5 (accidental save, swipe, landmarks, motion, shortcuts). If the human chooses C, use a confirm setting and remove the swipe in the first release.

If A is chosen, take two ideas from C: the dot progress text "3 done this visit" (it is kinder than "Item 6 of 17"), and one question for each screen when the screen is small (the item shows one part and the bar says "Next part"). That cuts the load on A-2 without a new rule.

### Not tested (needs Playwright, a device or a human)

- All rendering: reflow at 320 px, 200 % text, 400 % zoom, text spacing (1.4.12), landscape, `forced-colors`, `prefers-contrast`, and whether the 44 px Telugu word, conjuncts and vowel signs show with no dotted circles in the embedded font.
- TalkBack on Android 13 and NVDA on Windows 11: the real speech of the live regions, the order of the choices, whether `te-Latn` is read with a Telugu voice, and how NVDA reads `lang="te"` when Windows has no Telugu voice. Ask `qa` for an automated TalkBack (ADB) and NVDA test of: open an item, answer, Undo, Skip, go offline, retry. Label it `accessibility`.
- Keyboard-only flow in Chrome and Firefox. Ask `qa` for a Playwright test with axe-core on each screen, a Tab-order test, and a focus-return test after Skip and Undo.
- On-screen keyboard and the fixed bar in A (A-1) on a real phone.
- Android 13 Back gesture against the swipe in C (C-2).
- VoiceOver, JAWS and braille: advisory only. By code, the same fixes apply (the group names, the disclosure state, the live region).
