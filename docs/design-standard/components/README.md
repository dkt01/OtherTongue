# 7. Components

A component is a part that 2 or more pages use. This chapter gives each component its structure, its tokens, its states and its name for a screen reader. The values are tokens of [chapter 3](../tokens.md) and [chapter 4](../color/README.md).

## Index

| Family | Components |
| --- | --- |
| [Actions](actions.md) | Button, helper switch, tag, audio button, segmented control, link |
| [Navigation](navigation.md) | Top bar, place bar and rail, logo tile, Help button, way back, step header, skip link, sheet "Your languages" |
| [Learning](learning.md) | Word tile, path, unit header, next-lesson card, due card, word card, word list, letter grid, progress bar, step dots, lesson-end drawing, list of gains, unit stamp, day count and daily goal |
| [Input](input.md) | Text field, search field, check box and radio group, quiz choice, on-screen keys |
| [Feedback](feedback.md) | Result bar, draft banner, notice, status line, loading block, error block, sheet and side panel, "What's new" and its list of changes |
| [Content](content.md) | Dictionary result and entry, dictionary word list with its letter heading and its sheet "Go to a letter", culture note and its list, table of words, settings group, review portal card |

A **chip** is a pill with a label: a helper switch, a tag, a page tab of the keyboard panel, or a count in the top bar.

## Rules for each component

1. **Tokens only.** A component has no color, radius, shadow, duration or easing as a number. A private property (`--_name`) gets its value from tokens. One exception is the fallback value of the scrim in a `::backdrop` rule ([Sheet and side panel](feedback.md#sheet-and-side-panel), rule 7). The other exception is a measure that only one component has, and that this chapter gives as a number: the offset of the path line, the size of a drawing, the time in which "What's new" ignores a press ([A late press](feedback.md#a-late-press)). It is a private property of that component, or a constant of its code. When a second component needs the measure, it becomes a token.
2. **Height from content.** A box that holds text has no fixed height and does not hide its overflow. It has a smallest height. Thus it grows with 200% text and with a tall script.
3. **Targets.** Each control is `--c-size-target` wide and high or more (44 px at 100%). In the review portal it is `--c-size-target-portal` (48 px). The one exception is a key ([On-screen keys](input.md#on-screen-keys)).
4. **Native elements first.** A button is a `button`. A link is an `a`. A choice is an `input` with a `label`. A component adds ARIA only where HTML has no element for the job.
5. **A name for each control.** A control with no words in view has an accessible name. A drawing that is a decoration has `aria-hidden="true"`.
6. **No meaning by color alone.** Each state has words, an icon or an edge style in addition to its color.
7. **No language in the component.** A component does not know Telugu. It reads the script tokens, and it gets `lang` from the content.
8. **No festival in the component.** Only the 3 festival slots read a festival token ([Motifs](../motifs.md#slots)).
9. **No `style` attribute, no inline style and no `data:` image.** The server policy blocks them. A component sets a value from data with `element.style.setProperty()`.
10. **Both themes, forced colors, reduced motion, 200% text.** A component is not complete until it is correct in each ([Accessibility](../accessibility.md#checks-for-each-component)).

## States of a control

The mockups draw the states rest, focus, selected, current and error. They do not draw hover, pressed as a still picture, busy, off and "audio failed". The rules below for these states are new in this standard. They use no new color.

| State | Look | Rule |
| --- | --- | --- |
| Rest | The look of the component | |
| Hover | The edge of the control takes `--s-color-text`. A link or a quiet button gets an underline of `--c-shape-line`. Nothing moves and nothing changes size | Only on a device that can hover (`@media (hover: hover)`). Hover never shows content that a keyboard cannot get. Not drawn |
| Focus | The focus ring ([Color](../color/README.md#the-focus-color-is-core)) | With `:focus-visible`. The ring is always in view and no part covers it |
| Pressed | The control gets smaller: `--c-motion-press-scale`, in `--c-motion-press`. A tile gets 3% smaller | With reduced motion, the control does not change size. It has the hover look while it is pressed |
| Selected, on | A fill of `--s-color-accent-soft` and an edge of `--s-color-accent`. A switch that is on also has a check mark | The state for a screen reader is `aria-pressed`, `aria-checked` or a checked `input` |
| Current | A fill of `--s-color-accent` and text of `--s-color-on-accent` | `aria-current`. Only one item of a group is current |
| Off | A fill of `--s-color-surface`, text of `--s-color-text-muted`, an edge of `--c-shape-line-thin` in `--s-color-line-soft`, no shadow | See [Off](#off). Not drawn |
| Busy | The control keeps its size and its place. Its label changes to a text that ends with "…" ("Signing in…") | See [Busy](#busy). Not drawn |
| Error | An edge of `--c-color-wrong-text`, and a text with the alert icon below the control | The text says what to do. `aria-describedby` joins it to the control |

### Off

1. Do not turn a main action off to say "not yet". The action stays on, and a press gives a message. Example: "Check" with no answer gives "Choose an answer." in `--c-color-wrong-text`. The message is in a polite status region, so a screen reader says it. On a lesson step, that region is in the action bar, above the buttons. The focus stays on the control. 2 parts of a typed step have their own rule for the place of the message and for the place of the focus. On a step with the on-screen keys, the message is directly after the answer field, and the focus goes to the field ([Typed answer](input.md#typed-answer), rule 5). The [retype after a miss](feedback.md#retype-after-a-miss) has its own status region and its own table for the focus.
2. Use the off state only when an action cannot apply: a key that the composition rules do not accept, or a field that is read-only.
3. An off control has `aria-disabled="true"`. It stays in the tab order, and a press does nothing. It does not use the `disabled` attribute, because a screen reader user then cannot find it.
4. The off look keeps 4.5:1 for its text (pair 5).
5. With forced colors, the text and the edge of an off control are `GrayText` ([Forced colors](../color/README.md#forced-colors), rule 13). Thus an off control does not look like a control that is on.

### Busy

1. A press that waits for the network makes the control busy: sign in, send a report, save.
2. The label names the action: "Signing in…", "Sending…". The app has these texts today.
3. The control keeps the focus. A second press does nothing. The control has `aria-disabled="true"` while it is busy.
4. No spinner turns without end ([Motion](../motion.md#rules)). A busy control has no motion.
5. If the wait ends with an error, the error text shows near the control, and the control is at rest again. The focus moves as rule 5 of [Text field](input.md#text-field) says.
6. A screen reader does not say a change of the label of the control that has the focus. Thus the busy text is also in a polite [status line](feedback.md#status-line). The sign-in form of the app does this today.

## Icons

1. An icon is a line drawing on a grid of 24 units. The line is `--c-icon-line` wide (2 units), with round ends and round joins. It has no fill.
2. The color is `currentColor`. An icon takes the color of the text beside it, or `--s-color-accent-text` for the icon of an action.
3. **Each icon has words beside it.** If a control has no room for words (the close button of a lesson, a function key), it has an accessible name.
4. An icon is `aria-hidden="true"`. The words carry the meaning.
5. The 2 exceptions to rule 1 are filled: the small flower of the skin (a decoration) and the done mark on a tile, which has a line of 3 units.
6. The mockups have 34 icons: check, cross, info, alert, search, help, settings, user, speaker, next, down, up, back, review, offline, clock, update, book, chart, path, sun, grid, target, speech, pen, backspace, enter, hide keyboard, stop, calendar, spark, keyboard, list and globe.
7. A new icon obeys rules 1 to 4. It is a new drawing of this project. Do not copy the icon of another product.
8. An icon is an SVG symbol in the app shell. It is not a font and not an image file from outside.
9. An arrow or a chevron mirrors in a right-to-left language. A check mark, the speaker and a digit do not.

## How a new component enters

1. Look for the component in this chapter. Use it if it does the job.
2. If a variant is necessary, add the variant to the component. Do not make a copy with another name.
3. A new component is a change of the standard ([chapter 16](../changing-the-standard.md)). Its text gives the structure, the tokens, each state of the table above, the name for a screen reader and the forced-colors look.
4. The `accessibility` agent reviews it before a builder builds it.
