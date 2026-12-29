# First-run tour, help, feature notices and install prompt: 3 options

- **Bead:** OtherTongue-6l7.36. The human selects in bead OtherTongue-6l7.37.
- **Date:** 2026-12-12.
- **Status:** Option C selected by the human, 2026-12-12. The `accessibility` agent reviewed the options, and then checked the fixes. The agent did not check the later changes, from review panel runs 1 and 2 of PR #241. See [Accessibility notes](#accessibility-notes).
- **Inputs:** beads OtherTongue-6l7.1, 6l7.76, 6l7.77, 6l7.78 and m2z, [ADR-0002](../../docs/adr/0002-offline-storage-and-sync.md) ("Storage durability and eviction", Q3), [progress spec](../../docs/specs/progress.md) section 2, [plan, Phase 3](../../docs/plan.md).
- **Builds on:** the chosen style, [uei.42](../OtherTongue-uei.42/README.md) (the layout of its option C and the colors of its option A), [home, 6l7.32 option B](../OtherTongue-6l7.32/README.md) and [lesson player, 6l7.30 option C](../OtherTongue-6l7.30/README.md).

## Selected: option C

The human chose option C on 2026-12-12. These are the exact words, in answer to the [open questions](#decisions):

> "My answers to the open questions: 1-C, 2-No, 3-Agree with recommendation, 4-Agree, 5-Agree, 6-Agree"

[option-c.html](option-c.html) holds the selected design. [option-a.html](option-a.html) and [option-b.html](option-b.html) stay as a record.

## How to open

Open a file in a browser. Each file is static. It takes the Telugu font of the app from [telugu-font.css](../shared/telugu-font.css). Each screen shows 4 frames: phone light, phone dark, desktop light and desktop dark. Some screens show more than one state, with one more row of 4 frames for each extra state. These are screens 9 and 11, and screen 2 of option A. A phone frame is 360 by 780 px, and you can scroll inside it. The controls do nothing. The screens have the same numbers in all 3 files.

| # | Screen |
|---|---|
| 1, 2 | First-run tour: start, then end or reopened |
| 3 | Home after the tour, with the way to Help |
| 4, 5 | Help, and one help topic |
| 6 | New feature: dictionary |
| 7 | Later, not Alpha 1: typing preview (unit 13) |
| 8, 9, 10 | Install: with an install button, on iPhone and iPad, with no install button |
| 11 | Offline, with changes that did not sync |
| 12, 13 | Find the install steps again, and Settings after the install |
| 14 | More than one message is due |

The files are [option-a.html](option-a.html), [option-b.html](option-b.html) and [option-c.html](option-c.html).

**Font.** Noto Sans Telugu, subset, SIL Open Font License 1.1. The font is not covered by the BSD-3-Clause license of this repository. It is the same file as `apps/web/public/fonts/noto-sans-telugu/NotoSansTelugu-wght-subset.2a725e16.woff2`, as base64 in [telugu-font.css](../shared/telugu-font.css). The license is in `apps/web/public/fonts/noto-sans-telugu/OFL.txt`. See [ADR-0003](../../docs/adr/0003-telugu-fonts.md).

## Short comparison

The designer wrote this comparison before the choice.

| | [A: Guided pages](option-a.html) | [B: In place](option-b.html) | [C: Natural pauses](option-c.html) |
|---|---|---|---|
| Tour | 3 full screens | 3 boxes in the home page, next to the real controls | 1 welcome page |
| Help | A page: topic list, then a topic | A panel over the current page, this page's topic first | 1 page, topics open in place |
| Notice | Dialog on home | Strip under the masthead | Box on a lesson end screen |
| Install | Full screen after lesson 1 | Card on home | Box on the end screen of lesson 1 |
| Interruption | Highest | Medium | Lowest |
| Focus work | 1 dialog | Panel, plus focus moves in the tour | Help topics, the reopened welcome page, and after a button removes a box |
| Build size | Medium | Largest | Smallest |
| Accessibility rank | 2 | 3 | 1 |

## What the 3 options share

### Words

The 3 options use the same tour ideas, help topics and install text. The notices and some buttons differ a little. The install text does not promise that data is safe:

> "Installing helps this device keep your progress. It is not a guarantee: the browser can still delete app data. Progress that synced is saved in your account."

The tour has 3 ideas: every lesson is open, English letters are fine, and Help is always there. There are no points, levels, locks or "unlocked" words for lessons (6l7.32, decision 3). The notices are about features only.

Settings shows the result of the storage request (`persist()`) as plain text, under the heading “Installed”:

| Result | Text |
|---|---|
| Granted (drawn) | "The browser agreed to keep this app's data. If you clear the app's data, your progress on this device is deleted." |
| Refused | "The browser did not agree to keep this app's data, so it can delete it, for example when space is low. Progress that synced is saved in your account." |
| Not supported | "This browser cannot promise to keep app data. Progress that synced is saved in your account." |

### A message is decided once

The tour, the install prompt and each notice are "messages".

1. The app decides before it renders a page: this page has one message, or none.
2. It never inserts or opens a message on a page that is already on screen. These later events do not change this: the end of the first sync pull, a late `beforeinstallprompt`, the device coming online, the end of a sync, or "Update ready" going away.
   - One exception: the notice strip of B gets its text in the same task as the first render, so that a screen reader announces it.
   - A change of the sync state inside an install message is not a new message.
3. If the data is not ready at the render, the page has no message. The app decides again at the next natural pause. That is the next app start or the next lesson end. For a message on home, it is also a later visit to home.

Then, at that one decision:

4. No message during a lesson, a quiz, sign-in, sign-up or the recovery codes.
5. No message with a load error or "Update needed".
6. No message on a page that renders with "Update ready" or "could not sync". If one of these arrives later, it shows as it does today, and a message that is on the page stays.
7. The tour goes before the account deletion notice. In A and C, the tour is its own page, and home then renders with the notice. In B, a page with the account notice has no tour, and the tour waits for a later visit.
8. The order is: tour, install, dictionary, then typing preview (later, not Alpha 1).
9. After one message, the next waits until the learner finishes another lesson or starts the app again. So the tour, then lesson 1, then the install prompt is possible.
10. If the install prompt cannot show at a pause, the next message takes its turn at that pause. The install prompt then waits for a later pause.

A new account that signs up on the device has nothing to pull, so its data is ready at once. A sign-in on a new device can render home before the first pull ends. Then there is no tour on that page.

### Install prompt

| Case | What the app does |
|---|---|
| The browser sent `beforeinstallprompt` before the render (Android, desktop Chrome and Edge) | Shows "Install". The button opens the browser dialog. A cancel there counts as "Not now". |
| The event did not arrive before the render | No prompt on this page. The prompt waits for the next natural pause. |
| iPhone and iPad | Shows the Share menu steps from the render, with the sync state above them (screen 9). Unsynced changes do not hold the prompt. |
| Safari on a Mac | Shows the step "File, then Add to Dock". Screen 10 has these words. The automatic prompt is not drawn. |
| Firefox for Android | It can install from its menu, but it sends no `beforeinstallprompt`. Shows no automatic prompt (decision 5). Help and Settings have the words (screen 10). |
| No install support, or a browser inside another app | Shows no automatic prompt. Help and Settings have the words (screen 10). |
| Offline | Shows no automatic prompt. Help still has the steps, with the sync state (screen 11). |
| Already installed | Shows nothing. Settings shows the storage result (screen 13). |

- "Shown once" (6l7.1): save the dismissal on the device when the prompt shows. It does not sync, because installing is per device.
- "You can install later from Help or Settings." is under the prompt.
- Catch `beforeinstallprompt` at app start, because it can fire before the prompt is due. Call `preventDefault()` and keep the event.
- The app already calls `requestPersistenceIfNeeded` when it writes an event (`apps/web/src/lib/events/log.ts`). Add a call at the first installed start (ADR-0002, Q3).
- On iPhone and iPad, the home screen app has its own data. The learner signs in again there. Check this on a real device.
- On iPhone and iPad, Safari stays signed in after the app is added. The steps tell the learner to sign out in Safari if other people use the device.

### The sync state on iPhone and iPad

The home screen app starts empty. It gets only the progress that synced. But the lesson that just ended has written events, so they are usually still waiting when its end screen renders. So the prompt does not wait for the sync. It is drawn from the render, and one status box inside it tells the state (screens 9 and 11).

The states come from `syncStatus()` and the sync loop of bead OtherTongue-uei.47 ([ADR-0002](../../docs/adr/0002-offline-storage-and-sync.md), "Sync state in the UI"). A "run" is one push, then pull.

| State | When the box shows it | Text in the box | Style |
|---|---|---|---|
| Syncing | A run is in progress and the box has not shown "did not finish". | "Syncing your progress. Do not add the app yet. Do these steps after the sync ends. …" | Warning |
| Synced | The outbox is empty (`pending` is 0). | "Your changes synced. You can add the app now." | Neutral |
| The sync did not finish | The run ends and `pending` is above 0. | "Your changes have not synced yet. Do not add the app yet. Check your internet connection, then open “Install the app” in Help again." | Warning |

- **The trigger for "did not finish" is the end of the run, not a timer.** A run can end with changes still waiting after a network error, HTTP 401, 429, 503 or 5xx, "Update needed", or a retryable rejection. One case is not the end of a run: HTTP 429 with `Retry-After: 1`, because another push of the same user runs. Then the box stays on "Syncing".
- After "did not finish", a retry does not change the box back to "Syncing". The box changes to "Synced" when the outbox is empty.
- Only the text and the style of the box change. The box is a status region from the render, so a screen reader announces the change without interrupting.
- Give the box a minimum height, so that the steps do not move when the text gets shorter. Never give it a fixed height: with large text, the box must grow.
- Start a sync when the box renders. Do not wait for the next timed sync.
- The prompt counts as shown, also after a sync that did not finish. The learner can still find the steps in Help and Settings, with the same status box.
- **Builder dependency.** In beads, bead OtherTongue-6l7.1 is blocked by beads OtherTongue-uei.47 and OtherTongue-m2z. The app has no sync loop until uei.47. The server rejects `onboarding.done` and `feature.unlocked` until m2z, and the client keeps a rejected event of this kind ([progress spec](../../docs/specs/progress.md) section 2, server rule 5). So without m2z the outbox never empties, and the box never says "synced".

### Events and offline

- Write `onboarding.done` when the learner finishes or skips the tour. Reopening from Help writes nothing.
- Write `feature.unlocked` when a notice shows, so that it shows once, also on a new device (progress spec, `featureNotices`).
- The tour and Help are part of the app shell, so they work offline.
- Add a help topic only when its feature is in the app. The app shows nothing for a feature that it does not have.
- On screen 11, the waiting box is a status region that is there from the render. When the changes sync, its text becomes "Your changes synced. You can add the app now.", and the warning style goes away. This is a sync state, not a new message.

## Keyboard and focus rules

### All options

- "Help" in the masthead comes before "Settings" in the focus order. Its current state uses a fill, a bar, bold and underline, not an outline.
- A new page or screen moves focus to its heading (`tabindex="-1"`), except on the first load of the app.
- After "Not now", move focus to the page heading. Do the same after the browser install dialog, on accept and on cancel. This is true in every option, wherever the button is.
- When another button removes a message, also move focus to the page heading, unless a rule below names a different target.
- A message is there from the render, so it never takes focus away from a learner.
- "Step 1 of 3" and "New" come after the heading in the DOM, and the heading names them with `aria-describedby`.
- Welcome, Help, each help topic page and Install: each has a unique document title and one `h1`. Keep "Skip to content" and `main`.
- Each Telugu word has `lang="te"`. Each English-letter Telugu word has `lang="te-Latn"`.

### Option A

- Tour: order is "Skip tour", heading, content, "Back", "Next". "Next" moves focus to the new heading. Escape does nothing: it closes dialogs only, not full pages.
- Reopened tour: "Close" replaces "Skip tour" and "Start lesson 1". "Close" returns focus to "Show the welcome tour again", the button on Help that opened it.
- Dialog: native `<dialog>` with `showModal()`, a name from its heading, and focus on the heading. Escape does the same as "Got it". On close, focus goes to the page heading.
- Install screen: focus on the heading. "Install" comes before "Not now".

### Option B

- Tour step 1: the box comes before the next lesson in the DOM. Its text names the lesson, so it does not depend on the dashed line. The line is decoration, not a focus ring.
- Tour steps 2 and 3, on phone and desktop: the control is in the masthead, so the box comes after the page heading in the DOM and on screen. The text names the control and says that it is at the top of the page.
- One idea per step: lessons, then English letters (at the dictionary search), then Help.
- The box is a group named "Welcome tour, step 1 of 3". "Next" moves focus to the heading of the new box. "Done" after a reopened tour returns focus to "Help".
- Help panel: a modal native `<dialog>`. Focus starts on the heading. A topic change moves focus to the new heading. Escape, "Close" and Android Back close the panel. Focus returns to the control that opened it ("Help", "Show the steps" or a button in Settings). If that control is gone, focus goes to the page heading.
- Strip: its `role="status"` region exists, empty, before its text. The app fills it in the same task as the first render of the page, and at no later time. This is the named exception to rule 2. It gets only the sentence, not the buttons. It takes no focus.
- Note from review panel run 2: a screen reader can miss text that goes into a status region in the same task as the first render. If a build ever uses this strip, fill the region in a later task. Option B is not selected, so the rule above is not changed.
- Install card: in the page from the render, after "Open next lesson". No focus move to it. On iPhone and iPad its button is "Show the steps", which opens the Help panel.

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
3. The install prompt can come right after the first lesson, when the learner has progress to keep. This is also true on iPhone, with the sync state in the box.

**Weaknesses**

1. A learner can press "Back to the path" without reading the box. It counts as shown. "Help" keeps a list of the notices.
2. On iPhone, the sync state and the steps make the end screen long, and "Back to the path" moves down.
3. The typing notice (later, not Alpha 1) is on the end screen of the last lesson before unit 13. If a learner opens unit 13 from the list first, the notice comes later.

**Who it suits:** an adult who wants lessons first and reads help only when needed.

## Recommendation before the choice

This was the designer's advice. The human chose option C.

**Option C.** The audience is adults, and the plan asks for light onboarding. C teaches the 3 ideas on one page and then stays out of the way. It has no dialog or pointer to build, so it has the least risk. It also shows the install prompt after the first lesson on every platform that can show one. On iPhone and iPad this needs the sync loop (see [The sync state on iPhone and iPad](#the-sync-state-on-iphone-and-ipad)). The accessibility review also ranks it first. Choose **B** if you think that learners will miss the dictionary with C. You can also take the notice strip of B for the dictionary and keep the rest of C.

## Decisions

All 6 questions are closed on 2026-12-12 by the words in "Selected: option C".

| # | Question | Decision |
|---|---|---|
| 1 | Which option? | C. |
| 2 | 6l7.78 says that the dictionary becomes available after the first lesson. The chosen masthead has the search box at all times. Do we hide the box before the first lesson? | No. Always show it. The notice only points to it. |
| 3 | Do we add the typing preview notice, and a `typing-preview` value to `feature.unlocked`, now? | No. Screen 7 stays drawn and marked "later, not Alpha 1": it is for unit 13, and no bead defines the preview. Bead 6l7.78 names the notice, so it now builds only the dictionary notice. [progress.md](../../docs/specs/progress.md) section 2 keeps only `dictionary`. A later design bead adds a new value there before a client writes it (section 1, rule 9). |
| 4 | Does the tour replace the tip on home (6l7.32)? The tip says: "Start with lesson 1. What you answer comes back later for review, inside new lessons. Your progress is saved on this device only." Its "Got it" button moves focus to the button of the first lesson. | Yes. The tip and its focus move go away. The tip on the lesson start screen stays. |
| 5 | Some browsers send no install event: Firefox for Android can install only from its menu, and others cannot install. Do they get an automatic prompt (ADR-0002, rule 1)? | No automatic prompt. Help and Settings give the menu words. |
| 6 | Do we add "Help" to the masthead of uei.42, with smaller masthead button text? | Yes. Add "Help", and use 0.875rem (14 px at the default size) for the masthead buttons. The targets stay 44 px or more. |

## Checks by the designer

These are automated checks of the static files in Chromium, run again after the last changes. They are not an accessibility review.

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
- Not drawn: tour step 2 of options A and B, the automatic prompt on a Mac (screen 10 has its words), the refused and not supported storage results, the sync state word under "Settings", and the error states of Help (Help has no network calls).
- Lesson titles and words come from `content/te`. They are drafts, and no native speaker checked them.

## Notes for builders

- "Help" is a new control in the chosen masthead (decision 6). At 200% text on a phone, the masthead gets taller. uei.42 already lists the masthead height as open.
- The mockups make the masthead buttons smaller (0.875rem) to keep one row at 360 px. They do not let a word in these buttons split.
- "Progress" is drawn as in uei.42. The app does not have that tab yet (bead 6l7.69).
- On screen 6 and 7 the order is: romanization, meaning in brackets, then the Telugu word.

## Accessibility notes

The `accessibility` agent reviewed the options on 2026-12-12. The ranking and the "Checked" list come from that review, before the fixes below. The agent then checked the fixes on 2026-12-12 and found only minor points. These are fixed in this version, together with the findings of the review panel of PR #241. The agent did not check this version, which has the changes from the human's choice and from review panel run 2.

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
| All | Other | Screen 11 says to do the steps after the changes sync, and the sync is announced politely. |
| All | Other | Screen 12 shows "Install" when the browser gives an install button. Screen 13 has plain text for a refused and a not supported storage request. |
| A | Other | A reopened tour ends with "Close" and returns focus. Escape closes dialogs only. |
| B | Other | The step 3 box follows the page heading. One idea per step. Focus rules for steps, topics and the panel. Android Back closes the panel. The strip region exists before its text. "Next" does not split at 320 px and 200%. |
| C | Other | The end screen box is a named section between the summary and the actions, below any draft banner. Help topic buttons are in headings. Focus rules for topic links and for "Close". |
| B, C | Other | Screen 8 (and C screen 9) says "You can install later from Help or Settings." |

**Build requirements for the selected option**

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
