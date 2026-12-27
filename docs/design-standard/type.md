# 5. Type

The app has 2 kinds of text:

- **Latin text:** the interface in English, and romanization. Core owns its type.
- **Script text:** text in the language that the learner studies. The language skin owns its type, and core owns the top sizes.

Each element that has script text has the `lang` of that language (`lang="te"`). Romanized text has the `Latn` tag (`lang="te-Latn"`). The style sheet selects the type with `:lang()` ([Layers](layers.md#how-each-layer-applies)).

## Type for Latin text

### Font

| Token | Value | Use |
| --- | --- | --- |
| `--c-type-font` | `ui-rounded, 'SF Pro Rounded', 'Nunito', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif` | Each Latin text |

The app hosts no Latin font ([ADR-0003](../adr/0003-telugu-fonts.md), question Q6). Each name in the stack is a font of the device. So the text is rounder on an Apple device than on Windows or Android. A hosted Latin font is open: [D10](changing-the-standard.md#open-decisions).

### Sizes

| Token | Value | Use |
| --- | --- | --- |
| `--c-type-size-micro` | 0.75rem | The label of the Help button. The second line of a place label. The name of the language below the logo tile |
| `--c-type-size-label` | 0.8125rem | Tag, kicker, place label on a phone, key with a word |
| `--c-type-size-meta` | 0.875rem | A line of facts below a title. A column head. The button "Report a problem" |
| `--c-type-size-small` | 0.9375rem | Hint, helper line of a tile, step count |
| `--c-type-size-body` | 1rem | Body text. Button |
| `--c-type-size-lead` | 1.0625rem | Large button. Unit title. Place label on desktop. The first line of the home page of a new learner |
| `--c-type-size-section` | 1.125rem | Section title (`h2`). Quiz choice. The app name |
| `--c-type-size-strong` | 1.25rem | Romanization of a word card. A count. The title of a result |
| `--c-type-size-heading` | 1.375rem | Lesson title. Romanization of a headword. The title of the festival notice |
| `--c-type-size-step` | 1.5rem | The task of a lesson step ("Choose the meaning"). Romanization of the large word |
| `--c-type-size-question` | 1.75rem | A prompt in Latin text. A large count |
| `--c-type-size-title` | 1.875rem | Page title (`h1`) |

The smallest text is 0.75 rem (12 px at 100%). Do not use it for a sentence.

### Line heights

| Token | Value | Use |
| --- | --- | --- |
| `--c-type-leading-title` | 1.2 | Page title, task, micro label |
| `--c-type-leading-heading` | 1.25 | Lesson title, button, chip, prompt |
| `--c-type-leading-section` | 1.3 | Section title |
| `--c-type-leading-dense` | 1.35 | Banner, helper line of a tile |
| `--c-type-leading-body` | 1.5 | Body text |

### Weights

| Token | Value | Use |
| --- | --- | --- |
| `--c-type-weight-body` | 400 | Body text |
| `--c-type-weight-meta` | 500 | A line of facts. A helper line of a tile |
| `--c-type-weight-emphasis` | 600 | Chip, quiet button, banner, error text |
| `--c-type-weight-strong` | 700 | Romanization, section title, tag, label of a field |
| `--c-type-weight-control` | 800 | Button, place label, unit title, lesson title, kicker, tile title |
| `--c-type-weight-title` | 900 | Page title, task, a count, the app name |

### Rules

1. A kicker is upper case with a letter spacing of 0.06 em. No other text is upper case. The one exception to this letter spacing is the kicker of the next-lesson card: it has 0.02 em, as the mockups draw it ([Learning](components/learning.md#next-lesson-card)).
2. The page title has a letter spacing of −0.01 em. Each other text has none.
3. Romanization is Latin text. It is `--c-type-weight-strong` where it is the reading of a word, so that it is clear beside the meaning.
4. Latin text in a title or a table cell can break inside a long word (`overflow-wrap: anywhere`). Script text never does. 2 buttons also have this break. The first is "Read about …" in the festival notice, for a long English name of a festival. A soft hyphen in the name is the first choice there ([The notice](festivals.md#the-notice), rule 8). The second is the audio button of a greeting, for a long word of the romanization in its label ([Audio button](components/actions.md#audio-button), rule 3).
5. No text is in an image. An icon is not text.

## Script type

### The 5 values of a skin

Each language skin gives 5 values. A component reads only these values. So a new script needs no new component.

| Token | Meaning | Telugu |
| --- | --- | --- |
| `--s-script-font` | Font stack | `'Noto Sans Telugu', 'Nirmala UI', 'Gautami', sans-serif` |
| `--s-script-scale` | Size factor for the top sizes. A script with wide glyphs has less than 1 | 1 |
| `--s-script-size-min` | The smallest size of script text. It is the size of running text | 1.375rem |
| `--s-script-leading` | Line height of script text | 1.8 |
| `--s-script-cluster` | The mean width of one cluster, in em | 1.3 |

The values of the other languages are in [the outlines](skins/outlines.md#script-type). The Telugu values are binding: [ADR-0003](../adr/0003-telugu-fonts.md) fixes the font stack and a line height of 1.8 or more.

### Script sizes

Core owns the top sizes. The size of a text is the top size times `--s-script-scale`, never less than `--s-script-size-min`.

| Token | Value | Use | Size in a narrow box |
| --- | --- | --- | --- |
| `--s-script-size-min` | Skin | Running text, a word in a button, a key | No change. The exception is the glyph of a key: the key width caps it ([Input](components/input.md#rules)) |
| `--c-script-size-field` | 1.625rem | The typed answer in its field | No change |
| `--c-script-size-list` | 1.875rem | A word in a list. The word of a tile | 12% of the box width |
| `--c-script-size-grid` | 2.5rem | A word in a grid. The word of a small word card. The name of a festival in its note | 16% of the box width |
| `--c-script-size-card` | 2.75rem | The word of the next-lesson card | 13% of the box width |
| `--c-script-size-hero` | 4rem | The one large word of a step. The headword of a dictionary entry | 18% of the box width, or the fit rule |

Rules:

1. Script text is larger than the Latin text near it.
2. Script text has a weight from 400 to 700 only. The Telugu font has no other weight (ADR-0003). Running text is 500. A word of a tile or a card is 600. The logo letter is 700.
3. `--c-script-size-hero` is 4 rem. Before stage 0, the app had `--te-huge` at 4.5 rem. Stage 0 kept that value under the new name. Bead OtherTongue-cdta.11 put the generator output into the 2 token files ([ADR-0021](../adr/0021-design-token-architecture.md), section 2.3). That output changed the value to 4 rem. The beads of stage 1 read each token group. They must not edit the token files (ADR-0021, section 2.2, rule 4).

### The fit rule

A large word takes its size from its box.

1. Count the clusters of the longest word of the text. A cluster is a user-perceived character (`Intl.Segmenter`, granularity `grapheme`). It is not a code point.
2. Size = box width ÷ (count of clusters × `--s-script-cluster`).
3. The size is never more than the top size, and never less than `--s-script-size-min`.
4. For the word of a tile, the box width is the tile width less the side paddings and the edges of the tile.
5. If the word is wider than its box at `--s-script-size-min`, rule 4 of [the wrap rule](#the-wrap-rule) applies. For a word in a link or a button, rule 5 of the wrap rule applies: the size goes below `--s-script-size-min` until the word fits ([L6](changing-the-standard.md#answered-decisions)).

The component gives the count to the style sheet with `element.style.setProperty()`. It does not use a `style` attribute in markup.

A cluster width is a measured value. The designer measured the values of the mockups with the fonts of one Windows computer. Each real font needs its own measure ([Add a language](add-a-language.md)).

### The wrap rule

1. A line breaks only between words. A word is never split: script text has `overflow-wrap: normal` and `word-break: normal`.
2. A phrase goes on 2 lines of whole words before its size goes down.
3. If a script has no spaces (Japanese), the content marks the words, and a line breaks only between marked words.
4. If one word is wider than its box at the smallest size, the box scrolls sideways for that word only. The box then takes the focus (`tabindex="0"`), so a keyboard user can scroll it. No mockup has such a word at 100% text. This rule does not apply to a word in a link or a button: rule 5 applies.
5. **In a link or a button, the box of the word does not scroll.** A box in a link or a button cannot take the focus, so a keyboard user cannot scroll it. The size of the word goes below `--s-script-size-min` until the word fits. The word stays whole. The human selected the answer "Shrink to fit" for this case on 2026-12-23: [L6](changing-the-standard.md#answered-decisions). The text of that choice has the limit: "Designer proposal, accessibility liked it: shrink the word until it fits, never below its size at 100% text." The build reads the rule as a rule for each text size, also for 100% text: the word gets smaller until it fits, and its size at 200% text is never below its size at 100% text. Example: a long word of a tile, at 200% text on a narrow phone, or at 100% text in a path of 2 columns. The component measures the word and gives the size to the style sheet with `element.style.setProperty()`. The code has no check for the limit: it makes the word smaller until the word fits. The limit holds because a tile is not narrower at 200% text than at 100% text (rule 2 of [Large text and 200%](#large-text-and-200)), so a word is not wider than its tile at the limit.

### Large text and 200%

**A script word at 200% text is never smaller than the same word at 100% text** (WCAG 1.4.4). The smallest script text and each Latin text grow to 200%. A large word (30 px or more) takes its size from its box, so it can grow by less than 200%. This keeps a word whole. An on-screen key is the one other case with a capped size: the key width caps its glyph and its label. Each one is still never smaller than at 100% text ([Input](components/input.md#rules)).

1. The top sizes and `--s-script-size-min` are in rem, so they grow with the text.
2. The box of a large script word is not narrower at 200% text than at 100% text. So each side padding between the window edge and the word keeps its 100% value, in px. This covers these paddings: the page, the card, the tile or row that holds the word, and the side padding that the fit rule subtracts. Use `min(var(--c-space-4), 16px)` for such a padding. A tile has `--c-space-3` at its sides, so it uses `min(var(--c-space-3), 12px)`. The top and bottom paddings grow with the text.
3. If the word then does not fit in its box, rule 4 of [the wrap rule](#the-wrap-rule) applies. The size does not go down. The one exception is a word in a link or a button: rule 5 of the wrap rule applies.
4. The build tests this rule: test 7 of [Accessibility](accessibility.md#tests).

The first form of this rule let the side paddings grow with the text. A large word then got smaller at 200% text: 64 px became 47.7 px for the one large word of a step in a window of 320 px. The `accessibility` agent did not accept that rule in panel run 1 of PR 490 (2026-12-23): [L3](changing-the-standard.md#answered-decisions).

### Line height of large script text

**Open: needs an ADR ([A5](changing-the-standard.md#open-decisions)).** ADR-0003 says: "Set `line-height` to 1.8 or more for Telugu text." The mockups draw large Telugu words with less:

| Text | Line height in the mockups |
| --- | --- |
| A word in a list (30 px) | 1.8 |
| A headword, the one large word of a step (40 px and 64 px) | 1.7 |
| The word of a tile (22 to 30 px) | 1.5 |
| The word of the next-lesson card (44 px) | 1.35 |
| A word in a button | 1.5 |
| A key | 1.2 |

The proposal: a text of 30 px or more, and a box that always has one line (a button, a key), can use `--s-script-leading` less 0.1, and not less than 1.45. A key can use 1.2. Reason: the tall vowel signs have room at these sizes, and a tile with 1.8 is taller than the mockup shows.

**Until an ADR changes the rule, the build uses `--s-script-leading` for each script text.** This includes a key. The app today has a line height of 1.8 for the glyph of a key ([keyboard spec](../specs/keyboard.md), section 7.5). The 1.2 of the mockups is not built.

In each case, a box that holds script text has no fixed height and does not hide its overflow. A tile, a chip and a card take their height from the text plus the padding.

## Text of the interface in another language

The interface is in English. A translated interface is not in this version: [D18](changing-the-standard.md#open-decisions). The rules that prepare for it are in [Words](words.md#text-budgets).
