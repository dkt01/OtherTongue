# Guest mode: start without an account, and the way from guest to account

- **Bead:** OtherTongue-oacy.4. **Date:** 2026-12-31. **State:** 3 options for the human. Bead OtherTongue-oacy.5 is the choice.
- **Inputs:** [the guest mode spec](../../docs/specs/guest-mode.md), [the design standard](../../docs/design-standard/README.md) (version 13), and the pages of the app today: the account pages, "You", Settings, Help and the install text (`apps/web/src/lib/auth/`, `path/YouPage.svelte`, `settings/SettingsScreen.svelte`, `onboarding/Help.svelte`, `pwa/InstallSteps.svelte`).
- **Next:** bead OtherTongue-oacy.6 writes the final rules and texts for the selected option. This bead changes no file of the standard.
- **Telugu text:** each Telugu word is from `content/te/`. No native speaker has verified it.
- **Changed after the accessibility review** (2026-12-31): the review found no blocker and 4 major points. The mockups and the rules now have a fix for each. [Accessibility notes](#accessibility-notes) has the list. The largest change: in B and C, a press on “Discard” opens a confirm step (the new screen 6b).

## How to open the mockups

Open [`index.html`](index.html) in a browser. It is the compare page. Keep the folder `design/shared/` next to this folder, because it holds the Telugu font.

| File | Content |
| --- | --- |
| [`index.html`](index.html) | The 3 options side by side, screen by screen. A screen that the standard answers shows one time |
| [`option-a.html`](option-a.html), [`option-b.html`](option-b.html), [`option-c.html`](option-c.html) | One option. Each screen shows 4 frames: phone and desktop, light and dark |

The 4 files have the same 15 screens, with the same numbers, in the same order, with the same sample data. The screens are 1 to 14 (`#s1` to `#s14`) and 6b (`#s6b`), which comes after screen 6. Only the design differs. Screen 6b is new after the accessibility review. It did not get the number 7, so that each number of the review stays correct.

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
| **3. The question** (screens 6, 7) | Select an answer, then press "Continue". Nothing is selected at the start | 2 cards. Each has its text and its own button | 2 short texts, then 2 buttons in a row |
| **3. Before "Discard" is final** (screen 6b) | "Discard it" is selected, and nothing changed. Only "Continue" discards. No overlay | A press on "Discard this progress" opens a confirm sheet with "Cancel" | The same sheet as in B |
| Presses for "Add" and for "Discard" | 2 and 2 | 1 and 2 | 1 and 2 |
| **3. The result** (screens 8, 9) | A result page with one button, "Continue" | The app shows at once, with a notice and "Got it" | The app shows at once, with a quiet note for one page view |
| How a screen reader gets the result | The focus goes to the title of the result page. The text is the description of the title | The focus goes to the title "Learn". Then the notice says the result as a status message | The focus goes to the title "Learn". The note is the description of the title |
| **4. A page that needs an account, and the report text** (screen 10) | Standard answer | The same | The same |
| **5. "Delete my progress"** (screens 5, 11, 12) | Standard answer. The row is in the group "Account" | The same row and sheet. The row is in the group "Progress on this device" | The same row and sheet. The row is in the group "Account" |
| Accessibility review (rank) | 1 | 2 | 3 |
| **6. Install text** (screens 5, 13, 14) | Standard answer | The same | The same |

## Recommendation

**Option A, "Same places", as a whole.**

1. **A person finds each part in one place, with or without an account.** The panel is where the sync panel is. "Delete my progress" is where "Sign out" is. A person who creates an account later does not learn a second layout. A builder uses the slots that the pages have today.
2. **The first page serves the 2 groups of Alpha 1.** A person with an invite sees "Sign in" and "Create an account" as buttons. A person with no invite sees the main button, and the hint says that no invite code is necessary. The page needs no scroll on a phone at 100% text. In C, a person with an account must find a link. In B, the page scrolls.
3. **"This device" shows the state in words on each main page.** It has the weight of "Synced". A person who believes that they are signed in sees at once that they are not. It is a fact about the device. It is not a prompt, and it has no button.
4. **The question is safe against a slip, for both answers.** The 2 answers are permanent: the app cannot undo "Discard", and it cannot take progress out of an account after "Add". The progress can also be from another person. In A, a selection changes nothing, and "Continue" sends it. This is the pattern of a quiz in the standard ([Quiz choice](../../docs/design-standard/components/input.md#quiz-choice), rule 1). B and C now have a confirm sheet for "Discard". In B and C, one press on "Add" is still final ([Doubts](#doubts), item 7).
5. **The result page says the result to each person.** The focus goes to its title, and the text is the description of the title. The page has room for the text of "no network", and it stays until the person presses "Continue". In B and C, the result now gets to a screen reader also, but it needs more rules: a status region that is empty in the first render (B), or a description on the title "Learn" (C). The note of C shows for one page view only.
6. **The accessibility review ranks A first.** It found no blocker. Its order is A, B, C ([Accessibility notes](#accessibility-notes)).

The price of A is one more press for "Add", and one more page after the question. A person sees the question one time for each guest, so the price is small.

If the human wants less on "You" and in Settings, the quiet mix is: **A, with "You" and Settings of C.** It keeps the first page, the label "This device", the question and the result of A. The review agrees with this mix: with choice 3 of C, keep choice 2 of A, because the sentence of C alone is easy to miss.

## The choices for the human

The human can select one option, or mix. The 5 choices below do not depend on each other. Each can come from another option.

| No. | Choice | A | B | C |
| --- | --- | --- | --- | --- |
| 1 | The form of the 3 choices on the first page | 3 buttons with hints | 2 cards with facts | 1 button and 2 links |
| 2 | A second line of the place "You" for a guest | "This device" | None | None |
| 3 | The form on "You" and in Settings | A panel, and rows | Cards with facts | One sentence, and links or one row |
| 4 | How the person answers the question | Select, then "Continue" | 2 cards. "Discard" has a confirm sheet | 2 buttons. "Discard" has a confirm sheet |
| 5 | How the app says the result of the answer | A result page | A notice with "Got it" | A quiet note |

For a mix, the accessibility review says: A is first on each of the 5 choices. Choices 4 and 5 (the answer and the result) are the most important for accessibility. With choice 3 of C, keep choice 2 of A.

The parts that the standard answers have 5 points that the human can confirm or change:

1. **The report text is on each page.** The spec puts a text in place of "Report a problem". That button is the last item of each page, also of each lesson step. Thus a guest sees "“Report a problem” needs an account." on each page. The text is a fact. It has no link and no button.
2. **The question shows counts.** "3 lessons done", "11 items in review" and "Last practice: December 29" help the person to see if the progress is theirs. The spec does not ask for this.
3. **"Cancel" is the main button of the confirm step,** as in the sign-out question of the app today.
4. **The install text says more than the spec asks.** It also says that an app in the Dock of a Mac, and a second browser, start empty. See [Doubts](#doubts), item 3.
5. **A result line after the delete.** The first page says "Your progress is deleted from this device." one time, below its title.
6. **The confirm step of "Discard" in B and C is the sheet of the standard,** the same in B and C. It applies only if the human selects choice 4 of B or C.

## Which parts the design standard answers

| Part | Answer of the standard | Options |
| --- | --- | --- |
| 1. The first page | In part. The frame is the template "Form": the panel with the greeting, then the content ([Page templates](../../docs/design-standard/layout-navigation.md#page-templates)). The message of a storage failure is an error text near its control ([Error block](../../docs/design-standard/components/feedback.md#error-block), rules 3 and 4). The standard does not give the form of the 3 choices | 3 options for the choices. The message is the same |
| 2. Progress on this device, and the ways to an account | No. The standard does not draw the page "You" ([Not in this version](../../docs/design-standard/layout-navigation.md#not-in-this-version)). Its second line of "You" and its sync panel are for a sync state, and a guest has none | 3 options |
| 3. The question | In part. The error of a failed copy is the error summary ([Text field](../../docs/design-standard/components/input.md#text-field), rule 5). Each control is a component of the standard. The confirm step of "Discard" in B and C is the sheet ([Sheet and side panel](../../docs/design-standard/components/feedback.md#sheet-and-side-panel)), as for part 5. A result that takes the focus is not in a live region, and its heading has the text as its description ([Result bar](../../docs/design-standard/components/feedback.md#result-bar), rule 4). The standard does not give a page with 2 answers, or the form of its result | 3 options. The error summary is the same. The confirm sheet is the same in B and C |
| 4. A page that needs an account, and the text in place of "Report a problem" | Yes. The page is the template "State": a title, a text and one action, and the place navigation stays. The text is a quiet note: "a fact that needs no action" ([Note for a new feature](../../docs/design-standard/components/feedback.md#note-for-a-new-feature), rule 4). It is the last item of the page, where the button is | One answer |
| 5. "Delete my progress" | Yes. The row has the danger button and a line that says what it removes ([Settings group](../../docs/design-standard/components/content.md#settings-group), rule 3). The confirm step is a sheet: a short task that belongs to the page below ([Sheet and side panel](../../docs/design-standard/components/feedback.md#sheet-and-side-panel)). Only the group of the row follows the option | One answer |
| 6. The install text | Yes, with the install design of the app today (bead OtherTongue-6l7.36, option C): a card in Help, a row in Settings. The fact that comes before the steps is a tip box ([Card](../../docs/design-standard/components/content.md#card)). Only the words change | One answer |

## The options

### Option A, "Same places"

**Idea:** a guest finds each part where a person with an account finds it, and each answer is a part that the app has today.

Strengths:

1. One layout for a guest and for an account. The build uses the slots of the pages today.
2. The state is always in words: "This device" in the place "You". A person cannot mix up "guest" and "signed in".
3. The question costs nothing after a slip, for "Add" and for "Discard": select, then "Continue". It has no overlay. The result page is clear for a screen reader and with no network. The accessibility review ranks A first.

Weaknesses:

1. Each answer needs 2 presses, and the result is one more page.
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

1. The longest pages. The first page scrolls on a phone at 100% text, and it is 2641 px at 200% text (A: 1507 px). The review names the cost for a person who magnifies the page, and the fatigue.
2. The facts about an account show in 3 places: the first page, "You" and Settings. Of the 3 options, this is the nearest to pressing the guest.
3. One press on "Add to this account" is final. "Discard" has a confirm sheet now, so the 2 answers do not work in the same way. The notice needs exact rules for the focus and for its status region, or a screen reader does not say the result.

**It suits** a careful person who reads before a choice, and a device that more than one person uses.

### Option C, "Quiet line"

**Idea:** the smallest design: one main button, plain sentences and quiet links.

Strengths:

1. The least text and the shortest pages. A guest who does not want an account sees almost nothing about one.
2. The first page has one clear action.
3. The fastest way through the question for "Add": one press, and the app shows at once. The result is quiet in view, and a screen reader gets it with the title "Learn".

Weaknesses:

1. A person with an account must find a link on the first page. In Alpha 1, most people have an invite. The review says that "Sign in" and "Create an account" are easy to miss.
2. One sentence on "You" is easy to miss, and Learn shows no guest state. A guest can believe that the progress is in an account.
3. One press on "Add to this account" is final, and the 2 buttons are side by side. "Discard" has a confirm sheet now. The quiet note shows for one page view only: a person who looks away, or who magnifies another part of the page, does not see it again.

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
| 6b | The question: before "Discard" is final | 3 | 3 options. The sheet of B and C is the standard answer |
| 7 | The question, after a failed copy | 3 | 3 options. The error summary is the standard answer |
| 8 | After "Add" | 3 | 3 options |
| 9 | After "Discard" | 3 | 3 options |
| 10 | A page that needs an account | 4 | Standard answer |
| 11 | "Delete my progress": the confirm step | 5 | Standard answer |
| 12 | After the delete: the first page | 5 | The result line is the standard answer, on the first page of the option |
| 13 | Help: the install text on an iPhone or iPad | 6 | Standard answer |
| 14 | Help: the install text when the browser menu has the install item | 6 | Standard answer |

## Rules for each option

These rules apply to A, B and C. They come from the spec, from the standard and from the accessibility review. Rules 8, 9 and 12 changed after the review, and rules 15 to 18 are new.

1. **No pressure.** "Sign in" and "Create an account" are on the first page, on "You", in Settings and on a page that needs an account. No other page has them. The app shows no prompt, no badge, no count and no message about a loss. No text says what the guest did not do.
2. **Adults.** The first page says "Other Tongue is for adults (18 or older)." before the choices. The link to the privacy note is below the choices.
3. **Only a press makes a guest.** "Start without an account" is a `button`. "Sign in" and "Create an account" are links to the forms of the app today. Those forms get a way back ([Way back](../../docs/design-standard/components/navigation.md#way-back)): its label names the page that the guest came from. The forms are not drawn.
4. **The storage fails.** The error text is below the button, as an alert. The button is at rest again and keeps the focus. A second press tries again.
5. **The question takes the place of each page.** It has the top bar of the welcome page, and no place navigation. It has the button "Report a problem", because the person is signed in. The focus goes to its title.
6. **The question shows the username** in bold, 2 times: "You are signed in as …", and in the text of "Add".
7. **A failed copy.** The error summary is above the answers, and it takes the focus. Both answers work.
8. **While the app adds or discards,** the pressed button is busy: "Adding…" or "Discarding…" ([Busy](../../docs/design-standard/components/README.md#busy)). The button keeps the focus. It has `aria-disabled="true"` and not the `disabled` attribute, and a second press does nothing. Each other control of the question, or of the sheet, is off in the same way. A polite status line says the busy text one time. In A, the busy button is "Continue". In B and C, the busy button for "Discard" is the danger button of the sheet. Not drawn.
9. **In A, "Continue" with no selection** gives the text "Choose an answer." in view, between the answers and "Continue", with the alert icon and in `--c-color-wrong-text` ([Off](../../docs/design-standard/components/README.md#off), rule 1). The text is in a polite status region. The region is in the first render, and it is empty until the press. The focus stays on "Continue". The text goes away when the person selects an answer. Not drawn.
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
    - **If a test shows that a description stays unsaid** (NVDA or TalkBack, see [Tests for the build](#tests-for-the-build)), the app uses a status region as for the notice of B: empty in the first render, with the text put in after the focus moved. It does not use the 2 methods together, because the text is then said 2 times. If the note of C fails with both methods, C uses the result page of A.
17. **A text that explains a control is its description** (`aria-describedby`). The text stays in view.
    - The hint of a button or of a row: the first page of A and C, and each row of Settings.
    - The facts of a card of B: the list "Without an account" describes "Start without an account". In "With an account", the fact about the sync describes "Sign in", and the fact about the invite code describes "Create an account". Thus a screen reader does not say the same list 2 times. The row of C in Settings divides its hint in the same way.
    - The question of A: the short name of an answer is the name of its radio button (`aria-labelledby`), and the explanation is its description.
    - The question of B and C: the text of an answer describes its button.
18. **Structure of each new page.** The first page, the question, the result page of A and the page that needs an account each have one `main` landmark, one `h1` and a page title that no other page has. The first link of each is "Skip to main content" ([Structure for a screen reader](../../docs/design-standard/accessibility.md#structure-for-a-screen-reader), rules 1 and 2). The mockups do not draw the skip link or the page title. Bead OtherTongue-oacy.6 gives the page titles.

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
| Confirm sheet of "Discard" (B and C) | "Discard this progress?" · "The app deletes this progress from this device. Nothing goes to our server. You cannot undo this." · "The account **ravi** does not change." · "Cancel" · "Discard this progress" |
| No answer selected (A) | "Choose an answer." |
| Busy | "Adding…" · "Discarding…" |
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
| The question shows the username. It says that "add" sends the progress to the server and into this account, that the progress can be from another person, and that "discard" cannot be undone. 2 answers and no "not now" | Screens 6 and 6b. The "Cancel" of the confirm sheet in B and C goes back to the question, which stays until the person answers |
| The question shows also with the error of a failed copy, with both answers | Screen 7 |
| "Delete my progress" has a confirm step with a cancel | Screen 11 |
| The install text for an iPhone or iPad says before the steps that the app on the home screen starts empty and that guest progress does not go with it. No install text for a guest speaks of synced progress or "your account", or tells the guest to sign in first | Screens 13, 14 and 5, and [Install texts for a guest](#install-texts-for-a-guest) |
| The README says which of the 6 parts the standard answers | [Which parts the design standard answers](#which-parts-the-design-standard-answers) |
| The accessibility agent reviewed the options, and its notes are in the README | [Accessibility notes](#accessibility-notes). The agent reviewed commit 324db64a. It did not review the fixes yet |

## Doubts

1. **The report text on each page.** A guest sees it at the end of each lesson step. It is one quiet line, and the spec asks for it. If the human finds this too much, the spec must change. One other way: the button stays, and a press shows the text ([Off](../../docs/design-standard/components/README.md#off), rule 1).
2. **"Add" can change a setting of the account,** for example the daily goal, because the latest choice wins (privacy note). The question does not say it. Bead OtherTongue-oacy.6 decides if the text of "Add" gets one more sentence.
3. **A Mac and a second browser.** The designer wrote that an app in the Dock of a Mac starts empty, and that a second browser starts empty. Nobody tested this on a Mac. A builder must confirm it before the text ships.
4. **The shared device.** Only B says "Each person who opens the app on this device continues with it." If the human selects A or C, bead OtherTongue-oacy.6 decides if the hint of "Delete my progress" gets this fact.
5. **The title "Welcome"** is a proposal. The first page has no other title today.
6. **"This device" in A** is 11 characters. The standard gives a place label 10 characters, but it gives no budget for the second line. The line fits at 320 px with 100% text. With 200% text the bar has 2 rows, as today.
7. **"Add" is one press in B and C.** The app cannot take progress out of an account after "Add", and the progress can be from another person. The accessibility review reported only "Discard", so only "Discard" got a confirm step. If the human selects choice 4 of B or C, bead OtherTongue-oacy.6 decides if "Add" gets the same sheet. In A, the 2 answers work in the same way.
8. **A description on a title.** Rule 16 uses `aria-describedby` on a title that takes the focus. The result bar of the standard does the same. Nobody tested it with a screen reader for these pages. Rule 16 has the second method.
9. **The form of the fix for C.** The review asked for a status message for the quiet note of C. The designer used a description on the title "Learn", because the standard says that a note is not a live region and does not come in late. The `accessibility` agent did not check this form yet.

## What the selected option adds to the design standard

This bead adds nothing to the standard. After the choice, bead OtherTongue-oacy.6 writes the rules, in the way of [Change the standard](../../docs/design-standard/changing-the-standard.md). These parts are new in each option: the first page, the page "You" for a guest, the question page and its result. Option A also adds a value for the second line of "You" and a third look of the panel in the place of the sync panel. Option B adds the list of facts in a card, and a notice whose status region fills after the focus moved, with a focus rule for "Got it". Option C adds no component, but its quiet note becomes the description of a page title. Each option adds one rule: a result that shows when a page loads is the description of the title that takes the focus (rule 16).

## The generator

A script writes the 4 HTML files. Nobody edits them by hand.

- **Source:** [`generator/build.mjs`](generator/build.mjs) (the pages), [`generator/screens.mjs`](generator/screens.mjs) (the screens and the texts) and [`generator/mockup.css`](generator/mockup.css) (the styles).
- **Command,** from the root of the repository: `node design/OtherTongue-oacy.4/generator/build.mjs`. The script finds its own folder, so it also runs from another folder.
- **Tools:** Node.js only. The committed files were made with Node.js v24.18.1. The script uses no package, so no install step is necessary.
- **Output:** `index.html`, `option-a.html`, `option-b.html` and `option-c.html` in this folder. The script only writes these 4 files.
- **Check:** the designer ran the command in a clean copy of the generator. The output was the same as the committed files, byte for byte. The designer did this again after the fixes of the accessibility review.

## Checks by the designer

The designer rendered the files in Chromium (Playwright 1.66.1 of this repository, window of 1280 by 900 px). The designer did each check again after the fixes of the accessibility review, with the 15 screens.

- No frame scrolls sideways, and no part is outside its frame: at 360 px and 320 px with 100% and 200% text, at 1120 px with 100% text, and at 320 px with the text spacing of WCAG 1.4.12. The check covers each screen of the compare page, and each option file with 100% and 200% text.
- No link, button or choice in a frame is smaller than 44 by 44 px, at the same sizes.
- axe-core reports no violation in the 4 files. The run covered the compare page (light, dark, the desktop width, and 320 px with 200% text) and each option file with 100% and 200% text. This does not replace the review by the `accessibility` agent.
- Each id is unique in its file, and each `aria-describedby` and `aria-labelledby` has its target.
- The confirm sheet of screen 6b is in its frame at each size. With 200% text on a phone it scrolls inside, as the sheet of screen 11 does. The designer looked at screen 6b in the light theme, in the dark theme, at 320 px with 200% text, on desktop and with forced colors.
- Each color pair is a pair of the standard. No new color.

Not tested: Safari, Firefox, a real phone, a screen reader, the keyboard (the controls in the frames do nothing), reduced motion (the mockups have no motion), and the clip of Telugu text with the text spacing of WCAG 1.4.12.

## Accessibility notes

The `accessibility` agent reviewed the 3 options at commit 324db64a (2026-12-31). This part is a summary of its review, with the state of each point. The agent did not review the fixes yet.

**Result:** no blocker. 4 major points, and minor points. **Rank: A, then B, then C. A is the best.** The table below has each point that the designer got. Some rows divide one minor point of the review.

| Option | What the review says |
| --- | --- |
| A | The question is safe against a slip. The title of the result takes the focus. "This device" keeps the guest state in view. The first page is 1507 px high at 360 px with 200% text |
| B | The pages are long, and the facts about an account repeat. This costs a person who magnifies the page, and it causes fatigue. The first page is 2641 px high at 360 px with 200% text |
| C | "Sign in", "Create an account" and the device state are easy to miss, and Learn shows no guest state. The first page is 1436 px high at 360 px with 200% text |

### State of each point

"Fixed" means that the mockups show the fix and that a rule of [Rules for each option](#rules-for-each-option) has it. "Rule" means that the fix is a rule for bead OtherTongue-oacy.6 and is not drawn. "Open" means that the point is a property of the option. The human weighs it in the choice.

| No. | Level | Option, screen | Point of the review | State |
| --- | --- | --- | --- | --- |
| 1 | Major | A, B, C, screen 12 | "Your progress is deleted from this device." was a `role="status"` region with its text when the page loads, so it can stay unsaid (WCAG 4.1.3) | **Fixed.** The line is not a live region. The title takes the focus and has the line as its description. Rule 16 |
| 2 | Major | B, C, screen 6 | One press on "Discard" deleted data, with no undo and no confirm step (WCAG 3.3.4) | **Fixed.** Screen 6b: a confirm sheet with "Cancel". The question keeps 2 answers and no "not now". Rule 15. Open for the human: "Add" is still one press ([Doubts](#doubts), item 7) |
| 3 | Major | B, screens 8 and 9 | The notice was not said for sure. The focus had no rule, also after "Got it" | **Rule.** The focus goes to the title "Learn", then the app fills the status region. After "Got it", the focus goes to the title again. Rule 16, and the notes of screens 8 and 9. A static file cannot show an empty region that fills |
| 4 | Major | C, screens 8 and 9 | The quiet note was not a status message, so a screen reader user got no result | **Fixed, in another form.** The title "Learn" takes the focus and has the note as its description. The note stays quiet in view. Rule 16 has the second method (a status region) and the last one (the result page of A). The agent did not check this form yet ([Doubts](#doubts), item 9) |
| 5 | Minor | A, B, C, screen 11 | The delete sheet had no description | **Fixed.** `aria-describedby` names its first text. Rule 12 |
| 6 | Minor | B, screens 1, 4, 5 | The facts of a card were not joined to its buttons | **Fixed.** Rule 17. The row of C in Settings has the same fix |
| 7 | Minor | B, C, screen 6 | The text of an answer was not joined to its button | **Fixed.** Rule 17 |
| 8 | Minor | A, screen 6 | The name of a radio button was the full text of its box | **Fixed.** The short name is the name, and the explanation is the description. Rule 17 |
| 9 | Minor | A, screens 8 and 9 | The title of the result was not joined to the result text | **Fixed.** Rule 16 |
| 10 | Minor | A, screen 6 | "Choose an answer." must be in view, not only said | **Rule.** Rule 9. Not drawn |
| 11 | Minor | A, B, C, screen 6 | The busy state needs `aria-disabled`, and its text must be said one time | **Rule.** Rule 8. Not drawn |
| 12 | Minor | A, B, C, each new page | A page title that no other page has, one `main`, one `h1` and the skip link | **Rule.** Rule 18. Not drawn |
| 13 | Minor | B | Long pages with facts that repeat: a cost with magnification, and fatigue | **Open.** It is the idea of B. See the weaknesses of B |
| 14 | Minor | C | "Sign in", "Create an account" and the device state are easy to miss. Learn shows no guest state | **Open.** It is the idea of C. If the human selects choice 3 of C, keep choice 2 of A ("This device") |

### If the human mixes

- A is first on each of the 5 choices.
- Choices 4 and 5 (the answer and the result) are the most important.
- With choice 3 of C, keep choice 2 of A.

### Tests for the build

The review asks for these tests in beads OtherTongue-oacy.9 and OtherTongue-oacy.10:

1. **NVDA and TalkBack:** the screen reader says the result line after the delete. A person can answer the question. The screen reader says the result of the answer.
2. **Keyboard only, Playwright journeys in Chromium and in Firefox:** the question. The delete sheet: the focus goes in, the Escape key closes it, and the focus goes back to the button.

The designer adds for the selected option: the confirm sheet of "Discard" in B and C gets the same keyboard journey as the delete sheet.

### What the review checked

- axe-core in Chromium: no violation, in the light theme and in the dark theme.
- No sideways scroll at 360 px, at 320 px with 200% text, at 320 px with the text spacing of WCAG 1.4.12, and at 1120 px.
- Each target is 44 by 44 px or more.
- The contrast of an edge is 3.2:1 or more in the light theme, and 4.8:1 or more in the dark theme.
- Forced colors: the agent looked at screens 4, 6 and 7. The result was good.

### What the review did not test

A screen reader, a braille display, a real phone, Firefox, Safari, operation with the keyboard, the clip of Telugu text with text spacing, and the forms for sign-in and sign-up.
