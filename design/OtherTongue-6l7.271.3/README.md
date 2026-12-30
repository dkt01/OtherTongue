# The "What's new" popup: 3 options

- **Bead:** OtherTongue-6l7.271.3. The choice bead is OtherTongue-6l7.271.10. Bead OtherTongue-6l7.271.11 adds the selected design to the standard.
- **Date:** 2026-12-25. Changed on 2026-12-26 after review panel run 1 of PR #551: see [Checks by the designer](#checks-by-the-designer).
- **Status:** The human selected option A, "Sheet", on 2026-12-26 (bead OtherTongue-6l7.271.10). The human asked for no change to the open points 1 to 5. The answer to open point 10 is yes (2026-12-26, "Yes, ignore briefly"). The `accessibility` agent reviewed the options: see [Accessibility notes](#accessibility-notes).
- **Standard:** The design standard has the selected design from its version 7: [What's new](../../docs/design-standard/components/feedback.md#whats-new). If this README and the standard differ, the standard is correct.
- **Designer:** the `ux-designer` agent ran with the model fable, as the human asked ("Design options and use fable because this may expand the design standard").
- **Inputs:** epic OtherTongue-6l7.271 (the behavior defaults), the [spec](../../docs/specs/whats-new.md), version 6 of the [design standard](../../docs/design-standard/README.md), and the Settings page of `apps/web`.
- **Sample release text.** Each release text in the mockups is sample text. It is not a plan, and it is not the text of a release. Bead OtherTongue-6l7.271.9 writes the real text of 0.1.0-alpha.3. Each sample text obeys the rules of the spec (section 2): the pattern, and 140 characters or less.
- **Telugu text.** Each Telugu word comes from `content/te/`. The page below the popup shows 4 lessons of the unit "People and family". Option C shows the word <span lang="te">కొత్త</span> (kotha, new), lexeme `te-kotta`. Each word is agent-checked. No native speaker has verified a word.
- **Generated markup.** A generator script writes the 3 HTML files. The generator is not committed: it is not in this repository, and the repository cannot make the files again. Nobody edits the HTML files by hand. To change a mockup, the designer changes the generator and writes the 3 files again. The build copies the design, not the markup.
- **Heading levels.** In a frame, the title of a page is a heading of level 3, the title of the popup is level 4 and a release is level 5, because the option page uses the levels 1 and 2. In the app they are the levels 1, 2 and 3.

## How to open

Open `option-a.html`, `option-b.html` and `option-c.html` in a browser. Each file is self-contained: inline CSS, inline SVG, one inline script, no network.

- A frame is a still picture of one window. A phone frame is 360 px wide. A desktop frame is 1120 px wide. Its controls do nothing. A frame scrolls: scroll it to see the end of a long popup.
- Screen 7 has the **live popup**. It is a native modal dialog with the motion, the focus and the Escape key of the option. It takes the phone form or the desktop form from the width of the window. The third button opens it after 1 second with no control, as on Learn.
- The "Page tools" hide the dark frames or the desktop frames, and show the live popup with reduced motion.
- With JavaScript off, each frame shows. The live popup and the end-of-scroll frames of screen 3 need JavaScript.
- With a contrast theme of Windows, each frame takes the colors of the device. Screen 4 is a drawing with the sample colors of one dark contrast theme.

## Screens

The 3 files have the same screen numbers.

| No. | Screen | Frames |
| --- | --- | --- |
| 1 | One release, on Learn | Phone and desktop, light and dark |
| 2 | Three releases, on Learn, with the line about Settings | Phone and desktop, light and dark. B: one more frame with an older release open. C: one more frame after "Older changes" |
| 3 | 320 px with 200% text | 1 release and 3 releases, light and dark. The dark frames show the end of the scroll |
| 4 | Forced colors | Phone with 1 release (with the focus ring on the title), desktop with 3 releases |
| 5 | The row in Settings, and the popup from that row with 5 releases. The row opens each release text of the build, so the limit of 3 releases does not apply (spec, section 5, "Settings"). The sample build has 5 release texts | Phone and desktop, light and dark |
| 6 | Focus: on open, on close on Learn, on close in Settings | Phone, light, with the tab order as text |
| 7 | Motion: the row for the motion table, the live popup, the middle of the motion, and reduced motion | Phone and desktop |

## What the standard answers

The mockups apply these answers. They are not options.

| Point | Answer of the standard |
| --- | --- |
| Colors, type, space, shape, both themes | The tokens ([tokens](../../docs/design-standard/tokens.md), [color](../../docs/design-standard/color/README.md), [Telugu skin](../../docs/design-standard/skins/telugu.md)). Each text pair of the 3 options is in the pair list. No option needs a new pair or a new token |
| The dialog | A native modal `dialog`. The page below is inert. The Escape key and "Close" close it ([Sheet and side panel](../../docs/design-standard/components/feedback.md#sheet-and-side-panel), rules 1 and 3). The standard names no close by a press on the scrim, so the popup has none |
| Focus when it opens | The title of the overlay (rule 2 of the sheet). The spec of the build bead also asks for the title |
| Focus when it closes, if a control opened it | The control that opened it: the button of the row in Settings ([Accessibility](../../docs/design-standard/accessibility.md#focus), rule 7) |
| The bar of an overlay | The title (`h2`) and the button "Close". The bar stays at the top only while it takes 25% or less of the height (rule 6 of the sheet) |
| Scrim | `--c-color-scrim`, with a fallback value in the `::backdrop` rule (rule 7 of the sheet) |
| Buttons | Main, second and quiet ([Button](../../docs/design-standard/components/actions.md#button)). A row of buttons wraps. A label can use 2 lines. "Close" is a permitted short form. A way back names the page that it goes to ([Words](../../docs/design-standard/words.md#form)) |
| A control that cannot apply | The off state: `aria-disabled="true"`, in the tab order ([Off](../../docs/design-standard/components/README.md#off)). Option C uses it |
| Focus ring, targets | 3 px with a gap of 2 px in `--c-color-focus`. Each target is 44 px or more ([Accessibility](../../docs/design-standard/accessibility.md#rules)) |
| Reduced motion | An overlay that opens gets one fade of `--c-motion-fade`. To close has no motion ([Motion](../../docs/design-standard/motion.md#reduced-motion)). Decision D6 (fade, or no motion) is open, and the popup follows its answer |
| Motion rules | Only `opacity` and `transform`. One time. Each duration and easing is a token. A motion does not hold back a control |
| Forced colors | The overlay has an edge of 2 px in `CanvasText`. The scrim is `Canvas` at 70%. A box with only a fill gets an edge of 1 px. A button is a system button. An off control is `GrayText` ([Forced colors](../../docs/design-standard/color/README.md#forced-colors)) |
| Large text | No fixed width. Text wraps and is never cut. Nothing is pinned when the pinned parts take too much height ([Layout](../../docs/design-standard/layout-navigation.md#small-windows-and-large-text)) |
| The row in Settings | [Settings group](../../docs/design-standard/components/content.md#settings-group): a name in bold, a hint, and a second button |
| Voice | Plain words, sentence case, digits for each number, no exclamation mark, no praise ([Words](../../docs/design-standard/words.md)) |
| Icons (B) | The 34 icons of the standard. No new icon and no new drawing ([Icons](../../docs/design-standard/components/README.md#icons)) |
| Parts that B and C use again | B: the [unit header](../../docs/design-standard/components/learning.md#unit-header) and its 3 soft fills. C: [step dots](../../docs/design-standard/components/learning.md#step-dots), the status line, the pattern of "Next word" (the focus stays on the button), and the [word card](../../docs/design-standard/components/learning.md#word-card) type for the word |
| Telugu text (C, and the Script icon of B) | The script sizes, the line height of 1.8, the wrap rule, the fit rule and the 200% rule of [type](../../docs/design-standard/type.md). Helper lines obey the choice of the learner ([Helpers](../../docs/design-standard/patterns/README.md#helpers), rule 9) |
| Offline, sound, festivals | The popup works offline, and the app has no "offline" banner. No sound. A festival does not change the popup |
| "Notice" and "Note for a new feature" | Not used. The human asked for a popup |

The standard does **not** answer these points. The 3 options differ in the first 5.

1. The form of an overlay that opens by itself.
2. How the changes show.
3. How more than one release shows.
4. How it opens and closes (motion).
5. The buttons, and if a change can lead to its place in the app.
6. Where the focus goes when the popup closes and no control opened it. The 3 options have the same answer: see below.

## What is the same in the 3 options

The spec gives the behavior: when the popup shows, which releases show, and what the app stores. The mockups do not change it.

- **Title:** "What's new". It is the accessible name of the dialog. The apostrophe is the straight one (U+0027) in each text of the popup, as in the spec. The quotation marks around a name in a text of the app are curly ([Words](../../docs/design-standard/words.md#form), rule 9). Thus the line for older releases has “What's new”.
- **Heading of a release:** "Version 0.1.0-alpha.3". The data file has a version and no date, so no date shows.
- **Line for older releases:** "You can read older changes in Settings, under “What's new”." It shows only when there are more than 3 releases that the learner did not see. The popup then shows the 3 newest (spec, section 3).
- **Row in Settings:** the group "About" has the row "What's new", the hint "The changes in each version of the app." and the second button "Show what's new". The button opens the same popup with each release of the build, newest first (spec, section 5, "Settings"). The limit of 3 releases applies only to the popup that opens by itself. The row is not in the page when the build has no release text. Beads OtherTongue-6l7.271.6 and OtherTongue-a8tg own the group "About" and its place in the page.
- **Focus when it opens:** the title of the popup. The title has `tabindex="-1"`. Thus a screen reader starts at the top, and the arrow keys scroll the popup.
- **Focus when it closes on Learn:** the title of the page below, "Learn" (the `h1`, with `tabindex="-1"`). No control opened the popup, so there is no control to go back to. The rule for a change of page gives the same place ([Accessibility](../../docs/design-standard/accessibility.md#focus), rule 4). The focus does not go to "Open next lesson": a second press of Enter must not start a lesson. The focus never goes to the body element.
- **Focus when it closes in Settings:** the button "Show what's new".
- **How it closes:** the Escape key and each close button. A press on the scrim does not close it. It never closes by itself.
- **Motion and controls:** the controls work while the motion plays. The focus moves at once. Open point 10 asks if the popup must ignore a press for a short time after it opens.
- **States.** Loading: none. The texts are in the build, and the popup opens only after its code loaded (spec, section 4, rule 7). Empty: with no release text, there is no popup and no row in Settings. Error: none. A failure shows nothing and never stops Learn. Offline: no difference.
- **Side padding at 200% text:** the side padding of the popup keeps its 100% value (`min(var(--c-space-4), 16px)`), so the text has room at 320 px.

## Comparison

| Open point | A: Sheet | B: Card | C: Page |
| --- | --- | --- | --- |
| 1. Form of the overlay | The sheet and side panel of the standard. Phone: at the bottom edge. Desktop: a panel at the right edge | New: a card in the middle of the window, on a phone and on desktop. Width `--c-layout-width-sheet` or less | New: a page. Phone: it covers the window. Desktop: a panel in the middle, `--c-layout-width-task` wide |
| 2. How the changes show | A plain list. A rule between the rows. A small dot before each row. No icon, no drawing | A small card for each change, with the icon of its place (Learn, Script, Dictionary, Settings) or the spark icon. No drawing | The first change is a lead: a box with large text. The other changes are rows. No icon. One word of the language is at the top: <span lang="te">కొత్త</span> (kotha, new) |
| 3. More than one release | Each release is a part with a heading. All parts are in one list that scrolls | The newest release is open. Each older release is a closed header in the form of a unit header. A press opens it | One release on each screen. "Older changes" and "Newer changes" change the release. Step dots and a status line show the place: "Version 0.1.0-alpha.7, release 1 of 3" |
| 4. Motion | Motion 11, no change: the sheet moves in from its edge | New: the card grows from 94% with a small spring and a fade | New, in the form of motion 1: the page comes in 24 px from the right with a fade. A change of release is motion 4 |
| 5. Buttons and links | "Close" in the bar. One main button "Close" at the end. No change leads to a place | "Close" in the bar. One main button "Close" at the end. A link on each change that has a place: "Go to Dictionary" | A way back first ("Back to Learn"). The 2 buttons for the releases. One main button "Back to Learn" at the end. No change leads to a place |
| Data file | No change | One optional field for each text: the place | No new field. One rule: the first text is the most important change |

Measured in Chromium 160 on 2026-12-26. A phone frame is 360 by 740 px. The 2 rows "spec maximum" have texts of the largest length that the spec permits. Each other row has the sample texts. A different text, a different font or a different window gives different numbers.

| Measure | A | B | C |
| --- | --- | --- | --- |
| Phone, 1 release with 4 changes: height of the popup | 469 px. 271 px of the page below stay in view above it | 708 px, its largest height. The content (704 px) fills the card and does not scroll. Learn shows only as a margin of 16 px | 740 px. The page covers Learn. The content is 634 px, with no scroll |
| Phone, 3 releases (10 changes): length of the content | 991 px in a sheet of 696 px. It scrolls. 44 px of the page below stay in view | 769 px in a card of 708 px. It scrolls. 2 releases are closed | One release on each screen of 740 px: 737 px, 635 px and 812 px. The third release (5 changes) scrolls |
| Phone, from Settings, 5 releases (16 changes) | 1,473 px. It scrolls | 852 px. It scrolls. 4 releases are closed | One release on each screen: 574 px to 752 px. The releases with 4 and 5 changes scroll (752 px and 751 px) |
| Phone, spec maximum for 1 release: 5 changes of 140 characters | 780 px in a sheet of 696 px. It scrolls. 44 px of the page below stay in view | 1,162 px in a card of 708 px. It scrolls | 966 px on a screen of 740 px. It scrolls |
| Phone, spec maximum for 3 releases: 15 changes of 140 characters | 2,148 px in a sheet of 696 px. It scrolls | 1,401 px in a card of 708 px. It scrolls. 2 releases are closed | 1,145 px for each release. Each release scrolls |
| Desktop 1120 by 720 px, 1 release: size of the popup | 416 by 720 px (the full height) | 416 by 636 px | 576 by 569 px |
| 320 px with 200% text, 1 release: length of the content | 1,577 px | 2,437 px | 2,083 px |
| 320 px with 200% text, 3 releases: length of the content | 3,095 px | 2,574 px | 2,282 px for the first release. 2,028 px and 2,633 px for the 2 others |
| Tab stops, 1 release | 2 | 5 | 2 |
| Tab stops, 3 releases | 2 | 7 | 4 |
| Presses to read each change of 3 releases | 0 (scroll) | 2 | 2 |
| Parts that move when it opens | 1, and the scrim | 1, and the scrim | 1, and the scrim on desktop |

The 2 rows "spec maximum" are not frames of the files. For these rows, the designer put a text of 140 characters in each change of a phone frame, in the browser. In B, each of these changes has a link. The sheet of A is never higher than 94% of the window, and the card of B is never higher than the window less 16 px at each edge.

## Option A: Sheet

**Idea.** The sheet and side panel of the standard, with no new part: a plain list of the changes, and each release that the learner did not see in the same list.

**Strengths**

1. It is the standard with no new form, no new motion and no change to the data file. The report form has the same sheet, so the build can share its code. This is the smallest risk for 0.1.0-alpha.3.
2. It is the quietest interruption. On a phone, a part of Learn stays in view above the sheet, so the learner sees where the app is. With the 4 sample changes of 1 release on a phone of 360 by 740 px, this part is 271 px high. With 1 release at the spec maximum, or with the 3 sample releases, the sheet has its largest height. The part is then 44 px high. The sheet has 2 tab stops, and the text has one reading order.
3. Each change of each release is in view with no press. The text in the app and the text of the GitHub release are the same strings in the same order.

**Weaknesses**

1. On desktop the side panel has the full height. With 1 release, most of the panel is empty.
2. With 3 releases the sheet takes 94% of a phone and scrolls (991 px of content). At 320 px with 200% text it is the longest of the 3 options (3,095 px).
3. A change is text only. The learner gets no way to the new part, and the list has no sign of where a change is.

**Suits.** A learner who wants to read the news fast and go on with the lesson. A team that wants the smallest build before alpha.3.

**Additions to the standard that A needs**

- [Sheet and side panel](../../docs/design-standard/components/feedback.md#sheet-and-side-panel): a sheet can open with no press of a control, for "What's new" only. Rule 2 gets the place of the focus after the close in that case.
- Motion 11: one sentence. The motion also applies to a sheet that opens by itself. No new row.
- A component "List of changes": a `ul`. A row has a padding of `--c-space-3` up and down. A rule of `--c-shape-line-thin` in `--s-color-line-soft` is above each row but the first. A dot of 0.5 rem in `--s-color-accent` is before the text. The dot is a decoration. With forced colors it is `CanvasText`.
- The heading of a release: `--c-type-size-section`, `--c-type-weight-control`. A gap of `--c-space-6` is between 2 releases.
- One main button "Close" at the end of the body, the full width. The Overlay template has the part "Actions" for it.

| No. | Moment | What moves | Time | Easing | With reduced motion |
| --- | --- | --- | --- | --- | --- |
| 11 (no change) | A sheet opens and closes | Phone: the sheet moves up from the bottom edge. Desktop: the panel moves in from the right. The scrim fades in. To close is the reverse | `--c-motion-sheet` to open, `--c-motion-leave-sheet` to close | `--c-ease-enter`, `--c-ease-exit`, `--c-ease-fade` | Fade to open. None to close |

## Option B: Card

**Idea.** A card in the middle of the window. Each change is a small card with the icon of its place in the app and a link to that place. Only the newest release is open.

**Strengths**

1. A change can lead to its place: "Go to Dictionary". The learner can try the new part at once. The icon is the icon of the place bar, so the learner already knows it, and the words of the link say the same.
2. The popup stays short with many releases: 769 px for 3 releases and 852 px for 5. Each older release is one row. The headers use the form and the fills of the unit headers of Learn, so the popup looks like a part of this app.
3. It has one form on a phone and on desktop. On desktop it is in the middle of the window, where the eye is, and it takes only the height that it needs.

**Weaknesses**

1. It is the most new work. It needs a new overlay form, a new motion, a change card and a variant of the unit header. It also needs a new field in the data file. Thus the spec, the file check, the release-notes script and the text of alpha.3 change.
2. It hides the older releases behind a press, although the learner did not see them. It has the most tab stops (5 for 1 release, 7 for 3). The newest release alone fills a phone: with the 4 sample changes, the card has its largest height (708 px). With 5 changes it scrolls.
3. A link takes the learner away from Learn, where the app wanted to start a lesson. On Learn, "Go to Learn" only closes the card. A card in the middle with a spring looks more like an advertisement than a sheet does.

**Suits.** A learner who likes to look at each new part. A release with large new parts in more than one place.

**Additions to the standard that B needs**

- A new component "Card dialog" in [feedback](../../docs/design-standard/components/feedback.md): a native modal dialog in the middle of the window. Width: the window less a margin of `min(var(--c-space-4), 16px)` at each side, and `--c-layout-width-sheet` or less. Height from its content, and the window less the same margin or less. It scrolls inside. Fill `--s-color-bg`, an edge of `--c-shape-line` in `--s-color-line`, `--c-shape-radius-card` on the 4 corners, no shadow. The bar, the scrim, the focus and the forced-colors rules are those of the sheet.
- One new named motion (the row below).
- A component "Change card": fill `--s-color-card`, an edge of `--c-shape-line-thin` in `--s-color-line-soft`, `--c-shape-radius-small`, padding `--c-space-3`. An icon tile of `--c-size-logo` with `--c-shape-radius-small`, fill `--s-color-accent-soft` and an icon of `--c-icon-size-place` in `--s-color-accent-text`. The tile is a decoration (`aria-hidden`). With forced colors it has an edge of 1 px. In a narrow box the text goes below the tile.
- The icon of a change is the icon of its place: the path icon (Learn), the letter of the skin (Script), the search icon (Dictionary), the settings icon (Settings). A change with no place has the spark icon. The letter of the skin in this tile is one more use of `s-motif-letter` ([Motifs](../../docs/design-standard/motifs.md#slots)).
- The link of a change: a quiet button with the next icon, "Go to Learn", "Go to Script", "Go to Dictionary" or "Go to Settings". The list of places is closed. A link closes the popup, stores the seen version and opens the place. The focus goes to the title of that page.
- A variant of the [unit header](../../docs/design-standard/components/learning.md#unit-header) for a release: a `button` with `aria-expanded` in an `h3`. Line 1 is "Version 0.1.0-alpha.7". Line 2 is "3 changes". No progress bar and no stamp. The 3 soft fills are used in turn. With 1 release, the heading is plain text and not a button.
- One main button "Close" at the end of the body, as in A.
- The data file: each text gets one optional field for its place. Rule 1 of the spec (section 2) says "no other field" today.

| No. | Moment | What moves | Time | Easing | With reduced motion |
| --- | --- | --- | --- | --- | --- |
| New | A card opens by itself, and closes | The card grows from 94% with a small spring and a fade. The scrim fades in. To close, the card and the scrim fade out, and nothing moves | `--c-motion-sheet` to open, `--c-motion-leave-sheet` to close | `--c-ease-pop`, `--c-ease-fade`, `--c-ease-exit` | Fade to open. None to close |

## Option C: Page

**Idea.** A page of the app that opens over Learn. It starts with one word of the language. The first change is a lead in large text. The learner sees one release on each screen.

**Strengths**

1. The language comes first, as principle 2 asks: the page opens with a Telugu word and its helpers, so the news also teaches a word. It is the option with the most character of this app.
2. One screen has one release, so a screen stays short. With the sample texts on a phone of 360 by 740 px, a release with 3 changes or fewer fits the screen with no scroll. A release with 4 or 5 changes scrolls when the release control shows (751 px to 812 px). A release at the spec maximum scrolls on this phone (966 px or more). The lead tells the learner the main news in one look.
3. It is one page in 2 places: the row in Settings opens "a page", as the standard says for a second button of Settings. The way back and the main button name the page that the learner goes to: "Back to Learn", "Back to Settings".

**Weaknesses**

1. On a phone it covers Learn fully. It is the heaviest interruption for 2 to 5 short texts, and with 1 release a part of the screen is empty.
2. It has the most parts: a way back, a title, a word, step dots, 2 buttons for the releases, a lead, rows and a main button. The older releases are behind a press. The buttons for the releases make the popup look like a tour with steps, which the first-run rules do not want.
3. The Telugu word is text of the language in a fixed part of the interface. No native speaker has verified it. It needs a new value in the language skin, and a language with no confirmed word has an emptier header. The lead depends on the order that the author gives.

**Suits.** A learner who likes the app to feel made for the language. A team that wants "What's new" as a page of its own, not as a small interruption.

**Additions to the standard that C needs**

- A new overlay form "Page overlay" in [feedback](../../docs/design-standard/components/feedback.md) and in the row "Overlay" of the page templates: a native modal dialog. Phone: it covers the window, with no edge and no radius. Desktop: a panel in the middle. Its width is the window less `--c-space-8` at each side, and `--c-layout-width-task` or less. It has an edge of `--c-shape-line` in `--s-color-line`, `--c-shape-radius-card` and the scrim. The overlay has 7 parts. In DOM order, the first 4 are the way back, the title, the word and the release control. The last 3 are the release, the line for older releases and the main button. The title is an `h2` in the type of a page title.
- A new value of the language skin: the word for "new" as the id of a lexeme of the content (here `te-kotta`). The content gives the script, the romanization and the meaning. The word has the type of a small word card (`--c-script-size-grid` with the fit rule, the romanization in `--c-type-weight-strong`, the meaning in `--s-color-text-muted`). A native speaker confirms the word before it ships. A skin with no confirmed word has no word, and the header has the title only. This also needs a sentence in [Layers](../../docs/design-standard/layers.md), because rule 7 of the components says that a component does not know the language.
- A component "Lead": the first `li` of the list. Fill `--s-color-accent-soft`, `--c-shape-radius-small`, padding `--c-space-3` and `--c-space-4`, text in `--c-type-size-strong` and `--c-type-weight-strong`. With forced colors it has an edge of 1 px. The other rows are in `--c-type-size-lead` with a rule between them.
- The release control: the step dots and a polite status line, then the 2 second buttons "Newer changes" and "Older changes". The status line is in view and says the version and the place: "Version 0.1.0-alpha.7, release 1 of 3". On a phone of 360 px, its text is on a line of its own below the dots. The buttons are above the release, so they do not move when the release changes. A press keeps the focus on the button. The status line then says "Version 0.1.0-alpha.6, release 2 of 3". At the first and the last release, one button is off. With 1 release the control is not there.
- One new named motion, and one use of motion 4 (the rows below).
- The spec: the first text of a release is its most important change.

| No. | Moment | What moves | Time | Easing | With reduced motion |
| --- | --- | --- | --- | --- | --- |
| New | The page "What's new" opens by itself, and closes | The page comes in 24 px from the right, with a fade. On desktop the scrim fades in. To close, the page and the scrim fade out, and nothing moves | `--c-motion-tab` to open, `--c-motion-leave` to close | `--c-ease-enter`, `--c-ease-fade` | Fade to open. None to close |
| 4 (no change) | From release to release | Only the part of the release changes: it comes in from the right after "Older changes", and from the left after "Newer changes". The buttons do not move | `--c-motion-step` | `--c-ease-enter` | Fade |

## Additions to the standard that each option needs

Bead OtherTongue-6l7.271.11 changes the standard after the choice. These additions are the same for the 3 options.

1. A part "What's new" in [feedback](../../docs/design-standard/components/feedback.md): the one overlay that opens with no press of a control. It names the spec for the moment. It says how it differs from 2 other parts. The "Notice" is a row of the page, for a fact that needs an action. The "Note for a new feature" is one line near a new part, with no button.
2. [The first run](../../docs/design-standard/patterns/README.md#the-first-run), rule 8, says that the app does not tell about a new feature with a dialog. The rule needs 2 sentences. "What's new" is a dialog, by decision of the human (2026-12-25). It shows after an update of the app, not when one feature shows for the first time.
3. [Accessibility](../../docs/design-standard/accessibility.md#focus), rule 7: when an overlay closes and no control opened it, the focus goes to the title of the page below. It never goes to the body element.
4. [Words](../../docs/design-standard/words.md): the fixed term "What's new" (do not write "Release notes", "Changelog", "Updates"). The fixed texts: the title, "Version 0.1.0-alpha.3", the line for older releases, the row in Settings with its hint and its button, and the buttons of the selected option. A text budget for a change: 140 characters, as in the spec.
5. [Settings group](../../docs/design-standard/components/content.md#settings-group): the group "About" and the row "What's new".
6. Sheet and side panel: the side padding of the body keeps its 100% value at large text.
7. The rules for 200% text, forced colors and reduced motion of the selected option, as the screens 3, 4 and 7 show them.
8. The part "What's new" of item 1: the work at the close is in the handler of the `close` event of the dialog, not in the handler of `cancel`. This work is the move of the focus and the write of `release.seen`. The reason is the MAJOR finding for all 3 options in the [Accessibility notes](#accessibility-notes).

## Effect on the spec and on the build beads

| Bead | A | B | C |
| --- | --- | --- | --- |
| 6l7.271.4 (data file and its check) | No change | A new optional field for the place, and its check | One more rule for the author: the order |
| 6l7.271.5 (the popup) | The sheet of the report form. Motion from bead cdta.22 | A new dialog, a new motion, 2 new components | A new dialog, a new motion, the release control, the skin value for the word |
| 6l7.271.6 (row in Settings) | No difference | No difference | The buttons say "Back to Settings" |
| 6l7.271.7 and 6l7.271.8 (release notes) | No change | The script does not copy the place field | No change |
| 6l7.271.9 (text of alpha.3) | Texts only | Texts and a place for each text | Texts, with the main change first |

The popup chunk has a limit of 6 KiB of gzip for JS, CSS and texts (spec, section 6). The designer estimates that A needs the least code, then B, then C. Nobody measured the code of an option.

## Recommendation

**Option A, "Sheet".**

1. The popup is an interruption. The learner opened the app to learn, and the popup has 2 to 5 short texts. A is the quietest of the 3: the sheet has 2 tab stops, and one "Close" ends it. On a phone, a part of Learn stays in view above the sheet. This part is large only for a short release. It is 271 px high with the 4 sample changes of 1 release. It is 44 px high with a release at the spec maximum.
2. A is the standard with no new form. It needs no new motion, no new component with a control and no change to the data file. The build can share the sheet of the report form. The initial JS of the app has almost no room (spec, section 6), and 0.1.0-alpha.3 is near.
3. A shows each change of each release with no press. B and C put the older releases behind a press, although the learner did not see them.
4. The text in the app and the text of the GitHub release stay the same plain strings. This was the reason for one source.

The cost of A: the panel on desktop is mostly empty with 1 release, a long list scrolls, and a change does not lead to its place.

The human can mix parts. The link of B ("Go to Dictionary") fits below a row of A with no change of the form. It needs the place field in the data file. The designer advises to ship A first and to add the link later, if learners do not find the new parts.

Choose B if the way to the new part is more important than a short interruption. Choose C if the character of the app is more important, and if a native speaker can confirm the word before alpha.3.

## Open points for the human

1. **Two buttons "Close" (A and B).** The bar has "Close", as each sheet has. The end has one main button "Close", because at 200% text the bar scrolls away and the learner ends at the bottom. The alternative is only the button of the bar.
2. **The heading "Version 0.1.0-alpha.3".** It is exact, and it is the name of the GitHub release. It is also a technical text. The data file has no date and no name for a release.
3. **The texts of the row in Settings.** "What's new", "The changes in each version of the app." and "Show what's new" are a proposal.
4. **The line for older releases.** "You can read older changes in Settings, under “What's new”." is a proposal.
5. **A press on the scrim does not close the popup.** This is the standard for a sheet. Thus a press by mistake does not store the release as seen.
6. **B: the list of places.** Learn, Script, Dictionary and Settings. A change in a lesson has no place and no link.
7. **C: the word.** <span lang="te">కొత్త</span> (kotha, new) is agent-checked. A native speaker must confirm that it fits as the word for the news of an app. A dictionary entry that is not verified has the tag "Unverified" in the app today. The mockup shows no tag on the word.
8. **Digits in a release text.** The example of the spec says "four places". The words chapter asks for digits ("4 places"). The sample texts use digits. The author of the text of alpha.3 needs one rule.
9. **Reduced motion.** Decision D6 of the standard (one fade, or no motion) is open. The popup takes its answer.
10. **A late press: must the popup ignore a press for a short time after it opens, yes or no?** The popup can open up to 4 seconds after Learn shows (spec, section 4, rule 7). A press that the learner aimed at Learn can then land on a control of the popup. The table below shows which control that is. The `accessibility` agent proposes "yes". The mockups show "no": each control works at once.
    - **Yes:** a press of a pointer on a control of the popup does nothing for a short time after the popup opens. The designer advises that the keys work at once. The focus goes to the title, which is not a control, so a key press has no such risk. The build bead gives the time. The sentence "the controls work while the motion plays" then gets this exception.
    - **No:** a press that comes too late can close the popup before the learner read it, and the app stores the release as seen. In B it can also open a different place. The learner can read the text again in Settings.

    Measured on a phone frame of 360 by 740 px with the sample texts, before a scroll of the popup:

    | Control of Learn below | A | B | C |
    | --- | --- | --- | --- |
    | The place bar, 1 release | The main button "Close" covers the 4 places | The main button "Close" covers the 4 places | No control |
    | The place bar, 3 releases | No control | No control (2 px of "Close") | The main button "Back to Learn" covers the 4 places |
    | "Open next lesson", 1 release | No control | The link "Go to Dictionary", 3 px high | No control |
    | "Open next lesson", 3 releases | No control | The link "Go to Settings" (20 px high) and the header of a release (11 px high) | No control |

    On desktop, B has a link over "Open next lesson" (36 px high with 1 release, 44 px high with 3 releases). A and C have no control over it.

## Accessibility notes

The `accessibility` agent reviewed the 3 options on 2026-12-25.

**Result.** No option has a BLOCKER. **Option A is the best for accessibility. C is second and B is third.** No mockup defect must be fixed before the human selects. The review found 2 MAJOR items. The build must fix them: the `close` event (all options) and the pinned bar of B. The pinned bar of A is a MINOR item with the same fix.

| Rank | Option | Main reason |
| --- | --- | --- |
| 1 | A: Sheet | One reading order, no control that hides content, 2 controls, and the first change is on the first screen at 200% text |
| 2 | C: Page | No pinned bar. But the older releases are behind a press, and at 320 px with 200% text the first screen shows no change |
| 3 | B: Card | The most controls (5 to 7), releases closed that the learner did not see, links that a slip of the hand can follow, and a control that the bar can cover at 200% text |

### Findings for all 3 options (requirements for the build)

- **MAJOR.** The focus move and the store of the seen version must not depend on the `cancel` event. In Firefox and in Chromium, a page cannot cancel `cancel` for a dialog that opened with no user action. Escape then closes the dialog at once, and the focus goes to the body element (WCAG 2.4.3). The designer saw this on 2026-12-26 in Firefox 162 and in Chromium 160 ([Checks by the designer](#checks-by-the-designer)). Fix: move the focus and write `release.seen` in the handler of the `close` event, for each way to close. Add a test in Chromium and Firefox. The test must let the popup open by itself, as on Learn: no click and no key press comes before the Escape key. In Chromium, a `page.evaluate` call of Playwright before the Escape key also counts as a user action. Thus the test also checks that the `cancel` event was not cancelable.
- MINOR. A popup that opens by itself can take a screen reader user away from the place that they read. Fix: test this path with NVDA and TalkBack.
- MINOR. A popup that opens late can take a tap that the learner aimed at a control of Learn. In A and B with 1 release, the control of the popup at that place is the main button "Close", which is over the place bar. In C with 3 releases, it is the main button "Back to Learn", also over the place bar. Only B has a control over "Open next lesson": a link or the header of a release. The table of open point 10 has the measured cases. Fix: ignore a press on a control of the popup for a short time after it opens. This changes "the controls work at once", so it needs a decision of the human: [open point 10](#open-points-for-the-human).
- MINOR. `list-style: none` can remove the list role in VoiceOver on Safari. Fix: `role="list"` on each list of changes.
- Test with NVDA and TalkBack: the name of the popup can be spoken 2 times. On Android, the Back gesture must store the version and place the focus.

### Option A: Sheet

- MINOR. In the live popup at 320 by 640 px with 200% text, the pinned bar takes 38% of the height. Rule 6 of the sheet says 25% or less. The still frames are correct. Fix (build): apply rule 6 from the measured height of the bar, and test it.

Good: the headings are correct, each release is a list, there are 2 controls, and no sideways scroll or clipped text.

### Option B: Card

- **MAJOR.** In the live popup at 320 by 640 px with 200% text, the pinned bar takes 43% of the height and can cover a link fully on Shift+Tab (WCAG 2.4.11). Fix (build): the bar scrolls with the body when it takes more than 25% of the height, and `scroll-padding-top` is the height of the bar or more.
- MINOR. The older releases are closed, although the learner did not see them. Fix: open each release that the learner did not see.
- MINOR. "Go to Learn" shows on Learn and only closes the card. Fix: show no link for the current place.
- At 200% text, the first screen shows the header of the release and no change text.

Good: each release header is a button in a heading with the correct `aria-expanded`.

### Option C: Page

- MINOR. "Back to Learn" at the top is a link that only closes the dialog. Fix: use a button, as at the end.
- MINOR. With the helpers off, a learner who cannot read the script gets nothing from <span lang="te">కొత్త</span>. Fix: always show the English meaning there, or remove the whole line.
- MINOR. At 320 px with 200% text, the first screen shows no change. Fix: put the word after the release, or omit it at this size.
- MINOR. The older releases are behind a press. No fix is required.
- MINOR. The status line must say the version, as the description of C says: "Version 0.1.0-alpha.6, release 2 of 3". At the review, the mockup said only "Release 2 of 3". The designer changed the mockup on 2026-12-26: the frames and the live popup now say the version. Fix (build): keep the version in the status line.

Good: the focus stays on "Older changes", and the current step dot differs by width, not only by color.

### Answers to the points of the designer

1. The focus on the title "Learn" after a close: agreed.
2. A popup up to 4 seconds after Learn shows is not a failure of WCAG AA. The risk is real for NVDA in browse mode and for TalkBack. Test it on both.
3. B, 5 to 7 tab stops and a link: acceptable. The problems are the covered control at large text and a press by mistake.
4. C, the off button and the status line: acceptable. The status line must include the version, as the description of C says. At the review, the mockup said only "Release 2 of 3". It now says the version: see the last MINOR item of option C.
5. C, Telugu text before the list: it does not block. A native speaker must still confirm the word.
6. A and B, 2 buttons "Close": keep both. The second one helps at large text.

### Measured by the reviewer

Text contrast in the live popups with 3 releases: 4.93:1 or more in light, 7.09:1 or more in dark. Focus ring: 5.95:1 light, 12.16:1 dark. axe: no violation in the 3 live popups. No sideways scroll or clipped box with the text spacing of WCAG 1.4.12 or with emulated forced colors. Escape gives the focus back to the button that opened the popup, in Chromium and Firefox. This result is only for a popup that a button opened. For a popup that opens with no user action, the MAJOR finding for all 3 options applies.

Not tested: NVDA, TalkBack, VoiceOver, JAWS, braille, voice control, switch devices, a real phone, Safari, a real contrast theme of Windows, the Android Back gesture and the automatic open of the real app. Firefox was tested only for focus, tab order, scroll keys and Escape.

In the comparison table, "Tab stops" counts controls. A popup that scrolls can add one stop for the scroll box.

## Checks by the designer

Run on 2026-12-25 in Chromium 160 with Playwright 1.65.2, on one Windows computer. The scripts and the screenshots are not in the repo.

**Changes on 2026-12-26, after review panel run 1 of PR #551.** The designer changed the generator and wrote the 3 HTML files again. Before the change, the generator gave the committed files, byte for byte. The mockups have 3 changes:

1. One sample text of 0.1.0-alpha.3 is different. The old text was about a streak, which this version of the app does not have. The new text is about the control "Colors" of Settings, which the [Settings group](../../docs/design-standard/components/content.md#settings-group) of the standard has.
2. The status line of C says the version and the place, in each frame and in the live popup.
3. One caption of screen 2 of C is a full sentence.

The designer then ran the check script again on the new files (frames, forced colors, live popup). It found no new failure. The designer also measured each number of the [Comparison](#comparison) again. A row below that names 2026-12-26 is new.

| Check | Result |
| --- | --- |
| Sideways scroll in a frame: the popup and the page, at 360 px, at 1120 px and at 320 px with 200% text | None, in the 3 options |
| A part of the popup outside its side edges, or a box that cuts its content | None |
| Targets in the popup | Each is 44 px or more, and 88 px or more at 200% text. The one exception is the frames of the middle of a motion in B, where the card is drawn at 97% |
| Telugu text | Each word is on one line. Each word that a learner reads is 22 px or more. The word of C is 40 px at 100% text and 80 px at 200% text |
| Live popup at 360 by 740 px and at 1280 by 800 px, light and dark | It opens with the motion of the option. The focus is on the title. The ring is 3 px. Escape closes it, and the focus goes back to the button. After the open with no control, the focus goes to the title "Learn" of the demo. The test closed that popup with the button "Close", not with Escape. In the demo, a click starts the timer, so the demo does not show a popup that opens with no user action |
| C: "Older changes" in the live popup | The release changes, the focus stays on the button, and the status text is "Version 0.1.0-alpha.6, release 2 of 3" (2026-12-26) |
| Reduced motion (the device setting, emulated) | The only animations are the fade of 120 ms on the popup and on the scrim |
| Forced colors (emulated, light and dark) | The popup has its edge of 2 px (A on desktop: the left edge). The focus ring is `CanvasText`. Each fill box has an edge. One defect was found and fixed: a main button with a `Highlight` fill had a label that a person could not read, because Chromium draws a plate in the page color behind the text. A button is now a system button, as the standard says |
| Sample texts | Each one passes the pattern of the spec and has 140 characters or less |
| 2026-12-26: Escape on a modal dialog that a timer opened, with no user action before. A test page that cancels `cancel`, in Chromium 160 and Firefox 162 | In the 2 browsers, `cancel` was not cancelable. The dialog closed at once, and the focus went to the body element |
| 2026-12-26: the same test, but a mouse click came before the dialog opened | In the 2 browsers, the page canceled the first Escape. A second Escape closed the dialog at once |
| 2026-12-26: the same test with no click, but with a `page.evaluate` call of Playwright before Escape | Chromium: the page canceled the first Escape, as after a click. Firefox: `cancel` was not cancelable |
| 2026-12-26: the spec maximum (5 changes of 140 characters in each release) in a phone frame | Each option scrolls. The numbers are in the [Comparison](#comparison) |
| 2026-12-26: which control of the popup is over a control of Learn, in a phone frame and a desktop frame | The table of [open point 10](#open-points-for-the-human) |

Not tested: Safari, a real phone, a real contrast theme of Windows, a screen reader, a braille display, and the text spacing of WCAG 1.4.12. Firefox was used only for the `cancel` test. No person measured a contrast ratio: each pair is a pair of the list that CI checks. The static reference page of the standard (`design/standard/index.html`) has no forced-colors rule for a button. Bead OtherTongue-cdta.79 updates that page.
