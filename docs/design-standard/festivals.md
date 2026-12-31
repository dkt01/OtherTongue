# 10. Festivals

On a festival day of the language, the app has a small decoration, a notice that says why, and a culture note. This chapter gives the rules of the feature for each language. The festivals of Telugu are in [the Telugu skin](skins/telugu.md#festival-skins). The data, the dates, the rule for the day and the tests are in [the festival spec](../specs/festivals.md).

**State: proposal, with some points decided.** The human selected option B, whose mockups show this feature. On 2026-12-23 the human answered questions Q1 to Q10 of the festival spec (its section 16). Version 9 of this standard has those answers. It also has the rows of section 13 of the spec that bead OtherTongue-cdta.38 applies: S1 to S4, S6 to S13 and S15.

3 decisions have their answers ([Answered decisions](changing-the-standard.md#answered-decisions)):

- D11: if the feature is in the first build.
- D12: who confirms a festival.
- D13: where the decoration is.

The human did not decide 3 points ([Open decisions](changing-the-standard.md#open-decisions)):

- D14: how many days a festival is on.
- D15: if an unverified festival ships.
- D16: the lesson-end drawing.

The spec uses the proposal of this standard for each of the 3 open points. Each rule below that depends on one of them says so.

**No festival list, name, greeting, culture note or drawing in this standard is native-verified.**

These terms are the terms of the spec (its section 1):

| Term | Meaning |
| --- | --- |
| Home page | A page of the Home template: Learn or Script ([Page templates](layout-navigation.md#page-templates)) |
| On | A festival is on when one of its date rows holds the local date of the device |
| Festival of the day | The one festival that decorates the app on a day (rule 12) |
| Decorated page | A Home page in a page view that shows a festival |
| Page with only the badge | A page that is not a Home page and that has the badge on its logo tile (rule 6) |
| Reader | A native speaker who confirms content |

## The 3 parts

A decoration with no reason confuses: the learner thinks that the app has an error or a new version. Thus each festival has 3 parts that always come together.

1. **The decoration.** It is small, and it is in fixed slots.
2. **The notice.** It names the festival in English and in the language, and it says why the app looks different.
3. **The culture note.** It is one press from the notice. The learner can read it on each day of the year.

There are 2 declared cases with fewer parts. A festival of the kind "note only" has the culture note only. A page with only the badge has a drawing and no words about the festival: the notice and the last line are on the Home pages (rule 6).

## Rules

1. **No text is on a festival color.** A festival skin has no text color. The one declared case is in [The declared case](#the-declared-case).
2. **A decoration adds no box.** It draws only in the 3 festival slots ([Motifs](motifs.md#slots)). No control moves.
3. A decoration takes no pointer input and has no name for a screen reader.
4. **A festival does not change** the theme, the text colors, the surface colors, the focus ring, the colors "ok", "wrong" and "draft", the layout, the type, the shapes, the navigation, an icon of a control, the motion, the order of the lessons, the "Next" rule or the review queue.
5. **A task page has no decoration:** a lesson step, a quiz, a review, a form and the review portal.
6. **Where the decoration is.** The human decided this on 2026-12-23 ([D13](changing-the-standard.md#answered-decisions)).
   - The card drawing, the notice and the last line are only on the Home pages: Learn and Script. Thus each page with a card drawing or a notice has its reason on it.
   - The badge is on the logo tile of each page that shows the tile ([Logo tile](components/navigation.md#logo-tile), rule 3). A task page and the review portal have no badge (rule 5).
   - A page with only the badge has no card drawing, no notice and no last line. Examples: the Dictionary, a dictionary entry and Settings. The reason is on Learn and on Script, 1 press away in the place navigation. The next point has the 2 exceptions.
   - The welcome page ([The first run](patterns/README.md#the-first-run)) and the privacy note show the logo tile, so they have the badge. They have no place navigation, so the reason is not always 1 press away there. The human accepted this on 2026-12-28 ("Show the badge").
   - On a phone, Settings, a dictionary entry and a culture note show the tile, so they have the badge ([Page templates](layout-navigation.md#page-templates), rule 5). The human decided this on 2026-12-28 ("Tile with badge").
   - A page that shows no logo tile has no badge.
7. The notice is the one new box. It is not a dialog and it does not interrupt. The parts below it are lower while it is open.
8. The decoration is static in version 1. It has no sound.
9. A festival skin belongs to the active language only.
10. With forced colors, each festival drawing is hidden. The notice stays and has an edge.
11. The learner can turn the feature off ([Setting](#setting)).
12. **2 festivals on one day.** One festival at most decorates the app on a day: the festival of the day. If 2 festivals or more are on, the festival with the shorter date row wins. If the rows have the same length, the festival that is earlier in the list of the human wins. The human decided this on 2026-12-23 ("Shorter wins, then list order (Recommended)"). The spec has the rule and its examples (section 6, rule 4). The list of culture notes and the culture note of the other festival say in words which festival the app shows ([Culture note](components/content.md#culture-note)).
13. **The public site, e-mail and the review portal have no festival part:** no festival skin, no notice and no culture note.

## What a festival skin has

A festival skin is data and drawings. It has no layout and no logic.

| Part | A festival skin gives | It cannot change |
| --- | --- | --- |
| Colors | `--f-color-1`, `--f-color-2`, `--f-color-3`, each with a light and a dark value | Each core color and each skin color. Text never uses a festival color |
| Drawings | `f-motif-card`, `f-motif-badge`, `f-motif-tile` | The count, the size and the place of the slots |
| Notice | The name of the festival, and one sentence about it | The structure, the place and the buttons of the notice |
| Each other part | Nothing | All of it |

A festival color needs no contrast ratio, because a festival drawing carries no meaning. The notice carries the meaning in words.

## The declared case

The card drawing of a festival (`f-motif-card`) takes the place of the large letter on the next-lesson card. Text of the card can cross it. This is the one drawing behind text in the app.

1. The drawing has the color `--s-color-accent-faint`. On the card of the Script place it has `--s-color-second-faint`. It does not use a festival color.
2. The contrast of the text on the drawing is pair 42 and pair 43 of [the pair list](color/pairs.md#the-declared-case). CI checks them for each skin.
3. A festival adds no contrast work: each festival drawing in this slot has the same color.

## The notice

The notice is a tile, because a tile is how the app teaches a word.

| Part | Value |
| --- | --- |
| Place | Only on a Home page. The first item of the page after the page title and the helper switches. Above the next-lesson card |
| Element | A `section` with a heading. It is a region with the name of the festival. It is not a live region |
| Box | Fill `--s-color-card`. Edge of `--c-shape-line` in `--s-color-line`. `--c-shape-radius-card`. Padding `--c-space-3` |
| Kicker | "Festival today". For an "expected" date: "Festival about now" (rule 5) |
| Name | The English name: an `h2` in `--c-type-size-heading`, `--c-type-weight-title`. Then the name in the script with its romanization |
| Drawing | `f-motif-tile`, 4.5 rem, at the upper right. In a narrow notice it has the first row alone (rule 7) |
| Sentence | One sentence about the festival, then why the app looks different: "Many Telugu families celebrate the harvest today. That is why the app has a muggu today." This example is a draft of the design files. It is not the text of a festival record. In the app, the sentence is `notice_en` of the record ([spec](../specs/festivals.md), section 7, rule 1) |
| Actions | "Read about Sankranti" (second button). "Close" (quiet button), with the name "Close the Sankranti notice" |

1. "Close" hides the notice for that festival until its date row ends: on each Home page, on this device. The card drawing, the badge and the last line stay.
2. After "Close", the focus goes to the title of the next-lesson card, which is the item after the notice. The title has `tabindex="-1"`. The title is not a control. Thus a second press of Enter or Space, after the press on "Close", starts no lesson. If the page has no next-lesson card, the focus goes to the `h1` of the page.
3. **The last line of each decorated page** says: "Festival look today: **Sankranti**." with 2 links, "About Sankranti" and "Festival settings". It is plain text in `--c-type-size-small` and `--s-color-text-muted`, above "Report a problem". It is on the page on each day of the festival, also while the notice is open. Thus the reason is always on a decorated page.
4. The sentence says "Many Telugu families celebrate …". It does not say "Happy …" to the learner ([Rules of respect](#rules-of-respect)).
5. **An "expected" date.** For a date row with the certainty "expected", the texts say "about now" in place of "today". The kicker is "Festival about now". The last line starts with "Festival look about now:". The tag of the list of culture notes is "About now". The sentence of the notice also says "about now".
6. **All or none in a page view of a Home page.** The dates are on the device. The card drawing, the notice (if the learner did not close it) and the last line are in the first paint of the page content, or that page view has none of them. The next page view tries again. The app does not add the notice to a page that is in view, so the notice never moves a part of such a page. A card drawing with no notice and no last line must not occur. The badge of a page with only the badge is different: it can come after the first paint, because it adds no box ([Layers](layers.md#how-each-layer-applies), rule 7). The spec gives the wait and its limit (section 6, rule 6).
7. **A narrow notice.** When the notice is too narrow for the name beside the drawing, the drawing has the first row alone, at the right. The kicker and the name start below it. Thus no text crosses the drawing, also at 320 px with 200% text.
8. **A long English name** can break inside the word in 2 places of the notice: the heading, and the button "Read about …".
   - The first choice is a break point between 2 parts of the word: a soft hyphen (U+00AD) in the name that these 2 places show, and not in `name_en` of the festival record. The word then breaks at that place, and the line ends with a hyphen. The `linguist` or a reader selects the place of the break point for each long name. The designer does not select it.
   - The bead that builds the notice decides where the break point is stored. The soft hyphen must not be in `name_en` of the festival record, because the culture note, the list of culture notes and the page title also show `name_en`. Only the heading of the notice and the button "Read about …" use the break point.
   - A long name with no break point breaks where the line ends (`overflow-wrap: anywhere`), in the heading and in the label of the button.
   - The label of the button can then have more than 2 lines. On the reference page with 200% text, it has 3 lines or fewer at 360 px, and 4 lines or fewer at 320 px. The button then has `--c-shape-radius-card` ([Button](components/actions.md#button), rule 3). Rule 4 of [Type](type.md#rules) names this button as one of the 2 buttons with such a break. Rule 2 of [Small windows and large text](layout-navigation.md#small-windows-and-large-text) names its label as one of the 2 labels with more than 2 lines.
   - The name in the script never breaks inside a word ([the wrap rule](type.md#the-wrap-rule)).
9. **The test for rules 7 and 8.** The build must test each festival name of the language in the heading and in the button. The test has 2 widths, 320 px and 360 px, each with 200% text. No name crosses the drawing, no text is cut, and the notice does not scroll sideways. The build must also check that a screen reader speaks a name with a soft hyphen as one word. No such test is in the repository yet: the bead that builds the notice writes these tests.

The human accepted rules 7 to 9 on 2026-12-27: "Accept fix". The question was the proposal of open point 9 of [the README of the drawings](../../design/OtherTongue-cdta.34/README.md#open-points-for-the-human). No mockup draws the narrow notice. The reference page shows it.

## Culture notes

1. Each festival has a [culture note](components/content.md#culture-note). The note is open on each day of the year, in the Dictionary, view "Culture notes".
2. The note teaches each greeting as something that people say, and it lists words that open the dictionary. A festival has 0, 1 or 2 greetings. A day of mourning has none.
3. The note of a festival that has its decoration says what the app shows on the days of the festival, and how to turn the decorations off. The note of each other festival has no such part. In 2 cases, a fixed text takes the place of the first text ([Culture note](components/content.md#culture-note), part 9).
4. A note that a native speaker did not confirm has the tag "Unverified".
5. A note can ship before its decoration, with the tag. Proposal. **Open: [D15](changing-the-standard.md#open-decisions).**
6. **The drawing beside the name of a culture note is not a decoration of a day.** It shows on each day of the year, also when another festival is the festival of the day. It shows only if the festival has its decoration (rule 7 of [Data](#data)), the app has the skin, and "Show festival decorations" is on.

## Setting

Settings has a group "Festivals".

1. One switch: "Show festival decorations". It is on by default.
2. Its hint says what it hides (each festival drawing, the notice and the last line), that the culture notes stay, and where they are. It ends with "Saved on this device."
3. A second row, "Culture notes", has the button "Open culture notes".
4. The setting is saved on the device, as the theme is. The spec gives the 2 values on the device (section 9). They need an amendment of ADR-0002. Bead OtherTongue-cdta.36 writes it, and the human approves it. **Open until then: [A3](changing-the-standard.md#open-decisions).**
5. With the switch off, no page has the badge, a Home page has no card drawing, no notice and no last line, and a culture note has no drawing. The culture notes stay.

## Rules of respect

These rules are a proposal for the native speaker and the human. They apply to each language.

1. **A decoration is a culture lesson and not a religious act.** Draw things from the door, the street and the table: garlands, lamps, kites, flowers, food. Do not draw a deity, a place of worship or a ritual object.
2. **The list has balance across regions and faiths.** A learner must not conclude that all speakers of a language have one faith or one region.
3. **The app never assumes the faith of the learner.**
4. A day of mourning or fasting gets a note and no decoration. The record has a kind for that: note only.
5. **A reader confirms only a festival that the reader says they can confirm.** For a festival that no reader can confirm yet, the human looks for one more reader. No file records the faith, the home region or the community of a reader, and no question asks for it. The human accepted this on 2026-12-23 ([D12](changing-the-standard.md#answered-decisions)). The spec has the rules (section 2, rules 3 and 4).
6. A festival is on for 3 days in a row or less. A longer festival gets its main days. **Open: [D14](changing-the-standard.md#open-decisions).**
7. No commercial tone: no offer, no count of days, no "do not miss".
8. No flash and no moving sparks, also in a later version. This excludes a fireworks effect.

**Who decides:** a reader confirms each name, greeting, note and drawing. The human owns the final list and the order of delivery. An agent can propose and draw. An agent cannot approve.

## Data

The spec owns the data of the feature (its sections 3 to 5 and 9). The `festival` record is [amendment 5 of ADR-0008](../adr/0008-content-schema.md#amendment-5-festival-records-additive-bead-othertongue-cdta31) ([A2](changing-the-standard.md#answered-decisions)). This list has only the points that the design depends on.

1. **A `festival` record for each language**, in the content pack: id, names, the skin id, the note, the greetings, the kind (decorate, or note only), the sources and the verification state. The note is the note record of [ADR-0008](../adr/0008-content-schema.md). Each greeting is an example record. The words are the lexeme records that the note lists.
2. **Date rows in the same record.** Each row has a start date, an end date and a certainty: "fixed", "official" or "expected".
   - The rows are not keyed by year. A festival can have 0, 1 or more rows in a calendar year.
   - The app does not compute a lunar date. Version 1 has no computed date at all: the human decided that computed dates are for a later version (2026-12-23, "Orders in v1, computed later").
   - A person enters each date from a named source. A "fixed" date is the same month and day in each year, and its row needs no source. CI checks that each other row has a source.
   - An "expected" date depends on the sighting of the moon. Its row holds the expected day and 1 day on each side.
3. **When the dates end:** no decoration and no notice. The notes stay. A source can give the dates of 1 year only: for Telugu, a government order does. From 1 December, CI warns about a festival with no row that starts in the next calendar year. The spec has the exact case (section 4, rule 9).
4. **Time zone:** the app uses the local calendar date of the device. No server call decides the day.
5. **Dismissal:** a value on the device, by festival id and date row. It is not an event in the progress log.
6. **Offline:** the date rows, the note and the drawings are in the content pack and the app shell. A festival day needs no network.
7. **Unverified skins:** a festival skin ships only after a native speaker confirms it, because a decoration is more visible than a draft lesson. Proposal ([D15](changing-the-standard.md#open-decisions)).

The check list for a new festival is in [Add a festival](add-a-festival.md).
