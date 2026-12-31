# Guest mode: start without an account, and the way from guest to account

- **Bead:** OtherTongue-oacy.4. **Date:** 2026-12-31. **State:** 3 options for the human. Bead OtherTongue-oacy.5 is the choice.
- **Inputs:** [the guest mode spec](../../docs/specs/guest-mode.md), [the design standard](../../docs/design-standard/README.md) (version 13), and the pages of the app today: the account pages, "You", Settings, Help and the install text (`apps/web/src/lib/auth/`, `path/YouPage.svelte`, `settings/SettingsScreen.svelte`, `onboarding/Help.svelte`, `pwa/InstallSteps.svelte`).
- **Next:** bead OtherTongue-oacy.6 writes the final rules and texts for the selected option. This bead changes no file of the standard.
- **Telugu text:** each Telugu word is from `content/te/`. No native speaker has verified it.

## How to open the mockups

Open [`index.html`](index.html) in a browser. It is the compare page. Keep the folder `design/shared/` next to this folder, because it holds the Telugu font.

| File | Content |
| --- | --- |
| [`index.html`](index.html) | The 3 options side by side, screen by screen. A screen that the standard answers shows one time |
| [`option-a.html`](option-a.html), [`option-b.html`](option-b.html), [`option-c.html`](option-c.html) | One option. Each screen shows 4 frames: phone and desktop, light and dark |

The 4 files have the same 14 screens, with the same numbers (`#s1` to `#s14`), in the same order, with the same sample data. Only the design differs.

The bar at the top of each file stays in view. Its choices change each frame at once:

| Choice | Values | In |
| --- | --- | --- |
| Colors | Light, Dark | `index.html` |
| Width | Phone 360 px, phone 320 px, desktop 1120 px | `index.html` |
| Text | 100%, 200% | Each file |
| Network | On, Off | Each file |
| Show | All screens, or only the screens with options | `index.html` |

- At the phone widths, the 3 options are side by side in a window of 1200 px or more. At the desktop width, they are below each other.
- With 200% text, a desktop frame shows the phone layout. This is correct: a window of 1120 px with 200% text has the room of a window of 560 px.
- With "Network: Off", a line above the frames says what changes on that screen. For most screens of a guest, nothing changes. This is a result of the design, not a gap: a guest has no sync state, and the app has no offline banner ([Offline](../../docs/design-standard/patterns/README.md#offline), rule 2).
- The files have no script. The choices work with CSS only. The controls in the frames do nothing.
- In a frame, `h3` is the `h1` of the app, `h4` is its `h2` and `h5` is its `h3`.

## Comparison

| Part | A, "Same places" | B, "Explain first" | C, "Quiet line" |
| --- | --- | --- | --- |
| **1. First page** (screens 1, 2) | 3 buttons of the full width, each with a hint. "Start without an account" is the main button | 2 cards, "Without an account" and "With an account". Each card has a list of facts and its buttons | One main button with a hint. "Sign in" and "Create an account" are links in 2 lines |
| Height of the first page on a phone of 360 by 740 px | 740 px: no scroll. 1507 px at 200% text | 875 px: it scrolls. 2641 px at 200% text | 740 px: no scroll. 1436 px at 200% text |
| **2. The place "You"** (screen 3) | A second line, "This device", where an account has "Synced" or "Offline" | No second line | No second line |
| **2. The page "You"** (screen 4) | A panel where the sync panel is. It holds the 2 buttons | One card with 3 facts about the device, 2 facts about an account, and the 2 buttons | One sentence where "Signed in as …" is. 2 links below "Settings" and "Help" |
| **2. Settings** (screen 5) | The panel as the first group. The group "Account" has 3 rows: "Sign in", "Create an account", "Delete my progress" | The group "Progress on this device" (facts, "Delete my progress"), and the group "Account" (facts, 2 buttons) | One group, "Account": one sentence and 2 rows |
| **3. The question** (screens 6, 7) | Select an answer, then press "Continue". Nothing is selected at the start | 2 cards. Each has its text and its own button. One press answers | 2 short texts, then 2 buttons in a row. One press answers |
| **3. The result** (screens 8, 9) | A result page with one button, "Continue" | The app shows at once, with a notice and "Got it" | The app shows at once, with a quiet note for one page view |
| **4. A page that needs an account, and the report text** (screen 10) | Standard answer | The same | The same |
| **5. "Delete my progress"** (screens 5, 11, 12) | Standard answer. The row is in the group "Account" | The same row and sheet. The row is in the group "Progress on this device" | The same row and sheet. The row is in the group "Account" |
| **6. Install text** (screens 5, 13, 14) | Standard answer | The same | The same |

## Recommendation

**Option A, "Same places", as a whole.**

1. **A person finds each part in one place, with or without an account.** The panel is where the sync panel is. "Delete my progress" is where "Sign out" is. A person who creates an account later does not learn a second layout. A builder uses the slots that the pages have today.
2. **The first page serves the 2 groups of Alpha 1.** A person with an invite sees "Sign in" and "Create an account" as buttons. A person with no invite sees the main button, and the hint says that no invite code is necessary. The page needs no scroll on a phone at 100% text. In C, a person with an account must find a link. In B, the page scrolls.
3. **"This device" shows the state in words on each main page.** It has the weight of "Synced". A person who believes that they are signed in sees at once that they are not. It is a fact about the device. It is not a prompt, and it has no button.
4. **The question is safe against a slip.** The 2 answers are permanent: the app cannot undo "Discard", and it cannot take progress out of an account after "Add". The progress can also be from another person. In A, a selection changes nothing, and "Continue" sends it. This is the pattern of a quiz in the standard ([Quiz choice](../../docs/design-standard/components/input.md#quiz-choice), rule 1). In B and C, one press on a button is final.
5. **The result page says the result to each person.** The focus goes to its title, so a screen reader says it. It has room for the text of "no network". A notice (B) is a polite message that a person can miss. A quiet note (C) is not a message for a screen reader.

The price of A is one more press at the question, and one more page after it. A person sees the question one time for each guest, so the price is small.

If the human wants less on "You" and in Settings, the quiet mix is: **A, with "You" and Settings of C.** It keeps the first page, the label "This device", the question and the result of A.

## The choices for the human

The human can select one option, or mix. The 5 choices below do not depend on each other. Each can come from another option.

| No. | Choice | A | B | C |
| --- | --- | --- | --- | --- |
| 1 | The form of the 3 choices on the first page | 3 buttons with hints | 2 cards with facts | 1 button and 2 links |
| 2 | A second line of the place "You" for a guest | "This device" | None | None |
| 3 | The form on "You" and in Settings | A panel, and rows | Cards with facts | One sentence, and links or one row |
| 4 | How the person answers the question | Select, then "Continue" | 2 cards, one press | 2 buttons, one press |
| 5 | How the app says the result of the answer | A result page | A notice with "Got it" | A quiet note |

The parts that the standard answers have 5 points that the human can confirm or change:

1. **The report text is on each page.** The spec puts a text in place of "Report a problem". That button is the last item of each page, also of each lesson step. Thus a guest sees "“Report a problem” needs an account." on each page. The text is a fact. It has no link and no button.
2. **The question shows counts.** "3 lessons done", "11 items in review" and "Last practice: December 29" help the person to see if the progress is theirs. The spec does not ask for this.
3. **"Cancel" is the main button of the confirm step,** as in the sign-out question of the app today.
4. **The install text says more than the spec asks.** It also says that an app in the Dock of a Mac, and a second browser, start empty. See [Doubts](#doubts), item 3.
5. **A status line after the delete.** The first page says "Your progress is deleted from this device." one time.

## Which parts the design standard answers

| Part | Answer of the standard | Options |
| --- | --- | --- |
| 1. The first page | In part. The frame is the template "Form": the panel with the greeting, then the content ([Page templates](../../docs/design-standard/layout-navigation.md#page-templates)). The message of a storage failure is an error text near its control ([Error block](../../docs/design-standard/components/feedback.md#error-block), rules 3 and 4). The standard does not give the form of the 3 choices | 3 options for the choices. The message is the same |
| 2. Progress on this device, and the ways to an account | No. The standard does not draw the page "You" ([Not in this version](../../docs/design-standard/layout-navigation.md#not-in-this-version)). Its second line of "You" and its sync panel are for a sync state, and a guest has none | 3 options |
| 3. The question | In part. The error of a failed copy is the error summary ([Text field](../../docs/design-standard/components/input.md#text-field), rule 5). Each control is a component of the standard. The standard does not give a page with 2 answers, or the form of its result | 3 options. The error summary is the same |
| 4. A page that needs an account, and the text in place of "Report a problem" | Yes. The page is the template "State": a title, a text and one action, and the place navigation stays. The text is a quiet note: "a fact that needs no action" ([Note for a new feature](../../docs/design-standard/components/feedback.md#note-for-a-new-feature), rule 4). It is the last item of the page, where the button is | One answer |
| 5. "Delete my progress" | Yes. The row has the danger button and a line that says what it removes ([Settings group](../../docs/design-standard/components/content.md#settings-group), rule 3). The confirm step is a sheet: a short task that belongs to the page below ([Sheet and side panel](../../docs/design-standard/components/feedback.md#sheet-and-side-panel)). Only the group of the row follows the option | One answer |
| 6. The install text | Yes, with the install design of the app today (bead OtherTongue-6l7.36, option C): a card in Help, a row in Settings. The fact that comes before the steps is a tip box ([Card](../../docs/design-standard/components/content.md#card)). Only the words change | One answer |

## The options

### Option A, "Same places"

**Idea:** a guest finds each part where a person with an account finds it, and each answer is a part that the app has today.

Strengths:

1. One layout for a guest and for an account. The build uses the slots of the pages today.
2. The state is always in words: "This device" in the place "You". A person cannot mix up "guest" and "signed in".
3. The question costs nothing after a slip: select, then "Continue". The result page is clear for a screen reader and with no network.

Weaknesses:

1. The question needs 2 presses, and the result is one more page.
2. The label "This device" is permanent. It can look like a state that the person must repair.
3. The same panel is on "You" and in Settings. Settings is the longest of the 3: 1725 px on a phone, against 1446 px in C.

**It suits** a person who has an account on one device and none on another, and each person who wants to see where the progress is with one look.

### Option B, "Explain first"

**Idea:** cards with short lists of facts say what each choice does, before the person makes it.

Strengths:

1. The most complete information before a choice: where the progress is, that no copy is on the server, and that an account needs an invite code.
2. It says that each person who opens the app on this device continues with the progress. This fact is important on a shared device.
3. In the question, each answer has its text and its button in one card. On desktop the 2 cards are side by side.

Weaknesses:

1. The longest pages. The first page scrolls on a phone at 100% text, and it is 2641 px at 200% text (A: 1507 px).
2. The facts about an account show in 3 places: the first page, "You" and Settings. Of the 3 options, this is the nearest to pressing the guest.
3. One press on "Discard this progress" is final. The notice after it is a polite message, which a person can miss.

**It suits** a careful person who reads before a choice, and a device that more than one person uses.

### Option C, "Quiet line"

**Idea:** the smallest design: one main button, plain sentences and quiet links.

Strengths:

1. The least text and the shortest pages. A guest who does not want an account sees almost nothing about one.
2. The first page has one clear action.
3. The fastest way through the question: one press, and the app shows at once.

Weaknesses:

1. A person with an account must find a link on the first page. In Alpha 1, most people have an invite.
2. One sentence on "You" is easy to miss. A guest can believe that the progress is in an account.
3. One press on either answer of the question is final, and the 2 buttons are side by side. The quiet note after it shows for one page view, and a screen reader does not say it.

**It suits** a person who wants to try the app and who does not want an account.

## The screens

| No. | Screen | Part | Kind |
| --- | --- | --- | --- |
| 1 | The first page | 1 | 3 options |
| 2 | The first page, when the storage fails | 1 | 3 options for the place. The message is the standard answer |
| 3 | Learn, for a guest | 2 | 3 options (B and C are the same) |
| 4 | "You", for a guest | 2 | 3 options |
| 5 | Settings, for a guest | 2 | 3 options |
| 6 | The question | 3 | 3 options |
| 7 | The question, after a failed copy | 3 | 3 options. The error summary is the standard answer |
| 8 | After "Add" | 3 | 3 options |
| 9 | After "Discard" | 3 | 3 options |
| 10 | A page that needs an account | 4 | Standard answer |
| 11 | "Delete my progress": the confirm step | 5 | Standard answer |
| 12 | After the delete: the first page | 5 | The status line is the standard answer, on the first page of the option |
| 13 | Help: the install text on an iPhone or iPad | 6 | Standard answer |
| 14 | Help: the install text when the browser menu has the install item | 6 | Standard answer |

## Rules for each option

These rules apply to A, B and C. They come from the spec and from the standard.

1. **No pressure.** "Sign in" and "Create an account" are on the first page, on "You", in Settings and on a page that needs an account. No other page has them. The app shows no prompt, no badge, no count and no message about a loss. No text says what the guest did not do.
2. **Adults.** The first page says "Other Tongue is for adults (18 or older)." before the choices. The link to the privacy note is below the choices.
3. **Only a press makes a guest.** "Start without an account" is a `button`. "Sign in" and "Create an account" are links to the forms of the app today. Those forms get a way back ([Way back](../../docs/design-standard/components/navigation.md#way-back)): its label names the page that the guest came from. The forms are not drawn.
4. **The storage fails.** The error text is below the button, as an alert. The button is at rest again and keeps the focus. A second press tries again.
5. **The question takes the place of each page.** It has the top bar of the welcome page, and no place navigation. It has the button "Report a problem", because the person is signed in. The focus goes to its title.
6. **The question shows the username** in bold, 2 times: "You are signed in as …", and in the text of "Add".
7. **A failed copy.** The error summary is above the answers, and it takes the focus. Both answers work.
8. **While the app adds or discards,** the pressed button is busy: "Adding…" or "Discarding…" ([Busy](../../docs/design-standard/components/README.md#busy)). Not drawn.
9. **In A, "Continue" with no selection** gives "Choose an answer." in a polite status region, and the focus stays on the button. Not drawn.
10. **No question.** A guest with no lesson progress gets no question and no message. If the app cannot read the guest log, the question shows without the box of counts.
11. **The app closes before the answer.** The question shows again at the next start. It is the same page.
12. **The delete.** The sheet is a native modal dialog. The focus goes to its title. "Cancel", "Close" and the Escape key change nothing, and the focus goes back to "Delete my progress". After the delete, the first page shows with a status line, and the focus goes to its title.
13. **A page that needs an account** names the page in its text. Its one action is "Sign in". The review portal keeps its own top bar and has no place navigation.
14. **Not drawn, with no change:** the tour, the lesson pages, the Dictionary, the privacy note, the groups "Reading" and "About" of Settings, the day chips of the top bar, and the line between the tiles of the path.

## Texts

Each text is a proposal. Bead OtherTongue-oacy.6 owns the final texts. The texts obey [Words in the interface](../../docs/design-standard/words.md): plain words, no exclamation mark, the fixed terms "sign in" and "create an account".

| Place | Text |
| --- | --- |
| First page | "Welcome" · "Other Tongue is for adults (18 or older)." · "Start without an account" · "You need no invite code. Your progress is saved on this device only." · "Your data in Alpha 1 (privacy note)" |
| Storage failure | "We could not save on this device, so the app did not start. Free some space on the device, or use a window that is not private. Then try again." |
| Device facts | "Your progress is saved on this device only." · "No copy is on our server." · "An account syncs your progress to our server and to your other devices." · "To create an account, you need an invite code." |
| Question | "Progress on this device" · "You are signed in as **ravi**." · "This device has progress that is not in an account. It can be yours, or it can be from another person who used this device." · "What do you want to do with this progress?" |
| "Add" | "The app copies this progress into the account **ravi** and sends it to our server." With no network, also: "You are offline. The app sends it when you are online again." |
| "Discard" | "The app deletes this progress from this device. Nothing goes to our server. You cannot undo this." |
| Failed copy | "**The app could not add the progress.** The progress is still on this device, and the account **ravi** did not change. Free some space on this device, then try again. Or discard the progress." |
| Results | "Progress added" · "It is now in the account **ravi**. It syncs to our server and to your other devices." · "Progress discarded" · "The app deleted it from this device. The account **ravi** did not change." |
| Needs an account | "This page needs an account" · "“Email address” is a page for a person with an account. You use the app without an account." |
| Report | "“Report a problem” needs an account." |
| Delete row | "Delete my progress" · "Removes your progress and your settings from this device. You cannot undo this." |
| Delete sheet | "Delete your progress?" · "The app deletes your progress and your settings from this device. No copy is on our server, so you cannot undo this." · "Your colors, your keyboard choice and the downloaded lessons stay. After the delete, the app shows its first page." · "Cancel" · "Delete my progress" |
| After the delete | "Your progress is deleted from this device." |

### Install texts for a guest

No text for a guest has "your account", "synced" or "sign in".

| Place | Text for a guest | Text today that it replaces |
| --- | --- | --- |
| The first text of the install card (Help), and of the install box at a lesson end | "Installing helps this device keep your progress. It is not a guarantee: the browser can still delete app data." | The same text, plus "Progress that synced is saved in your account." |
| iPhone or iPad, before the steps | Tip box: "**The app on the home screen starts empty.** It keeps its own data. Your progress in Safari does not go with it." | The box with the sync state, or "Sign in to Other Tongue first. …" |
| iPhone or iPad, the 3 steps | No change | |
| iPhone or iPad, after the steps | "Your progress in Safari stays in Safari. Safari and the app on the home screen do not share progress." | "… Sign in again there … Your synced progress comes back. …" |
| Browser menu | "This page has no install button now. …" has no change. Then the tip box: "**In Safari on a Mac, the app in the Dock starts empty.** It keeps its own data. Your progress in Safari does not go with it." | |
| Browser menu, no item | "If the menu has neither item, keep using Other Tongue here. The app works offline." | "… Your progress syncs to your account when you are online." |
| Browser menu, in another app | "… you can open it in Safari, Chrome or your usual browser, and install from there. That browser starts empty: your progress here does not go with it." | "… If so, open it in Safari, Chrome or your usual browser, and install from there.", with no word about the progress. The guest text says "you can open it", because the move has a price for a guest |
| Settings, "Not installed" | "Installing helps this device keep your progress. It is not a guarantee." No change | |
| Settings, "Installed", the browser agreed | "The browser agreed to keep this app’s data. If you clear the app’s data, your progress on this device is deleted." No change | |
| Settings, "Installed", the browser did not agree | "The browser did not agree to keep this app’s data, so it can delete it, for example when space is low." | The same text, plus "Progress that synced is saved in your account." |
| Settings, "Installed", the browser cannot promise | "This browser cannot promise to keep app data." | The same text, plus "Progress that synced is saved in your account." |

On an iPhone or iPad, the install box at a lesson end does not show to a guest (spec, section 6, rule 4).

## The acceptance criteria

| Criterion | Where |
| --- | --- |
| 3 options and a README. A phone and a desktop, light and dark, 200% text and no network | The 4 files and their top bar |
| The first page says that the app is for adults (18 or older) and links the privacy note | Screens 1, 2 and 12 |
| The question shows the username. It says that "add" sends the progress to the server and into this account, that the progress can be from another person, and that "discard" cannot be undone. 2 answers and no "not now" | Screen 6 |
| The question shows also with the error of a failed copy, with both answers | Screen 7 |
| "Delete my progress" has a confirm step with a cancel | Screen 11 |
| The install text for an iPhone or iPad says before the steps that the app on the home screen starts empty and that guest progress does not go with it. No install text for a guest speaks of synced progress or "your account", or tells the guest to sign in first | Screens 13, 14 and 5, and [Install texts for a guest](#install-texts-for-a-guest) |
| The README says which of the 6 parts the standard answers | [Which parts the design standard answers](#which-parts-the-design-standard-answers) |

## Doubts

1. **The report text on each page.** A guest sees it at the end of each lesson step. It is one quiet line, and the spec asks for it. If the human finds this too much, the spec must change. One other way: the button stays, and a press shows the text ([Off](../../docs/design-standard/components/README.md#off), rule 1).
2. **"Add" can change a setting of the account,** for example the daily goal, because the latest choice wins (privacy note). The question does not say it. Bead OtherTongue-oacy.6 decides if the text of "Add" gets one more sentence.
3. **A Mac and a second browser.** The designer wrote that an app in the Dock of a Mac starts empty, and that a second browser starts empty. Nobody tested this on a Mac. A builder must confirm it before the text ships.
4. **The shared device.** Only B says "Each person who opens the app on this device continues with it." If the human selects A or C, bead OtherTongue-oacy.6 decides if the hint of "Delete my progress" gets this fact.
5. **The title "Welcome"** is a proposal. The first page has no other title today.
6. **"This device" in A** is 11 characters. The standard gives a place label 10 characters, but it gives no budget for the second line. The line fits at 320 px with 100% text. With 200% text the bar has 2 rows, as today.

## What the selected option adds to the design standard

This bead adds nothing to the standard. After the choice, bead OtherTongue-oacy.6 writes the rules, in the way of [Change the standard](../../docs/design-standard/changing-the-standard.md). These parts are new in each option: the first page, the page "You" for a guest, the question page and its result. Option A also adds a value for the second line of "You" and a third look of the panel in the place of the sync panel. Option B adds the list of facts in a card. Option C adds no component.

## The generator

A script writes the 4 HTML files. Nobody edits them by hand.

- **Source:** [`generator/build.mjs`](generator/build.mjs) (the pages), [`generator/screens.mjs`](generator/screens.mjs) (the screens and the texts) and [`generator/mockup.css`](generator/mockup.css) (the styles).
- **Command,** from the root of the repository: `node design/OtherTongue-oacy.4/generator/build.mjs`. The script finds its own folder, so it also runs from another folder.
- **Tools:** Node.js only. The committed files were made with Node.js v24.18.1. The script uses no package, so no install step is necessary.
- **Output:** `index.html`, `option-a.html`, `option-b.html` and `option-c.html` in this folder. The script only writes these 4 files.
- **Check:** the designer ran the command in a clean copy of the commit. The output was the same as the committed files, byte for byte.

## Checks by the designer

The designer rendered the files in Chromium (Playwright 1.66.1 of this repository, window of 1280 by 900 px).

- No frame scrolls sideways: at 360 px and 320 px with 100% and 200% text, and at 1120 px with 100% text. The check covers each screen of the compare page.
- No link, button or choice in a frame is smaller than 44 by 44 px, at the same sizes.
- axe-core reports no violation in the 4 files. The run covered the compare page in the light theme and in the dark theme, and each option file with 200% text. This does not replace the review by the `accessibility` agent.
- Each color pair is a pair of the standard. No new color.

Not tested: Safari, Firefox, a real phone, a screen reader, forced colors (the style sheet has the rules, and nobody looked at them), reduced motion (the mockups have no motion), and the text spacing of WCAG 1.4.12.

## Accessibility notes

The `accessibility` agent did not review the options yet. The orchestrator adds its notes here.
