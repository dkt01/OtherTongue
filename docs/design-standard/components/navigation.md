# 7. Components: navigation

The places and the page templates are in [Layout and navigation](../layout-navigation.md). This file gives the parts.

## Top bar

| Part | Value |
| --- | --- |
| Layout | A row that wraps. Gap `--c-space-1`. Padding `--c-space-2` and `--c-space-3` on a phone, `--c-space-3` and `--c-space-8` on desktop |
| Phone | The logo tile at the left. Then the chips of stage 2, if they are on. Then "Help" at the right |
| Desktop | The chips and "Help", at the right. The logo tile and the app name are in the rail |
| Fill | None: the page color |

The top bar has no page title. The page title is the `h1` of the page.

## Logo tile

| Part | Value |
| --- | --- |
| Size | `--c-size-logo` wide and high |
| Shape | `--c-shape-radius-small`. Turned 6 degrees to the left |
| Colors | Fill `--s-color-accent`. Letter `--s-color-on-accent` |
| Letter | The letter of the skin (`s-motif-letter`), in `--s-script-font`, 1.5 rem, weight 700 |

1. The letter is a decoration: `aria-hidden="true"`. The app name is text beside it or text for a screen reader.
2. With 2 languages or more, the tile is a button: see [The active language](../layout-navigation.md#the-active-language). The button is `--c-size-target` or more. The name of the language is below the tile in `--c-type-size-micro`, `--c-type-weight-control`. A round arrow mark is at the lower right of the tile.
3. On a festival day, the badge of the festival is at the upper right of the tile ([Motifs](../motifs.md#slots)). It is not a control. It is on each page that shows the tile. A task page and the review portal have no badge ([Festivals](../festivals.md#rules), rule 6).

## Place bar and rail

A `nav` with the name "Main". Each place is an `a`.

| Part | Phone: bar | Desktop: rail |
| --- | --- | --- |
| Box | Fill `--s-color-card`. Top edge of `--c-shape-line` in `--s-color-line-soft`. Padding `--c-space-1` and `--c-space-2` | Fill `--s-color-card`. Right edge of `--c-shape-line` in `--s-color-line-soft`. Width `--c-layout-width-rail`. Padding `--c-space-5` and `--c-space-3` |
| Place | Equal width. Smallest height `--c-size-control-large`. The icon is above the label | Smallest height `--c-size-control`. The icon is beside the label, with a gap of `--c-space-3` |
| Label | `--c-type-size-label`, `--c-type-weight-control` | `--c-type-size-lead`, `--c-type-weight-control` |
| Icon | `--c-icon-size-place` | The same |
| Shape | `--c-shape-radius-medium` | The same |

| State | Fill | Text |
| --- | --- | --- |
| Other | None | `--s-color-text-muted` |
| Current | `--s-color-accent` | `--s-color-on-accent` |

1. The icon of the Script place is a letter of the script, in `--s-script-font` at 1.25 rem and weight 700.
2. The second line of "You" is the sync state, in `--c-type-size-micro`. A person with no account has no sync state: the line is "This device", with no icon ([Use without an account](../patterns/guest-mode.md#the-sign-that-the-progress-is-on-this-device-only)). 2 sync states of the app need the learner: "Sign in" (the session ended) and "Update needed" (the app is too old to sync). For these 2 states, an icon is before the words: the alert icon for "Sign in", and the update icon for "Update needed". They are the icons of these states in the sync panel of Settings. The icon is `--c-icon-size-text`. It has the color of the words, and it is a decoration: the name of the place does not change ([Icons](README.md#icons), rules 2 and 4). No other sync state has an icon. A sync state gives the place no fill, no edge and no color: the place has only the 2 states of the table above.
3. With 200% text on a narrow phone, the bar can use 2 rows. It does not scroll sideways.
4. With forced colors, the current place has `Highlight`, `HighlightText` and an underline of 3 px.
5. Motion: the mark of the current place grows from 88% ([Motion](../motion.md#named-motions)).

## Help button

| Part | Value |
| --- | --- |
| Element | `a` |
| Size | `--c-size-target` wide and high or more |
| Content | The help icon (`--c-icon-size-control`) above the word "Help" (`--c-type-size-micro`, `--c-type-weight-control`) |
| Shape | `--c-shape-radius-small` |
| Current | Fill `--s-color-accent-soft`, with an inner edge of `--c-shape-line` in `--s-color-accent` |

## Way back

A quiet button with the back icon, as the first item of a detail page: "Back to the path", "Back to results", "Back to You", "Back to Learn". The label names the page that it goes to.

## Step header

The header of a lesson step and of a review item.

| Part | Value |
| --- | --- |
| Layout | A row that wraps. Gap `--c-space-3`. Padding `--c-space-2` and `--c-space-3` on a phone |
| Close button | A round `button`, `--c-size-control` wide and high. Fill `--s-color-card`, edge of `--c-shape-line` in `--s-color-line`. The cross icon. Name: "Leave lesson" |
| Progress | [Progress bar](learning.md#progress-bar) of `--c-size-bar-strong`, with the name "Lesson progress: step 5 of 9 reached" |
| Step count | "Step 5 of 9", in `--c-type-size-small`, `--c-type-weight-control`, `--s-color-text-muted` |
| Short review | The text "Short review · 4 of 10", 10 segments, and the button "Done for now" in place of the close button |

The lesson start and the lesson end have the close button or no header. They have no progress bar.

## Skip link

1. "Skip to main content" is the first link of each page. It shows when it has the focus.
2. "Skip to places" is the first link of a main page when the place bar is not pinned ([Pinned parts](../layout-navigation.md#pinned-parts)). It shows when it has the focus, at the upper left of the page. It moves the focus to the first place of the bar.
3. Each skip link is a link that has the look of a button of the variant "Second", so its text has 4.5:1 or more.
4. "Skip the word list" is the link before the first letter heading of the [dictionary word list](content.md#dictionary-word-list). It shows when it has the focus. It moves the focus to the first control after the last word of the list. Thus a keyboard user does not go through each word to get to the parts below the list. The list of all words has one tab stop for each word, and one for each letter heading.

## Sheet "Your languages"

The sheet shows when the learner presses the logo tile with 2 languages or more. It is a [sheet](feedback.md#sheet-and-side-panel).

| Part | Value |
| --- | --- |
| Title | "Your languages" |
| Rows | One row for each language: the name in its own script with its `lang`, the name in English, and 2 plain counts: "15 of 113 lessons done · 12 items due" |
| Text | "Choose a language, then press “Switch language”. Nothing changes before that." |
| Selection | The rows are a radio group. The arrow keys move the selection only |
| Action | The button "Switch language" changes the language. A change of the radio button does not |
| Script type | Each name has the script type of its own language ([Layers](../layers.md#how-each-layer-applies)) |

Below the button, 2 short texts say what changes with the language (the colors, the letter on the logo tile, the flower) and what stays (the path, the pages, the buttons, and the progress in each language).

When the language changes, the focus goes to the title of the home page of the new language.

The mockup also draws a button "Add a language". The page that it opens is **not in this version**.
