# 7. Components: feedback

These components tell the learner what occurred. Each one has words. The words are in [Words](../words.md).

## Result bar

After "Check", the action bar of the step shows the result.

| Part | Right | Not quite |
| --- | --- | --- |
| Bar | Fill `--c-color-ok-fill`. Text `--c-color-ok`. A solid top edge of `--c-shape-line-strong` in `--c-color-ok` | Fill `--c-color-wrong-fill`. Text `--c-color-wrong`. A dashed top edge of `--c-shape-line-strong` in `--c-color-wrong` |
| Heading | An `h2` with `tabindex="-1"`: a round mark of 2 rem with the check icon, then "Right", then the small flower of the skin | The round mark with the cross icon, then "Not quite". No flower |
| Text | "You chose the right answer:" | "You chose “mother”. The answer is:" |
| Answer | The word (`--c-script-size-list`), then its romanization and its meaning | The same |
| Actions | "Back" (second, large), then "Continue" (main, large) | The same, except for the [retype exception](#retype-after-a-miss) |

The heading is `--c-type-size-strong`, `--c-type-weight-control`. The content of the bar has a largest width of `--c-layout-width-task`.

Rules:

1. **A right answer and a wrong answer get the same respect.** The 2 bars have the same size, the same place and the same actions. Nothing shakes, and the learner loses nothing. The one exception to the same size and actions is the [retype exception](#retype-after-a-miss).
2. The title for a wrong answer is "Not quite". It is never "Wrong", "Incorrect" or "Oops".
3. The wrong result always shows the right answer.
4. When the result shows, the focus moves to the heading. The result is not in a live region, so a screen reader says it one time. The heading has `aria-describedby` with the ids of the text and of the answer. Thus a screen reader says "Right" or "Not quite", and then the answer.
5. The solid edge and the dashed edge, the 2 icons and the 2 titles make the states different with no color.
6. The bar must not cover the control that has the focus ([Pinned parts](../layout-navigation.md#pinned-parts)).
7. The flower is a decoration of the skin (`aria-hidden`). A skin with no flower has none.
8. The romanization and the meaning stay in the result when their helpers are off. The result is the place where the learner checks the answer.
9. Motion: the bar comes up from the bottom edge. For "Right", the check mark grows with a spring. For "Not quite", the cross fades in ([Motion](../motion.md#named-motions)).
10. With forced colors the bar has `Canvas`, `CanvasText` and its edge. The words and the icon carry the state.

### Retype after a miss

On a typed step, a result with no right answer asks the learner to type the right answer. [Lessons spec, section 9](../../specs/lessons.md#retype-after-a-miss) says when, what counts as right, and which buttons show in each state. This part gives the design. The field is in [Input](input.md#retype-field). The texts are in [Words](../words.md#retype-texts).

**The retype exception** to the "same actions" rule (rule 1): while a retype is open, the bar has the field, and its main button is "Check" and not "Continue". This applies only to the typed steps (`recall` and `typing`). It is one more step after a miss, and it is not a penalty:

- How the step ended (the first answer, or "Show answer") alone sets the result, the score and the review schedule. The retype changes none of them.
- The learner can always go on: "Continue without typing" shows after one "Check" that does not match. After 3 such checks, the field closes and "Continue" shows.
- The screen shows no count of tries. Nothing shakes, and the learner loses nothing.
- The bar keeps its place, its look, its heading and its "Back" button.

The bar has these parts in this order. The DOM order is the same.

| Order | Part | Shows |
| --- | --- | --- |
| 1 | Heading: "Not quite", or "Counted as a hint" | Always |
| 2 | The first typed answer, its differences and the right answer | Always |
| 3 | The [field](input.md#retype-field), with its label | Always |
| 4 | The status region: the text after a check | After a check |
| 5 | The hint of the field | Always |
| 6 | The line "Also accepted: ..." with the other spellings | If the result has it |
| 7 | "Continue without typing", a quiet button on its own row | While the retype is open, after one "Check" with no match |
| 8 | "Back" (second), then the main button: "Check" or "Continue" | Always |

Rules:

1. **The field is directly below the right answer**, because the learner copies from it. Only the label is between them.
2. The field of the first answer leaves the step when the retype starts. The step never shows 2 answer fields. The result quotes the first answer.
3. The heading, its `aria-describedby` and the right answer do not change during the retype. The `aria-describedby` also names the "Also accepted" line. It does not include the parts 3 to 5, 7 and 8.
4. The label of the field, the status text with its icon, the hint, the "Also accepted" line and the quiet button have the text color of the bar, not the muted color. The quiet button keeps its underline. On "Not quite" the color is `--c-color-wrong` (pair 22).
5. "Continue without typing" shares one guard against a double press with the main button ("Check" or "Continue"). A press on "Check" can show the quiet button or change the main button to "Continue". The second press of a double press does nothing, on each of these buttons.
6. The retype adds no motion.
7. The bar of "Counted as a hint" is not a "Right" or a "Not quite" bar. It has the fill `--s-color-card`, a solid top edge of `--c-shape-line` in `--s-color-line-soft` and text in `--s-color-text`, with the info icon in the heading.

Focus and tab order:

| Event | The focus goes to |
| --- | --- |
| The result shows | The heading (rule 4 of the result bar) |
| Tab from the heading | A play button of the answer if there is one, then the field, the switch of the on-screen keys if the step has it, "Continue without typing" if it shows, "Back", the main button. No positive `tabindex` |
| A check with no match, the first and the second | The field. It stays there after Enter. It moves there after a press on "Check" |
| A right retype | The main button, "Continue" |
| The third check with no match | The main button, "Continue" |
| "Continue" or "Continue without typing" | The title of the next step ([Patterns](../patterns/README.md#a-lesson)) |

1. The focus does not go to the field when the result shows. Thus a screen reader says the result first, and the keyboard of a phone does not open over the answer.
2. The focus moves before the control that has it goes away or becomes read-only. The focus is never lost.

Screen reader:

1. The status region is a polite [status line](#status-line). It is in the bar from the start of the retype, and it is empty until the first check.
2. After each check, move the focus first, if the table says so. Then write the text into the region. Thus a screen reader says the field or the button, and then the text, one time. Each check writes the text again, also if it is the same text.
3. The `aria-describedby` of the field names its hint only. It does not name the status region or the answer. Thus no text is said twice.
4. No part of the result bar is a live region, except the status region.

Pinned parts and small screens:

1. With a retype, the bar is often taller than the limit of [rule 1 of Pinned parts](../layout-navigation.md#pinned-parts). Then nothing is pinned. Do not make the bar scroll inside itself, and do not cut or hide a part of the answer to keep it pinned.
2. When the bars change between pinned and not pinned, for example when the keyboard of the device opens, the field with the focus stays in view.
3. After each check, the control that has the focus is fully in view. This includes the button "Continue". This is also true after the status text shows and moves the parts below it.
4. After a check with no match, the field and the text are in view above each keyboard. The right answer is in view with them where the window has room. At 100% and 130% text on a phone of 360 px width, the answer word and the field are in view together. At 200% text, the learner can scroll to the answer while the focus stays in the field.

## Draft banner

The banner marks a lesson that a native speaker did not check ([ADR-0012](../../adr/0012-alpha-mode-draft-lessons-and-draft-audio.md)).

| Part | Value |
| --- | --- |
| Text | "Draft lesson, not yet checked by a native speaker". The ADR owns this text |
| Box | Fill `--c-color-draft-fill`. Text `--c-color-draft`. A dashed edge of `--c-shape-line` in `--c-color-draft`. `--c-shape-radius-small`. Padding `--c-space-2` and `--c-space-3` |
| Content | The alert icon, then the text in `--c-type-weight-emphasis`, `--c-type-leading-dense` |

1. The banner is on the lesson start, on each step and on the lesson end of a draft lesson. It is also on the next-lesson card of the home page. The end of a short review shows it if any step of the review is from a draft lesson ([ADR-0011](../../adr/0011-spaced-repetition-scheduler.md#5-due-reviews-in-a-lesson), "Review session", item 10).
2. The banner is in the part that scrolls. It is not pinned.
3. With large text in a narrow box, the banner has less side padding, and its icon is in the first line of the text.
4. The dashed edge is the sign of "draft" in each component: the banner, the sync panel that waits, and the tag "Unverified" with its alert icon.
5. A festival, a skin or a theme does not change the banner.

## Notice

A notice is a row at the top of the page for a fact of the app: "Update ready".

| Part | Value |
| --- | --- |
| Place | Above `main`, the full width of the page column. It moves the page down. It is not on top of the page |
| Box | Fill `--s-color-accent-soft`. A bottom edge of `--c-shape-line-strong` in `--s-color-accent`. Padding `--c-space-2` and `--c-space-3` |
| Content | An icon in `--s-color-accent-text`, a text in a polite status region, and 1 or 2 buttons |
| Example | "**Update ready.** Reload to use the new version. Your progress is saved." with "Reload" (main) and "Later" (second) |

1. A notice does not take the focus and it is not a dialog.
2. A notice always has an action that removes it.
3. The app has no notice for "offline". The app works offline, and only the sync state changes: in the label of "You" and in Settings.

The **festival notice** is a different component: [Festivals](../festivals.md#the-notice).

### Note for a new feature

When a feature shows for the first time, one note says so.

1. A row with a fill of `--s-color-deco-soft`, `--c-shape-radius-small`, padding `--c-space-2` and `--c-space-3`. An icon of `--c-icon-size-large`, then a text.
2. The note shows one time, near the new part. It has no button, and it does not stop the learner.
3. The mockups draw one note: "New: days practiced" (stage 2). The human decided that this note shows: "One note (Recommended)" ([D5](../changing-the-standard.md#answered-decisions)). The mockups draw no other note. Thus the texts of the notes for stage 1 are **not in this version**. A later design bead gives the list of the features that get a note.
4. A quiet note is a row with an icon in `--s-color-accent-text` and a text in `--s-color-text-muted`. Use it for a fact that needs no action.
5. A note is not a live region, and it does not take the focus. A screen reader reads it in the order of the page.
6. A note is in the first paint of its page view, or it is not in that page view. It does not come in later and move a part that is in view.

The note "New: days practiced" has these rules:

1. **Text:** "**New: days practiced.** The count at the top shows the days on which you practiced, and the days in a row. You can hide it in Settings." The name of the feature is bold. The text names the 2 counts of the day chip, and the streak gets no second note ([Words](../words.md#texts-of-the-day-counts-and-the-daily-goal)). The text does not say that a number stays after a missed day.
2. **Icon:** the small flower of the skin, in `--s-color-deco` ([Motifs](../motifs.md#slots)). It is `aria-hidden`.
3. **Place:** the notice slot of Learn and of Script, below the helper switches and above the next-lesson card ([Page templates](../layout-navigation.md#page-templates)). It is in the page column, with the width of the column.
4. **When:** the first page view of Learn or Script that has the day chip. The note stays until that page view ends. It does not show for a learner who turned "Show the day count" off. The [spec](../../specs/practice-days.md) has the exact test (section 6).
5. **One time.** The state "the learner saw the note" syncs. Thus the note does not show again after a new sign-in or on a second device, when the sync is done ([Motivation](../patterns/motivation.md#stage-2), rule 8). There is one exception: a device that synced before, and that did not get the state yet, can show the note one more time. An example is 2 devices that are offline when each one first shows the day chip.
6. **Motion:** the note rises 8 px with a fade, in each page view that shows it ([Motion](../motion.md#named-motions), the first note below the table). With reduced motion it shows at once.
7. With forced colors the note has an edge of `CanvasText`, and the flower is hidden.
8. The note moves the next-lesson card down in that one page view ([Home on a phone](../layout-navigation.md#home-on-a-phone), rule 6).

## Status line

A status line is a text that a screen reader says with no move of the focus.

1. It is a region with `role="status"` (polite). The app has no assertive live region in a lesson.
2. The line is in view. Its color is `--s-color-text-muted`, and it keeps a smallest height of 1.5 rem so that the page does not jump. The one exception is [the status region of an end](learning.md#the-status-region-of-an-end): it is not in view, because the day line in view has the same words. On a step with the on-screen keys, the region after the answer field does not keep that smallest height. It has no height until its message comes. The standard does not give the look of that message yet ([Typed answer](input.md#typed-answer), rule 5).
3. Uses: the count of search results, the count and the order of the [dictionary word list](content.md#dictionary-word-list), the new word after "Next word", the result of an Easter egg, "Choose an answer.", "Signing in…", "Sending…", "The sound did not play. Try again.", and the new day counts at a lesson end or at the end of a short review.
4. A result of a quiz is not a status line. The focus moves to its heading.

## Loading block

| Part | Value |
| --- | --- |
| Text | In view all the time: "Loading your lessons…". It is the `h1` or it is below the `h1` |
| Blocks | 3 blocks of 3.75 rem: fill `--s-color-surface`, edge `--c-shape-line-thin` in `--s-color-line-soft`, `--c-shape-radius-card`. They are `aria-hidden` |
| Motion | The blocks fade to 45% and back, 3 times. Then they rest. With reduced motion they do not fade |

1. The place navigation stays on a loading page.
2. No spinner turns without end. If the load takes more time, the text and the still blocks stay.
3. A part of a page that loads has the same block in its place. It has the size of the content that comes, so the page does not jump. Example: the blocks of the [dictionary word list](content.md#states-of-the-word-list) have the height of a row, and the text "Loading the dictionary…" is in the status line.
4. If the content is ready when the page opens, no loading block shows. A block does not flash for a moment.

## Error block

A page that cannot show its content has a title, a text and one action.

| Part | Value |
| --- | --- |
| Title | An `h1` that names the problem in plain words: "The lessons could not load" |
| Text | What is safe, and what to do: "Your progress is safe on this device. Connect to the internet, then try again." |
| Action | One main button: "Try again" |

1. The text never blames the learner, and it has no error code as its first line.
2. The place navigation and "Report a problem" stay.
3. An error of one control shows near that control, in `--c-color-wrong-text` with the alert icon ([Text field](input.md#text-field)).
4. An error is never a color only, and never a toast that goes away.
5. A page that a mailed link opened has no reload action. Its text says to open the link again: "Connect to the internet, then open the link in the email again." Its action is the way back.
6. When only one part of a page cannot load, the page is not an error block. The error is in the place of that part: a text in `--c-color-wrong-text` with the alert icon, then the main button "Try again". The text is an alert (`role="alert"`), which is the exception to rule 6 of [Structure for a screen reader](../accessibility.md#structure-for-a-screen-reader): the learner must know at once that the part is not there. The title and the other parts of the page stay, and they work. A press on "Try again" loads the part again, and the button goes away. The focus then goes to the title of the page (the `h1`, with `tabindex="-1"`), and never to the body element. Rule 7 has the one exception to this place of the focus. Examples: the [dictionary word list](content.md#states-of-the-word-list), when its code does not load, and the page of a lesson (rule 7).
7. **The page of a lesson, when its code does not load.** A press on a tile of the path opens the page of that lesson. Rule 6 applies when the code of that page does not load. The title of the lesson and the button "Back to the path" stay, and they work. The text is "This lesson could not load. Connect to the internet, then try again.", and the button is "Try again". After a press on a tile, the title of the lesson has the focus while the text shows. It gets the focus again after "Try again". When the lesson is a page of its own, that title is the `h1`. In a window of 60 rem or more, the lesson shows beside the path, and its title is an `h2`. The focus then goes to that `h2`, and not to the `h1` of the page: the learner stays at the lesson. At that width, this rule does not apply to the next lesson. A press on its tile shows no lesson beside the path and no error text, because the next-lesson card has that lesson. The focus goes to the title of that card. No mockup shows the text of this rule ([R31](../changing-the-standard.md#open-decisions)). The app does not have the look of rule 6 for this text yet ([L11](../changing-the-standard.md#open-decisions)).

## Sync panel

The sync state in Settings.

| State | Look | Text |
| --- | --- | --- |
| Synced | Fill `--c-color-ok-fill`. Text `--c-color-ok`. A solid edge of `--c-shape-line`. The check icon | "All synced at 9:41 AM". "Your progress is saved to your account." |
| Waiting | Fill `--c-color-draft-fill`. Text `--c-color-draft`. A dashed edge of `--c-shape-line`. The offline icon | "Offline. 3 changes waiting". "Your progress is saved on this device. It syncs when you are online again." |

The short form of the state is the second line of the place "You", for example "Synced" or "Offline" ([Place bar and rail](navigation.md#place-bar-and-rail), rule 2).

### Device panel

A person with no account has no sync state. The device panel is in the place of the sync panel ([Use without an account](../patterns/guest-mode.md#the-sign-that-the-progress-is-on-this-device-only)).

1. Fill `--s-color-surface`, an edge of `--c-shape-line` in `--s-color-line`, `--c-shape-radius-small`. It has no color of a state, because it shows no state that can change.
2. The info icon in `--s-color-accent-text`, then a text in bold and a second text. On "You", 2 links are below the texts: "Sign in" and "Create an account". They have the look of a second [button](actions.md#button), and their row wraps. Settings shows no links in the panel.
3. It is not a live region. The texts are in [Words](../words.md#the-progress-on-this-device).

## Sheet and side panel

An overlay for a short task that belongs to the page below: "Report a problem", "Your languages", ["Go to a letter"](content.md#sheet-go-to-a-letter). ["What's new"](#whats-new) also has this form.

| Part | Phone | Desktop |
| --- | --- | --- |
| Place | At the bottom edge, the full width. Largest height: 94% of the viewport. It scrolls inside | At the right edge, `--c-layout-width-sheet` wide, the full height |
| Box | Fill `--s-color-bg`. A top edge of `--c-shape-line` in `--s-color-line`. `--c-shape-radius-card` on the 2 top corners | A left edge of `--c-shape-line` in `--s-color-line`. No radius |
| Bar | Stays at the top of the sheet (see rule 6): the title (`h2`) and the button "Close" | The same |
| Body | Padding `--c-space-2` and `--c-space-4` (see rule 9). Gap `--c-space-3` | The same |
| Scrim | `--c-color-scrim` on the page below | The same |

1. The sheet is a native modal `dialog`. The page below is inert while it is open.
2. When it opens, the focus goes to its title or its first control. When it closes, the focus goes back to the control that opened it. If no control opened it (rule 8), the focus goes to the title of the page below: the `h1`, with `tabindex="-1"`. The focus never goes to the body element. The one exception is the sheet ["Go to a letter"](content.md#sheet-go-to-a-letter) when the page below changes: its rule 11 gives the focus.
3. The Escape key and the button "Close" close it. A press on the scrim does not close it. The one exception is the sheet ["Go to a letter"](content.md#sheet-go-to-a-letter): a press on its scrim closes it. Reason: the learner opened that sheet, it has no field, and a close stores nothing and loses nothing. A sheet with a form can lose the text of the learner, and "What's new" stores the release as seen ([R21](../changing-the-standard.md#open-decisions)).
4. Motion: the sheet moves in from its edge, and the scrim fades in ([Motion](../motion.md#named-motions)).
5. With forced colors the sheet has an edge of `CanvasText`. The token `--c-color-scrim` is then `Canvas`. The sheet sets an opacity of 70% on its scrim layer, in its own forced-colors rule.
6. The bar must not cover the control that has the focus (WCAG 2.4.11). The bar stays at the top only while it takes 25% or less of the height of the sheet. The sheet then has a `scroll-padding-top` of the height of the bar or more. A taller bar (large text on a short phone) scrolls with the body. This rule gives the result, not the method. The build can measure the 2 heights, as it does for the pinned parts of a page ([Pinned parts](../layout-navigation.md#pinned-parts), rule 3). The build can also use a limit in the style sheet that gives the same result at each text size. The sheet "Report a problem" has such a limit.
7. In an older browser, `::backdrop` does not inherit a custom property from the root element, and the scrim is then transparent. Thus each `var()` that reads `--c-color-scrim` in a `::backdrop` rule has a fallback value: `var(--c-color-scrim, #0000008C)`. In the forced-colors rule of the sheet, it is `var(--c-color-scrim, Canvas)`. This applies until the human decides the browser list ([D20](../changing-the-standard.md#open-decisions)).
8. A sheet opens after the learner presses a control. The one exception is ["What's new"](#whats-new), which can open by itself.
9. The side padding of the bar and of the body does not grow with the text. It keeps its 100% value, in px. Rule 2 of [Large text and 200%](../type.md#large-text-and-200) gives the form of this value for `--c-space-4`. Thus the text has room in a narrow window at 200% text. At the side of the button "Close", the bar can have the smaller `--c-space-3` (12 px at 100%). The same rule gives its form. The sheet "Report a problem" has it. The top and bottom paddings grow with the text.

The leave dialog of a lesson is **not in this version** ([Layout](../layout-navigation.md#not-in-this-version)).

## What's new

"What's new" tells the learner what changed in the app after an update. It is a [sheet](#sheet-and-side-panel) with the changes of each release that the learner did not see. This part calls it "the popup", as the [spec](../../specs/whats-new.md) does.

The human asked for a popup on 2026-12-25. On 2026-12-26 the human selected option A, "Sheet", of bead OtherTongue-6l7.271.3. The mockups and their README are in [design/OtherTongue-6l7.271.3](../../../design/OtherTongue-6l7.271.3/README.md): `option-a.html`, screens 1 to 7. The release texts in the mockups are sample text.

The popup is the one sheet that opens by itself (rule 8 of the sheet). It is different from the 2 other parts that tell the learner about a change:

| Part | Form | Use |
| --- | --- | --- |
| [Notice](#notice) | A row of the page. It does not take the focus, and it is not a dialog | A fact of the app that needs an action: "Update ready" |
| [Note for a new feature](#note-for-a-new-feature) | One line near a new part. It has no button, and it does not stop the learner | A feature that shows for the first time |
| "What's new" | A modal sheet. It takes the focus, and the page below is inert until the learner closes it | The changes of a release, after an update of the app |

1. Do not use the popup for a fact that needs an action, or for one feature that shows for the first time. Do not use a notice or a note for the release texts.
2. The popup is not a reason for a second overlay that opens by itself. Such an overlay is a change of the standard ([chapter 16](../changing-the-standard.md)).

### When it opens

The [spec](../../specs/whats-new.md) owns these rules: when the popup opens, which releases show, and what the app stores. This part gives a summary. If the summary and the spec differ, the spec is correct.

1. The popup opens by itself only on the home page: the place Learn with no chosen lesson. It opens 4 seconds or less after the content of the page shows. It does not open if the learner used a control in this visit (spec, sections 3, 4 and 5).
2. It never opens by itself in a lesson, in a review, on a sign-in page or while another dialog is open. "Update needed", "Update ready", the recovery codes and the welcome tour come first (spec, section 5).
3. A new account sees no popup (spec, section 3).
4. When the learner closes the popup, the app stores the seen version. The popup then does not open by itself for these releases again. The spec has the cases in which it can show a second time, for example on a second device that is offline.
5. The row "What's new" in Settings opens the popup after a press ([Settings group](content.md#settings-group)).

### Parts

The popup takes [the Overlay template](../layout-navigation.md#page-templates). Its parts, in DOM order:

| Order | Part | Value |
| --- | --- | --- |
| 1 | Bar | The bar of the sheet: the title "What's new" (`h2`, with `tabindex="-1"`) and the button "Close" |
| 2 | Releases | One release for each release text that shows, newest first ([List of changes](#list-of-changes)) |
| 3 | Line for older releases | A text in `--c-type-size-small` and `--s-color-text-muted` (pair 4). It shows only when there are more than 3 releases that the learner did not see ([More than one release](#more-than-one-release)) |
| 4 | Actions | One main button "Close", wide ([Button](actions.md#button)). It is the last part of the body |

1. The accessible name of the dialog is its title (`aria-labelledby`).
2. The popup has 2 buttons "Close". They have the same name, and they do the same. Reason: at 200% text the bar can scroll with the body (rule 6 of the sheet), and the learner ends at the bottom of the list.
3. The popup has no helper switch, no "Report a problem", no icon and no drawing. The page below has its own parts.
4. The texts are in [Words](../words.md#whats-new-texts).

### List of changes

A release is a heading and a list. This component is only in the popup.

| Part | Value |
| --- | --- |
| Release | The heading, then the list, with a gap of `--c-space-1`. Between 2 releases: a gap of `--c-space-6` |
| Heading | An `h3`: "Version 0.1.0-alpha.3". `--c-type-size-section`, `--c-type-weight-control`, `--c-type-leading-section` |
| List | A `ul` with `role="list"`. One `li` for each change, in the order of the data file |
| Row | Padding `--c-space-3` up and down, and none at the sides. A rule of `--c-shape-line-thin` in `--s-color-line-soft` is above each row except the first. The text is `--c-type-size-body` in `--s-color-text` (pair 1) |
| Dot | A round dot of 0.5 rem in `--s-color-accent`, before the text, at the height of its first line. The gap to the text is `--c-space-3` |

1. A change is text only. It has no icon, no link and no control. Thus the list has no tab stop.
2. The text of a change is the string of the data file, word for word. The popup does not cut it and does not shorten it. The GitHub release has the same text.
3. The dot is a decoration. The style sheet draws it, and a screen reader does not get it.
4. `role="list"` keeps the list role in a browser that removes it from a list with no marker.
5. A release text has no text of the language (spec, section 2). Thus the popup has no script text, no helper line and no `lang` other than that of the page.
6. A link from a change to its place in the app is **not in this version**. It needs a design bead, and a new field in the data file.

### More than one release

1. Each release that shows is in the one body, newest first. The body scrolls as one part.
2. No release is closed, and no control changes the release. Thus the learner reads each change with no press.
3. The heading of a release shows also when the popup has only 1 release.
4. A popup that opens by itself shows 3 releases at most: the 3 newest. If there are more than 3 releases that the learner did not see, the line for older releases is after the last release. A learner with no seen version gets only the newest release (spec, section 3).
5. A popup that the row in Settings opens shows each release text of the build, newest first. The limit of 3 does not apply, and the line for older releases does not show.
6. On a phone, the sheet takes its height from its content, up to its largest height. On desktop, the panel has the full height, and with 1 release most of it is empty.

### Open and close

1. **When the popup opens, the focus goes to its title.** It does not go to a button. Thus a screen reader starts at the top, the arrow keys scroll the popup, and a press of Enter does not close it. The focus moves at once, and the motion does not delay it ([Motion and focus](../motion.md#motion-and-focus)).
2. These close the popup: the Escape key, the button "Close" of the bar, and the main button "Close". The Back gesture of Android closes it as the Escape key does. A press on the scrim does not close it (rule 3 of the sheet). Thus a press by mistake does not store the release as seen. The popup never closes by itself, and it has no time limit.
3. Each way to close does the same work: the app stores the seen version (spec, section 3), and the focus moves.
4. **When a popup that opened by itself closes, the focus goes to the title of the page below:** the `h1` "Learn", with `tabindex="-1"` (rule 2 of the sheet). No control opened the popup, so there is no control to go back to. The focus does not go to "Open next lesson", because a second press of Enter must not start a lesson.
5. When a popup that the row in Settings opened closes, the focus goes to the button "Show what's new".
6. The work of rule 3 is in the handler of the `close` event of the dialog, not in the handler of `cancel`. Reason: a browser lets no page stop the `cancel` event of a dialog that opened with no action of the user. The Escape key then closes the dialog at once. If the work is only in the handler of `cancel`, the focus goes to the body element and the app stores nothing.
7. The tab order is the button "Close" of the bar, then the main button "Close". A browser can add one stop for the box that scrolls.

### A late press

The popup can open by itself while the learner moves a finger to a control of the page below. The press then lands on the popup. On a phone with 1 release, the main button "Close" is over the place bar. Such a press closes the popup before the learner reads it, and the app stores the release as seen.

**Thus the popup ignores a press of a pointer for 500 ms after it opens.** The human decided on 2026-12-26 that the popup ignores a press for a short time ("Yes, ignore briefly"). The time of 500 ms and the rules below are a decision of the designer ([R12](../changing-the-standard.md#open-decisions)).

1. The time starts at the first frame that shows the popup, not at the call of `showModal()`. Reason: on a slow phone that frame can come late, and the learner needs the full 500 ms with the popup in view. The popup also ignores a press of a pointer from the call of `showModal()` until that frame. Until the time ends, a press of a pointer (touch, mouse or pen) that starts on a control of the popup does nothing. It does not close the popup, and the app stores nothing. A press that starts after this time works.
2. The keys work at once: the Escape key, Tab, and Enter or Space on a button. The focus is on the title, which is not a control, so a key has no such risk. A click that has no press of a pointer before it works at once also. A screen reader can send such a click. A screen reader can also send pointer events with its click. The popup can then ignore an activation in the first 500 ms. The next activation works.
3. A scroll of the popup works at once.
4. The 2 buttons keep their look and their state in this time. They do not get the off look, `aria-disabled` or the `disabled` attribute. No text says that the popup waits. This is not the [off state](README.md#off): the time is too short for a message to help.
5. The rule applies each time the popup opens, also from the row in Settings. There it stops the second press of a double press on "Show what's new".
6. The time is not a motion: nothing moves for 500 ms, and reduced motion does not change the time. Thus it is not a motion token. It is a measure that only this component has ([Components](README.md#rules-for-each-component), rule 1). It is the one exception to rule 7 and to rule 8 of [Motion](../motion.md#rules).
7. The time of 500 ms is an estimate of the designer. Nobody measured it in this app. A person needs some tenths of a second to see the popup and to stop a press that is on its way. In 500 ms, a person cannot read the popup and decide to close it. Thus the rule does not delay a learner who wants to close it. The human can change the time.

### Large text

1. Each text wraps. No text is cut, and no part has a fixed width ([Small windows and large text](../layout-navigation.md#small-windows-and-large-text)).
2. The popup has no sideways scroll at 320 px with 200% text. The learner can get each change and each button there, with a scroll up and down only. This is stricter than the required checks of the layout chapter. The popup has no helper switch and no on-screen keys, which are the parts that scroll sideways at that size.
3. The side padding keeps its 100% value (rule 9 of the sheet).
4. Rule 6 of the sheet applies. Example: at 320 by 640 px with 200% text, the bar takes more than 25% of the height, so it scrolls with the body. The main button "Close" is then the way out at the end of the list.
5. Each button is `--c-size-target` high or more at each text size. Its label can use 2 lines.
6. After the popup opens, the title is fully in view, also at 200% text.

### Forced colors

1. The rules of the sheet apply: an edge of 2 px in `CanvasText`, and the scrim at 70% ([Forced colors](../color/README.md#forced-colors), rule 7).
2. Each button is a system button ([Button](actions.md#button), rule 5).
3. The dot is `CanvasText`, not the `Highlight` that its token gives. Reason: `Highlight` is the sign of progress and of the current item (rules 3 and 4 of Forced colors), and the dot is a decoration. The dot does not use `forced-color-adjust: none` (rule 12 of Forced colors): a fill in a system color stays with forced colors. The mockup has `forced-color-adjust: none` on the dot, and the build does not copy it.
4. The rule between 2 rows and the line for older releases are `CanvasText`. Their tokens give this.
5. The focus ring shows on the title and on each button.

### Motion

1. The popup opens and closes with motion 11 ([Motion](../motion.md#named-motions)). The motion is the same for a popup that opens by itself and for a popup that the row in Settings opens.
2. The popup adds no other motion. The rows do not come in one after the other. A pressed button has the motion of each button (motion 6).
3. With reduced motion, the popup and the scrim get one fade of `--c-motion-fade` when the popup opens. Nothing moves, and the close has no motion ([Reduced motion](../motion.md#reduced-motion)). Decision [D6](../changing-the-standard.md#open-decisions) is open, and the popup follows its answer.
4. The popup has no sound.

### States

| State | Rule |
| --- | --- |
| Loading | None. The texts are in the build, and the popup opens only after its code loaded |
| Empty | With no release text in the build, there is no popup, and the row in Settings is not in the page |
| Error | None. A failure shows nothing and never stops the home page |
| Offline | No difference. The popup needs no network |
| Skin, festival | The skin gives the colors. A festival does not change the popup |

### Tests

The popup gets the checks of these tests of [Accessibility](../accessibility.md#tests): reduced motion (test 2), forced colors (test 3), sideways scroll (test 5), axe (test 6) and keyboard only (test 8). The build has these tests also:

1. **The Escape key on a popup that opened by itself**, in Chromium and in Firefox. No click and no key press comes before the Escape key. No Playwright call that runs code in the page comes before it: a locator wait, an `expect` on a locator, a `page.evaluate` call. A browser counts such a call as an action of the user, and the page can then cancel the `cancel` event. The test waits for the popup with a fixed time, or with a signal that the page sends. The test checks that the `cancel` event was not cancelable. After the close, the focus is on the title of the page, and the app stored the seen version.
2. **A late press:** a press of a pointer on each button "Close" in the first 500 ms does nothing. A press after this time closes the popup. The Escape key closes it at once. One case is a phone with 1 release and a press at the position of the place bar.
3. **The bar at large text:** at 320 by 640 px with 200% text, no part covers the control that has the focus. At each tested size, a bar that stays takes 25% or less of the height of the sheet (rule 6 of the sheet).
4. **The smallest window:** at 320 px with 200% text and 3 releases, there is no sideways scroll, and each change and each button can come into view.
5. **NVDA and TalkBack** (tests 9 and 10): a popup that opens by itself while the user reads the page. The user gets the title and each change, and the user can close the popup. With TalkBack, the Back gesture closes the popup, the app stores the seen version, and the focus is on the title of the page. The PR of the build records the events that NVDA and TalkBack send when the user activates a button "Close". The events are a click only, or pointer events and a click. It also records if the popup ignored an activation in the first 500 ms (rule 2 of [A late press](#a-late-press)).
