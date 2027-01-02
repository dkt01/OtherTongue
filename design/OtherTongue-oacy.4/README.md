# Guest mode: start without an account, and the way from guest to account

- **Bead:** OtherTongue-oacy.4. **Date:** 2026-12-31. **State:** the human selected option A. Bead OtherTongue-oacy.6 put it into the design standard (version 23). See [The choice](#the-choice).
- **Inputs:** [the guest mode spec](../../docs/specs/guest-mode.md) and [the design standard](../../docs/design-standard/README.md) (version 13 at the time of the options).
- **Next:** the builds use the design standard. Bead OtherTongue-oacy.4 changed no file of the standard.
- **Details:** [details.md](details.md) has the list of the screens, the rules, each text, the checks and the full accessibility notes. It is for the builder. The human does not need it for the choice.
- **Telugu text:** each Telugu word is from `content/te/`. No native speaker has verified it.

## The choice

- **2026-12-31, bead OtherTongue-oacy.5.** The human selected option A, "Same places". Exact words: "I like option A".
- **2026-12-31, the same bead** ([Doubts](#doubts), item 9): "Yes, add a sign out option".
- **2026-12-31, bead OtherTongue-oacy.17** ([Doubts](#doubts), item 10): "Yes, make sure there's a link to the privacy note".
- **2027-01-02, bead OtherTongue-oacy.6, the change of the mockups.** In option A, screens 6, 6b and 7 show "Sign out" and the link "Your data in Alpha 1 (privacy note)". The explanation of "Add" has one more sentence about settings. The text of a failed copy no longer says that the account did not change. `generator/screens.mjs` makes the change, and the script wrote the files again. The screens of options B and C did not change. The caption of screen 7 changed for all 3 options. After the review of PR 712, screen 7 of option A also shows the "Discard" text for a failed copy.
- **The final rules and texts** are in the design standard: [Use without an account](../../docs/design-standard/patterns/guest-mode.md) and [Texts of guest mode](../../docs/design-standard/words.md#texts-of-guest-mode). Where they differ from this folder, the standard is correct. This folder records the choice.

The text below is from before the choice.

## How to open the mockups

Open [`index.html`](index.html) in a browser. It shows the 3 options side by side, screen by screen. Keep the folder `design/shared/` next to this folder, because it holds the Telugu font.

- [`option-a.html`](option-a.html), [`option-b.html`](option-b.html) and [`option-c.html`](option-c.html) each show one option. Each screen has 4 frames: phone and desktop, light and dark.
- The bar at the top changes each frame: the colors, the width (360 px, 320 px or 1120 px), the text size (100% or 200%) and the network (on or off). The controls in the frames do nothing.
- The 4 files have the same 16 screens, with the same numbers and the same sample data: screens 1 to 14, 6b and 13b. [The screens](details.md#the-screens) has the list.
- A script writes the 4 files. Nobody edits them by hand. From the root of the repository, run `node design/OtherTongue-oacy.4/generator/build.mjs`. It needs Node.js only (the committed files: Node.js v24.18.1), no package and no install step. [The generator](details.md#the-generator) has the source files and the check.

## Comparison

| Part | A, "Same places" | B, "Explain first" | C, "Quiet line" |
| --- | --- | --- | --- |
| **1. First page** (screens 1, 2) | 3 buttons of the full width, each with a hint. "Start without an account" is the main button | 2 cards, "Without an account" and "With an account". Each card has a list of facts and its buttons | One main button with a hint. "Sign in" and "Create an account" are links in 2 lines |
| Height of the first page on a phone of 360 by 740 px | 740 px: no scroll. 1507 px at 200% text | 875 px: it scrolls. 2641 px at 200% text | 740 px: no scroll. 1436 px at 200% text |
| **2. The place "You"** (screen 3) | A second line, "This device", where an account has "Synced" or "Offline" | No second line | No second line |
| **2. The page "You"** (screen 4) | A panel where the sync panel is. It holds the 2 buttons | One card with 3 facts about the device, 2 facts about an account, and the 2 buttons | One sentence where "Signed in as …" is. 2 links below "Settings" and "Help" |
| **2. Settings** (screen 5) | The panel as the first group. The group "Account" has 3 rows: "Sign in", "Create an account", "Delete my progress" | The group "Progress on this device" (facts, "Delete my progress"), and the group "Account" (facts, 2 buttons) | One group, "Account": one sentence and 2 rows |
| **3. The question** (screens 6, 7) | Select an answer, then press "Continue". Nothing is selected at the start | 2 cards. Each has its text and its own button | 2 short texts, then 2 buttons. On a phone, one button is below the other. On desktop, they are side by side |
| **3. Before "Discard" is final** (screen 6b) | "Discard it" is selected, and nothing changed. Only "Continue" discards. No overlay | A press on "Discard this progress" opens a confirm sheet with "Cancel" | The same sheet as in B |
| Presses for "Add" | 2 | 1 | 1 |
| Presses for "Discard" | 2 | 2 | 2 |
| **3. The result** (screens 8, 9) | A result page with one button, "Continue" | The app shows at once, with a notice and "Got it" | The app shows at once, with a quiet note for one page view |
| How a screen reader gets the result | The focus goes to the title of the result page. The text is the description of the title | The focus goes to the title "Learn". Then the notice says the result as a status message | The focus goes to the title "Learn". The note is the description of the title |
| **4, 5, 6.** The page that needs an account, "Delete my progress", the install text (screens 10 to 14) | Standard answer. "Delete my progress" is in the group "Account" | The same. "Delete my progress" is in the group "Progress on this device" | The same as A |
| Accessibility review: rank before the fixes | 1 | 2 | 3 |

## Recommendation

**Option A, "Same places", as a whole.**

1. **A person finds each part in one place, with or without an account.** The panel is where the sync panel is. "Delete my progress" is where "Sign out" is. A person who creates an account later does not learn a second layout.
2. **The first page serves the 2 groups of people in Alpha 1.** A person with an invite sees "Sign in" and "Create an account" as buttons. A person with no invite sees the main button, and its hint says that no invite code is necessary. The page needs no scroll on a phone at 100% text. In C, a person with an account must find a link. In B, the page scrolls.
3. **"This device" shows the state in words on each main page.** A person who believes that they are signed in sees at once that they are not. The label is a fact about the device. It is not a prompt, and it has no button.
4. **The question is safe against a slip, for both answers.** The 2 answers are permanent. In A, a selection changes nothing, and only "Continue" sends it. In B and C, "Discard" has a confirm sheet, but one press on "Add" is final ([Doubts](#doubts), item 7).
5. **The result page says the result to each person.** It stays until the person presses "Continue", and it has room for the text of "no network". B and C need more rules to get the result to a screen reader, and the note of C shows for one page view only.
6. **The accessibility review ranked A first.** The rank is from before the fixes. After the fixes, the review gave no new rank, and its verdict is PASS ([Accessibility notes](#accessibility-notes)).

The price of A is one more press for "Add", and one more page after the question. A person sees the question one time for each guest, so the price is small.

A second way is the mix **"A with quiet pages"**: choices 1, 2, 4 and 5 from A, and choice 3 from C. It has less text on "You" and in Settings. It keeps the first page, the label "This device", the question and the result of A.

## The choices for the human

The human can select one option, or mix. Each of the 5 choices can come from another option. There is one exception: with choice 3 of C, choice 2 must be from A. The sentence of C alone is easy to miss, and "This device" keeps the state in view.

| No. | Choice | A | B | C |
| --- | --- | --- | --- | --- |
| 1 | The form of the 3 choices on the first page | 3 buttons with hints | 2 cards with facts | 1 button and 2 links |
| 2 | A second line of the place "You" for a guest | "This device" | None | None |
| 3 | The form on "You" and in Settings | A panel, and rows | Cards with facts | One sentence, and links or one row |
| 4 | How the person answers the question | Select, then "Continue" | 2 cards. "Discard" has a confirm sheet | 2 buttons. "Discard" has a confirm sheet |
| 5 | How the app says the result of the answer | A result page | A notice with "Got it" | A quiet note |

For a mix, the accessibility review says that A is first on each of the 5 choices, and that choices 4 and 5 are the most important. This is from before the fixes.

The parts that the standard answers have 6 points. The human can confirm each point or change it:

1. **The report text is on each page.** The spec puts a text in place of "Report a problem", and that button is the last item of each page, also of each lesson step. Thus a guest sees "“Report a problem” needs an account." on each page. It has no link and no button.
2. **The question shows counts.** "3 lessons done", "14 items in review" and "Last practice: December 29" help the person to see if the progress is theirs. The spec does not ask for this.
3. **"Cancel" is the main button of each confirm step,** as in the sign-out question of the app today.
4. **The install text says more than the spec asks.** It also says that an app in the Dock of a Mac, and a second browser, start empty ([Doubts](#doubts), item 3).
5. **A result line after the delete.** The first page says "Your progress is deleted from this device." one time, below its title.
6. **The confirm step of "Discard" in B and C is the sheet of the standard.** It applies only if the human selects choice 4 of B or C.

## Which parts the design standard answers

| Part | Does the standard answer it? | Options |
| --- | --- | --- |
| 1. The first page | In part: the frame of the page (template "Form") and the error text of a storage failure. It does not give the form of the 3 choices | 3 options |
| 2. Progress on this device, and the ways to an account | No. The standard does not draw the page "You", and it has no state for a person with no account | 3 options |
| 3. The question | In part: the error summary, the confirm sheet and each control. It does not give a page with 2 answers, or the form of its result | 3 options |
| 4. A page that needs an account, and the text in place of "Report a problem" | Yes: the template "State" and the quiet note | One answer |
| 5. "Delete my progress" | Yes: a danger button with a line that says what it removes, and a sheet for the confirm step | One answer |
| 6. The install text | Yes, with the install design of the app today: a card in Help, a row in Settings and a tip box before the steps. Only the words and their order change | One answer |

[Which parts the design standard answers](details.md#which-parts-the-design-standard-answers) in the details has the link to each rule.

## The 3 options

| | A, "Same places" | B, "Explain first" | C, "Quiet line" |
| --- | --- | --- | --- |
| **Idea** | A guest finds each part where a person with an account finds it. Each answer is a part that the app has today | Cards with short lists of facts say what each choice does, before the person makes it | The smallest design: one main button, plain sentences and quiet links |
| **Strength 1** | One layout for a guest and for an account. The build uses the slots of the pages today | The most complete information before a choice: where the progress is, that no copy is on the server, and that an account needs an invite code | The least text and the shortest pages. A guest who does not want an account sees almost nothing about one |
| **Strength 2** | The state is always in words: "This device" in the place "You". A person cannot mix up "guest" and "signed in" | It says that each person who opens the app on this device continues with the progress. This fact is important on a shared device | The first page has one clear action |
| **Strength 3** | The question costs nothing after a slip, for "Add" and for "Discard". The result page is clear for a screen reader and with no network | In the question, each answer has its text and its button in one card. On desktop, the 2 cards are side by side | The fastest way through the question for "Add": one press, and the app shows at once |
| **Weakness 1** | Each answer needs 2 presses, and the result is one more page | The longest pages. The first page scrolls on a phone at 100% text, and it is 2641 px high at 200% text (A: 1507 px) | A person with an account must find a link on the first page. In Alpha 1, most people have an invite |
| **Weakness 2** | The label "This device" is permanent. It can look like a state that the person must repair | The facts about an account show in 3 places: the first page, "You" and Settings. Of the 3 options, this is the nearest to pressing the guest | One sentence on "You" is easy to miss, and Learn shows no guest state. A guest can believe that the progress is in an account |
| **Weakness 3** | The same panel is on "You" and in Settings. Settings is the longest of the 3 on a phone: 1748 px, against 1469 px in C | One press on "Add to this account" is final, and "Discard" has a confirm sheet, so the 2 answers do not work in the same way. The notice needs exact rules for the focus | One press on "Add to this account" is final, and "Discard this progress" is the next button. The quiet note shows for one page view only |
| **It suits** | A person who has an account on one device and none on another, and each person who wants to see with one look where the progress is | A careful person who reads before a choice, and a device that more than one person uses | A person who wants to try the app and who does not want an account |

## Doubts

1. **The report text on each page.** A guest sees it at the end of each lesson step. The spec asks for it. If the human finds this too much, the spec must change. One other way: the button stays, and a press shows the text.
2. **"Add" can change a setting of the account,** for example the daily goal, because the latest choice wins. The question does not say it. Bead OtherTongue-oacy.6 decides if the text of "Add" gets one more sentence.
3. **A Mac and a second browser.** The install text says that an app in the Dock of a Mac starts empty, and that a second browser starts empty. Nobody tested this. A builder must confirm it before the text ships.
4. **The shared device.** Only B says "Each person who opens the app on this device continues with it." If the human selects A or C, bead OtherTongue-oacy.6 decides if the hint of "Delete my progress" gets this fact.
5. **The title "Welcome"** is a proposal. The first page has no other title today.
6. **"This device" in A** has 11 characters. The standard gives a place label 10 characters, but it gives no limit for the second line. The line fits at 320 px with 100% text.
7. **"Add" is one press in B and C.** The app cannot take progress out of an account after "Add", and the progress can be from another person. If the human selects choice 4 of B or C, bead OtherTongue-oacy.6 decides if "Add" gets the same sheet as "Discard".
8. **A description on a title.** A result is the description (`aria-describedby`) of the title that takes the focus. The accessibility review accepts this, also for the quiet note of C. Nobody tested it with a screen reader. Tests of the build with NVDA and TalkBack must confirm it. [Rule 16](details.md#rules-for-each-option) has the second method.
9. **A sign-in to the wrong account has no way out of the question.** The question has 2 answers, and the 2 are permanent. It has no "Sign out", and the spec gives none. The person can only close the app, and the question shows again at the next start. The human decides if the spec gets a way out. The design did not change.
10. **The question has no link to the privacy note.** "Add" sends the progress to our server. The privacy note stays open at its address while the question shows, but the question does not link it. The human decides if the question gets the link of the first page. The design did not change.

## Accessibility notes

The `accessibility` agent reviewed the options 2 times on 2026-12-31. [Accessibility notes](details.md#accessibility-notes) in the details has each point and its state.

1. **First review (commit 324db64a):** no blocker, 5 major findings in 4 points, and minor points. **Rank: A, then B, then C.**
2. **Second review (commit d95f679d, after the fixes): PASS.** Each major finding is fixed in the mockups or is answered by a stated rule. The agent accepts the form of the fix for C, if the tests of the build with NVDA and TalkBack confirm it. The agent gave no new rank, so the rank is from before the fixes.

- **The 4 major points:** the result line after the delete could stay unsaid (fixed). One press on "Discard" deleted data in B and C (fixed: screen 6b). The notice of B was not said for sure (a rule, not drawn). The quiet note of C was not a status message (fixed in another form, which the agent accepts).
- **Open for the choice:** the long pages of B, and the parts of C that are easy to miss. These are properties of the options.
- **One minor finding of the second review:** with forced colors, the label "Cancel" of the confirm sheet was not in view. The mockups now draw the main button as a system button. Bead OtherTongue-oacy.6 must check the built button ([rule 19](details.md#rules-for-each-option)).
- **Not tested by the agent or by the designer:** a screen reader, a braille display, a real phone, Firefox, Safari and operation with the keyboard. Beads OtherTongue-oacy.9 and OtherTongue-oacy.10 have [the tests for the build](details.md#tests-for-the-build).
- **Changes after the second review** (the install texts, screen 13b and the texts of "Delete my progress") are in [their list](details.md#changes-after-the-second-review).
