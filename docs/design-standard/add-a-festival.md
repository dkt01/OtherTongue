# 15. Add a festival

This chapter is the check list for one festival of one language. The rules of the feature are in [Festivals](festivals.md). The feature itself is a proposal with open decisions: read the state at the top of that chapter first. The data of a festival is in [the festival spec](../specs/festivals.md).

A festival has 3 parts that come together: the decoration, the notice and the culture note. A festival of the kind "note only" has the culture note only.

## Who does what

| Person | Task |
| --- | --- |
| A designer or an agent | Proposes the festival, writes the draft note and makes the drawings |
| A reader (a native speaker who confirms content) | Confirms the name, each greeting, the note, the words and the drawings. A reader confirms only a festival that the reader says they can confirm ([Rules of respect](festivals.md#rules-of-respect), rule 5) |
| The human | Owns the list and the order of delivery. Looks for each reader |

An agent cannot approve a festival.

## Check list

### 1. The proposal

1. Name the festival in English and in the language, with romanization. Mark each text as a draft.
2. Say who celebrates it and where: region, faith, community. Use "many families", not "all".
3. Check the balance of the list with this festival in it ([Rules of respect](festivals.md#rules-of-respect), rule 2).
4. Select the kind: "decorate", or "note only". A day of mourning or fasting is "note only".
5. The human accepts the festival for the list.

### 2. The dates

1. Find each date in a named source. Do not compute a lunar date.
2. For each date row: the start date, the end date and the certainty ("fixed", "official" or "expected"). A "fixed" date is the same month and day in each year, and its row needs no source. The rows are not keyed by year: a festival can have 0, 1 or more rows in a calendar year.
3. The festival is on for 3 days in a row or less. A longer festival gets its main days.
4. A date that depends on the sighting of the moon is "expected". Its row holds the expected day and 1 day on each side. The texts then say "about now" ([The notice](festivals.md#the-notice), rule 5).
5. The record ships with each date that the source gives. A source can give the dates of 1 year only. A person then enters the dates of the next year when the source has them. From 1 December, CI warns about a festival with no row that starts in the next calendar year.
6. The rows of 2 festivals of the kind "decorate" can hold the same day. This is not an error. The app selects the festival of the day ([Festivals](festivals.md#rules), rule 12).

### 3. The culture note

1. Write the note with the parts of [Culture note](components/content.md#culture-note): "What it is" in 3 short paragraphs, the greetings, the words.
2. The note says what people do. It does not tell the learner what to believe or to do.
3. Each word of the list has a dictionary entry.
4. The note has the tag "Unverified" until a native speaker confirms it.
5. A festival has 0, 1 or 2 greetings. A day of mourning has none. Each greeting has a sound, or the device voice speaks it.
6. The note names its sources in the record.

### 4. The festival skin

Only for the kind "decorate".

1. Select 3 decoration colors, each with a light and a dark value: `--f-color-1` to `--f-color-3`. No text uses them.
2. Make 3 drawings: `f-motif-card` (one color, for the next-lesson card), `f-motif-badge` (one shape, for the logo tile) and `f-motif-tile` (for the notice).
3. Obey [Drawing rules](motifs.md#drawing-rules). Draw things from the door, the street and the table. No deity, no place of worship and no ritual object.
4. Write the sentence of the notice: one fact about the festival, then why the app looks different. "Many Telugu families celebrate the harvest today. That is why the app has a muggu today."
5. The skin has no motion and no sound.
6. If the English name is long, the `linguist` or a reader selects its break point ([The notice](festivals.md#the-notice), rule 8).

### 5. The checks

1. No control moves: close the notice, then compare a Home page with the festival skin on and off. The count of controls that move must be 0. The notice is the one box that a festival adds, so the check is done with the notice closed ([The notice](festivals.md#the-notice), rule 6).
2. The next-lesson card still starts in the first screen of a phone at 100% text. If it does not, shorten the sentence of the notice.
3. No text is on a festival color.
4. With forced colors, each drawing is hidden, and the notice has an edge.
5. A screen reader gets the notice as a region with a heading, and gets no drawing.
6. The page is correct in the 2 themes. A festival does not change light to dark.
7. The last line of the page names the festival and has its 2 links.
8. With "Show festival decorations" off, no page has the badge, and a Home page has no card drawing, no notice and no last line. The note stays in the list, and it has no drawing.
9. "Close" hides the notice for that festival until its date row ends. The focus goes to the title of the next-lesson card ([The notice](festivals.md#the-notice), rule 2).
10. The festival works offline.
11. A page view of a Home page has the card drawing, the notice and the last line in its first paint, or it has none of them ([The notice](festivals.md#the-notice), rule 6).
12. A page with only the badge has no other festival part. A task page and the review portal have no festival part.
13. Small windows and large text: do the 2 checks below at 320 px and at 360 px.
    - **The notice,** with 200% text: the name does not cross the drawing of the notice, no text is cut, and the notice does not scroll sideways ([The notice](festivals.md#the-notice), rules 7 to 9).
    - **The audio button of each greeting,** with 100% text and with 200% text ([Audio button](components/actions.md#audio-button), rule 3). No part of the label is outside the edge of the button. With a label of more than 2 lines, the button has `--c-shape-radius-card`. While the clip plays, the button keeps its height and its radius. No script word is split or cut, and no script word is smaller at 200% text than at 100% text. The card of the greeting does not scroll sideways. The name of the button has the greeting and its romanization.

### 6. Before it ships

1. A reader confirmed the name, each greeting, the note and the 3 drawings. The reader sees the drawings and the colors on a drawing sheet ([spec](../specs/festivals.md), section 3, rule 10).
2. A word of the note that no reader confirmed has its own tag "Unverified". It does not block the decoration: the human decided this on 2026-12-23 ("No, do not block (Recommended)", question Q10 of the spec).
3. No file records the faith, the home region or the community of a reader.
4. The record has its sources and its verification state.
5. The `accessibility` agent reviewed the page.
6. If the decoration is not confirmed, the note can ship alone with the tag "Unverified". Proposal: [D15](changing-the-standard.md#open-decisions).

## What must not occur

- A card drawing with no notice and no last line on its page. A notice with no culture note.
- "Happy …" to the learner. The app does not assume a faith.
- A count of days to a festival, an offer, or "do not miss".
- A flash, moving sparks or a fireworks effect.
- A change of a control or of a color of text for a festival. The lesson-end drawing also stays (proposal: [D16](changing-the-standard.md#open-decisions)).
- A festival for a language that is not the active language.
- A record of the faith, the home region or the community of a reader.
