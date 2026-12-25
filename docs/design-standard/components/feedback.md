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

1. The banner is on the lesson start, on each step and on the lesson end of a draft lesson. It is also on the next-lesson card of the home page.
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

## Status line

A status line is a text that a screen reader says with no move of the focus.

1. It is a region with `role="status"` (polite). The app has no assertive live region in a lesson.
2. The line is in view. Its color is `--s-color-text-muted`, and it keeps a smallest height of 1.5 rem so that the page does not jump.
3. Uses: the count of search results, the new word after "Next word", the result of an Easter egg, "Choose an answer.", "Signing in…", "Sending…", "The sound did not play. Try again."
4. A result of a quiz is not a status line. The focus moves to its heading.

## Loading block

| Part | Value |
| --- | --- |
| Text | In view all the time: "Loading your lessons…". It is the `h1` or it is below the `h1` |
| Blocks | 3 blocks of 3.75 rem: fill `--s-color-surface`, edge `--c-shape-line-thin` in `--s-color-line-soft`, `--c-shape-radius-card`. They are `aria-hidden` |
| Motion | The blocks fade to 45% and back, 3 times. Then they rest. With reduced motion they do not fade |

1. The place navigation stays on a loading page.
2. No spinner turns without end. If the load takes more time, the text and the still blocks stay.
3. A part of a page that loads has the same block in its place. It has the size of the content that comes, so the page does not jump.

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

## Sync panel

The sync state in Settings.

| State | Look | Text |
| --- | --- | --- |
| Synced | Fill `--c-color-ok-fill`. Text `--c-color-ok`. A solid edge of `--c-shape-line`. The check icon | "All synced at 9:41 AM". "Your progress is saved to your account." |
| Waiting | Fill `--c-color-draft-fill`. Text `--c-color-draft`. A dashed edge of `--c-shape-line`. The offline icon | "Offline. 3 changes waiting". "Your progress is saved on this device. It syncs when you are online again." |

The short form of the state is the second line of the place "You": "Synced" or "Offline".

## Sheet and side panel

An overlay for a short task that belongs to the page below: "Report a problem", "Your languages".

| Part | Phone | Desktop |
| --- | --- | --- |
| Place | At the bottom edge, the full width. Largest height: 94% of the viewport. It scrolls inside | At the right edge, `--c-layout-width-sheet` wide, the full height |
| Box | Fill `--s-color-bg`. A top edge of `--c-shape-line` in `--s-color-line`. `--c-shape-radius-card` on the 2 top corners | A left edge of `--c-shape-line` in `--s-color-line`. No radius |
| Bar | Stays at the top of the sheet (see rule 6): the title (`h2`) and the button "Close" | The same |
| Body | Padding `--c-space-2` and `--c-space-4`. Gap `--c-space-3` | The same |
| Scrim | `--c-color-scrim` on the page below | The same |

1. The sheet is a native modal `dialog`. The page below is inert while it is open.
2. When it opens, the focus goes to its title or its first control. When it closes, the focus goes back to the control that opened it.
3. The Escape key and the button "Close" close it.
4. Motion: the sheet moves in from its edge, and the scrim fades in ([Motion](../motion.md#named-motions)).
5. With forced colors the sheet has an edge of `CanvasText`. The token `--c-color-scrim` is then `Canvas`. The sheet sets an opacity of 70% on its scrim layer, in its own forced-colors rule.
6. The bar must not cover the control that has the focus (WCAG 2.4.11). The bar stays at the top only while it takes 25% or less of the height of the sheet. The sheet then has a `scroll-padding-top` of the height of the bar or more. A taller bar (large text on a short phone) scrolls with the body.
7. In an older browser, `::backdrop` does not inherit a custom property from the root element, and the scrim is then transparent. Thus each `var()` that reads `--c-color-scrim` in a `::backdrop` rule has a fallback value: `var(--c-color-scrim, #0000008C)`. In the forced-colors rule of the sheet, it is `var(--c-color-scrim, Canvas)`. This applies until the human decides the browser list ([D20](../changing-the-standard.md#open-decisions)).

The leave dialog of a lesson is **not in this version** ([Layout](../layout-navigation.md#not-in-this-version)).
