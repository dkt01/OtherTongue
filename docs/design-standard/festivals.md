# 10. Festivals

On a festival day of the language, the app has a small decoration, a notice that says why, and a culture note. This chapter gives the rules of the feature for each language. The festivals of Telugu are in [the Telugu skin](skins/telugu.md#festival-skins).

**State: proposal.** The human selected option B, whose mockups show this feature. The human did not decide these points: if the feature is in the first build ([D11](changing-the-standard.md#open-decisions)), who confirms the list ([D12](changing-the-standard.md#open-decisions)), where the decoration is ([D13](changing-the-standard.md#open-decisions)), how many days ([D14](changing-the-standard.md#open-decisions)), if an unverified festival ships ([D15](changing-the-standard.md#open-decisions)) and the lesson-end drawing ([D16](changing-the-standard.md#open-decisions)). Each rule below that depends on one of them says so.

**No festival list, name, greeting or culture note in this standard is native-verified.**

## The 3 parts

A decoration with no reason confuses: the learner thinks that the app has an error or a new version. Thus each festival has 3 parts that always come together.

1. **The decoration.** It is small, and it is in fixed slots.
2. **The notice.** It names the festival in English and in the language, and it says why the app looks different.
3. **The culture note.** It is one press from the notice. The learner can read it on each day of the year.

## Rules

1. **No text is on a festival color.** A festival skin has no text color. The one declared case is in [The declared case](#the-declared-case).
2. **A decoration adds no box.** It draws only in the 3 festival slots ([Motifs](motifs.md#slots)). No control moves.
3. A decoration takes no pointer input and has no name for a screen reader.
4. **A festival does not change** the theme, the text colors, the surface colors, the focus ring, the colors "ok", "wrong" and "draft", the layout, the type, the shapes, the navigation, an icon of a control, the motion, the order of the lessons, the "Next" rule or the review queue.
5. **A task page has no decoration:** a lesson step, a quiz, a review, a form and the review portal.
6. The decoration is on the main pages. Proposal. **Open: [D13](changing-the-standard.md#open-decisions)** (the other choice is the home page only).
7. The notice is the one new box. It is not a dialog and it does not interrupt. The parts below it are lower while it is open.
8. The decoration is static in version 1. It has no sound.
9. A festival skin belongs to the active language only.
10. With forced colors, each festival drawing is hidden. The notice stays and has an edge.
11. The learner can turn the feature off ([Setting](#setting)).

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
| Place | The first item of the page after the page title and the helper switches. Above the next-lesson card |
| Element | A `section` with a heading. It is a region with the name of the festival. It is not a live region |
| Box | Fill `--s-color-card`. Edge of `--c-shape-line` in `--s-color-line`. `--c-shape-radius-card`. Padding `--c-space-3` |
| Kicker | "Festival today" |
| Name | The English name: an `h2` in `--c-type-size-heading`, `--c-type-weight-title`. Then the name in the script with its romanization |
| Drawing | `f-motif-tile`, 4.5 rem, at the upper right |
| Sentence | One sentence about the festival, then why the app looks different: "Many Telugu families celebrate the harvest today. That is why the app has kites today." |
| Actions | "Read about Sankranti" (second button). "Close" (quiet button), with the name "Close the Sankranti notice" |

1. "Close" hides the notice for that festival in that year. The decoration and the last line stay.
2. After "Close", the focus goes to the next item of the page.
3. **The last line of each decorated page** says: "Festival look today: **Sankranti**." with 2 links, "About Sankranti" and "Festival settings". It is plain text in `--c-type-size-small` and `--s-color-text-muted`, above "Report a problem". It is on the page on each day of the festival, also while the notice is open. Thus the reason is always on the page.
4. The sentence says "Many Telugu families celebrate …". It does not say "Happy …" to the learner ([Rules of respect](#rules-of-respect)).
5. For a festival whose date is "expected", the texts say "about now" in place of "today".
6. **The notice never moves a part of a page that is in view.** The dates are on the device. If the app knows the festival before it draws a main page, the notice is in the first paint of that page. If the app knows the festival only after the first paint ([Layers](layers.md#how-each-layer-applies), rule 7), it does not add the notice to that page. The notice then shows at the next load of a main page.

## Culture notes

1. Each festival has a [culture note](components/content.md#culture-note). The note is open on each day of the year, in the Dictionary, view "Culture notes".
2. The note teaches the greeting as something that people say, and it lists words that open the dictionary.
3. The note says what the app shows on the days of the festival, and how to turn the decorations off.
4. A note that a native speaker did not confirm has the tag "Unverified".
5. A note can ship before its decoration, with the tag. Proposal. **Open: [D15](changing-the-standard.md#open-decisions).**

## Setting

Settings has a group "Festivals".

1. One switch: "Show festival decorations". It is on by default.
2. Its hint says what it hides (the decoration and the notice on each page), that the culture notes stay, and where they are. It ends with "Saved on this device."
3. A second row, "Culture notes", has the button "Open culture notes".
4. The setting is saved on the device, as the theme is. **Open: needs an ADR ([A3](changing-the-standard.md#open-decisions)).**

## Rules of respect

These rules are a proposal for the native speaker and the human. They apply to each language.

1. **A decoration is a culture lesson and not a religious act.** Draw things from the door, the street and the table: garlands, lamps, kites, flowers, food. Do not draw a deity, a place of worship or a ritual object.
2. **The list has balance across regions and faiths.** A learner must not conclude that all speakers of a language have one faith or one region.
3. **The app never assumes the faith of the learner.**
4. A day of mourning or fasting gets a note and no decoration. The record has a kind for that: note only.
5. For a festival outside the tradition or the region of the first reader, a second reader from that tradition confirms the note and the drawing. **Open: [D12](changing-the-standard.md#open-decisions).**
6. A festival is on for 3 days in a row or less. A longer festival gets its main days. **Open: [D14](changing-the-standard.md#open-decisions).**
7. No commercial tone: no offer, no count of days, no "do not miss".
8. No flash and no moving sparks, also in a later version. This excludes a fireworks effect.

**Who decides:** a native speaker confirms each name, greeting, note and drawing. The human owns the final list and the order of delivery. An agent can propose and draw. An agent cannot approve.

## Data

**Open: needs an ADR ([A2](changing-the-standard.md#open-decisions)).** The proposal of the mockups:

1. **A `festival` record for each language**, in the content pack: id, names, the skin id, the note, the greeting, the words, the kind (decorate, or note only), the sources and the verification state. The note is the note record of [ADR-0008](../adr/0008-content-schema.md). The greeting is an example record. The words are lexeme records.
2. **A date table in the same record:** one row for each year, with a start date, an end date and a certainty (fixed, computed or expected). The app does not compute a lunar date. A person enters each date from a named source, and CI checks that each row has a source.
3. **When the table ends:** no decoration and no notice. The notes stay. CI warns when the table has less than 12 months left.
4. **Time zone:** the app uses the local calendar date of the device. No server call decides the day.
5. **Dismissal:** a flag on the device, by festival id and year. It is not an event in the progress log.
6. **Offline:** the date table, the note and the drawings are in the content pack and the app shell. A festival day needs no network.
7. **Unverified skins:** a festival skin ships only after a native speaker confirms it, because a decoration is more visible than a draft lesson. Proposal ([D15](changing-the-standard.md#open-decisions)).

The check list for a new festival is in [Add a festival](add-a-festival.md).
