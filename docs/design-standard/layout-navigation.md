# 6. Layout and navigation

## Places

The app has 4 places. This is the navigation of option B, and the human decided it.

| Place | Content | Icon |
| --- | --- | --- |
| **Learn** | The home page: the next-lesson card, the due card and the path of word tiles. A done lesson with redo | The path icon |
| **Script** | The path of the script lessons, and the letters ([Telugu skin](skins/telugu.md#script-page)) | A letter of the script, not a drawing |
| **Dictionary** | 2 views: "Words" (the word list, search and entries) and "Culture notes" | The search icon |
| **You** | Settings, the account and the sync state. The page "You" is not drawn: see [Not in this version](#not-in-this-version) | The person icon |

Rules:

1. **A language has 3 or 4 places.** Learn, Dictionary and You are in each language. The language skin says if the Script place is there, and gives its name ("Script", "Writing"). A language with no new script has 3 places.
2. A place label is 1 word. The bar passes the check at 320 px with a label that is 40% longer ([Words](words.md#text-budgets)).
3. The current place has `aria-current="page"`. Its look is a fill of `--s-color-accent` with text of `--s-color-on-accent`.
4. The sync state is the second line of the label "You", for example "Synced" or "Offline". It is the same words as in Settings. [Place bar and rail](components/navigation.md#place-bar-and-rail), rule 2, gives the 2 states that have an icon. For a person with no account, the line is "This device".
5. "Help" is a button at the top of each main page. "Settings" is in the place "You".
6. The review portal is not a place. The way in is "You", then Settings, then "Review queue". It shows only for a reviewer.
7. A lesson, a review, a sign-in page and the review portal have no place navigation. The first page, the question about guest progress and its result page have none also ([Use without an account](patterns/guest-mode.md)).
8. A new part of the app does not add a fifth place. It is a view in a place (a segmented control), a card on a page, or a page below "You". A fifth place is a change of the standard.

## Navigation on a phone and on desktop

| Part | Phone (below 48 rem) | Desktop (48 rem and more) |
| --- | --- | --- |
| Places | A bar at the bottom edge. 4 buttons of equal width, each with an icon above its label | A rail at the left edge, `--c-layout-width-rail` wide. Each button has its icon beside its label |
| Top bar | The logo tile, the chips of stage 2 if they are on, and "Help". The chips are text, not controls ([The chips in the top bar](components/learning.md#the-chips-in-the-top-bar)) | The chips and "Help", at the right. The logo tile and the app name are at the top of the rail |
| App name | Not in view. A screen reader reads it | In view, beside the logo tile |
| DOM order | Top bar, `main`, place bar | Rail, top bar, `main` |
| Skip links | "Skip to main content". "Skip to places", if the place bar is not pinned | "Skip to main content" |

The build renders the navigation one time, in the DOM order of the layout that is in use. It does not put the navigation in the markup 2 times.

### The active language

1. With 1 language, the logo tile is not a button, and the app draws no language control.
2. With 2 languages or more, the logo tile is the button that opens the sheet "Your languages". The name of the active language is in view below the tile, with a small arrow mark. The name of the button for a screen reader starts with the name in view: "Telugu. Change language".
3. The kicker of the next-lesson card also names the language ("Telugu · Next lesson · Unit 3 · Lesson 8").
4. **The active language is always named in words.** The skin is never the one sign.

The sheet is in [Components](components/navigation.md#sheet-your-languages). A test with users of the logo tile as a button is necessary before a second language ships.

## Page templates

| Template | Pages | Parts, in DOM order | Rules |
| --- | --- | --- | --- |
| Home | Learn, Script | Top bar. Title (`h1`). Helper switches. Notice slot. Next-lesson card. Due card. Path. "Report a problem" | Place navigation. Decoration slots. The language control |
| List | Dictionary (the 2 views) | Top bar. Title. View control. Search or list. In the view "Words", that part is the search field, the check box, the status line, and then the [dictionary word list](components/content.md#dictionary-word-list) or the results. "Report a problem" | Place navigation |
| Detail | Dictionary entry, culture note, a done lesson, Settings | Top bar on a dictionary entry, a culture note and Settings. The top bar of a done lesson is an open decision (rule 5). A way back as the first item of `main`. Title. Helper switches. Sections. "Report a problem" | Place navigation |
| Task | Lesson start, lesson step, letter names notice, quiz, review item | Header: close button, progress, step count. Draft banner. Task. Content. Helper switches. "Report a problem". Action bar | No place navigation. No decoration. One task |
| End | Lesson end, review end | Draft banner. The lesson-end drawing. Title. Gains. Table of words. "Report a problem". Actions | The drawing of the skin. The buttons are there from the start |
| Form | Sign in, create account, [the first page](patterns/guest-mode.md#the-first-page) | A panel in the main color with the greeting. The form | No decoration. Each error has text. The fields obey [Sign-in fields](components/input.md#sign-in-fields) |
| Overlay | "Report a problem", "Your languages", ["What's new"](components/feedback.md#whats-new), ["Go to a letter"](components/content.md#sheet-go-to-a-letter) | Bar with title and close button. Body. Actions | A sheet at the bottom on a phone. A side panel of `--c-layout-width-sheet` on desktop |
| State | Loading, load error, [a page that needs an account](patterns/guest-mode.md#a-page-that-needs-an-account) | Title. A text. One action | Place navigation stays |
| Question | [The question about guest progress](patterns/guest-mode.md#the-question-about-the-progress), [its result page](patterns/guest-mode.md#the-result-page) | A row with the logo tile and the app name. Title. Content. Actions. "Report a problem" | No place navigation. No decoration |
| Portal | Review portal of the native speaker | Top bar with the logo tile, "Review" and "Back to lessons". The page | No place navigation. No decoration. Targets of `--c-size-target-portal` |

Rules for each template:

1. Each page has one `main` landmark, one `h1` and a unique page title.
2. The helper switches are on the pages where the learner studies or answers: Learn, Script, the lesson start, a done lesson, each lesson step with its result, the review item, the dictionary entry and a culture note. One question about the dictionary entry is open: [D26](changing-the-standard.md#open-decisions).
3. "Report a problem" is the last item of each signed-in page. For a person with no account, [a quiet note](patterns/guest-mode.md#the-text-in-place-of-report-a-problem) is in its place. On a lesson step, on the letter names notice and on the lesson end, it is the last item of the part that scrolls, above the action bar. No pinned bar covers it. The letter names notice is the page that the lesson player shows one time, before the first step that shows Telugu letters. It offers the setting "Quiz letters as names" ([ADR-0010](../adr/0010-lesson-and-quiz-format.md#5-quiz-types), section 5, rule 13).
4. The DOM order is the visual order. There are 3 exceptions. The first 2 are text that takes no focus, so they do not change the focus order. The third is a control. The first is the tags of a [dictionary result](components/content.md#dictionary-result): they show in line 1, and they are after the meaning in the markup (its rule 4). The second is the message after the field of a [typed answer](components/input.md#typed-answer) on a step with the on-screen keys. In a narrow form, the message shows above the hint of the switch of the on-screen keys. In the markup, it is after that hint (its rule 5). The third is the button "Done" of a tracing step. In the markup, "Done" is before "Back", and "Back" shows to the left of "Done". Thus the keyboard reaches "Done" first ([lessons spec](../specs/lessons.md), section 11, rule 4).
5. On a phone also, Settings, a dictionary entry and a culture note have the top bar with the logo tile. The human decided this on 2026-12-28 (bead OtherTongue-cdta.105: "Tile with badge"). The question to the human did not name a done lesson, and this rule does not decide the top bar of that page. The top bar of a done lesson is an open decision: [D27](changing-the-standard.md#open-decisions).

### Home on a phone

1. One column. The page has a padding of `--c-space-4`, and its parts have a gap of `--c-space-4`. The side padding does not grow with the text ([Type](type.md#large-text-and-200)).
2. Order: title, helper switches, notice (if there is one), next-lesson card, due card, path.
3. The path has `--s-layout-path-columns` columns. With 2 columns, the tiles go left, right, left, and a line joins each tile to the next. With 1 column, the line is a straight line at the left.
4. The path has 2 columns only if its box is `--c-layout-width-columns` wide or more. Below that width it has 1 column in each language.
5. The winding path is not a promise for each language. Tamil and Japanese have 1 column on a phone.
6. The next-lesson card and its button are in the first screen at 100% text: the button ends above the place bar. The one exception is the page view that shows a [note for a new feature](components/feedback.md#note-for-a-new-feature). The one such note of this version is "New: days practiced". The note is above the card, and it shows one time ([R17](changing-the-standard.md#open-decisions)). The measured places of the button are in [The chips in the top bar](components/learning.md#the-chips-in-the-top-bar), rule 8.

### Home on desktop

1. The rail is at the left. The page has a padding of `--c-space-8`.
2. 2 columns with a gap of `--c-space-8`: the main column, and a side column of `--c-layout-width-side`.
3. Main column: the next-lesson card, then the path. Side column: the due card, then the ["Today" card](components/learning.md#today-card) (stage 2, on Learn only) or the card "Good to know" (a new learner).
4. The path has 2 columns on desktop in each language.
5. A page with one column (Dictionary, Settings, a culture note) has a largest width of `--c-layout-width-page` and is in the middle. This rule does not apply to the view "Words" of the Dictionary, which has 2 columns ([The Dictionary on desktop](#the-dictionary-on-desktop)).
6. Rules 2 and 3 apply in a window of 60 rem or more (the breakpoint `wide`). From 48 rem to below 60 rem, the home page has the rail and one column, and it has no side card ([Widths between a phone and a desktop](#widths-between-a-phone-and-a-desktop)).

### The Dictionary on desktop

1. In a window of 60 rem or more (the breakpoint `wide`), the view "Words" has 2 columns with a gap of `--c-space-8`: the list column and the entry column. The list column is 24 rem wide or less. The entry column takes the other space ([Dictionary result](components/content.md#dictionary-result), rule 2). Reason for 60 rem: a window of 48 rem leaves only 4 rem for the entry. The rail takes 14 rem, the page padding 2 rem on each side, the list column 24 rem and the gap 2 rem.
2. The list column holds the search field, the check box, the status line, and then the [dictionary word list](components/content.md#dictionary-word-list) or the results.
3. **The entry column stays in view while the list scrolls.** Before this rule, the 2 columns scrolled together, and the entry went out of view in a long list. The human selected the design that draws this rule (option A of bead OtherTongue-cdta.73.1, 2026-12-25).
4. Rule 3 applies only while the window is high enough for the entry. If the entry is higher than the visible part of the page, the entry scrolls with the page. Thus a learner can get to each part of the entry with the scroll of the page, also with the keyboard. The entry column is not a second box that scrolls. The mockups draw such a box, and the build does not copy it ([dictionary spec](../specs/dictionary.md), section 16.5, rule 7).
5. The entry column is beside the list, and it is not on top of a part that scrolls. Thus it does not cover the control that has the focus. It is content and not a bar, so it does not count for the 50% of rule 1 of [Pinned parts](#pinned-parts).
6. When a word opens, the list does not move. The row of the word gets the current look.
7. Below 60 rem the page has one column, and the entry is a page of its own. This applies to a phone, and to a window from 48 rem to below 60 rem, which has the rail and one page column ([Widths between a phone and a desktop](#widths-between-a-phone-and-a-desktop)).

### Task pages

1. One column with a largest width of `--c-layout-width-task`, in the middle. On desktop, the header has a largest width of `--c-layout-width-head`.
2. The action bar is at the bottom edge. "Back" is left of the main button. The main button is in the same place on each step.
3. The result shows in the action bar: see [Result bar](components/feedback.md#result-bar).
4. The lesson engine does not change. The words of a "new words" step are one step, and the player shows one word on each screen.

## Pinned parts

A pinned part stays in view while the page scrolls. Option B has 4: the top bar or step header, the place bar, the action bar, and the result in the action bar. The [dictionary word list](components/content.md#dictionary-word-list) adds a fifth: its letter heading (rule 9).

1. **The pinned parts stay pinned only while they take 50% or less of the visible viewport height, at the current text size.**
2. When they take more, nothing is pinned. Each part scrolls with the page, in the DOM order. The place bar is then the last part of the page. Rule 9 has one case in which only one part stops: the letter heading of the dictionary word list.
3. The build measures the heights. An `em` media query is not sufficient, because it does not follow the text size setting of each phone.
4. A short phone at 100% text (a visible viewport about 553 px high) keeps its place bar.
5. A pinned bar is never on top of the part that scrolls. The page scrolls in the space between the bars. Thus a bar does not cover the control that has the focus. One pinned part is not a bar, and it is in the part that scrolls: the letter heading of the dictionary word list (rule 9).
6. When the place bar is not pinned, the first link of each main page is "Skip to places". It shows when it has the focus. It moves the focus to the first place.
7. **The on-screen keyboard is the one exception.** It stays at the bottom edge, with 56% of the viewport height or less. On a step with the keyboard, the other parts stay pinned only while the content keeps 30% of the viewport height or more.
8. A pinned keyboard is on top of the page. The page then has a `scroll-padding-bottom` of the keyboard height or more. A control that gets the focus stops above the keyboard.
9. **The letter heading of the dictionary word list stays at the top of the part that scrolls while the words of its letter are in view.** It is the one pinned part that is on top of content. The human selected the design that draws it (option A, "Sticky letters", of bead OtherTongue-cdta.73.1, 2026-12-25).
   - The heading has the fill of the page, `--s-color-bg`. Thus no row shows through it.
   - **The pinned heading does not cover the control that has the focus** (WCAG 2.4.11). This bullet gives the result, and the build selects the method. A row that gets the focus stops below the pinned heading, and its focus ring is fully in view. A pinned heading button that gets the focus does not move the list. The 2 results apply with Tab, with Shift+Tab, after "Back" from a word, when the sheet "Go to a letter" closes, and after a jump to a letter.
   - One method gives these results. It has 6 parts, and the build uses them together:
     1. While the heading is pinned, each row has a `scroll-margin-top`. Its value is the height of the heading plus the width and the gap of the focus ring, or more.
     2. Each row has a `scroll-margin-bottom`. Its value is the width plus the gap of the focus ring, or more. A row has this margin also when no heading is pinned. Thus the focus ring of a row at the bottom edge of the part that scrolls is fully in view.
     3. When a row or a heading button gets the focus from the keyboard, the build calls `scrollIntoView({ block: 'nearest' })` on that control. There are 2 reasons. In Firefox, part 1 alone does not make the row stop below the pinned heading: Firefox does not use a scroll margin when the focus moves. Firefox also does not show a control that gets the focus in a letter part that the browser did not draw yet. The `accessibility` agent tested parts 1 and 3 together for a row in panel run 2 of PR 579, with 0 failures. The build does not call it after a press of a pointer, so the list does not move below the pointer. The build calls it also for a button of the sheet "Go to a letter", for the first reason: the focus ring of a letter button is then fully in view. The build does not call it when the sheet closes (part 6).
     4. While the bars are pinned, the heading button has a negative `scroll-margin-top`. Its size is the `scroll-padding-top` of the part that scrolls. Reason: a pinned heading is in that padding. Without the margin, Chromium moves the list by the padding when a pinned heading button gets the focus. The focus ring of the heading button is inside the button, so the button needs no room for the ring.
     5. A jump moves the letter part, not its heading, because a pinned heading is not at its place in the list. The letter part has the negative `scroll-margin-top` of part 4. Thus its start is at the top of the part that scrolls, and not below the padding. Then the build gives the focus to the heading button with `preventScroll`, because the jump put that heading in view.
     6. When the sheet "Go to a letter" closes, the build gives the focus back to the heading button with `preventScroll`. It does not make the call of part 3 for this focus, also after the Escape key. Thus a close does not move the list.
   - A `scroll-padding-top` on the part that scrolls is not sufficient alone. Reason: the pinned heading is in that padding, and a browser can then move the list when the heading button gets the focus. The [dictionary spec](../specs/dictionary.md) gives the same 2 results (its section 16.6, rule 3).
   - **The heading counts for the 50% of rule 1.** The build measures the height of one pinned heading at the current text size, and adds it to the heights of the bars.
   - **The heading stops first.** If the bars and the heading together take more than 50% of the visible viewport height, the heading is not pinned, and it scrolls with the list. Then rule 1 applies to the bars alone. Thus the heading never makes a bar go away ([R22](changing-the-standard.md#open-decisions)).
   - A heading that is not pinned is at its place in the list. Each letter heading of a list of 20 words or more is the button "Go to a letter", so the way to a far letter is in each letter part also then ([Letter heading](components/content.md#letter-heading), rule 2).
   - Example: at 360 by 740 px with 100% text, the heading is 48 px high, and it is pinned. With 200% text, the top bar and the place bar take more than 50% of the height, so nothing is pinned. The heading then has 2 lines, with a gap of `--c-space-2` between them, and is 123 px high.

The tests for these rules are in [Accessibility](accessibility.md#tests-for-pinned-parts).

A phone on its side has a short viewport. Rule 1 applies: no bar is pinned if the bars take more than 50% of the height. Rule 9 applies to the letter heading in the same way. No mockup shows a phone on its side.

## Widths between a phone and a desktop

No mockup shows a width from 600 px to 1000 px. The mockups have one breakpoint, 48 rem, and they draw a phone of 360 px and a desktop of 1120 px. These interim rules come from the widths of the mockups. They are not drawn.

| Window width | Layout |
| --- | --- |
| Below 48 rem | The phone layout. The page column has a largest width of `--c-layout-width-page` and is in the middle. A task page keeps `--c-layout-width-task` |
| 48 rem to below 60 rem | The desktop layout with the rail, and one page column. The home page has the parts of the phone layout, in the phone order: the due card is above the path. It has no side card (rule 1). A lesson that a tile opens is a page of its own, as on a phone |
| 60 rem and more | The desktop layout of the mockups, with the side column |

Reason for 60 rem: the rail (14 rem), the page padding (2 rem on each side), the side column (19 rem), the gap (2 rem) and a path of 2 columns (20 rem) need 59 rem.

1. **On the home page, a side card shows only in the side column.** The side cards are the ["Today" card](components/learning.md#today-card) and the card "Good to know" ([The first run](patterns/README.md#the-first-run), rule 7). A home page of one column does not have them: not on a phone, and not from 48 rem to below 60 rem. The mockups draw the 2 cards only in the side column. Most facts of the 2 cards are also in other places of the app, at each width. Those places are the [chips of the top bar](components/learning.md#the-chips-in-the-top-bar), the page "You" and the welcome page. The human has not approved this rule ([R31](changing-the-standard.md#open-decisions)).
2. The due card is not a side card. It has a place at each width: in the side column at 60 rem or more, and above the path below 60 rem.

**Not in this version.** A later design bead must draw Learn, a lesson step and the typed answer at 600 px, 768 px and 1000 px, and on a phone on its side (740 by 360 px). That bead confirms or changes the 3 rows and the 2 rules above, and the breakpoint `wide`.

## Small windows and large text

Required checks: no sideways scroll at 320 px and at 360 px with 100% text, at 360 px with 200% text, and at 320 px with the text spacing of WCAG 1.4.12.

Rules:

1. No button, chip or label has a fixed width.
2. The label of a button or a chip can use 2 lines. 2 labels can use more than 2 lines. Each of the 2 buttons then has `--c-shape-radius-card` ([Button](components/actions.md#button), rule 3).
   - The button "Read about …" of the festival notice, at 200% text ([The notice](festivals.md#the-notice), rule 8).
   - The audio button of a greeting in a culture note, in a narrow box or with large text. Its label has the whole greeting and its romanization ([Audio button](components/actions.md#audio-button), rule 3).
3. A row of controls wraps (`flex-wrap`). It does not scroll sideways.
4. A table of words becomes a list of blocks in a narrow box. It keeps its table roles.
5. With large text in a narrow box, the draft banner has less side padding, and its icon is in the first line of the text.
6. Script text obeys [the wrap rule](type.md#the-wrap-rule).
7. A script word at 200% text is never smaller than at 100% text. The side paddings around it do not grow with the text ([Type](type.md#large-text-and-200)).

**Not in this version: 320 px with 200% text.** The mockups have overflow there: a helper switch with a long word is wider than the screen, and the key area of the keyboard scrolls sideways. The README of the mockups proposes one button "Helpers" that holds the switches at large text. No mockup draws it. A later design bead must draw it: [L4](changing-the-standard.md#open-decisions). One part has its rule for this size: the festival notice ([The notice](festivals.md#the-notice), rules 7 to 9).

## Not in this version

| Part | What a later design bead must add |
| --- | --- |
| The page "You" | The page itself. What is known: it holds the way to Settings ("Back to You" returns), and the sync state is in the label of the place. [Use without an account](patterns/guest-mode.md#the-sign-that-the-progress-is-on-this-device-only) gives the parts for a person with no account |
| The leave dialog of a lesson | The dialog and its texts. It takes [the Overlay template](#page-templates) |
| The sound check, the install prompt, account recovery | The pages. They take the Form template or the State template |
| Step types: listening, matching, tracing | The task area of each type. The header and the action bar do not change |
| Right to left | Logical properties in each style file. A mirrored path, arrows and progress bars. Script tokens for a script whose baseline slopes (Nastaliq) |
| A second level in the Script place | Japanese needs it: 3 scripts in "Writing" ([outlines](skins/outlines.md#japanese)) |
| The public site and e-mail | [D21](changing-the-standard.md#open-decisions) says if they follow this standard. They have no festival part ([Festivals](festivals.md#rules), rule 13) |
