# The place "You" when the sync needs the learner (OtherTongue-cdta.66)

Date: 2027-01-01. These options start from [design standard](../../docs/design-standard/README.md) version 16. No file of the app and no file of the standard changes in this step.

## Decision

On 2027-01-01 the human selected option C: "I agree with C". Design standard version 18 records it in [Place bar and rail](../../docs/design-standard/components/navigation.md#place-bar-and-rail). The text below is as it was before the choice.

## The question

The place "You" shows the sync state as the second line of its label. 2 sync states need the learner: "Sign in" (the session ended) and "Update needed" (the app is too old to sync). For these 2 states, `apps/web/src/lib/path/path.css` gives the place a fill and an edge in the colors of "draft, take care" (`.path .place.warn`). [Place bar and rail](../../docs/design-standard/components/navigation.md#place-bar-and-rail) lists 2 states of a place, "Other" and "Current", and no third state.

**What does the place "You" show when the sync needs the learner?**

The standard answers these points, so no option changes them:

- The words of the second line are the words of Settings, in `--c-type-size-micro` ([Place bar and rail](../../docs/design-standard/components/navigation.md#place-bar-and-rail), rule 2).
- The name for a screen reader is "You, Sign in". The app announces "Sign in again" and "Update needed" politely. No option changes the name or the announcement.
- A state is never a color only ([Components](../../docs/design-standard/components/README.md#rules-for-each-component), rule 6).
- "Update needed" also shows a notice at the top of each main page. "Sign in" has no notice: the place "You" is its one sign on Learn, Script and Dictionary.

## How to look at the options

Open each file in a browser. Keep the folder `design/shared/` beside this folder, because it has the Telugu font. The files are written by hand, with no generator. Options B and C are copies of option A: only the 2 marked blocks "The answer of option" and the constant `OPTION` differ. A small script in each file draws the frames, so the file needs JavaScript.

| File | Answer |
| --- | --- |
| [option-a.html](option-a.html) | Keep the tinted place, and record it in the standard |
| [option-b.html](option-b.html) | Words only: remove the tinted place |
| [option-c.html](option-c.html) | Icon and words: the icon of the sync panel before the words |

Each file has 2 parts, "Phone: the place bar" and "Desktop: the rail". Each part has 4 rows, and each row has 3 frames: light, dark and forced colors.

| Row | What it shows |
| --- | --- |
| 1 | For comparison: "Synced". It is the same in each option |
| 2 | "Sign in". The learner is on Learn, so "You" is not the current place |
| 3 | "Sign in". The learner is on You, so "You" is the current place. The page shows the sync panel of today |
| 4 | "Update needed", the longest words. The phone of this row is 320 px wide |

The frame "Forced colors" is a drawing with the 4 colors of one dark contrast theme. Only this column shows the forced-colors look of the app: if your system forces the colors, the light and dark frames lose some marks that the app keeps. The Telugu word నమస్కారం is from `content/`. It is a draft: no native speaker has verified it.

## The options in one table

| | A: Keep the tinted place | B: Words only | C: Icon and words |
| --- | --- | --- | --- |
| Sign of the state | Fill, edge, text color, words | Words | Icon, words |
| The current place keeps the accent fill | No | Yes | Yes |
| New state in the standard | Yes: 2 rows | No | No. One rule gets a sentence |
| New pair in the pair list | 1 | 0 | 0 |
| Exception to a rule of the standard | 1 (color rule 6) | 0 | 0 |
| Own rule for forced colors | Yes | No | No |
| Change to the app | 1 fix | Remove 3 rules and 1 class | Remove 3 rules and 1 class. Add 1 icon and 1 rule |

## Option A: Keep the tinted place

**Idea:** the place "You" keeps the look of today, a fill and an edge in the draft colors, and the standard gets this state.

**Strengths**

1. It is the strongest sign of the 3. A learner who does not read the second line sees it.
2. It has the color that the sync panel of Settings has for the same state. The learner sees one color for one meaning.
3. The app has it today. The 2 themes need no change.

**Weaknesses**

1. On the page "You", the current place loses its accent fill. No place then has the look of "current". A warned place that is current differs from one that is not current only by 1 px of edge and an underline.
2. It needs the most changes to the standard: a new state, 1 new pair, 1 exception to a color rule and a rule for forced colors.
3. The edge is solid. The other parts with the draft colors have a dashed edge and the alert icon. Thus the tinted place has the look of a selected control, not of the draft banner.

**Suits:** a learner on more than one device, for whom a sync that stopped must not stay hidden.

### Tokens

| Part | You is not current | You is current |
| --- | --- | --- |
| Fill | `--c-color-draft-fill` | `--c-color-draft-fill`. The fill `--s-color-accent` of "Current" is not there |
| Text and icon | `--c-color-draft` | `--c-color-draft`, with an underline |
| Edge, inside the box | `--c-shape-line` in `--c-color-draft` | `--c-shape-line-strong` in `--c-color-draft` |

### Contrast

The draft colors are core colors, so they are the same in each skin. Only the bar, `--s-color-card`, changes with the skin. A festival skin changes no token of this question.

| Pair | Kind, least ratio | Light | Dark |
| --- | --- | --- | --- |
| Text and icon: `--c-color-draft` on `--c-color-draft-fill` (pair 24) | Text, 4.5:1 | 7.70 | 9.32 |
| Edge against the fill inside it: the same 2 colors | Mark, 3:1 | 7.70 | 9.32 |
| Edge against the bar: `--c-color-draft` on `--s-color-card`. **Not in the pair list** | Mark, 3:1 | 8.64 in each skin | Telugu 12.07. Hindi 12.82. Tamil 9.65. Japanese 12.45. Spanish 11.28 |
| Fill against the bar: `--c-color-draft-fill` on `--s-color-card` | No ratio necessary | 1.12 in each skin | Telugu 1.29. Hindi 1.37. Tamil 1.03. Japanese 1.33. Spanish 1.21 |

Each necessary ratio passes. The fill is almost the color of the bar: in the dark theme of the Tamil sample the ratio is 1.03:1. Thus the edge and the text color carry the state, and the fill does not.

### Forced colors

- Not current: `Canvas`, text `CanvasText`, and an edge of 2 px in `CanvasText`. The edge is an outline, because a browser removes a shadow.
- Current: `Highlight`, `HighlightText`, an edge of 3 px in `CanvasText`, and an underline.
- **Defect of the app today.** The underline of the current warned place is thin, not 3 px. The rule `.path .place.warn[aria-current='page']` sets `text-decoration: underline`, and this sets the thickness to `auto` again. [Forced colors](../../docs/design-standard/color/README.md#forced-colors), rule 4, requires 3 px. I measured `auto` in Chromium with forced colors on. Option A must correct this. Options B and C remove the rule.
- While the place has the focus, the focus ring replaces the outline of the edge.

### What a color-blind user sees

- Protanopia and deuteranopia: the fill stays yellow and the edge stays dark. The accent of the current place becomes gray-blue or olive. The tinted place is clear.
- Tritanopia: the fill becomes a pale pink, almost the color of the page. The edge stays.
- No color vision: the fill is not in view, in the 2 themes. Only the edge shows, so the place looks like a button with an outline. On the page "You", no place has a solid fill.
- In each case the words "Sign in" stay. Weakness 1 applies to each user, not only to a color-blind user.

### Cost

- Standard: 2 state rows and a rule for forced colors in `components/navigation.md`. One more use in the row "Draft, take care" and an exception to rule 6 in `color/README.md`. Pair 48 in `color/pairs.md` and in `packages/design-tokens/tokens/pairs.json`, then `npm run tokens:generate`. This is an extension: it needs the `accessibility` agent and the human. Version 17.
- App: 1 fix to the underline in forced colors, with a test.

## Option B: Words only

**Idea:** only the second line changes, and the place has the 2 states of the standard.

**Strengths**

1. The standard and the app agree with the smallest change. No state, no pair, no exception and no rule for forced colors are added.
2. The current place always has the accent fill, so the learner always sees where they are.
3. It is the most quiet. It puts no pressure on the learner, and it has the same look for each user, theme and skin.

**Weaknesses**

1. The sign is weak. The one change is a word of 12 px in the color of the other labels: "Synced" becomes "Sign in".
2. For "Sign in", the learner has no other sign on Learn, Script and Dictionary. A learner can practice for weeks with no sync and not know it.
3. It does not say that "Sign in" needs an action and that "Offline" does not. The 2 look the same.

**Suits:** a learner on one device, who reads the bar or opens Settings from time to time.

### Tokens

None are added. The place has `--s-color-text-muted` with no fill, or `--s-color-accent` with `--s-color-on-accent`.

### Contrast

Options B and C have the same 2 pairs. The 2 are in the pair list, and CI checks them in each skin.

| Pair | Kind, least ratio | Theme | Telugu | Hindi | Tamil | Japanese | Spanish |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Not current: `--s-color-text-muted` on `--s-color-card` (pair 6) | Text, 4.5:1 | Light | 6.98 | 7.45 | 6.31 | 7.22 | 6.31 |
| | | Dark | 8.70 | 8.87 | 8.22 | 8.81 | 8.66 |
| Current: `--s-color-on-accent` on `--s-color-accent` (pair 11) | Text, 4.5:1 | Light | 4.93 | 8.32 | 4.94 | 6.72 | 4.89 |
| | | Dark | 7.25 | 5.91 | 9.02 | 6.58 | 8.70 |

The place has no edge in option B and in option C.

### Forced colors

No rule of its own. The place has the look of each other place: `CanvasText` on `Canvas`, or `Highlight` with `HighlightText` and an underline of 3 px.

### What a color-blind user sees

The same as each other user. No color carries the state.

### Cost

- Standard: no change is necessary, because the standard lists no such state today. Rule 2 of "Place bar and rail" can get one sentence that says it: the place has no look of its own for a sync state. With that sentence, the standard gets version 17.
- App: remove the 2 rules of `path.css`, the rule and its comment in `app.css`, and `class:warn` in `PageShell.svelte`. Change 2 lines of `PageShell.test.ts` that read the class. The field `warn` of `sync/view.ts` then has no user.

## Option C: Icon and words

**Idea:** the second line starts with the icon that the sync panel of Settings has for the state, in the color of the words, and the place has the 2 states of the standard.

The icon is the alert icon for "Sign in" and the update icon for "Update needed". It is `--c-icon-size-text` (15 px beside the words of 12 px). The other sync states ("Synced", "Offline", "Syncing", "3 waiting", "Not synced") get no icon.

**Strengths**

1. The sign is a shape, not a color. It is the same for each user, and it is the same when "You" is current and when it is not.
2. The current place always has the accent fill. No rule of the standard gets an exception, and no pair is added.
3. It shows which states need an action: only "Sign in" and "Update needed" have an icon. The icon is the icon of the same state in Settings.

**Weaknesses**

1. The sign is small: 15 px. It is stronger than option B and much weaker than option A.
2. The app loses the color link between the place and the sync panel.
3. The alert icon is also the icon of the tag "Draft" and of an error text. Here it has no color of its own, so only the words beside it give its meaning.

**Suits:** a learner who looks at the bar, and a learner who cannot use color. It is the middle of A and B.

### Tokens

`--c-icon-size-text` for the icon. The colors are the colors of option B.

### Contrast

The table of option B applies. The icon is a mark in the text color, so it needs 3:1 and it has the ratio of the text: 4.89 or more in each skin and theme.

### Forced colors

No rule of its own. The icon takes the color of its text (rule 8 of "Forced colors"): `CanvasText`, or `HighlightText` in the current place.

### What a color-blind user sees

The same as each other user. The icon and the words carry the state.

### Cost

- Standard: one more sentence in rule 2 of "Place bar and rail". No pair and no token. This is an extension, because the place gets a new part: it needs the `accessibility` agent and the human. Version 17.
- App: the changes of option B. In addition, the icon in `PageShell.svelte` (`syncView()` gives its name already), 1 rule in `path.css` for its size, and 1 test.

## Recommendation

**Option C.**

1. The question is open because the tinted place is outside the standard. Option C is the one option that keeps a sign for the eye and stays inside each rule: the current place keeps its fill, no meaning is a color, and no pair is added.
2. "Sign in" has no notice. Thus the place "You" is the one sign on 3 of the 4 places, and the words only (option B) are too easy to miss.
3. Option A has the strongest sign, but it costs the learner the mark of the current place on the page where they go to sign in. It also costs the standard 1 exception, 1 pair and 1 rule for forced colors.

Choose **B** if the smallest change matters most and a quiet sign is sufficient. Choose **A** if a sync that stopped must be the first thing that a learner sees on the bar.

## How the numbers and the pictures were made

- Ratios: the WCAG 2.x formula of [Pairs](../../docs/design-standard/color/pairs.md#how-to-compute-a-ratio), with the hex values of `packages/design-tokens/test/expected-palettes.json` and the core values of [Color](../../docs/design-standard/color/README.md#color-tokens). Each ratio is cut to 2 decimals, not rounded up. The 5 skins are Telugu and the 4 sample skins of [Outlines](../../docs/design-standard/skins/outlines.md).
- Rendering: Chromium through Playwright, at 1280 px and at 320 px. The sheet has no sideways scroll at 320 px. axe reports no violation in the 3 files.
- Forced colors: Chromium with `forced-colors: active`, on options A and C. For option A, I compared the real state with the frame "Forced colors": they show the same parts.
- Color vision: the emulation of Chromium for protanopia, deuteranopia, tritanopia and achromatopsia, on the phone frames of option A. It is a model. No person with a color vision deficiency looked at the options.

**Not tested:** 200% text in the built app (the accessibility review tested the mockups), a real phone, a real Windows contrast theme, Firefox and WebKit, a screen reader. The options do not change the name of the place or its announcement.

## Accessibility review

Review of 2027-01-01 by the `accessibility` agent, on commit 5ebb9e84. All 3 options can meet WCAG 2.2 AA. Ranking: C (accept), B (reject), A (reject as drawn). The 2 rejections are beyond WCAG.

| Option | Finding |
| --- | --- |
| A | Major. On the page "You", no place has the accent fill, so the mark of the current place is weak. To correct it, keep the accent fill on the current place, or use C |
| A | Minor. The forced-colors underline defect above is real. Use `text-decoration-line: underline`, and add a test |
| B | Major. The change from "Synced" to "Sign in" is the one visual change on Learn, Script and Dictionary. A learner can miss that the sync stopped |
| C | Minor. With a change that could not sync, "You" can show the "!" mark and the alert icon at the same time: 2 warning marks with 2 meanings. Check this state in the build |

Notes for the build of C: the icon has `aria-hidden="true"` and the accessible name does not change. The size rule is `.path .place small .icon`. A test shows the icon only for "Sign in" and "Update needed". The sentence in the standard names the 2 icons.

The review also set 200% text on the mockups at 1280 and 320 px: no sideways scroll and no overflow. Text spacing overrides gave no overflow.

## Seen, and not a part of this question

1. [Sync panel](../../docs/design-standard/components/feedback.md#sync-panel) lists 2 states and the short forms "Synced" and "Offline". The app has 6 sync states (design of bead OtherTongue-uei.42).
2. The "!" mark beside "You" for a change that could not sync (`.path .newmark`) is not in the standard. On the current place, its disc of `--c-color-draft` is on `--s-color-accent`: 1.75:1 in the light Telugu theme. The "!" in the disc stays clear.
