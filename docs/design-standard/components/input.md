# 7. Components: input

## Text field

| Part | Value |
| --- | --- |
| Order | Label, hint, field, error text. Gap `--c-space-1` |
| Label | A `label` in `--c-type-weight-strong`. Each field has a label in view. A placeholder is not a label |
| Hint | `--c-type-size-small`, `--s-color-text-muted`. `aria-describedby` joins it to the field |
| Field | Smallest height `--c-size-control`. Padding `--c-space-2` and `--c-space-3`. Fill `--s-color-card`. Edge of `--c-shape-line` in `--s-color-line`. `--c-shape-radius-small` |
| Text area | Smallest height 4.5 rem. Line height 1.6. The learner can make it taller |

| State | Look |
| --- | --- |
| Empty, filled | As above |
| Focus | The focus ring |
| Error | Edge `--c-color-wrong-text`. Below the field: the alert icon and a text in `--c-color-wrong-text`, `--c-type-weight-emphasis`. The text says what to do |
| Read-only | The off look ([States](README.md#states-of-a-control)) |

1. A field with an error has `aria-invalid="true"`, and `aria-describedby` joins the error text to it.
2. The error text names the problem and the next step: "That username is taken. Choose another."
3. A field for a password has a check box "Show password".
4. The field takes the full width of its column. It has no fixed width.
5. **A failed submit moves the focus.** If the form has one error, move the focus to the field with that error. If the form has 2 errors or more, or an error that belongs to no field, show an error summary above the first field. The summary is a group named "There is a problem", with a link to each field that has an error. Then move the focus to the summary. The sign-in pages of the app do this today, so a screen reader announces the error at once.
6. While a form waits for the network, the busy text ("Signing in…") is in a polite status region ([Busy](README.md#busy)).

### Sign-in fields

These rules apply to each field of sign in, create account and account recovery (WCAG 3.3.8).

1. The learner can paste into each field. No field blocks paste.
2. Each field has its `autocomplete` value, so that a password manager can fill it: `username` for the username, `current-password` for the password of sign in, `new-password` for a new password.
3. No step asks the learner to solve a puzzle, to remember a text or to copy characters from a picture.

### Typed answer

The field of a typed answer in a lesson step is larger.

1. Smallest height `--c-size-control-large`. The text is `--c-script-size-field`, with the `lang` of the language.
2. A helper switch beside the field shows and hides the on-screen keys: "Telugu keys". The name of the switch comes from the skin.
3. The hint below the field says: "Use the Telugu keys on the screen, or the keyboard of your device."
4. The field has `inputmode="none"` while the on-screen keys are in view, so that the keyboard of the device does not open on top of them ([keyboard spec](../../specs/keyboard.md)).
5. **"Check" gives only a message, on a step with the on-screen keys.** On a `typing` step, a check can give only a message. An empty field gives "Type an answer." English letters give "This step takes Telugu letters only. Use the Telugu keys on the screen, or your device's Telugu keyboard." The message is then directly after the field, and the focus goes to the field. This is an exception to rule 1 of [Off](README.md#off), which puts the message in the action bar and keeps the focus on the control. The app does this since PR 505 (bead OtherTongue-cdta.15). The human has not approved this rule ([R32](../changing-the-standard.md#decisions-of-the-designer-for-review)).
   - **Place.** The message is in a polite status region (`role="status"`). In the markup, the region is after the field and its switch. If the switch has a hint of its own ("A narrow form", below), the region is also after that hint. The region is before the hint of rule 3. The region is in the page from the start of the step. It is empty, and it has no height, until a message comes. The field does not get the error state of a text field: it has no error edge and no `aria-invalid`. As in the retype, the message is practice, not a form error. The region does not move. Thus the message has the same place while the bars are pinned and while they are not ([Pinned parts](../layout-navigation.md#pinned-parts), rule 7). While the bars are pinned, the action bar is in view above the panel. Also then, the message is after the field and not in the action bar.
   - **Focus.** After each such check, the focus is in the field. It stays there after Enter in the field. It moves there from each other control that sends the answer. Those controls are "Check" and the Enter key of the on-screen keys while that key has the focus. The focus moves from "Check" after each kind of press. The kinds are a mouse, a finger, Enter or Space, and the click of a screen reader.
   - **The panel.** A press on "Check" takes the focus from the field. The panel closes when the focus leaves the field, its switch and the panel ([keyboard spec](../../specs/keyboard.md), section 4.1.1). The focus in the field keeps the panel open, or opens it again. Thus the learner can type at once. The panel shows only if the setting "Telugu keyboard" and the device show it for a field that has the focus (keyboard spec, section 5.1). When the panel does not show, the message and the focus have the same places.
   - **In view.** After the check, the field is fully in view, with its focus ring ([Focus](../accessibility.md#focus), rule 3). The message is in view below it, above the panel and above the keyboard of the device. The panel opens after the focus moves, and not at the same moment. Thus the page shows the field and the message again each time that a keyboard covers more of the window. The field and the message can be too high to fit together above the keyboard. The field is then at the top of the free part of the window. As much of the message as fits shows below the field. In a very small window, no line of the message fits. An example is 320 by 256 px with 200% text. The learner then sees the message after the panel closes.
   - **Screen reader.** The focus moves before the message comes into the region. Thus a screen reader should say the field first, and then the message, one time. Each check writes the message again, also if it is the same message. The retype has the same order ([Retype after a miss](feedback.md#retype-after-a-miss), rule 2 of "Screen reader"). A Playwright test checks that each check puts the message into a live region one time. No person tested this rule with a screen reader. One risk is known. For the message about English letters, the `aria-describedby` of the field also names the message, so a screen reader can say it 2 times. Bead OtherTongue-nzsj has the test with NVDA and TalkBack.
   - **A narrow form.** On a device with a fine pointer, such as a mouse, the switch has a hint of its own, for example "Alt+Down: Telugu keys" (keyboard spec, section 4.1, item 4). In a form that is 26 rem wide or less, a message shows directly below the field and its switch, and that hint is below the message. In the markup, that hint stays before the region. This is an exception to the rule that the DOM order is the visual order ([Page templates](../layout-navigation.md#page-templates), rule 4). The 2 texts are not controls, and each one is complete without the other. Reason: below that hint, the start of the message can be under the panel.
   - **Reasons.** The next action of the learner is to type. Thus the focus goes to the place of that action, and the message is at that place also. While the bars are not pinned, the panel is on top of the lower part of the page, and the action bar is after the content. A message in the action bar is then under the panel or below the window. While the bars are pinned, the message does not go to the action bar, for 2 reasons. A screen reader says a text only if it comes into a region that is already in the page. Thus the region must not change its place with the layout. And the focus must stay in the field, so that the panel stays open. The retype has the same rule: after a check with no match, the focus is in its field, and the text is directly after that field.
   - **The look of the message is not in this version.** The app shows the message in a box with the fill `--s-color-surface`. The standard does not give that look: [L12](../changing-the-standard.md#open-decisions).
   - **Tests.** Playwright tests check this rule in Chromium and in Firefox. `apps/web/e2e/lesson-layout.spec.ts` presses Enter in the field, clicks "Check" and taps "Check", with an empty field and with English letters. For each of these 3 ways to press, it does this in 7 runs. The windows are from 320 by 256 px to 1280 by 800 px, and the text is 100%, 130% or 200%. `apps/web/e2e/typed-step-layout.spec.ts` presses "Check" with an empty field while the bars are pinned and the action bar is above the panel, at 390 by 844 px and at 1280 by 1000 px.
6. **A typed step with no on-screen keys** (`recall`) keeps rule 1 of [Off](README.md#off) for an empty field. The message "Type an answer." is in the action bar. After a press on "Check", the focus stays on "Check". After Enter in the field, the focus stays in the field. While the bars are not pinned, the message can then be below the window. This is a defect of the app, and the standard has no rule for it yet. Bead OtherTongue-zu9r has this work. That bead also names the message about wrong letters on this step. After a message about the typed text, the app moves the focus to the field, and the message is in the action bar. This version gives no rule for those messages.

#### Retype field

The field for the [retype after a miss](feedback.md#retype-after-a-miss) is a typed answer field with these differences.

| Part | Value |
| --- | --- |
| Place | In the result bar, directly below the right answer. Not in the place of the first field |
| Label | "Now type the right answer", for each step type and in each state |
| Hint | The hint of the first field of the step type, below the text of the status region |
| Start | Empty. After a check with no match, the typed text stays |
| Colors | The label, the status text and the hint have the text color of the result bar ([rule 4 of the retype](feedback.md#retype-after-a-miss)). The field keeps its own colors |

| State | Look of the field | Words and icon (in the status region) |
| --- | --- | --- |
| Open | The text field. Fill `--s-color-card`, text `--s-color-text`, edge `--s-color-line` | |
| Open, after a check with no match | The same. No error edge and no `aria-invalid`: it is practice, not a form error | The info icon and the reason |
| Right | Read-only: the off look ([States](README.md#states-of-a-control)). The typed text stays | The check icon and "That is right." |
| Closed, after 3 checks with no match | The same | The info icon, the reason and "You can continue." An empty field has no reason |

1. A read-only field has the `readonly` attribute. It stays in the tab order.
2. Enter in the open field does the same as "Check". Enter that ends an input method composition does not.
3. On a `typing` step, the on-screen keys and their switch work as for the first answer, while the retype is open. A read-only field has no keys.
4. The keyboard of the device works on each step type.

## Search field

1. A text field with the search icon in its box, at the left. Its label is in view: "Search words". Its hint says what the learner can type: "Telugu, romanized or English".
2. Below the field: the check box "Only learned words", and the button "Show all words".
3. A polite status line says what the list shows: "1 learned word. 3 other words match." With an empty field, it gives the count and the order of the word list: "54 learned words, A to Z."
4. The results are below the status line ([Dictionary](content.md#dictionary-result)). With an empty field, the [dictionary word list](content.md#dictionary-word-list) is in their place. A query of 1 letter is sufficient for a search, so the results show from the first letter that the learner types ([dictionary spec](../../specs/dictionary.md), section 5, rule 3).
5. **No scroll during a change.** The page does not scroll while the focus is in the search field or on the check box. After each change, the control that the learner uses is at the same place in the window. The results, or the word list, show below it. New content can be shorter than the old content, and a browser then moves the page. Thus the part below the status line keeps the height that it needs, until the next change (dictionary spec, section 16.4, rule 5). The `accessibility` agent asked for this rule in its review of bead OtherTongue-cdta.73.1 (WCAG 2.4.11 and 3.2.2). The test is in [Tests of the word list](content.md#tests-of-the-word-list).
6. With an empty field, the button "Show all words" of rule 2 does not show. The word list has the button in 2 other places: below the status line in the empty state, and after the last word of a learned list ([Parts of the word list](content.md#parts-of-the-word-list)).

## Check box and radio group

| Part | Value |
| --- | --- |
| Row | A `label` with the control and its text. Smallest height `--c-size-target`. Gap `--c-space-2` |
| Control | A native `input`, `--c-size-check` wide and high, with `accent-color: var(--s-color-accent)` |
| Group | A `fieldset` with a `legend` in `--c-type-weight-strong`. A hint below the legend says what the setting changes |

1. The row is the target, not only the box.
2. A radio group for 2 to 4 short choices is one row that wraps ("Off", "10", "20", "30").
3. A choice with more text is a box: edge of `--c-shape-line` in `--s-color-line`, `--c-shape-radius-small`. The selected box has a fill of `--s-color-accent-soft`, an edge of `--s-color-accent` and `--c-type-weight-strong`.
4. A setting applies at once. Settings has no button "Save".
5. With forced colors the control is the system control, and a selected box has an edge of `Highlight`.

## Quiz choice

A quiz choice is one answer of a question. The choices are a radio group in a `fieldset`. The task is its `legend` or its heading.

| Part | Value |
| --- | --- |
| Box | A `label` with a radio `input`. Smallest height `--c-size-choice`. Padding `--c-space-2` and `--c-space-4`. Gap `--c-space-3` |
| Shape | Fill `--s-color-card`. Edge of `--c-shape-line` in `--s-color-line`. `--c-shape-radius-card` |
| Type | `--c-type-size-section`, `--c-type-weight-control`. A choice in the script: `--s-script-size-min` or more |
| List | Gap `--c-space-2`. One column |

| State | Look | Words and icon |
| --- | --- | --- |
| Not answered | As above | |
| Selected | Fill `--s-color-accent-soft`. Edge `--s-color-accent`, with an inner line of 1 px. The radio button is checked | The checked control |
| Right, after "Check" | Fill `--c-color-ok-fill`. Text and edge `--c-color-ok` | The check icon and "Right answer" at the end of the row |
| Wrong, after "Check" | Fill `--c-color-wrong-fill`. Text `--c-color-wrong`. A dashed edge of `--c-color-wrong` | The cross icon and "Your answer" at the end of the row |
| Other, after "Check" | As "Not answered" | |

Rules:

1. The learner selects a choice, then presses "Check". A selection alone does not send the answer. Thus a slip of the finger costs nothing.
2. The number keys 1 to 4 select a choice. A small key hint can show the number on desktop.
3. "Check" with no selection gives the message "Choose an answer." ([Off](README.md#off)). The message is in a polite status region, and the focus stays on "Check".
4. After "Check" the choices are a list, not controls. The result is in the [result bar](feedback.md#result-bar).
5. The wrong answer has a dashed edge, and the right answer has a solid edge. Thus the 2 states differ with no color.
6. Motion: a selected choice gets 3% larger one time. Nothing shakes ([Motion](../motion.md#named-motions)).
7. With forced colors a selected choice has an outline of `Highlight` inside its edge.
8. Enter on a choice does the same as "Check". The helper switches and "Report a problem" are between the choices and the action bar ([template "Task"](../layout-navigation.md#page-templates)). Thus a learner with a keyboard does not go through them to send the answer. On the play button of an audio choice, Enter plays the sound. Enter on a choice can give a message and no result: the message of rule 3 with no selection, or the message that asks the learner to play the sound of the selected audio choice first. The message is in the action bar. The place of the focus then follows the layout ([Pinned parts](../layout-navigation.md#pinned-parts)):
   - **The bars are pinned.** The message is in view, and the focus stays on the choice. A message of 2 lines or more makes the action bar higher. The choice then stays fully in view ([Focus](../accessibility.md#focus), rule 3).
   - **The bars are not pinned.** The action bar is after the content, so the message can be out of view. If a part of the message is out of view, the focus moves to the main button, "Check". The page then shows the button, with the message directly above it. If the place of the message is out of view before the press, the focus moves before the message comes. Thus a screen reader says the button first, and then the message. If all of the message is in view, the focus stays on the choice.
   - A Playwright test does the 2 cases in Chromium and in Firefox. The bars are not pinned at 640 by 360 px, at 320 by 256 px, and at 320 by 640 px with 200% text. The bars are pinned at 360 by 740 px with 130% text.

## On-screen keys

The language skin owns the keys: which keys, their order and their rules. Core owns the panel and the look of a key. The Telugu keys are in [the Telugu skin](../skins/telugu.md#on-screen-keyboard).

### Panel

| Part | Phone | Desktop |
| --- | --- | --- |
| Place | At the bottom edge, below the step. Largest height: 56% of the viewport. The key area scrolls up and down if it is taller | Below the step, with a largest width of `--c-layout-width-page`, in the middle. No largest height |
| Box | Fill `--s-color-surface`. Top edge of `--c-shape-line-thin` in `--s-color-line-soft`. Padding `--c-space-2`, so that the focus ring of a key at the edge of the panel is fully in view | The same with an edge on each side, `--c-shape-radius-card` and padding `--c-space-3` |
| Page tabs | Pills of `--c-size-target`, with `aria-pressed`. The current tab: fill `--s-color-accent`, text `--s-color-on-accent` | The same, and a hint at the right: "Alt+Down: Telugu keys" |
| Rows | A grid with equal columns. Gap `--c-space-1` | The same |

The panel is a group with a name ("Telugu keyboard"). A key press does not move the focus away from the text field. The pinned-part rules for the panel are in [Pinned parts](../layout-navigation.md#pinned-parts).

### Key

| Part | Value |
| --- | --- |
| Element | `button` |
| Shape | `--c-shape-radius-key`. Edge of `--c-shape-line-thin` in `--s-color-line`. Fill `--s-color-card` |
| Script key | `--s-script-font`, `--s-script-size-min`, line height `--s-script-leading`, with the `lang`. The key width caps the size of the glyph, but the glyph is never smaller than at 100% text ([rule 7](#rules)). The mockups draw a line height of 1.2. That value is not built: see [Line height](../type.md#line-height-of-large-script-text) |
| Key with a word | `--c-type-font`, `--c-type-size-label`, `--c-type-weight-strong`. The key width caps the size of the label in the same way ([rule 7](#rules)) |

| Kind | Fill | Text |
| --- | --- | --- |
| Letter | `--s-color-card` | `--s-color-text` |
| Sign (a key that changes the letter before it) | `--s-color-accent-soft` | `--s-color-text` |
| Function (space, backspace, hide) | `--s-color-key-fn` | `--s-color-text` |
| Enter | `--s-color-accent` | `--s-color-on-accent` |
| Not available now | The off look, with `aria-disabled="true"`. The key stays in its place and in the tab order. With forced colors, its text and its edge are `GrayText` | `--s-color-text-muted` |

### The height of a key

The mockups have 2 heights. The Telugu keys are 40 px high on a phone, as in the selected keyboard design. The accent keys of the Spanish sample are 44 px high. The standard gives one rule:

1. **A key is `--c-size-target` high or more (44 px).**
2. **The exception:** on a phone, a panel that has more than 4 rows of keys can use `--c-size-key` (40 px). Each key is then 40 px wide or more, the gap between keys is `--c-space-1`, and the bottom row keeps `--c-size-target`.
3. On desktop each key is `--c-size-target` high.

Reason: a script with many letters needs many rows, and the panel must not take more than 56% of a phone. WCAG 2.2 AA asks for 24 px (success criterion 2.5.8). 44 px is the rule of this project, and the exception stays above the WCAG value. The `accessibility` agent accepted this rule in its review of 2026-12-23 ([R3](../changing-the-standard.md#decisions-of-the-designer-for-review)).

### Rules

1. The slot of a row that shows and hides (the sign row) keeps the height of one key row. No key moves.
2. **Each key has an accessible name**, as section 7.1 of the [keyboard spec](../../specs/keyboard.md) says:
   - A character key has the English name of the character, then the glyph in view: "ka క", "vowel sign i ి". The English name is hidden text before the glyph. Thus a screen reader with no voice for the script, a braille display and voice control get a name that they can use.
   - On a sign key, the dotted circle is `aria-hidden="true"`. It is not in the name.
   - A function key with an icon has an English name only: "Space", "Backspace", "Enter", "Hide keyboard".
   - The language skin gives the names ([Telugu skin](../skins/telugu.md#on-screen-keyboard)).
3. A pressed key gets smaller ([States](README.md#states-of-a-control)). No key has a pop-up above the finger.
4. The keys never replace the keyboard of the device. The learner can use each of them.
5. A language with no new script has a short row of the letters that an English keyboard does not have. The Spanish sample has 2 rows.
6. A language that types through an input method of the device (Japanese) has no component in this version ([Not in this version](../layout-navigation.md#not-in-this-version)).
7. **No glyph and no label is wider than its key**, at 100% text and at 200% text (WCAG 1.4.4). A glyph that is wider prints over the next key.
   - The key width caps the size of the glyph. The size is `--s-script-size-min`, but never more than 64% of the key width. It is never less than the value at 100% text, which is the floor. If 64% of the key width is less than the floor, the floor wins.
   - The glyph is never smaller than its size at 100% text ([Large text and 200%](../type.md#large-text-and-200)). Thus a key at 200% text is not narrower than its widest glyph at 100% text.
   - In a style sheet, with the key as the container: `max(<floor>, min(var(--s-script-size-min), 64cqi))`. Each skin uses this formula with its own floor. `<floor>` is the value of `--s-script-size-min` of the skin at 100% text, in px. It is 20 px for a skin with 1.25rem, 22 px for a skin with 1.375rem (Telugu) and 24 px for a skin with 1.5rem. The floor is in px, because a value in rem grows with the text. No token gives the floor to the component yet: [L7](../changing-the-standard.md#open-decisions).
   - The 64% is a measured value. With the fonts of one Windows computer, the widest Telugu glyphs (ఝ and య) are 1.49 em wide. Each real font needs its own measure.
   - The label of a key with a word ("ZWNJ") obeys the same rule, with `--c-type-size-label`.
   - The build must test this rule: test 11 of [Accessibility](../accessibility.md#tests).
