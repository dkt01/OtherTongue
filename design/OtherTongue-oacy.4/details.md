# Guest mode: details of the 3 options

This file is for the builder and for bead OtherTongue-oacy.6. [README.md](README.md) has the comparison, the recommendation and the choices for the human. The human does not need this file for the choice.

- **Inputs:** [the guest mode spec](../../docs/specs/guest-mode.md), [the design standard](../../docs/design-standard/README.md) (version 13), and the pages of the app today:
  - the account pages: `apps/web/src/lib/auth/`
  - "You": `apps/web/src/lib/path/YouPage.svelte`
  - Settings: `apps/web/src/lib/settings/SettingsScreen.svelte`
  - Help: `apps/web/src/lib/onboarding/Help.svelte`
  - the install text: `apps/web/src/lib/pwa/InstallSteps.svelte` and `apps/web/src/lib/pwa/InstallSetting.svelte`
- **Changes after the reviews** (2026-12-31): [Accessibility notes](#accessibility-notes) has the points of the 2 accessibility reviews. [Changes after the second review](#changes-after-the-second-review) has the changes after review panel run 1 of PR 657.

## The mockup files

| File | Content |
| --- | --- |
| [`index.html`](index.html) | The 3 options side by side, screen by screen. A screen that the standard answers shows one time |
| [`option-a.html`](option-a.html), [`option-b.html`](option-b.html), [`option-c.html`](option-c.html) | One option. Each screen shows 4 frames: phone and desktop, light and dark |

The bar at the top of each file stays in view. Its choices change each frame at once:

| Choice | Values | In |
| --- | --- | --- |
| Colors | Light, Dark | `index.html` |
| Width | Phone 360 px, phone 320 px, desktop 1120 px | `index.html` |
| Text | 100%, 200% | Each file |
| Network | On, Off | Each file |
| Show | All screens, or only the screens with options | `index.html` |

- At a phone width, the 3 options are side by side if the window is 1200 px wide or more. At the desktop width, each option is below the one before.
- With 200% text, a desktop frame shows the phone layout. This is correct: a window of 1120 px with 200% text has the room of a window of 560 px.
- With "Network: Off", a line above the frames says what changes on that screen. For most screens of a guest, nothing changes. This is a result of the design, not a gap: a guest has no sync state, and the app has no offline banner ([Offline](../../docs/design-standard/patterns/README.md#offline), rule 2).
- The files have no script. The choices work with CSS only.
- In a frame, `h3` is the `h1` of the app, `h4` is its `h2` and `h5` is its `h3`.

## The screens

The 4 files have the same 16 screens, in the same order. The ids are `#s1` to `#s14`, `#s6b` and `#s13b`. Screen 6b came after the first accessibility review, and screen 13b came after review panel run 1. They did not get new numbers, because the reviews name the screens by number.

| No. | Screen | Part | Kind |
| --- | --- | --- | --- |
| 1 | The first page | 1 | 3 options |
| 2 | The first page, when the storage fails | 1 | 3 options for the place. The message is the standard answer |
| 3 | Learn, for a guest | 2 | 3 options (B and C are the same) |
| 4 | "You", for a guest | 2 | 3 options |
| 5 | Settings, for a guest | 2 | 3 options |
| 6 | The question | 3 | 3 options |
| 6b | The question: before "Discard" is final | 3 | 3 options. The sheet of B and C is the standard answer |
| 7 | The question, after a failed copy | 3 | 3 options. The error summary is the standard answer |
| 8 | After "Add" | 3 | 3 options |
| 9 | After "Discard" | 3 | 3 options |
| 10 | A page that needs an account | 4 | Standard answer |
| 11 | "Delete my progress": the confirm step | 5 | Standard answer |
| 12 | After the delete: the first page | 5 | The result line is the standard answer, on the first page of the option |
| 13 | Help: the install text on an iPhone or iPad | 6 | Standard answer |
| 13b | Settings: the install row on an iPhone or iPad | 6 | Standard answer. The frame shows only the group "This device" |
| 14 | Help: the install text when the browser menu has the install item | 6 | Standard answer |

## Which parts the design standard answers

| Part | Answer of the standard | Options |
| --- | --- | --- |
| 1. The first page | In part. The frame is the template "Form": the panel with the greeting, then the content ([Page templates](../../docs/design-standard/layout-navigation.md#page-templates)). The message of a storage failure is an error text near its control ([Error block](../../docs/design-standard/components/feedback.md#error-block), rules 3 and 4). The standard does not give the form of the 3 choices | 3 options for the choices. The message is the same |
| 2. Progress on this device, and the ways to an account | No. The standard does not draw the page "You" ([Not in this version](../../docs/design-standard/layout-navigation.md#not-in-this-version)). Its second line of "You" and its sync panel are for a sync state, and a guest has none | 3 options |
| 3. The question | In part. The error of a failed copy is the error summary ([Text field](../../docs/design-standard/components/input.md#text-field), rule 5). Each control is a component of the standard. The confirm step of "Discard" in B and C is the sheet ([Sheet and side panel](../../docs/design-standard/components/feedback.md#sheet-and-side-panel)), as for part 5. A result that takes the focus is not in a live region, and its heading has the text as its description ([Result bar](../../docs/design-standard/components/feedback.md#result-bar), rule 4). The standard does not give a page with 2 answers, or the form of its result | 3 options. The error summary is the same. The confirm sheet is the same in B and C |
| 4. A page that needs an account, and the text in place of "Report a problem" | Yes. The page is the template "State": a title, a text and one action, and the place navigation stays. The text is a quiet note: "a fact that needs no action" ([Note for a new feature](../../docs/design-standard/components/feedback.md#note-for-a-new-feature), rule 4). It is the last item of the page, where the button is | One answer |
| 5. "Delete my progress" | Yes. The row has the danger button and a line that says what it removes ([Settings group](../../docs/design-standard/components/content.md#settings-group), rule 3). The confirm step is a sheet: a short task that belongs to the page behind it ([Sheet and side panel](../../docs/design-standard/components/feedback.md#sheet-and-side-panel)). Only the group of the row follows the option | One answer |
| 6. The install text | Yes, with the install design of the app today (bead OtherTongue-6l7.36, option C): a card in Help, a row in Settings. The fact that comes before the steps is a tip box ([Card](../../docs/design-standard/components/content.md#card)). Only the words and their order change | One answer |

## Rules for each option

These rules apply to A, B and C. They come from the spec, from the standard and from the reviews.

1. **No pressure.** "Sign in" and "Create an account" are on the first page, on "You", in Settings and on a page that needs an account. No other page has them. The app shows no prompt, no badge, no count and no message about a loss. No text says what the guest did not do.
2. **Adults.** The first page says "Other Tongue is for adults (18 or older)." before the choices. The link to the privacy note is below the choices.
3. **Only a press makes a guest.** "Start without an account" is a `button`. "Sign in" and "Create an account" are links to the forms of the app today. Those forms get a way back ([Way back](../../docs/design-standard/components/navigation.md#way-back)): its label names the page that the guest came from. The forms are not drawn.
4. **The storage fails.** The error text is below the button, as an alert. The button is at rest again and keeps the focus. A second press tries again.
5. **The question takes the place of each page but the privacy note and the pages of the mailed links** (spec, section 3). It has the top bar of the welcome page, and no place navigation. It has the button "Report a problem", because the person is signed in. The focus goes to its title.
6. **The question shows the username** in bold, 2 times: "You are signed in as …", and in the text of "Add".
7. **A failed copy.** The error summary is above the answers, and it takes the focus. Both answers work.
8. **While the app adds or discards,** the pressed button is busy: "Adding…" or "Discarding…" ([Busy](../../docs/design-standard/components/README.md#busy)). The button keeps the focus. It has `aria-disabled="true"` and not the `disabled` attribute, and a second press does nothing. Each other control of the question, or of the sheet, is off in the same way. A polite status line says the busy text one time. In A, the busy button is "Continue". In B and C, the busy button for "Discard" is the danger button of the sheet. Not drawn.
9. **In A, "Continue" with no selection** gives the text "Choose an answer." in view. The text is between the answers and "Continue". It has the alert icon and the color `--c-color-wrong-text` ([Off](../../docs/design-standard/components/README.md#off), rule 1). The text is in a polite status region. The region is in the first render, and it is empty until the press. The focus stays on "Continue". The text goes away when the person selects an answer. Not drawn.
10. **No question.** A guest with no lesson progress gets no question and no message. If the app cannot read the guest log, the question shows without the box of counts.
11. **The app closes before the answer.** The question shows again at the next start. It is the same page.
12. **The delete.** The sheet is a native modal dialog. Its title is its name (`aria-labelledby`), and its first text is its description (`aria-describedby`). The focus goes to its title. "Cancel", "Close" and the Escape key change nothing, and the focus goes back to "Delete my progress". After the delete, the first page shows with a result line below its title, and the focus goes to the title. Rule 16 says how a screen reader gets the line.
13. **A page that needs an account** names the page in its text. Its one action is "Sign in". The review portal keeps its own top bar and has no place navigation.
14. **Not drawn, with no change:** the tour, the lesson pages, the Dictionary, the privacy note, the groups "Reading" and "About" of Settings, the day chips of the top bar, and the line between the tiles of the path.
15. **One press does not discard (screen 6b).** The app cannot undo a discard (WCAG 3.3.4).
    - In A, a selection changes nothing. Only "Continue" discards.
    - In B and C, a press on "Discard this progress" opens a confirm sheet. The sheet obeys rule 12: a native modal dialog, a name and a description, the focus to its title. "Cancel" is the main button. "Cancel", "Close" and the Escape key change nothing, and the focus goes back to "Discard this progress". A press on the scrim does not close the sheet.
    - The question keeps 2 answers and has no "not now". "Cancel" is a way back to the question. It is not a third answer: the question stays until the person answers.
16. **A result gets to a screen reader with the focus (screens 8, 9 and 12).** A text that is in a live region when the page loads can stay unsaid (WCAG 4.1.3). Thus no result is in a live region that has its text in the first render.
    - **The result page of A, and the first page after the delete:** the focus goes to the title. The title has `aria-describedby` with the id of the result text. A screen reader says the title and then the text. This is rule 4 of the [result bar](../../docs/design-standard/components/feedback.md#result-bar).
    - **The notice of B:** the notice is in the first render, and its `role="status"` region is empty. The focus goes to the title "Learn". Then the app puts the text in the region, so a screen reader says "Learn" and then the result. The notice does not take the focus. After "Got it", the notice goes away, and the focus goes to the title "Learn" again. It never goes to the body element. A static file cannot show an empty region that fills, so the mockup shows the region with its text.
    - **The quiet note of C:** the note is in the first paint and it is not a live region ([Note for a new feature](../../docs/design-standard/components/feedback.md#note-for-a-new-feature), rules 5 and 6). The focus goes to the title "Learn". In the one page view that shows the note, the title has `aria-describedby` with the id of the note.
    - **If a test shows that a description stays unsaid** (NVDA or TalkBack, see [Tests for the build](#tests-for-the-build)), the app uses a status region as for the notice of B. The region is empty in the first render, and the app puts the text in it after the focus moved. The app does not use the 2 methods together, because a screen reader then says the text 2 times. If the note of C fails with both methods, C uses the result page of A.
17. **A text that explains a control is its description** (`aria-describedby`). The text stays in view.
    - The hint of a button or of a row: the first page of A and C, and each row of Settings.
    - The facts of a card of B: the list "Without an account" describes "Start without an account". In "With an account", the fact about the sync describes "Sign in", and the fact about the invite code describes "Create an account". Thus a screen reader does not say the same list 2 times. The row of C in Settings divides its hint in the same way.
    - The question of A: the short name of an answer is the name of its radio button (`aria-labelledby`), and the explanation is its description.
    - The question of B and C: the text of an answer describes its button.
18. **Structure of each new page.** The first page, the question, the result page of A and the page that needs an account each have one `main` landmark, one `h1` and a page title that no other page has. The first link of each is "Skip to main content" ([Structure for a screen reader](../../docs/design-standard/accessibility.md#structure-for-a-screen-reader), rules 1 and 2). The mockups do not draw the skip link or the page title. Bead OtherTongue-oacy.6 gives the page titles.
19. **Forced colors: the main button is a system button** ([Button](../../docs/design-standard/components/actions.md#button), rule 5). Its colors are `ButtonFace`, `ButtonText` and `ButtonBorder`. With `Highlight` and `HighlightText`, the browser paints a plate of `Canvas` behind the text, and the label cannot be seen. The app has this rule today only for the path and the lesson pages (`apps/web/src/app.css`). Bead OtherTongue-oacy.6 must check the built main button of the first page, of the question, of the result page and of each confirm sheet.

## Texts

Each text is a proposal. Bead OtherTongue-oacy.6 owns the final texts. The texts obey [Words in the interface](../../docs/design-standard/words.md): plain words, no exclamation mark, the fixed terms "sign in" and "create an account".

| Place | Text |
| --- | --- |
| First page | "Welcome" · "Other Tongue is for adults (18 or older)." · "Start without an account" · "You need no invite code. Your progress is saved on this device only." · "Your data in Alpha 1 (privacy note)" |
| Storage failure | "The app could not save on this device, so it did not start. Free some space on the device, or use a window that is not private. Then try again." |
| Device facts | "Your progress is saved on this device only." · "No copy is on our server." · "An account syncs your progress to our server and to your other devices." · "To create an account, you need an invite code." |
| Question | "Progress on this device" · "You are signed in as **ravi**." · "This device has progress that is not in an account. It can be yours, or it can be from another person who used this device." · "What do you want to do with this progress?" |
| "Add" | "The app copies this progress into the account **ravi** and sends it to our server." With no network, also: "You are offline. The app sends it when you are online again." |
| "Discard" | "The app deletes this progress from this device. Nothing goes to our server. You cannot undo this." |
| Confirm sheet of "Discard" (B and C) | "Discard this progress?" · "The app deletes this progress from this device. Nothing goes to our server. You cannot undo this." · "The account **ravi** does not change." · "Cancel" · "Discard this progress" |
| No answer selected (A) | "Choose an answer." |
| Busy | "Adding…" · "Discarding…" |
| Failed copy | "**The app could not add the progress.** The progress is still on this device, and the account **ravi** did not change. Free some space on this device, then try again. Or discard the progress." |
| Results | "Progress added" · "It is now in the account **ravi**. It syncs to our server and to your other devices." · "Progress discarded" · "The app deleted it from this device. The account **ravi** did not change." |
| Needs an account | "This page needs an account" · "“Email address” is a page for a person with an account. You use the app without an account." |
| Report | "“Report a problem” needs an account." |
| Delete row | "Delete my progress" · "Removes your progress and your learning settings from this device. You cannot undo this." |
| Delete sheet | "Delete your progress?" · "The app deletes your progress and your learning settings from this device, for example your daily goal. No copy is on our server, so you cannot undo this." · "Your colors, your keyboard choice and the downloaded content packs (the lessons and their sound) stay. After the delete, the app shows its first page." · "Cancel" · "Delete my progress" |
| After the delete | "Your progress is deleted from this device." |

The texts of "Delete my progress" use the words of the spec (section 4, rule 1). The learning settings are the settings that the app saves with the progress, for example the daily goal. They are not the settings that the app saves on the device: the colors and the keyboard choice stay. "Content packs" is the term of the spec for the downloaded lessons and their sound. The delete sheet explains it, because the app does not show this term to a learner today, and the standard permits no jargon ([Words](../../docs/design-standard/words.md#voice), rule 12). Bead OtherTongue-oacy.6 decides if a learner sees the term.

### Install texts for a guest

No text for a guest has "your account", "synced" or "sign in". On an iPhone or iPad, no text says that installing keeps the progress of the guest before it says that the app on the home screen starts empty (spec, section 6, rule 5).

| Place | Text for a guest | Text today that it replaces |
| --- | --- | --- |
| Not an iPhone or iPad: the first text of the install card (Help), and of the install box at a lesson end | "Installing helps this device keep your progress. It is not a guarantee: the browser can still delete app data." | The same text, plus "Progress that synced is saved in your account." |
| iPhone or iPad, Help: the first item (screen 13) | Tip box: "**The app on the home screen starts empty.** It keeps its own data. Your progress in this browser does not go with it." | "Installing helps this device keep your progress. …", and then the box with the sync state, or "Sign in to Other Tongue first. …" |
| iPhone or iPad, Help: the text after the tip box | "Installing helps this device keep the progress that you make in the app on the home screen. It is not a guarantee: the device can still delete app data." | No text today |
| iPhone or iPad, Help: the 3 steps | No change | |
| iPhone or iPad, Help: after the steps | "Your progress in this browser stays in this browser. This browser and the app on the home screen do not share progress." | "… Sign in again there … Your synced progress comes back. …" |
| iPhone or iPad, Settings: "Not installed" (screen 13b) | "The app on the home screen starts empty. Your progress in this browser does not go with it." The button is "Show install steps", as today | "Installing helps this device keep your progress. It is not a guarantee." |
| Browser menu (screen 14) | "This page has no install button now. …" has no change. Then the tip box: "**In Safari on a Mac, the app in the Dock starts empty.** It keeps its own data. Your progress in Safari does not go with it." | |
| Browser menu, no item | "If the menu has neither item, keep using Other Tongue here. The app works offline." | "… Your progress syncs to your account when you are online." |
| Browser menu, in another app | "… you can open it in Safari, Chrome or your usual browser, and install from there. That browser starts empty: your progress here does not go with it." | "… If so, open it in Safari, Chrome or your usual browser, and install from there.", with no word about the progress. The guest text says "you can open it", because the move has a price for a guest |
| Not an iPhone or iPad, Settings: "Not installed" (screen 5) | "Installing helps this device keep your progress. It is not a guarantee." No change | |
| Settings: "Installed", the browser agreed | "The browser agreed to keep this app’s data. If you clear the app’s data, your progress on this device is deleted." No change | |
| Settings: "Installed", the browser did not agree | "The browser did not agree to keep this app’s data, so it can delete it, for example when space is low." | The same text, plus "Progress that synced is saved in your account." |
| Settings: "Installed", the browser cannot promise | "This browser cannot promise to keep app data." | The same text, plus "Progress that synced is saved in your account." |

- On an iPhone or iPad, the install box at a lesson end does not show to a guest (spec, section 6, rule 4).
- On an iPhone or iPad, the page can be open in a browser that is not Safari. Thus the texts for a guest say "this browser". The 3 steps name Safari, as today. This bead does not change them.
- The tip box about a Mac names Safari, because only Safari has "Add to Dock".

## The acceptance criteria

| Criterion | Where |
| --- | --- |
| 3 options and a README. A phone and a desktop, light and dark, 200% text and no network | The 4 files and their top bar |
| The first page says that the app is for adults (18 or older) and links the privacy note | Screens 1, 2 and 12 |
| The question shows the username. It says that "add" sends the progress to the server and into this account, that the progress can be from another person, and that "discard" cannot be undone. 2 answers and no "not now" | Screens 6 and 6b. The "Cancel" of the confirm sheet in B and C goes back to the question, which stays until the person answers |
| The question shows also with the error of a failed copy, with both answers | Screen 7 |
| "Delete my progress" has a confirm step with a cancel | Screen 11 |
| The install text for an iPhone or iPad says before the steps that the app on the home screen starts empty and that guest progress does not go with it. No install text for a guest speaks of synced progress or "your account", or tells the guest to sign in first | Screens 13, 13b, 14 and 5, and [Install texts for a guest](#install-texts-for-a-guest) |
| The README says which of the 6 parts the standard answers | [Which parts the design standard answers](README.md#which-parts-the-design-standard-answers) in the README, and the same title in this file |
| The accessibility agent reviewed the options, and its notes are in the README | [Accessibility notes](README.md#accessibility-notes) in the README, and [Accessibility notes](#accessibility-notes) in this file. The agent reviewed commits 324db64a and d95f679d |

## What the selected option adds to the design standard

This bead adds nothing to the standard. After the choice, bead OtherTongue-oacy.6 writes the rules, in the way of [Change the standard](../../docs/design-standard/changing-the-standard.md).

- **Each option:** the first page, the page "You" for a guest, the question page and its result are new. One rule is new: a result that shows when a page loads is the description of the title that takes the focus (rule 16).
- **Option A:** a value for the second line of "You", and a third look of the panel in the place of the sync panel.
- **Option B:** the list of facts in a card. A notice whose status region fills after the focus moved, with a focus rule for "Got it".
- **Option C:** no new component. Its quiet note becomes the description of a page title.

## The generator

A script writes the 4 HTML files. Nobody edits them by hand.

- **Source:** [`generator/build.mjs`](generator/build.mjs) (the pages), [`generator/screens.mjs`](generator/screens.mjs) (the screens and the texts) and [`generator/mockup.css`](generator/mockup.css) (the styles).
- **Command,** from the root of the repository: `node design/OtherTongue-oacy.4/generator/build.mjs`. The script finds its own folder, so it also runs from another folder.
- **Tools:** Node.js only. The committed files were made with Node.js v24.18.1. The script uses no package, so no install step is necessary.
- **Output:** `index.html`, `option-a.html`, `option-b.html` and `option-c.html` in this folder. The script only writes these 4 files.
- **Check:** the designer ran the command in a clean copy of the committed generator. The output was the same as the committed files, byte for byte. The designer did this for each commit of this bead.

## Checks by the designer

The designer rendered the files in Chromium (Playwright 1.66.1 of this repository, window of 1280 by 900 px). The designer did each check again after each round of fixes, with the 16 screens.

- No frame scrolls sideways, and no part is outside its frame: at 360 px and 320 px with 100% and 200% text, at 1120 px with 100% text, and at 320 px with the text spacing of WCAG 1.4.12. The check covers each screen of the compare page, and each option file with 100% and 200% text.
- No link, button or choice in a frame is smaller than 44 by 44 px, at the same sizes.
- axe-core reports no violation in the 4 files. The run covered the compare page (light, dark, the desktop width, and 320 px with 200% text) and each option file with 100% and 200% text. This does not replace the review by the `accessibility` agent.
- Each id is unique in its file, and each `aria-describedby` and `aria-labelledby` has its target.
- The confirm sheet of screen 6b is in its frame at each size. With 200% text on a phone it scrolls inside, as the sheet of screen 11 does.
- With forced colors, in the light theme and in the dark theme, the designer looked at screens 1, 6b and 11 of option B. The label of each main button is in view.
- The designer looked at screens 13 and 13b in the light theme and in the dark theme, and at screen 13b at 320 px with 200% text and on desktop.
- Each color pair is a pair of the standard. No new color.

Not tested: Safari, Firefox, a real phone, a screen reader, the keyboard (the controls in the frames do nothing), reduced motion (the mockups have no motion), and the clip of Telugu text with the text spacing of WCAG 1.4.12.

## Accessibility notes

The `accessibility` agent reviewed the 3 options 2 times on 2026-12-31.

1. **First review, commit 324db64a:** no blocker. 5 major findings in 4 points, and minor points. **Rank: A, then B, then C. A is the best.**
2. **Second review, commit d95f679d:** the agent checked the fixes. **Verdict: PASS.** Each major finding of the first review is fixed, or a stated rule answers it. The agent accepts the form of the fix for C (point 4 below). The tests of the build with NVDA and TalkBack must confirm that form. The agent gave no new rank. Thus each rank in the README is the rank from before the fixes.

What the first review says about each option:

| Option | What the review says |
| --- | --- |
| A | The question is safe against a slip. The title of the result takes the focus. "This device" keeps the guest state in view. The first page is 1507 px high at 360 px with 200% text |
| B | The pages are long, and the facts about an account repeat. This costs a person who magnifies the page, and it causes fatigue. The first page is 2641 px high at 360 px with 200% text |
| C | "Sign in", "Create an account" and the device state are easy to miss, and Learn shows no guest state. The first page is 1436 px high at 360 px with 200% text |

### State of each point

"Fixed" means that the mockups show the fix and that a rule of [Rules for each option](#rules-for-each-option) has it. "Rule" means that the fix is a rule for bead OtherTongue-oacy.6 and is not drawn. "Open" means that the point is a property of the option. The human weighs it in the choice. Some rows divide one minor point of the review.

| No. | Level | Option, screen | Point of the review | State |
| --- | --- | --- | --- | --- |
| 1 | Major | A, B, C, screen 12 | "Your progress is deleted from this device." was a `role="status"` region with its text when the page loads, so it can stay unsaid (WCAG 4.1.3) | **Fixed.** The line is not a live region. The title takes the focus and has the line as its description. Rule 16 |
| 2 | Major | B, C, screen 6 | One press on "Discard" deleted data, with no undo and no confirm step (WCAG 3.3.4) | **Fixed.** Screen 6b: a confirm sheet with "Cancel". The question keeps 2 answers and no "not now". Rule 15. Open for the human: "Add" is still one press ([Doubts](README.md#doubts), item 7) |
| 3 | Major | B, screens 8 and 9 | The notice was not said for sure. The focus had no rule, also after "Got it" | **Rule.** The focus goes to the title "Learn", then the app fills the status region. After "Got it", the focus goes to the title again. Rule 16, and the notes of screens 8 and 9. A static file cannot show an empty region that fills |
| 4 | Major | C, screens 8 and 9 | The quiet note was not a status message, so a screen reader user got no result | **Fixed, in another form.** The title "Learn" takes the focus and has the note as its description. The note stays quiet in view. The agent accepted this form in the second review, if the tests of the build confirm it. Rule 16 has the second method (a status region) and the last one (the result page of A) |
| 5 | Minor | A, B, C, screen 11 | The delete sheet had no description | **Fixed.** `aria-describedby` names its first text. Rule 12 |
| 6 | Minor | B, screens 1, 4, 5 | The facts of a card were not joined to its buttons | **Fixed.** Rule 17. The row of C in Settings has the same fix |
| 7 | Minor | B, C, screen 6 | The text of an answer was not joined to its button | **Fixed.** Rule 17 |
| 8 | Minor | A, screen 6 | The name of a radio button was the full text of its box | **Fixed.** The short name is the name, and the explanation is the description. Rule 17 |
| 9 | Minor | A, screens 8 and 9 | The title of the result was not joined to the result text | **Fixed.** Rule 16 |
| 10 | Minor | A, screen 6 | "Choose an answer." must be in view, not only said | **Rule.** Rule 9. Not drawn |
| 11 | Minor | A, B, C, screen 6 | The busy state needs `aria-disabled`, and its text must be said one time | **Rule.** Rule 8. Not drawn |
| 12 | Minor | A, B, C, each new page | A page title that no other page has, one `main`, one `h1` and the skip link | **Rule.** Rule 18. Not drawn |
| 13 | Minor | B | Long pages with facts that repeat: a cost with magnification, and fatigue | **Open.** It is the idea of B. See the weaknesses of B |
| 14 | Minor | C | "Sign in", "Create an account" and the device state are easy to miss. Learn shows no guest state | **Open.** It is the idea of C. If the human selects choice 3 of C, choice 2 is from A ("This device") |
| 15 | Minor (second review) | B, C, screen 6b, forced colors | The label "Cancel" of the confirm sheet was not in view. It was a fault of the mockup | **Fixed** in the mockups, for each main button. **Rule** 19 for the build: bead OtherTongue-oacy.6 must check the built button |

### If the human mixes

The first review says the following. It is from before the fixes.

- A is first on each of the 5 choices.
- Choices 4 and 5 (the answer and the result) are the most important.
- With choice 3 of C, keep choice 2 of A.

### Tests for the build

The review asks for these tests in beads OtherTongue-oacy.9 and OtherTongue-oacy.10:

1. **NVDA and TalkBack:** the screen reader says the result line after the delete. A person can answer the question. The screen reader says the result of the answer. For C, this test must confirm that the screen reader says the quiet note as the description of the title "Learn".
2. **Keyboard only, Playwright journeys in Chromium and in Firefox:** the question. The delete sheet: the focus goes in, the Escape key closes it, and the focus goes back to the button.

The designer adds for the selected option: the confirm sheet of "Discard" in B and C gets the same keyboard journey as the delete sheet. With forced colors, a test looks at the label of each main button (rule 19).

### What the review checked

- axe-core in Chromium: no violation, in the light theme and in the dark theme.
- No sideways scroll at 360 px, at 320 px with 200% text, at 320 px with the text spacing of WCAG 1.4.12, and at 1120 px.
- Each target is 44 by 44 px or more.
- The contrast of an edge is 3.2:1 or more in the light theme, and 4.8:1 or more in the dark theme.
- Forced colors: in the first review, the agent looked at screens 4, 6 and 7, and the result was good. In the second review, it looked at screen 6b and found point 15.

### What the review did not test

A screen reader, a braille display, a real phone, Firefox, Safari, operation with the keyboard, the clip of Telugu text with text spacing, and the forms for sign-in and sign-up.

### Changes after the second review

Review panel run 1 of PR 657 reviewed commit d95f679d. These changes came after it. The second accessibility review did not see them.

| Change | Where |
| --- | --- |
| On an iPhone or iPad, the install text of a guest starts with the tip box. It no longer says first that installing helps to keep the progress. The texts say "this browser", not "Safari" | Screen 13, [Install texts for a guest](#install-texts-for-a-guest) |
| The install row of Settings on an iPhone or iPad has its own hint for a guest | The new screen 13b |
| "Delete my progress" says "learning settings" and "content packs", as the spec does | Screens 5 and 11, [Texts](#texts) |
| With forced colors, each main button is a system button | Each screen with a main button, rule 19 |
| Each row of Settings has its hint as the description of its control. Before, only "Delete my progress" had it | Screens 5, 11 and 13b, rule 17 |
| The sample data has 12 items due and 14 items in review, so that the text of the due card is clear ("A short review has 10 of them") | Screens 3, 4, 6, 6b, 7, 8 and 9 |
| The storage error says "The app could not save", not "We could not save" ([Words](../../docs/design-standard/words.md#voice), rule 3) | Screen 2 |
| The captions of screens 1, 5, 6, 6b and 11 are clearer. The caption of screen 6 names the pages that the question does not replace | The 4 files |
| The README is short, and this file has the details | [README.md](README.md) |
