# 7. Components: actions

The states of each control are in [States of a control](README.md#states-of-a-control). This file gives only what differs.

## Button

A `button`, or an `a` if it goes to a page.

| Part | Value |
| --- | --- |
| Layout | In a row, in the middle. Gap between icon and label: `--c-space-2` |
| Smallest height | `--c-size-control` |
| Padding | `--c-space-2` up and down, `--c-space-4` at the sides |
| Shape | `--c-shape-radius-control`. With a label of more than 2 lines: `--c-shape-radius-card` (rule 3). Edge of `--c-shape-line` |
| Type | `--c-type-size-body`, `--c-type-weight-control`, `--c-type-leading-heading` |
| Script text in the label | `--s-script-size-min`. See [Line height](../type.md#line-height-of-large-script-text) |

| Variant | Fill | Text | Edge | More |
| --- | --- | --- | --- | --- |
| Main | `--s-color-accent` | `--s-color-on-accent` | `--s-color-accent` | `--c-elev-action`. One main button on a page or a step |
| Second | `--s-color-card` | `--s-color-text` | `--s-color-line` | |
| Quiet | None | `--s-color-accent-text` | None | An underline, 0.2 em below the text. `--c-type-weight-emphasis`. Side padding `--c-space-1` |
| Danger | `--s-color-card` | `--c-color-wrong-text` | `--c-color-wrong-text` | Only for an action that removes data from the device ("Sign out") |
| On the next-lesson card | `--s-color-card` | `--s-color-accent-text`. On the script card: `--s-color-second` | `--s-color-card` | No shadow. The focus ring is the text color of the card |
| Report | None | `--s-color-text` | `--c-shape-line-thin` in `--s-color-line` | Height `--c-size-target`. `--c-type-size-meta`, `--c-type-weight-emphasis`. Only for "Report a problem" |

Sizes: a **large** button has a smallest height of `--c-size-control-large`, `--c-type-size-lead` and a side padding of `--c-space-6`. A **wide** button takes the full width of its box.

Rules:

1. In a row of 2 actions, "Back" is left of the main button. The row wraps on a narrow screen: then the main button is below.
2. A button label is a verb with its object: "Start lesson", "Open next lesson", "Review 10 items now" ([Words](../words.md#fixed-terms)).
3. A label can use 2 lines. A button has no fixed width. 2 buttons can have a label of more than 2 lines: the button "Read about …" of the festival notice, and the audio button of a greeting ([Small windows and large text](../layout-navigation.md#small-windows-and-large-text), rule 2). A button whose label has more than 2 lines has `--c-shape-radius-card`, and not `--c-shape-radius-control`. Reason: a tall pill has round ends, and they cross the first line and the last line of the label. The component counts the lines of the label, also when the width of the button or the size of the text changes ([R20](../changing-the-standard.md#open-decisions)). One exception: while its clip plays, the audio button of a greeting keeps its radius ([Audio button](#audio-button), rule 3).
4. In the dark theme the main button has no shadow. The token gives this.
5. With forced colors a button is a system button.

## Helper switch

A switch shows or hides one helper: "Romanization", "English", "Sound" ([Helpers](../patterns/README.md#helpers)). The switches are in a group with the name "Helpers".

| Part | Value |
| --- | --- |
| Element | `button` with `aria-pressed` |
| Smallest height | `--c-size-target` |
| Padding | `--c-space-1` up and down, `--c-space-3` at the sides |
| Shape | `--c-shape-radius-chip`. Edge of `--c-shape-line` |
| Type | `--c-type-size-body`, `--c-type-weight-emphasis` |

| State | Fill | Edge | Icon |
| --- | --- | --- | --- |
| Off | `--s-color-card` | `--s-color-line` | The cross |
| On | `--s-color-accent-soft` | `--s-color-accent` | The check mark, in `--s-color-accent-text` |

1. The icon changes with the state. Thus the state does not depend on color.
2. A press shows or hides the helper lines at once. The check mark grows in ([Motion](../motion.md#named-motions)).
3. The row of switches wraps. A switch label is 1 word.
4. With forced colors, a switch that is on has an edge of `Highlight`.

## Tag

A tag is a short label for a state. It is not a control and it takes no focus.

| Part | Value |
| --- | --- |
| Padding | 0 up and down, `--c-space-2` at the sides |
| Shape | `--c-shape-radius-chip`. Edge of `--c-shape-line-thin`, in the text color |
| Type | `--c-type-size-label`, `--c-type-weight-strong`, on one line |

| Tag | Text | Fill | Icon |
| --- | --- | --- | --- |
| Next | `--s-color-accent-text` | `--s-color-accent-soft` | None |
| Today | `--s-color-accent-text` | `--s-color-accent-soft` | The spark |
| Done | `--c-color-ok` | `--c-color-ok-fill` | The check mark |
| Draft, Unverified | `--c-color-draft` | `--c-color-draft-fill` | The alert |
| Not started, Script, Speech | `--s-color-text` | `--s-color-card` | None |
| Learned | `--s-color-text` | `--s-color-card` | The check mark |

A tag for a state that is a meaning (done, draft, learned) has an icon. The words carry the meaning.

The tag "Learned" is on the row of a learned word in a list of the Dictionary that also has words that are not learned ([Dictionary result](content.md#dictionary-result), rule 4). It does not have the colors of "Done". Reason: `--c-color-ok` says "right" in a lesson, and a learned word is not a right answer.

## Audio button

The button plays the sound of one item.

| Part | Value |
| --- | --- |
| Element | `button`. Variant "Second", with the speaker icon in `--s-color-accent-text` |
| Label | "Play", then the word and its romanization: "Play అమ్మ (amma)". The romanization stays in the label when its helper is off, because the label is the name of the button. **In a recognition question and in a listening question, the label is neutral:** "Play audio", or "Play audio, item 4" in a review item. The label never holds the answer ([Accessibility](../accessibility.md#structure-for-a-screen-reader), rule 10) |
| On the large word card | Smallest height `--c-size-control-large`. Edge of `--c-shape-line` in `--s-color-accent` |
| Line below | The kind of voice, in `--c-type-size-small` and `--s-color-text-muted`: "Synthetic voice". A draft clip has "Draft audio" ([ADR-0012](../../adr/0012-alpha-mode-draft-lessons-and-draft-audio.md)) |

| State | Look | Drawn |
| --- | --- | --- |
| Ready | As above | Yes |
| Sound helper off | The button and its line are not in the page | Yes |
| Playing | The label is "Stop", with the stop icon. A press stops the sound. The audio button of a greeting keeps the height and the radius that it had in "Ready" (rule 3) | No |
| Audio failed | The button is ready again. The line below becomes "The sound did not play. Try again." with the alert icon, in `--c-color-wrong-text`. A polite status line says the same text one time | No |
| No sound for this item | No button. A step that needs sound has a skip | Yes ("Some steps use sound. Each one has a skip.") |

Rules:

1. A sound plays only after a press. It does not start by itself when a step opens, if the learner did not turn that on.
2. A failed sound never blocks a step. The learner can continue.
3. The label can use 2 lines with a long word. **The audio button of a greeting** is the one audio button whose label can use more than 2 lines ([Culture note](content.md#culture-note), part 7). Its label has a phrase: "Play సంక్రాంతి శుభాకాంక్షలు (sankranti shubhaakaankshalu)".
   - On the reference page, this label has 3 lines at 320 px and at 360 px with 100% text. With 200% text, it has 6 lines at the 2 widths.
   - With more than 2 lines, the button has `--c-shape-radius-card` ([Button](#button), rule 3).
   - Each script word of the label obeys rule 5 of [the wrap rule](../type.md#the-wrap-rule). A word that is wider than the label box gets smaller until it fits. It stays whole, and at 200% text it is never smaller than at 100% text. No part of the label is outside the edge of the button.
   - A long word of the romanization can break inside the word ([Type](../type.md#rules), rule 4).
   - The label keeps the greeting and the romanization at each size. The component does not make the label shorter, because the label is the name of the button.
   - **While the clip plays,** the button keeps the height and the radius that it had in "Ready". The label "Stop" has one line, but the button does not get smaller, and its shape does not change. Thus the parts below the button do not move when the clip starts or ends. This is the one exception to the line count of rule 3 of [Button](#button).
4. A page with many items can have one switch "Slow all audio on this page (0.75×)".

The rules "Playing" and "Audio failed" are new in this standard. After a clip fails, the app today shows the text "Audio is not available on this device".

## Segmented control

A segmented control changes the view of one page: "Words" and "Culture notes" in the Dictionary, "Queue" and "My answers" in the review portal.

1. It has 2 or 3 views. Each is an `a` or a `button` of equal width, `--c-size-control` high or more.
2. The current view has a fill of `--s-color-accent-soft`, an edge of `--c-shape-line-strong` in `--s-color-accent`, and `aria-current="page"`.
3. Each other view has the look of a second button.
4. The row has no clip, so the focus ring is in view.
5. With forced colors, the current view has `Highlight`, `HighlightText` and an underline.

## Link

1. A link in a text is `--s-color-accent-text` with an underline, 0.2 em below the text.
2. A link that is alone in a row has a smallest height of `--c-size-target`.
3. A row that opens a page (a dictionary result, a word of a culture note) is one link. It has the chevron icon at its end.
4. A link with the button look follows [Button](#button), not rules 1 and 2. With forced colors it is a system link ([Use without an account](../patterns/guest-mode.md#rules-for-each-part), rule 5).
