# Token reference: each token

<!-- Generated file. Do not edit it. Run `npm run tokens:generate` (docs/building.md, "Design token data"). -->

- **Version of the design standard:** 14 (2026-12-31). [Change log](../changing-the-standard.md#change-log).

This file lists each design token. The source is `packages/design-tokens/tokens/tokens.json`. A value "Skin" or "Festival skin" means that the skin gives the value: see [the skin `te`](skin-te.md).

## Color

| Token | Owner | Light | Dark | Forced colors | Use |
| --- | --- | --- | --- | --- | --- |
| `--s-color-bg` | Skin | Skin | Skin | `Canvas` | The page |
| `--s-color-surface` | Skin | Skin | Skin | `Canvas` | A side surface: a tip box, the keyboard panel, a loading block |
| `--s-color-card` | Skin | Skin | Skin | `Canvas` | A card, a tile, the fill of a control, the place bar |
| `--s-color-text` | Skin | Skin | Skin | `CanvasText` | Text |
| `--s-color-text-muted` | Skin | Skin | Skin | `CanvasText` | Second-level text: a meaning, a hint, a count, a place that is not current |
| `--s-color-line` | Skin | Skin | Skin | `CanvasText` | The edge of a control and of an open tile. The path line to a lesson that is not done |
| `--s-color-line-soft` | Skin | Skin | Skin | `CanvasText` | A rule between rows. The edge of a quiet card |
| `--s-color-accent` | Skin | Skin | Skin | `Highlight` | The main button, the next-lesson card, the current place, a progress fill, the edge of a selected or done item, the done path line |
| `--s-color-on-accent` | Skin | Skin | Skin | `HighlightText` | Text and icons on `--s-color-accent` |
| `--s-color-accent-text` | Skin | Skin | Skin | `CanvasText` | Text in the main hue: a quiet button, a link, a kicker, the icon of an action |
| `--s-color-accent-soft` | Skin | Skin | Skin | `Canvas` | The fill of a selected item and of a done tile. The prompt box. A unit header |
| `--s-color-track` | Skin | Skin | Skin | `Canvas` | The empty part of a progress bar. A dot that is not done |
| `--s-color-second` | Skin | Skin | Skin | `CanvasText` | The color of the script: the next-lesson card of the Script place, and text in the second hue |
| `--s-color-second-soft` | Skin | Skin | Skin | `Canvas` | A unit header |
| `--s-color-deco` | Skin | Skin | Skin | `Canvas` | Decoration only: the lesson-end drawing, the small flower |
| `--s-color-deco-2` | Skin | Skin | Skin | `Canvas` | Decoration only: the second ring of the lesson-end drawing |
| `--s-color-deco-line` | Skin | Skin | Skin | `CanvasText` | Decoration only: the outlines of the lesson-end drawing |
| `--s-color-deco-soft` | Skin | Skin | Skin | `Canvas` | A unit header. The note for a new feature |
| `--s-color-key-fn` | Skin | Skin | Skin | `ButtonFace` | The fill of a function key |
| `--s-color-accent-faint` | Skin | Skin | Skin | `Canvas` | Decoration only: the drawing on the next-lesson card (the letter of the skin, or the festival drawing) |
| `--s-color-second-faint` | Skin | Skin | Skin | `Canvas` | Decoration only: the drawing on the next-lesson card of the Script place |
| `--s-color-shadow` | Skin | Skin | Skin | None | The near layer of `--c-elev-card` |
| `--s-color-shadow-2` | Skin | Skin | Skin | None | The wide layer of `--c-elev-card` |
| `--s-color-shadow-3` | Skin | Skin | Skin | None | The shadow of the main button, `--c-elev-action` |
| `--c-color-ok` | Core | `#0F5132` | `#CFF7DE` | `CanvasText` | Text, icon and edge of "right" |
| `--c-color-ok-fill` | Core | `#DDF5E6` | `#123F27` | `Canvas` | The fill of "right" |
| `--c-color-wrong` | Core | `#7A1F1F` | `#FFD9D4` | `CanvasText` | Text, icon and dashed edge of a wrong answer |
| `--c-color-wrong-fill` | Core | `#FDE8E4` | `#5C1A1A` | `Canvas` | The fill of a wrong answer |
| `--c-color-wrong-text` | Core | `#A8201A` | `#FFB3AA` | `CanvasText` | Error text on the page or on a card |
| `--c-color-draft` | Core | `#6B4300` | `#FFE49A` | `CanvasText` | Text, icon and dashed edge of "draft" and "take care" |
| `--c-color-draft-fill` | Core | `#FFF1CC` | `#4A3508` | `Canvas` | The fill of "draft" |
| `--c-color-focus` | Core | `#0B6B74` | `#FFCB52` | `CanvasText` | The focus ring |
| `--c-color-scrim` | Core | `#0000008C` | `#0000008C` | `Canvas` | The layer between a sheet and the page |
| `--f-color-1` | Festival | Festival skin | Festival skin | Not used: the drawing is hidden | Festival decoration only |
| `--f-color-2` | Festival | Festival skin | Festival skin | Not used: the drawing is hidden | Festival decoration only |
| `--f-color-3` | Festival | Festival skin | Festival skin | Not used: the drawing is hidden | Festival decoration only |

## Type for Latin text

| Token | Owner | Value | Use |
| --- | --- | --- | --- |
| `--c-type-font` | Core | `ui-rounded, 'SF Pro Rounded', 'Nunito', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif` | Each Latin text |
| `--c-type-size-micro` | Core | `0.75rem` | The label of the Help button. The second line of a place label. The name of the language below the logo tile |
| `--c-type-size-label` | Core | `0.8125rem` | Tag, kicker, place label on a phone, key with a word |
| `--c-type-size-meta` | Core | `0.875rem` | A line of facts below a title. A column head. The button "Report a problem" |
| `--c-type-size-small` | Core | `0.9375rem` | Hint, helper line of a tile, step count |
| `--c-type-size-body` | Core | `1rem` | Body text. Button |
| `--c-type-size-lead` | Core | `1.0625rem` | Large button. Unit title. Place label on desktop. The first line of the home page of a new learner |
| `--c-type-size-section` | Core | `1.125rem` | Section title (`h2`). Quiz choice. The app name |
| `--c-type-size-strong` | Core | `1.25rem` | Romanization of a word card. A count. The title of a result |
| `--c-type-size-heading` | Core | `1.375rem` | Lesson title. Romanization of a headword. The title of the festival notice |
| `--c-type-size-step` | Core | `1.5rem` | The task of a lesson step ("Choose the meaning"). Romanization of the large word |
| `--c-type-size-question` | Core | `1.75rem` | A prompt in Latin text. A large count |
| `--c-type-size-title` | Core | `1.875rem` | Page title (`h1`) |
| `--c-type-leading-title` | Core | `1.2` | Page title, task, micro label |
| `--c-type-leading-heading` | Core | `1.25` | Lesson title, button, chip, prompt |
| `--c-type-leading-section` | Core | `1.3` | Section title |
| `--c-type-leading-dense` | Core | `1.35` | Banner, helper line of a tile |
| `--c-type-leading-body` | Core | `1.5` | Body text |
| `--c-type-weight-body` | Core | `400` | Body text |
| `--c-type-weight-meta` | Core | `500` | A line of facts. A helper line of a tile |
| `--c-type-weight-emphasis` | Core | `600` | Chip, quiet button, banner, error text |
| `--c-type-weight-strong` | Core | `700` | Romanization, section title, tag, label of a field |
| `--c-type-weight-control` | Core | `800` | Button, place label, unit title, lesson title, kicker, tile title |
| `--c-type-weight-title` | Core | `900` | Page title, task, a count, the app name |

## Script type

| Token | Owner | Value | Use |
| --- | --- | --- | --- |
| `--s-script-font` | Skin | Skin | Font stack |
| `--s-script-scale` | Skin | Skin | Size factor for the top sizes. A script with wide glyphs has less than 1 |
| `--s-script-size-min` | Skin | Skin | The smallest size of script text. It is the size of running text |
| `--s-script-leading` | Skin | Skin | Line height of script text |
| `--s-script-cluster` | Skin | Skin | The mean width of one cluster, in em |
| `--c-script-size-field` | Core | `1.625rem` | The typed answer in its field |
| `--c-script-size-list` | Core | `1.875rem` | A word in a list. The word of a tile |
| `--c-script-size-grid` | Core | `2.5rem` | A word in a grid. The word of a small word card. The name of a festival in its note |
| `--c-script-size-card` | Core | `2.75rem` | The word of the next-lesson card |
| `--c-script-size-hero` | Core | `4rem` | The one large word of a step. The headword of a dictionary entry |

## Space

| Token | Owner | Value | Use |
| --- | --- | --- | --- |
| `--c-space-1` | Core | `0.25rem` | Gap between a word and its helper line. Gap between keys |
| `--c-space-2` | Core | `0.5rem` | Gap between an icon and its label. Gap between chips |
| `--c-space-3` | Core | `0.75rem` | Padding of a small box. Gap between the rows of a group |
| `--c-space-4` | Core | `1rem` | Padding of a card and of a page on a phone. Gap between cards |
| `--c-space-5` | Core | `1.25rem` | Padding of the large word card |
| `--c-space-6` | Core | `1.5rem` | Gap between the sections of a page |
| `--c-space-8` | Core | `2rem` | Padding of a page on desktop. Gap between 2 columns |
| `--c-space-12` | Core | `3rem` | Padding of the sign-in panel on desktop |

## Size

| Token | Owner | Value | Use |
| --- | --- | --- | --- |
| `--c-size-target` | Core | `2.75rem` | The smallest width and height of a control: 44 px at 100% text |
| `--c-size-target-portal` | Core | `3rem` | The smallest width and height of a control in the review portal: 48 px |
| `--c-size-control` | Core | `3rem` | Smallest height of a button and a text field. The round close button |
| `--c-size-control-large` | Core | `3.5rem` | Large button, play button of a word card, place button on a phone, typed answer field, result row |
| `--c-size-choice` | Core | `4rem` | Smallest height of a quiz choice and of an open unit header |
| `--c-size-key` | Core | `2.5rem` | Height of a key in a panel with more than 4 key rows on a phone (On-screen keys) |
| `--c-size-check` | Core | `1.375rem` | Check box and radio button |
| `--c-size-logo` | Core | `2.5rem` | The logo tile |
| `--c-size-mark` | Core | `1.75rem` | The round "done" mark on a tile |
| `--c-size-bar-thin` | Core | `0.5rem` | Progress bar in a unit header. Review segments |
| `--c-size-bar` | Core | `0.625rem` | Progress bar. Step dots |
| `--c-size-bar-strong` | Core | `0.875rem` | Progress bar in the header of a lesson step |

## Shape

| Token | Owner | Value | Use |
| --- | --- | --- | --- |
| `--c-shape-radius-card` | Core | `22px` | Card, tile, unit header, quiz choice, sheet (top corners) |
| `--c-shape-radius-medium` | Core | `18px` | Place button of the bar and the rail |
| `--c-shape-radius-small` | Core | `14px` | Text field, banner, small box, logo tile, Help button |
| `--c-shape-radius-key` | Core | `12px` | Key |
| `--c-shape-radius-control` | Core | `999px` | Button: a pill |
| `--c-shape-radius-chip` | Core | `999px` | Chip, tag, switch, progress bar: a pill |
| `--c-shape-line-thin` | Core | `1px` | A rule between rows. The edge of a quiet card. The edge of a key |
| `--c-shape-line` | Core | `2px` | The edge of a control, a tile and a card with weight |
| `--c-shape-line-strong` | Core | `3px` | The edge of the "Next" tile and of the open portal card. The path line. The top edge of a result |
| `--c-shape-focus-width` | Core | `3px` | Width of the focus ring |
| `--c-shape-focus-gap` | Core | `2px` | Gap between a control and its focus ring |

## Elevation

| Token | Owner | Value | Forced colors | Use |
| --- | --- | --- | --- | --- |
| `--c-elev-card` | Core | `0 2px 0 var(--s-color-shadow), 0 10px 24px var(--s-color-shadow-2)` | `none` | Card, next-lesson card, large word card |
| `--c-elev-action` | Core | `0 6px 16px var(--s-color-shadow-3)` | `none` | Main button |

## Layout

| Token | Owner | Value | Use |
| --- | --- | --- | --- |
| `--c-layout-width-columns` | Core | `20rem` | The path has 2 columns only if its box has this width or more |
| `--c-layout-width-task` | Core | `36rem` | Largest width of a lesson step and of the action bar content |
| `--c-layout-width-page` | Core | `44rem` | Largest width of a page with one column, and of the keyboard on desktop |
| `--c-layout-width-head` | Core | `52rem` | Largest width of the header of a lesson step on desktop |
| `--c-layout-width-form` | Core | `34rem` | Largest width of a sign-in form on desktop |
| `--c-layout-width-text` | Core | `40rem` | Largest width of a paragraph of a culture note |
| `--c-layout-width-rail` | Core | `14rem` | Width of the rail |
| `--c-layout-width-side` | Core | `19rem` | Width of the side column of the home page |
| `--c-layout-width-sheet` | Core | `26rem` | Width of a side panel on desktop |
| `--s-layout-path-columns` | Skin | Skin | The count of tile columns on a phone |

### Breakpoints

A breakpoint is not a custom property. A style file writes the value.

| Breakpoint | Value | Use |
| --- | --- | --- |
| `desktop` | `48rem` | From this width, the app has the rail. Below it, the app has the place bar at the bottom edge |
| `wide` | `60rem` | From this width, the home page has its side column. Not drawn |

## Icons

| Token | Owner | Value | Use |
| --- | --- | --- | --- |
| `--c-icon-size-text` | Core | `1.25em` | An icon in a line of text or in a button |
| `--c-icon-size-control` | Core | `1.25rem` | The icon of the Help button |
| `--c-icon-size-place` | Core | `1.375rem` | The icon of a place. The icon of a notice |
| `--c-icon-size-large` | Core | `1.5rem` | The icon of a line in the list of gains |
| `--c-icon-line` | Core | `2` | Line width, on the grid of 24 units |

## Motion

| Token | Owner | Value | Use |
| --- | --- | --- | --- |
| `--c-motion-press` | Core | `110ms` | A pressed control changes size |
| `--c-motion-press-scale` | Core | `0.94` | The size of a pressed control: 6% smaller |
| `--c-motion-quick` | Core | `140ms` | A small change of one control: a selection, a check mark |
| `--c-motion-tab` | Core | `260ms` | A change of place |
| `--c-motion-open` | Core | `340ms` | A page opens or closes: a lesson from the path, the return to the path |
| `--c-motion-leave` | Core | `160ms` | The old page fades out |
| `--c-motion-leave-tab` | Core | `0ms` | The old place goes away at once |
| `--c-motion-leave-step` | Core | `160ms` | The old step goes out |
| `--c-motion-step` | Core | `280ms` | A new step or a new word card comes in |
| `--c-motion-result` | Core | `300ms` | The result bar comes up |
| `--c-motion-grow` | Core | `450ms` | A progress fill moves to its new length |
| `--c-motion-sheet` | Core | `320ms` | A sheet opens |
| `--c-motion-leave-sheet` | Core | `200ms` | A sheet closes |
| `--c-motion-stagger` | Core | `45ms` | The unit of delay between parts of one motion |
| `--c-motion-shift` | Core | `48px` | The distance of a step that comes in or goes out |
| `--c-motion-pop` | Core | `420ms` | A mark grows in with a spring |
| `--c-motion-end` | Core | `560ms` | One part of the lesson-end drawing opens |
| `--c-motion-end-gap` | Core | `45ms` | The unit of delay between parts of the lesson-end drawing |
| `--c-motion-load` | Core | `480ms` | One beat of a loading block |
| `--c-motion-fade` | Core | `120ms` | The one fade of reduced motion |

## Easing

| Token | Owner | Value | Use |
| --- | --- | --- | --- |
| `--c-ease-enter` | Core | `cubic-bezier(0.2, 0.8, 0.2, 1)` | A part comes in or changes size |
| `--c-ease-exit` | Core | `cubic-bezier(0.4, 0, 1, 1)` | A part goes out |
| `--c-ease-pop` | Core | `cubic-bezier(0.34, 1.56, 0.64, 1)` | The small spring: a part that the learner must see |
| `--c-ease-fade` | Core | `linear` | A change of opacity only |
| `--c-ease-both` | Core | `cubic-bezier(0.42, 0, 0.58, 1)` | The beat of a loading block |
