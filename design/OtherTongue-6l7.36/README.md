# First-run tour, help, feature notices and install prompt: 3 options

- **Bead:** OtherTongue-6l7.36. The human selects in bead OtherTongue-6l7.37.
- **Date:** 2026-12-12.
- **Status:** Not selected. The `accessibility` agent reviewed the options, and its findings are fixed. It did not check the files again after the fixes. See [Accessibility notes](#accessibility-notes).
- **Inputs:** beads OtherTongue-6l7.1, 6l7.76, 6l7.77, 6l7.78 and m2z, [ADR-0002](../../docs/adr/0002-offline-storage-and-sync.md) ("Storage durability and eviction", Q3), [progress spec](../../docs/specs/progress.md) section 2, [plan, Phase 3](../../docs/plan.md).
- **Builds on:** the chosen style, [uei.42](../OtherTongue-uei.42/README.md) (layout of option C, colors of option A), [home, 6l7.32 option B](../OtherTongue-6l7.32/README.md) and [lesson player, 6l7.30 option C](../OtherTongue-6l7.30/README.md).

## How to open

Open a file in a browser. Each file is static and self-contained. It has the Telugu font of the app inside it. Each screen shows 4 frames: phone light, phone dark, desktop light and desktop dark. Screen 2 of option A has a second row of 4 frames. A phone frame is 360 by 780 px, and you can scroll inside it. The controls do nothing. The screens have the same numbers in all 3 files.

| # | Screen |
|---|---|
| 1, 2 | First-run tour: start, then end or reopened |
| 3 | Home after the tour, with the way to Help |
| 4, 5 | Help, and one help topic |
| 6, 7 | New feature: dictionary, and typing preview (unit 13) |
| 8, 9, 10 | Install: with an install button, on iPhone and iPad, with no install button |
| 11 | Offline, with changes that did not sync |
| 12, 13 | Find the install steps again, and Settings after the install |
| 14 | More than one message is due |

The files are [option-a.html](option-a.html), [option-b.html](option-b.html) and [option-c.html](option-c.html).

## Short comparison

| | [A: Guided pages](option-a.html) | [B: In place](option-b.html) | [C: Natural pauses](option-c.html) |
|---|---|---|---|
| Tour | 3 full screens | 3 boxes in the home page, next to the real controls | 1 welcome page |
| Help | A page: topic list, then a topic | A panel over the current page, this page's topic first | 1 page, topics open in place |
| Notice | Dialog on home | Strip under the masthead | Box on a lesson end screen |
| Install | Full screen after lesson 1 | Card on home | Box on the end screen of lesson 1 |
| Interruption | Highest | Medium | Lowest |
| Focus work | 1 dialog | Panel, plus focus moves in the tour | Only after a button removes a box |
| Build size | Medium | Largest | Smallest |
| Accessibility rank | 2 | 3 | 1 |

## What the 3 options share

### Words

All options use the same texts. The install text does not promise that data is safe:

> "Installing helps this device keep your progress. It is not a guarantee: the browser can still delete app data. Progress that synced stays in your account."

The tour has 3 ideas: every lesson is open, English letters are fine, and Help is always there. There are no points, levels, locks or "unlocked" words for lessons (6l7.32, decision 3). The notices are about features only.

Settings shows the result of the storage request (`persist()`) as plain text:

| Result | Text |
|---|---|
| Granted (drawn) | "Installed. The browser agreed to keep this app's data. Clearing the app still deletes it." |
| Refused | "Installed. The browser did not agree to keep this app's data, so it can delete it, for example when space is low. Progress that synced stays in your account." |
| Not supported | "Installed. This browser cannot promise to keep app data. Progress that synced stays in your account." |

### A message is decided once

The tour, the install prompt and each notice are "messages".

1. The app decides before it renders a page: this page has one message, or none.
2. It never inserts or opens a message on a page that is already on screen. This is also true when the first sync pull ends, when `beforeinstallprompt` arrives late, when the device comes online, when a sync ends and when "Update ready" goes away.
3. If the data is not ready at the render, the page has no message. The app decides again at the next natural pause: the next app start or the next lesson end, or a later visit to home for a message that lives on home.

Then, at that one decision:

4. No message during a lesson, a quiz, sign-in, sign-up or the recovery codes.
5. No message with a load error or "Update needed".
6. No message on a page that renders with "Update ready" or "could not sync". If one of these arrives later, it shows as it does today, and a message that is on the page stays.
7. The tour goes before the account deletion notice. In A and C, the tour is its own page, and home then renders with the notice. In B, a page with the account notice has no tour, and the tour waits for a later visit.
8. The order is: tour, install, dictionary, typing preview.
9. After one message, the next waits until the learner finishes another lesson or starts the app again. So the tour, then lesson 1, then the install prompt is possible.
10. If the install prompt cannot show, the next message takes its turn.

A new account that signs up on the device has nothing to pull, so its data is ready at once. A sign-in on a new device can render home before the first pull ends. Then there is no tour on that page.

### Install prompt

| Case | What the app does |
|---|---|
| The browser sent `beforeinstallprompt` before the render (Android, desktop Chrome and Edge) | Shows "Install". The button opens the browser dialog. A cancel there counts as "Not now". |
| The event did not arrive before the render | No prompt on this page. The prompt waits for the next natural pause. |
| iPhone and iPad | Shows the Share menu steps. |
| Safari on a Mac | Shows the step "File, then Add to Dock". This is not drawn. |
| No install support, or a browser inside another app | Shows no automatic prompt. Help and Settings have the words (screen 10). |
| Offline | Shows no automatic prompt. Help still has the steps. |
| iPhone or iPad with changes that did not sync | Holds the prompt. Help tells the learner to sync first (screen 11). |
| Already installed | Shows nothing. Settings shows the storage result (screen 13). |

- "Shown once" (6l7.1): save the dismissal on the device when the prompt shows. It does not sync, because installing is per device.
- "You can install later from Help or Settings." is under the prompt.
- Catch `beforeinstallprompt` at app start, because it can fire before the prompt is due. Call `preventDefault()` and keep the event.
- Call `requestPersistenceIfNeeded` after the first lesson and at the first installed start (ADR-0002, Q3).
- On iPhone and iPad, the home screen app has its own data. The learner signs in again there. Check this on a real device.
- On iPhone and iPad, the changes of the lesson that just ended can still be waiting when the end screen renders. Then the prompt moves to a later pause. This affects A and C most.

### Events and offline

- Write `onboarding.done` when the learner finishes or skips the tour. Reopening from Help writes nothing.
- Write `feature.unlocked` when a notice shows, so that it shows once, also on a new device (progress spec, `featureNotices`).
- The tour and Help are part of the app shell, so they work offline.
- Add a help topic only when its feature is in the app. The app shows nothing for a feature that it does not have.
- On screen 11, the waiting box is a status region that is there from the render. When the changes sync, its text becomes "Your changes synced. You can add the app now." It is read politely. This is a sync state, not a new message.

## Keyboard and focus rules

### All options

- "Help" in the masthead comes before "Settings" in the focus order. Its current state uses a fill, a bar, bold and underline, not an outline.
- A new page or screen moves focus to its heading (`tabindex="-1"`), except on the first load of the app.
- After "Not now", and after the browser install dialog (accept or cancel), move focus to the page heading. This is true for every option and every place of the button.
- When another button removes a message, also move focus to the page heading, unless a rule below names a different target.
- A message is there from the render, so it never takes focus away from a learner.
- "Step 1 of 3" and "New" come after the heading in the DOM, and the heading names them with `aria-describedby`.
- Welcome, Help, each help topic page and Install: each has a unique document title and one `h1`. Keep "Skip to content" and `main`.
- Each Telugu word has `lang="te"`. Each English-letter Telugu word has `lang="te-Latn"`.

### Option A

- Tour: order is "Skip tour", heading, content, "Back", "Next". "Next" moves focus to the new heading. Escape does nothing: it closes dialogs only, not full pages.
- Reopened tour: "Close" replaces "Skip tour" and "Start lesson 1". "Close" returns focus to "Show the welcome tour again", the button on Help that opened it.
- Dialog: native `<dialog>` with `showModal()`, a name from its heading, and focus on the heading. Escape is "Got it". On close, focus goes to the page heading.
- Install screen: focus on the heading. "Install" comes before "Not now".

### Option B

- Tour step 1: the box comes before the next lesson in the DOM. Its text names the lesson, so it does not depend on the dashed line. The line is decoration, not a focus ring.
- Tour steps 2 and 3, on phone and desktop: the control is in the masthead, so the box comes after the page heading in the DOM and on screen. The text names the control and says that it is at the top of the page.
- One idea per step: lessons, then English letters (at the dictionary search), then Help.
- The box is a group named "Welcome tour, step 1 of 3". "Next" moves focus to the heading of the new box. "Done" after a reopened tour returns focus to "Help".
- Help panel: a modal native `<dialog>`. Focus starts on the heading. A topic change moves focus to the new heading. Escape, "Close" and Android Back close the panel and return focus to "Help".
- Strip: its `role="status"` region exists, empty, before its text. The app fills it right after the first render of the page, and at no later time. It gets only the sentence, not the buttons. It takes no focus.
- Install card: in the page from the render, after "Open next lesson". No focus move to it.

### Option C

- Welcome page: order is the text, then "Start lesson 1" and "Skip to lessons". Escape does nothing. "Close" on a reopened welcome page returns focus to "Show the welcome page again" on Help.
- Help topics: each is a button with `aria-expanded` inside an `h2`. The mockup uses `h4`, because each frame is under the headings of the mockup. A press keeps focus on the button. A link to a topic opens the topic and moves focus to its button.
- End screen box: a `section` named by its heading, after the lesson summary and before the actions. This is the order of `apps/web/src/lib/player/EndScreen.svelte`. A draft banner stays above the page, so the summary stays above the box. No focus move to the box.

## Option A: Guided pages

**Idea:** each message gets its own screen or dialog, one step at a time.

**Strengths**

1. It is the hardest to miss. A learner sees each message.
2. Each screen has one job, so it is simple to read with large text.
3. Screen readers and keyboards use a known pattern: pages and one native dialog.

**Weaknesses**

1. It stops the learner 3 or more times. This is close to a forced tutorial.
2. The install screen sits between the lesson and home, so a learner can press "Not now" without reading.
3. The dialog covers home and needs focus handling.

**Who it suits:** a learner who is new to web apps and wants to be led.

## Option B: In place

**Idea:** messages sit in the home page, next to the thing that they are about.

**Strengths**

1. The learner sees the real app during the tour and can act at any time.
2. Help opens on the topic for the current page, and the learner keeps their place.
3. The notice strip uses the same pattern as "Update ready".

**Weaknesses**

1. It is the largest build: tour positions, a panel, and two layouts to test.
2. The dashed line helps only sighted learners, and it breaks easily when the layout changes.
3. On a phone, the box pushes the next lesson down, and the install card is below it.

**Who it suits:** a confident learner who wants to start at once.

## Option C: At natural pauses

**Idea:** one welcome page, one help page, and notices only after a lesson.

**Strengths**

1. It is the calmest. No message covers or moves a page that the learner is using.
2. It is the smallest build and has the fewest states to test.
3. The install prompt can come right after the first lesson, when the learner has progress to keep.

**Weaknesses**

1. A learner can press "Back to the path" without reading the box. It counts as shown. "Help" keeps a list of the notices.
2. On iPhone, the steps make the end screen long, and "Back to the path" moves down.
3. The typing notice is on the end screen before unit 13. A learner who opens unit 13 from the list sees it later.

**Who it suits:** an adult who wants lessons first and reads help only when needed.

## Recommendation

**Option C.** The audience is adults, and the plan asks for light onboarding. C teaches the 3 ideas on one page and then stays out of the way. It has no dialog or pointer to build, so it has the least risk. The accessibility review also ranks it first. Choose **B** if you think that learners will miss the dictionary with C. You can also take the notice strip of B for the dictionary and keep the rest of C.

## Open questions for the human

| # | Question | Recommended default |
|---|---|---|
| 1 | Which option? | C |
| 2 | 6l7.78 says that the dictionary becomes available after the first lesson. The chosen masthead has the search box at all times. Do we hide the box before the first lesson? | No. Always show it. The notice only points to it. |
| 3 | The progress spec allows only `dictionary` in `feature.unlocked`. Do we add `typing-preview`? | Yes. Change the schema before a client writes it (progress spec section 1, rule 9; bead m2z). |
| 4 | Does the tour replace the one-line "Got it" tip on home (6l7.32)? | Yes. The tip on the lesson start screen stays. |
| 5 | ADR-0002 rule 1 asks for a prompt after the first lesson. Is "no automatic prompt" right for a browser that cannot install? | Yes. There is nothing that the learner can do. |

## Checks by the designer

These are automated checks of the static files in Chromium, run again after the accessibility fixes. They are not an accessibility review.

- axe-core, WCAG 2.0 to 2.2 A and AA rules (with text contrast): no violations in the 3 files.
- Phone frames at 360 px and 320 px, and desktop frames, each with 100% and 200% root font size: no element crosses the left or right edge of its frame.
- Every link and button in the frames is 44 by 44 CSS px or more, at the same sizes.
- No word in a link or a button splits across two lines, at the same sizes.
- The designer looked at a sample of the screens. The check does not find a split word in other text.
- Prettier formatted the 3 files.

## Not tested

- Real phones, the real install flow, and the iPhone claim about separate data.
- NVDA, TalkBack, VoiceOver, braille, keyboard use and focus moves. The files are static.
- Forced colors, text spacing, real browser zoom, landscape and Firefox, after the fixes.
- Not drawn: tour step 2 of options A and B, the Mac "Add to Dock" prompt, the refused and not supported storage results, the text after a sync on screen 11, the sync state word under "Settings", and the error states of Help (Help has no network calls).
- Lesson titles and words come from `content/te`. They are drafts, and no native speaker checked them.

## Notes for builders

- "Help" is a new control in the chosen masthead. At 200% text on a phone, the masthead gets taller. uei.42 already lists the masthead height as open.
- The mockups make the masthead buttons smaller (0.875rem) to keep one row at 360 px. They do not let a word in these buttons split.
- "Progress" is drawn as in uei.42. The app does not have that tab yet (bead 6l7.69).
- On screen 6 and 7 the order is: romanization, meaning in brackets, then the Telugu word.

## Accessibility notes

The `accessibility` agent reviewed the options on 2026-12-12, before the fixes below.

**Ranking:** C first, A second, B third.

**Checked**

- Contrast, both themes: all text pairs are 4.5:1 or more (lowest 5.49). Borders and the focus ring are 3:1 or more (lowest 3.76). The dialog edge on the light scrim is 3.09.
- Simulated color vision differences: no required pair fails. Current, pressed and offline states also use shape or text.
- Phone frames at 320 and 360 px, at 100% and 200% text: no horizontal overflow. One split word, which is fixed below.
- Text spacing override at 320 px: no overflow.
- Telugu text: 22 and 30 px, line height 1.8, with no broken clusters in the screens that the agent saw.
- Forced colors (Chromium emulation, sample screens): borders, the dashed line and the Help state stay visible.
- No option uses audio, animation or a time limit, and there is no pressure wording.

**Findings that are fixed**

| Where | Severity | Finding and fix |
|---|---|---|
| All | Major | A tour or notice could wait for the first sync, or a late browser event, and then appear while the learner reads or presses. Now the app decides once, before the render ("A message is decided once"). |
| B | Major | Screen 1 said "The dashed line marks your next lesson", which depends on sight and shape. The text now names the lesson and does not mention the line. |
| All | Other | Focus goes to the page heading after "Not now" and after the browser install dialog. |
| All | Other | "Step 1 of 3" and "New" come after the heading. |
| All | Other | Unique title and one `h1` for Welcome, Help, topic pages and Install; "Skip to content" and `main` stay (build rule). |
| All | Other | Screens 6 and 7 give the romanization and meaning first ("Try avunu (yes)"), then the Telugu word. |
| All | Other | Screen 4: "If you press Back before you answer, it counts as a hint." This agrees with the lesson player. |
| All | Other | Screen 9 names the More button (…), asks the learner to have username and password ready, and the step list has `role="list"`. |
| All | Other | Screen 11 starts the steps with "After your changes sync:", and the sync is announced politely. |
| All | Other | Screen 12 shows "Install" when the browser gives an install button. Screen 13 has plain text for a refused and a not supported storage request. |
| A | Other | A reopened tour ends with "Close" and returns focus. Escape closes dialogs only. |
| B | Other | The step 3 box follows the page heading. One idea per step. Focus rules for steps, topics and the panel. Android Back closes the panel. The strip region exists before its text. "Next" does not split at 320 px and 200%. |
| C | Other | The end screen box is a named section between the summary and the actions, below any draft banner. Help topic buttons are in headings. Focus rules for topic links and for "Close". |
| B, C | Other | Screen 8 (and C screen 9) says "You can install later from Help or Settings." |

**Build requirements for the option that wins**

- Use native `button`, `a` and `dialog` elements.
- Targets of 44 by 44 CSS px or more, and the focus ring that the app has now.
- No message dismisses itself after a time.
- Use the forced colors rules of `apps/web/src/lib/path/path.css` again.
- The sign-in form in the installed app keeps paste and password managers.
- One test bead for `qa` and `accessibility` (the orchestrator makes it): keyboard paths; focus targets in Chromium and Firefox; axe in both themes; 320 px at 200%; NVDA and TalkBack speech.

**Also required for each option**

| Option | Build requirements |
|---|---|
| A | A modal dialog with focus on its heading and Escape for "Got it". No Escape on full pages. Focus return after a reopened tour. |
| B | Box position by step, on phone and desktop. A modal panel with focus moves and Android Back. A status region that exists before its text. No split words in the box buttons. |
| C | The box between summary and actions. Topic buttons in headings with `aria-expanded`, and links that open and focus a topic. Focus return after "Close". |

**Not tested** by the review or after it: see [Not tested](#not-tested).
