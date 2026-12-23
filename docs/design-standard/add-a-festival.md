# 15. Add a festival

This chapter is the check list for one festival of one language. The rules of the feature are in [Festivals](festivals.md). The feature itself is a proposal with open decisions: read the state at the top of that chapter first.

A festival has 3 parts that come together: the decoration, the notice and the culture note. A festival of the kind "note only" has the culture note only.

## Who does what

| Person | Task |
| --- | --- |
| A designer or an agent | Proposes the festival, writes the draft note and makes the drawings |
| A native speaker | Confirms the name, the greeting, the note, the words and the drawings |
| A second reader | Confirms a festival outside the tradition or the region of the first reader. Open: [D12](changing-the-standard.md#open-decisions) |
| The human | Owns the list and the order of delivery |

An agent cannot approve a festival.

## Check list

### 1. The proposal

1. Name the festival in English and in the language, with romanization. Mark each text as a draft.
2. Say who celebrates it and where: region, faith, community. Use "many families", not "all".
3. Check the balance of the list with this festival in it ([Rules of respect](festivals.md#rules-of-respect), rule 2).
4. Select the kind: "decorate", or "note only". A day of mourning or fasting is "note only".
5. The human accepts the festival for the list.

### 2. The dates

1. Find the date for each of the next years from a named source. Do not compute a lunar date.
2. For each year: the start date, the end date and the certainty (fixed, computed or expected).
3. The festival is on for 3 days in a row or less. A longer festival gets its main days.
4. A date that depends on the sighting of the moon is "expected". The texts then say "about now".
5. The table has 12 months or more of dates when it ships.

### 3. The culture note

1. Write the note with the parts of [Culture note](components/content.md#culture-note): "What it is" in 3 short paragraphs, the greeting, the words.
2. The note says what people do. It does not tell the learner what to believe or to do.
3. Each word of the list has a dictionary entry.
4. The note has the tag "Unverified" until a native speaker confirms it.
5. The greeting has a sound, or the device voice speaks it.
6. The note names its sources in the record.

### 4. The festival skin

Only for the kind "decorate".

1. Select 3 decoration colors, each with a light and a dark value: `--f-color-1` to `--f-color-3`. No text uses them.
2. Make 3 drawings: `f-motif-card` (one color, for the next-lesson card), `f-motif-badge` (one shape, for the logo tile) and `f-motif-tile` (for the notice).
3. Obey [Drawing rules](motifs.md#drawing-rules). Draw things from the door, the street and the table. No deity, no place of worship and no ritual object.
4. Write the sentence of the notice: one fact about the festival, then why the app looks different. "Many Telugu families celebrate the harvest today. That is why the app has kites today."
5. The skin has no motion and no sound.

### 5. The checks

1. No control moves: close the notice, then compare the home page with the festival skin on and off. The count of controls that move must be 0. The notice is the one box that a festival adds, so the check is done with the notice closed ([The notice](festivals.md#the-notice), rule 6).
2. The next-lesson card still starts in the first screen of a phone at 100% text. If it does not, shorten the sentence of the notice.
3. No text is on a festival color.
4. With forced colors, each drawing is hidden, and the notice has an edge.
5. A screen reader gets the notice as a region with a heading, and gets no drawing.
6. The page is correct in the 2 themes. A festival does not change light to dark.
7. The last line of the page names the festival and has its 2 links.
8. With "Show festival decorations" off, the page has no decoration, no notice and no last line. The note stays in the list.
9. "Close" hides the notice for that festival in that year, and the focus goes to the next item.
10. The festival works offline.

### 6. Before it ships

1. A native speaker confirmed the name, the greeting, the note, the words and the 3 drawings.
2. For a festival outside the tradition or the region of that reader, a second reader confirmed the note and the drawings.
3. The record has its sources and its verification state.
4. The `accessibility` agent reviewed the page.
5. If the decoration is not confirmed, the note can ship alone with the tag "Unverified". Proposal: [D15](changing-the-standard.md#open-decisions).

## What must not occur

- A decoration with no notice, or a notice with no culture note.
- "Happy …" to the learner. The app does not assume a faith.
- A count of days to a festival, an offer, or "do not miss".
- A flash, moving sparks or a fireworks effect.
- A change of a control or of a color of text for a festival. The lesson-end drawing also stays (proposal: [D16](changing-the-standard.md#open-decisions)).
- A festival for a language that is not the active language.
