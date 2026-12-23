# The 3 options as a design system: festivals, other languages, and the outline of a standard (2026-12-23)

- **Bead:** OtherTongue-cdta.1. This file is the "system round". It adds to [README.md](README.md). It does not replace it.
- **Status:** a proposal. No choice yet. Review panel run 1 looked at this file and the 3 system files. The `accessibility` agent found 0 blockers, 0 majors and 5 minors in the system files. Panel fix round 1 (2026-12-23) changed the files for these findings. Review panel run 2 looked at panel fix round 1. The `accessibility` agent found 1 major in the 6 HTML files: at 200% text, the pinned keyboard hid the control that had the focus. In the system files, this is the typed answer of frame L1d. Panel fix round 2 (2026-12-23) changed the files for this major and for the minors of run 2. The `accessibility` agent has not checked panel fix round 2. See [Accessibility notes, panel run 2](README.md#accessibility-notes-panel-run-2) in the README.
- **Why:** the human said: "I like the idea of festival decorations for major festivals as it helps immerse the learner in the culture. I would like some way to help the learner discover more instead of being confused about why the app looks different. Also, think ahead to how each of these designs would adapt to new languages like Hindi, Tamil, Japanese, or Spanish. The end goal is to generate a comprehensive design standard future ux designers will draw from and expand upon using a common design language".
- **Language text:** each Telugu greeting, festival name and note text in the new files is a draft. A native speaker has not checked it. The Hindi, Tamil, Japanese and Spanish words are sample text. No native speaker checked them.

|                               | [A: Warm desk](option-a-system.html)                   | [B: Word path](option-b-system.html)                               | [C: Today](option-c-system.html)                               |
| ----------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------ | -------------------------------------------------------------- |
| Festival idea                 | "At the door": a garland or a row of lamps, and a muggu | The festival comes as a word tile. Kites or lamps on the next card | "The weave changes": the band pattern and the greeting line    |
| How the learner finds out     | Compact notice row with a small muggu drawing           | Notice tile with the festival word                                 | Compact notice row, and the greeting below "Today"             |
| Where the notes are           | Help, "Culture notes"                                  | Dictionary, "Culture notes"                                        | Course, "Culture"                                              |
| Language skin                 | Thin: 1 decoration color and 1 motif tile              | Full: all colors from a recipe, the letter, the flower             | Thin: 3 decoration colors and 1 band pattern                   |
| Active language (2 languages) | Chip in row 2 of the masthead                          | The logo tile is the switcher. The name of the language is below it | Chip beside the page title                                     |

This table says what each option does. The comparison of the 3 options and the rank are in [One comparison table](#one-comparison-table). The rank as a system is C, then B, then A.

## How to open

Open a file in a browser. Each file is one page with no outside requests and no script that loads data. The frames look the same as in the option files. The check boxes at the top hide a frame type. The link at the top of each file goes back to its option file.

The screens have the same ids in the 3 files.

| Id   | Screen                                                                                      | Frames                                      |
| ---- | ------------------------------------------------------------------------------------------- | ------------------------------------------- |
| F1a  | Home on a festival day: Sankranti, with the notice                                          | Phone and desktop, light and dark           |
| F1b  | Home on a festival day: Deepavali, with the notice                                          | Phone and desktop, light and dark           |
| F1c  | After "Close": the decoration stays, and the last line of the page tells why                | Phone and desktop, light and dark           |
| F2   | Culture note for Sankranti                                                                  | Phone and desktop, light and dark           |
| F2b  | The list of culture notes, and the way to it                                                | Phone and desktop, light and dark           |
| F3   | Settings: the switch "Show festival decorations"                                            | Phone and desktop, light and dark           |
| L1a  | Hindi: home, and a lesson step with new words                                               | 3 phone frames: 2 light, 1 dark             |
| L1b  | Tamil: the same                                                                             | 3 phone frames: 2 light, 1 dark             |
| L1c  | Japanese: the same                                                                          | 3 phone frames: 2 light, 1 dark             |
| L1d  | Spanish: the same. The dark frame is a typed answer with the accent keys                    | 3 phone frames: 2 light, 1 dark             |
| L2   | A learner with 2 languages: the switcher "Your languages"                                   | Phone and desktop, light and dark           |

**Fonts.** Telugu uses the app font, as in the option files. Hindi, Tamil, Japanese and Spanish use the fonts of your device, so their look changes with the device. The app must make a font decision for each new language (ADR-0003 is the model).

## Part 1: festival decorations

### The problem to solve

A decoration with no reason confuses. The learner thinks that the app has an error or a new version. So each festival has 3 parts that always come together:

1. **The decoration.** It is small and it is in fixed places.
2. **The notice.** It says "Festival look today", and it names the festival in English and in Telugu. So the learner knows why the app looks different. In B the notice is a tile, and it also has a sentence about the festival. In A and C the notice is one compact row, so that the next lesson or the plan starts in the first screen of a phone.
3. **The culture note.** It is one tap from the notice. The learner can read it on any day of the year.

### Rules for each option

1. No text is on a festival color. A festival skin has no text color. The one declared case is the drawing on the next-lesson card of option B. See [Checks](#checks).
2. A decoration adds no box. It draws only in a slot that the page has on a normal day: the motif place, an edge, or the padding. No control moves. The check found 0 controls that move.
3. A decoration takes no pointer input and has no name for a screen reader.
4. A festival does not change the theme, the text colors, the surface colors, the focus ring or the colors "ok", "wrong" and "draft".
5. A task screen has no decoration: lesson steps, quizzes, review, forms and the review portal.
6. The notice is the one new box. It is the first item after the page title and the helper switches. It is not a dialog and it does not interrupt. In A and C it is one compact row with the name and 2 actions: "About Sankranti" and "Close". See [Checks](#checks) for where the next lesson and the plan start.
7. The last line of each decorated page says: "Festival look today: Sankranti. About Sankranti. Festival settings". This line is on the page on each day of the festival, also while the notice is open. Frames F1a and F1b have it at the end of the page. "Close" hides the notice for that festival in that year. The decoration and the last line stay. Thus the reason is always on the page.
8. The decoration is static in version 1. It has no sound.
9. With forced colors (Windows contrast themes), each festival drawing is hidden: the garland, the lamps, the muggu, the kites, the badge and the emblem. The band of C is the one exception. It is a part of each card on a normal day, so it stays, and it shows the festival pattern in the system text color. The notice stays and has an edge.

### Anatomy of a festival skin

A festival skin is data and drawings. It has no layout and no logic.

| Layer                    | A festival can change                                                    | A festival cannot change                                                |
| ------------------------ | ------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| Colors                   | 3 decoration colors, `fest-1` to `fest-3`, with a light and a dark value | Each core color and each language skin color. Text never uses `fest-*`  |
| Motif slots              | The drawing in each slot of the option (see the table below)             | The count, the size and the place of the slots                          |
| Notice                   | The festival name, the small drawing, and in B the sentence about the festival | The structure, the place and the buttons of the notice           |
| Greeting (option C only) | The greeting line below "Today"                                          | The page title                                                          |
| Layout, type, shape      | Nothing                                                                  | All of it                                                               |
| Navigation and controls  | Nothing                                                                  | All of it. No icon of a control changes                                 |
| Motion and sound         | Nothing in version 1                                                     | The motion rules of the app                                             |
| Lesson content           | Nothing                                                                  | The order of lessons, the "Next" rule, the review queue                 |
| Lesson-end drawing       | Nothing in version 1 (see [Open questions](#open-questions-for-the-human)) | The drawing of the language skin                                        |

**Slots and tokens for each option.**

| Option | Slots                                                                                                                | Drawings for each festival | Notes                                                                                                  |
| ------ | -------------------------------------------------------------------------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------ |
| A      | Band of 14 px in the top padding of the page. Corner of the next-lesson card (the kolam place). Drawing in the notice | 2: band unit, muggu        | The band is the mango-leaf garland (toranam) for Sankranti and a row of lamps for Deepavali            |
| B      | Drawing on the next-lesson card, in place of the large letter. Small badge beside the logo tile. Drawing in the notice | 3: card drawing, badge, tile drawing | The card drawing is the text color at 16% opacity. The contrast of each palette must be computed |
| C      | The pattern of the band on each card. The emblem in the notice. The greeting line                                    | 2: band tile, emblem       | The band keeps its status color. With forced colors the band stays and the emblem is hidden            |

Sample values of the festival colors in the mockups:

| Festival  | Theme | `fest-1`  | `fest-2`  | `fest-3`  |
| --------- | ----- | --------- | --------- | --------- |
| Sankranti | Light | `#E9A100` | `#2E7D32` | `#C2185B` |
| Sankranti | Dark  | `#FFC233` | `#81C784` | `#FF8FB6` |
| Deepavali | Light | `#E08A00` | `#4B3BAE` | `#A5451F` |
| Deepavali | Dark  | `#FFC233` | `#B7ACFF` | `#F0946C` |

A festival color needs 3:1 against the surface below it only if the drawing carries meaning. It does not: the notice carries the meaning in words.

### The culture note (F2) and the list (F2b)

The note has these parts, in this order:

1. The way back.
2. The name in English and in Telugu, with casual romanization.
3. The mark "Unverified".
4. The helper switches.
5. "What it is": 3 short paragraphs.
6. "What people say": the greeting, its romanization, its English and an audio button.
7. "Words for the festival": rows that open the dictionary.
8. A line on what the app shows on that day.

The note is the existing **note record** of ADR-0008 (section 13, amendment 1: `text_en` and `items`). The greeting is an example record. The words are lexeme records. Thus the note needs no new content type, only a new `festival` record that points to them.

The list of notes is open all year. Its place differs for each option, because each option has a different place for "things to read":

- **A:** Help, section "Culture notes". Weakness: Help is where a learner looks for problems, not for culture.
- **B:** Dictionary, second view "Culture notes". A festival is a word with a story. This is the best fit of the 3.
- **C:** Course, third segment "Culture", beside "All lessons" and "Script". It is easy to find, and it scales to notes that are not festivals.

### Settings (F3)

One switch, "Show festival decorations", default on. The text below it says what it hides: the decoration and the notice on each page. It also says that the culture notes stay, and where they are. The setting is saved on the device, as the theme is.

### Proposed Telugu festival list

**This is a proposal for the native speaker.** It is not a decision. Hard rule 7 of `docs/factory.md` applies ("Telugu content is not correct until a native speaker verifies it"). So the list, each name, each greeting and each note are not correct until a native speaker confirms them. The mockups draw this list only to show the page.

| Festival   | Telugu (draft) | Romanization | When                    | Why it is in the proposal                               | Proposed decoration                   |
| ---------- | -------------- | ------------ | ----------------------- | ------------------------------------------------------- | ------------------------------------- |
| Sankranti  | సంక్రాంతి      | sankranti    | Middle of January       | Harvest festival of most Telugu families                | Garland, muggu, kites                 |
| Ugadi      | ఉగాది          | ugadi        | March or April          | Telugu New Year                                         | To be drawn. Mango leaves, neem flowers |
| Ramzan     | రంజాన్         | ramzan       | The date follows the moon | Telugu-speaking Muslim families                       | To be drawn. A crescent and lamps     |
| Bathukamma | బతుకమ్మ        | bathukamma   | September or October    | The flower festival of Telangana                        | To be drawn. A stack of flowers       |
| Deepavali  | దీపావళి        | deepavali    | October or November     | Festival of lights                                      | Rows of lamps                         |
| Christmas  | క్రిస్మస్      | christmas    | 25 December             | Telugu-speaking Christian families                      | To be drawn. A paper star lamp        |

Candidates that the designer did not put in the list, for the native speaker to judge: Dasara, Vinayaka Chavithi, Sri Rama Navami, Bonalu, Bakrid.

**Text from `content/te`:** శుభాకాంక్షలు (shubhaakaankshalu, "best wishes"), కుటుంబం, కొత్త, ఇల్లు. **Drafts that are not in the content yet:** each festival name above, పండుగ, ముగ్గు, గాలిపటం, దీపం, and the greetings "సంక్రాంతి శుభాకాంక్షలు" and "దీపావళి శుభాకాంక్షలు".

**Rules of respect, as a proposal:**

1. A decoration is a culture lesson and not a religious act. Draw the things of the door, the street and the table: garlands, lamps, kites, flowers, food. Do not draw a deity, a place of worship or a ritual object.
2. The list has balance across regions and faiths. A learner must not conclude that all Telugu speakers have one faith or one region.
3. The app never assumes the faith of the learner. The notice of B and each culture note say "Many Telugu families celebrate ...", not "Happy ..." to the learner. The greeting is taught as something that people say.
4. A day of mourning or fasting gets a note and no decoration. The record has a kind for that: note only.
5. For a festival outside the tradition or the region of the first reader, a second reader from that tradition confirms the note and the drawing.
6. A festival is on at most 3 days in a row. A festival of 9 days gets its main days.
7. No commercial tone: no offer, no count of days, no "do not miss".

**Who decides:** the native speaker confirms each name, greeting, note and drawing. The human owns the final list and the order of delivery. An agent can propose and draw. An agent cannot approve.

### Data needs

- **A `festival` record for each language**, in the content pack: id, names, the skin id, the note reference, the greeting reference, the word references, the kind (decorate, or note only), the sources and the verification state.
- **A date table in the same record.** One row for each year: start date, end date, and a certainty (fixed, computed, or expected). Most of these festivals follow a lunar calendar. The app does not compute a lunar date. A person enters each date from a named source, and CI checks that each row has a source.
- **Ramzan** depends on the sighting of the moon. Its row is "expected". The proposal: the notice and the note say "about now" in place of "today", for example "Many families celebrate Ramzan about now".
- **When the table ends:** no decoration and no notice. The notes stay in the list. CI warns when the table has less than 12 months left.
- **Time zone:** the app uses the local calendar date of the device. A learner in another country sees the festival on the same calendar date as the family at home, some hours early or late. No server call decides it.
- **Dismissal:** a flag on the device, by festival id and year. It is not an event in the progress log. The log has no event for it today, and the flag has no value for sync.
- **Unverified skins:** the proposal is that a festival skin ships only after the native speaker confirms it, because a decoration is more visible than a draft lesson. The note can ship before, with the "Unverified" mark.

### Reduced motion, offline, screen reader

- **Reduced motion:** version 1 has no motion, so nothing changes. A later motion must play one time, be short, and not play when the device asks for reduced motion. No flash and no moving sparks: this excludes a fireworks effect.
- **Offline:** the date table, the note and the drawings are in the content pack and the app shell. A festival day works with no network. If the greeting audio is not on the device, the device voice speaks it, as for a lesson that has no approved audio.
- **Screen reader:** each decoration is hidden from it. The notice is a region with a heading, in reading order after the helper switches. It is not a live region. The last line of the page is plain text with 2 links: the note and "Festival settings". After "Close", the focus goes to the next item on the page.
- **Forced colors:** see rule 9.

### Build size of the festival feature

| Part                                                                                             | A     | B      | C     |
| ------------------------------------------------------------------------------------------------ | ----- | ------ | ----- |
| Shared: record, date table, validator, "festival today" logic, notice, note page, list, setting  | Medium | Medium | Medium |
| Slots in the layout                                                                              | Small | Medium | Small |
| Drawings for each festival                                                                       | 2     | 3      | 2     |
| Contrast work for each festival                                                                  | None  | For each palette: the card drawing | None |
| Work for this option, without the shared part                                                    | Small | Medium | Small |

The last row does not hold the shared part. The total for an option is the shared part plus the last row. So no total is smaller than "Medium".

## Part 2: other languages

### Core and language skin

The **core** is the same in each language. The **language skin** comes from the language module of `docs/plan.md`. The plan says: "Every content table is keyed by `language_id`; script/romanization/keyboard behavior is a per-language "language module"". The standard must make this split a rule, or each new language becomes a new design.

| Part                                    | A: Warm desk                              | B: Word path                                             | C: Today                                         |
| --------------------------------------- | ----------------------------------------- | -------------------------------------------------------- | ------------------------------------------------ |
| Layout, spacing, shapes, type of the UI | Core                                      | Core                                                     | Core                                             |
| Main color (accent)                     | Core: indigo                              | **Skin:** from a recipe of 2 hues                        | Core: peacock                                    |
| Surfaces and text colors                | Core                                      | **Skin:** tinted by the main hue                         | Core                                             |
| Decoration colors                       | Skin: 1 color                             | Skin: a part of the recipe                               | Skin: 3 colors                                   |
| Motif                                   | Skin: the corner tile (kolam for Telugu)  | Skin: the letter on the logo tile and on the card        | Skin: the band pattern (ikat for Telugu)         |
| Lesson-end drawing                      | Skin: the motif draws itself              | Skin: the flower of the language                         | Core: the medallion, in skin colors              |
| Meaning colors, focus ring              | Core                                      | Core                                                     | Core                                             |
| Script type (font, size, line height)   | Skin                                      | Skin                                                     | Skin                                             |
| Helper list                             | Skin                                      | Skin                                                     | Skin                                             |
| Script place and its name               | Skin: a tab                               | Skin: a place in the bar                                 | Skin: a segment in Course and a plan step        |
| On-screen keys                          | Skin                                      | Skin                                                     | Skin                                             |
| Festivals                               | Skin                                      | Skin                                                     | Skin                                             |

**What remains when the skin changes.** In A and C the learner sees the same app with another script and a small change of motif. In B the learner sees another color world, and only the shapes, the type and the structure stay. The frames L1a to L1d show this honestly.

**Where each option is weak.**

- **A:** the skin is so thin that the language gives almost no signal. The kolam place is a corner of 1 card. The app does not feel different for Japanese, and this is a loss of the "culture" that the human asked for.
- **B:** the brand has no constant color. A language, a festival and the theme each change the look, so the learner has 3 reasons to ask "why is it different?". Each palette has 32 text pairs in 2 themes. A person cannot check them by eye: the recipe and its check must be code.
- **C:** the band has 3 jobs: the status color, the language pattern and the festival pattern. At 10 px, a learner can see 1 of them at most. The pattern is a weak signal for a language.

**How many colors are there?** A main color must stay 25 degrees of hue or more from the meaning colors: wrong (about 3 degrees), draft (about 40) and right (about 150). This leaves 2 bands of hue: from about 65 to 125 degrees, and from about 175 to 338 degrees. The first band is yellow-green. It is weak for a main color: to the eye it is near the green of "right", and white text on it has a low contrast. A person can tell 5 or 6 hues apart in the second band. Thus **color cannot be the identity of a language**. The name of the language is the identity, and the color only helps. This is the limit of option B: from the seventh language, 2 languages share a hue.

Sample skins of the mockups. All are placeholders.

| Language | A: decoration color, tile | B: hue 1 and hue 2, main color light and dark | C: decoration color, band |
| -------- | ------------------------- | --------------------------------------------- | ------------------------- |
| Hindi    | Orange, a square knot     | 236 and 24, `#2F39C6` and `#7A83FF`           | Indigo, chevrons          |
| Tamil    | Maroon, a loop kolam      | 180 and 338, `#0C7D7D` and `#9ADFDF`          | Maroon, triangles         |
| Japanese | Purple, linked circles    | 272 and 192, `#7F2FC6` and `#C17AFF`          | Purple, small crosses     |
| Spanish  | Blue, a star tile         | 208 and 18, `#1673C5` and `#80C1FA`           | Blue, tile squares        |

### Script type tokens

Each language module gives 5 values. The components read only these values, so a new script needs no new component.

| Token                     | Telugu           | Hindi   | Tamil   | Japanese              | Spanish |
| ------------------------- | ---------------- | ------- | ------- | --------------------- | ------- |
| Font stack                | App font         | Device  | Device  | Device                | UI font |
| Size factor               | 1                | 1       | 0.85    | 0.75                  | 1       |
| Smallest size             | 22 px            | 22 px   | 22 px   | 24 px                 | 20 px   |
| Line height               | 1.8              | 1.7     | 1.75    | 2, for the furigana   | 1.4     |
| Cluster width, in em      | 1.3              | 1.05    | 1.35    | 1.12                  | 0.75    |

**The fit rule.** A large word takes its size from its box: the box width divided by (the count of clusters in the longest word, times the cluster width). The size has a top value and never goes below the smallest size. A cluster is a user-perceived character, not a code point. The designer measured the cluster widths with the device fonts of one Windows computer. Each real font needs its own measure.

**The wrap rule.** A line breaks only between words. A word is never split. A phrase goes on 2 lines of whole words before the size goes down.

### Stress points

**Spanish: no new script.** The script page, the romanization helper and the on-screen keyboard go away. The helpers are "English" and "Sound". A typed answer gets the keys á é í ó ú ü ñ ¿ ¡ in 2 rows (L1d, dark frame). These keys are 44 px high. The keys of the Telugu keyboard are 40 px high on a phone, as in the keyboard design. The standard must give one rule for the height of a key.

- **A** has 2 tabs: Lessons and Progress. A bar with 2 tabs looks empty, and the masthead becomes the larger part of the navigation. This is the weak point of A.
- **B** has 3 places: Learn, Dictionary, You. The bar is still a bar.
- **C** keeps its 4 places. The Script segment and plan step 3 go away. The plan has 2 steps. C has no weak point here.
- A pronunciation page (rr, ñ, the 2 sounds of c and g) can later take the place of the script. Then the place is "Sounds". This is a content decision.

**Japanese: 3 scripts.** The helpers become "Furigana", "Romaji", "English" and "Sound". Furigana is above the kanji (`ruby`). It is a helper, so the learner can hide it, and it is the first helper to hide when the learner knows the kana.

- Japanese has no spaces. The content must mark the words, and a line breaks only between marked words. The mockups do this with a word element.
- The glyphs are dense. The smallest size is 24 px. The furigana is 14 px or more. With kanji of 24 px it is 14 px, not half of the kanji size. It is half of the kanji size only when the kanji is larger than 28 px.
- `ruby` is not tested with a screen reader. Some screen readers say the kanji and the furigana, and some say only one of them. The build must test `ruby` with NVDA, VoiceOver and TalkBack before Japanese ships.
- The line height is 2, because the furigana needs room above the line. A tile or a row is taller than in Telugu.
- The script place is "Writing". It has 3 parts (hiragana, katakana, kanji), so it needs a second level that Telugu does not need.
- **B:** a tile holds 4 wide glyphs at most. The path has 1 column on a phone. The winding path, which is the identity of B, is lost on a phone for Japanese and Tamil.
- **A and C:** rows hold the words. A row gets taller, and nothing else changes.
- A typed answer uses the keyboard of the device (IME). The standard has no component for it yet.

**Hindi: the head line and tall conjuncts.** The head line joins the letters of a word, and marks go above and below it. The risk is a clipped mark.

- Line height 1.7. No box that holds script text has a fixed height or hides its overflow.
- A tile, a chip and the hero take their height from the text plus the padding token.
- In the frames, छुट्टी and धन्यवाद have no clipped part in a row (A, C), a tile and the hero (B).
- Hindi clusters are narrow. Hindi is the easiest of the 4 for all 3 options.

**Tamil: long words.** Tamil joins words, and one word can have 8 clusters or more (இருக்கிறீர்கள் has 8).

- The size factor is 0.85 and the fit rule does the rest.
- **B:** 1 column of tiles on a phone, as for Japanese.
- **A and C:** the phrase takes 2 lines of whole words in a row.
- If one word is wider than its box at the smallest size, the box scrolls sideways for that word only. The mockups have no such word. The standard must state the case.

**Length of the UI text.** The interface is in English today. If it is translated, a text can be 30% to 40% longer, and a Telugu or Hindi interface is also taller.

- No button and no chip has a fixed width.
- A place label is 1 word. The standard gives each label a budget and tests the bar at 320 px with a text that is 40% longer.
- The designer found 3 tight places:
  - Row 2 of the masthead in A. With the language chip, "Search the dictionary" did not fit, so the frames say "Search words".
  - The place bar of B at 200% text. It takes 2 rows.
  - The helper switches at 320 px with 200% text. 1 switch is wider than the screen.

**Right to left (Urdu), later.** This round did not draw it. What it needs:

- Logical properties in the style sheets (inline start and end). The mockup style sheets use physical properties (left, right) in places, so an audit is necessary.
- Mirrored arrows, chevrons, progress bars and the path of B. Check marks, the audio icon and digits do not mirror.
- Nastaliq type slopes down along the line. It needs a line height above 2 and its own script tokens.
- Mixed text needs direction isolation for each Urdu word in an English sentence.
- The band of C and the tile of A are symmetric, so they need no change. The path of B must mirror.

**The motif of a new language.** The motifs in L1a to L1d are placeholders. The designer made them to show the slot, not to make a claim about a culture.

- A motif comes from an everyday craft that people of that language name as theirs: a floor drawing, a weave, a tile.
- No flag, no map, no religious symbol, no costume, no food cliché, no monument.
- A language that many countries share (Spanish) gets a motif that does not belong to one country only.
- A native speaker of the language confirms the motif and its name before it ships. Until then, the language uses the core with no motif.

### A learner with 2 languages

- **The active language is always named in words.** A: a chip in row 2 of the masthead, beside the search. B: the logo tile shows a letter of the language and opens the switcher. The name of the language is below the tile, and the card line also names the language. C: a chip beside the page title.
- **The switcher** is the sheet "Your languages" (L2): a bottom sheet on a phone, a side panel on desktop. Each row has the name in English, the name in its own script, and a plain count of the items due. A row is a radio button. Arrow keys move the selection only. The button "Switch language" changes the language.
- **When the language changes:** the skin, the helper list, the places and the home data change together. The theme, the festival switch and the account stay. A festival skin belongs to the active language only.
- **Progress** is for each language. The progress log has no language id on an event, only the lesson id. The app gets the language from the content pack. This works, and the standard need not change the log.
- **With 1 language**, the chip is not drawn in A and C, and the logo tile of B is not a button. So a learner with 1 language sees no extra control.
- **Risk in B:** the letter on the logo tile is the only switcher. A learner can miss that a logo is a button. The frames add the name of the language below the tile, and a small arrow mark. A test with users is still necessary.

## Part 3: outline of the design standard

### Chapters

The same chapters for each option.

1. **Principles.** For adults. No pressure patterns. The language comes first on each screen. Helpers that the learner can hide. Nothing is locked. No text on a decoration.
2. **Layers.** Core, language skin, festival skin, theme (light, dark, forced colors), user settings. The order in which they apply.
3. **Tokens.** Groups, names, values, and which layer owns each.
4. **Color.** Palettes, meaning colors, the list of text pairs with their ratios, the recipe (B).
5. **Type.** UI type. Script type for each language module. The fit rule and the wrap rule.
6. **Layout and navigation.** Places, breakpoints, page templates, the rule for the count of places.
7. **Components.** Each with its states, its sizes, its names for a screen reader and its forced-colors look.
8. **Patterns.** Helpers, audio, quiz feedback, notices, loading, empty, error, offline, "Report a problem".
9. **Motifs and drawings.** Slots, drawing rules, the lesson-end drawing, the rules of respect.
10. **Festivals.** Part 1 of this file.
11. **Motion.** One time, short, off for reduced motion. The rules, the tokens and the 3 motion languages are in the README: [Motion](README.md#motion).
12. **Words in the interface.** Tone, the fixed terms, text budgets.
13. **Accessibility.** The checks that each component and each page must pass.
14. **How to add a language.** A check list: script tokens, helper list, places, keys, motif, palette, festivals, the font decision, the native speaker checks.
15. **How to add a festival.** A check list: record, dates with sources, note, greeting, drawings, contrast, the native speaker checks.
16. **How to change the standard.** Who proposes, who decides, how a new component enters, versions.

### Tokens and names

**Scheme:** `--<layer>-<group>-<role>[-<state>]`. The layer is `c` (core), `s` (language skin) or `f` (festival skin). The group is `color`, `script`, `motif`, `motion` or `ease`. A component reads a token by its role and does not know the layer value. A theme gives each color token 2 values.

The mockups use short names. The standard renames them. Examples:

| Mockup name                  | Standard name                              | Layer in A | Layer in B | Layer in C |
| ---------------------------- | ------------------------------------------ | ---------- | ---------- | ---------- |
| `--bg`, `--surface`          | `--c-color-bg`, `--c-color-surface`        | Core       | Skin       | Core       |
| `--fg`, `--muted`            | `--c-color-text`, `--c-color-text-muted`   | Core       | Skin       | Core       |
| `--accent`, `--on-accent`    | `--c-color-accent`, `--c-color-on-accent`  | Core       | Skin       | Core       |
| `--deco`                     | `--s-color-deco`                           | Skin       | Skin       | Skin       |
| `--ok`, `--bad`, `--warn`    | `--c-color-ok`, `-wrong`, `-draft`         | Core       | Core       | Core       |
| `--focus`                    | `--c-color-focus`                          | Core       | Core       | Core       |
| `--sf`                       | `--s-script-font`                          | Skin       | Skin       | Skin       |
| `--sk`                       | `--s-script-scale`                         | Skin       | Skin       | Skin       |
| `--smin`                     | `--s-script-size-min`                      | Skin       | Skin       | Skin       |
| `--slh`                      | `--s-script-leading`                       | Skin       | Skin       | Skin       |
| `--cw`                       | `--s-script-cluster`                       | Skin       | Skin       | Skin       |
| `--kolam`, `--ikat`          | `--s-motif-tile`, `--s-motif-band`         | Skin       | Not used   | Skin       |
| `--fest-1` to `--fest-3`     | `--f-color-1` to `--f-color-3`             | Festival   | Festival   | Festival   |
| `--mo-step`, `--mo-fade` (20 names) | `--c-motion-step`, `--c-motion-fade` | Core | Core | Core |
| `--ease-enter` (5 names) | `--c-ease-enter` | Core | Core | Core |

In B, a color that is "Skin" has the prefix `s` in place of `c`. The motion tokens are core in each option: a language and a festival do not change them. Their values differ between the options, as the README says.

**The count of skin tokens.** The basis is the generator of the mockups. A skin token is a color token that the skin sets in the light theme, one of the 5 script type tokens, or a motif token. In B, the recipe sets 16 of the 29 color tokens. With the 5 script type tokens, the letter and the flower, B has 23 skin tokens. A has 7: 1 decoration color, the 5 script type tokens and the motif tile. C has 9: 3 decoration colors, the 5 script type tokens and the band pattern. This is the cost of B in one line.

**Token groups:**

| Group              | Content                                                                    | State in the mockups                                         |
| ------------------ | -------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Color: surface     | Page, surface, card, lines                                                 | Present. 25 to 29 color tokens for each option               |
| Color: text        | Text, muted text, text on the main color                                   | Present                                                      |
| Color: accent      | Main color, soft fill, track                                               | Present                                                      |
| Color: meaning     | Right, wrong, draft, each with a fill and a text value                     | Present                                                      |
| Color: focus       | Focus ring                                                                 | Present                                                      |
| Color: decoration  | Decoration colors of the language, festival colors                         | Present                                                      |
| Type: UI           | Families, sizes, weights, line heights                                     | Values are in the rules, not in tokens                       |
| Type: script       | The 5 values of the table above                                            | Present in the new files                                     |
| Space              | A scale of steps                                                           | Missing. Values are in the rules                             |
| Size               | Smallest target (44 px), icon sizes, frame widths                          | Missing as tokens                                            |
| Shape              | Corner radius for card, button, chip. Line widths                          | Missing as tokens. Each option has a clear set               |
| Elevation          | Shadows                                                                    | Missing as tokens                                            |
| Motion             | Duration, curve                                                            | Present in the option files: 20 `--mo-*` tokens and 5 `--ease-*` tokens ([README](README.md#motion)). The system files are static and do not use them |
| Motif              | Tile, band, letter, flower, lesson-end drawing                             | Present as drawings                                          |
| Layout             | Breakpoints (48 rem for desktop), content widths                           | Present as container queries                                 |

### Components in the mockups

The mockups hold these components. The states in the list are the states that are drawn.

| Component                             | States drawn                                                 | A   | B   | C   |
| ------------------------------------- | ------------------------------------------------------------ | --- | --- | --- |
| Masthead or top bar                   | Signed in, with the sync state                               | Yes | Yes | Yes |
| Place navigation                      | Current, other. Tabs, bottom bar or side rail                | Yes | Yes | Yes |
| Button                                | Main, second, quiet, link, off                               | Yes | Yes | Yes |
| Helper switches                       | On, off                                                      | Yes | Yes | Yes |
| Chip or tag                           | Next, Done, Not started, Unverified, Today                   | Yes | Yes | Yes |
| Word row and word card                | With and with no helper lines                                | Yes | Yes | Yes |
| Word tile                             | Done, next, open, draft                                      | No  | Yes | Yes |
| Unit header                           | Open, closed, with progress                                  | Yes | Yes | Yes |
| Lesson row                            | Done, next, not started                                      | Yes | No  | Yes |
| Next-lesson card                      | Normal, on a festival day                                    | Yes | Yes | Yes |
| Due card                              | Items due                                                    | Yes | Yes | Yes |
| Plan step, week view                  | Open, done                                                   | No  | No  | Yes |
| Day count, daily goal                 | Normal, off                                                  | No  | Yes | No  |
| Progress bar or step dots             | Step n of m                                                  | Yes | Yes | Yes |
| Quiz choice                           | Not answered, selected, right, wrong                         | Yes | Yes | Yes |
| Result bar                            | "Right", "Not quite"                                         | Yes | Yes | Yes |
| Text field                            | Empty, filled, error                                         | Yes | Yes | Yes |
| On-screen keys                        | Telugu keyboard. Accent keys (new)                           | Yes | Yes | Yes |
| Audio button                          | Ready, with the line "Synthetic voice"                       | Yes | Yes | Yes |
| Banner                                | Draft lesson, offline, load error, update ready              | Yes | Yes | Yes |
| Sheet and side panel                  | "Report a problem". "Your languages" (new)                   | Yes | Yes | Yes |
| Segmented control                     | Current, other                                               | No  | Yes | Yes |
| Search field, dictionary entry        | Empty, with results                                          | Yes | Yes | Yes |
| Settings group                        | Check box, radio group                                       | Yes | Yes | Yes |
| Lesson-end drawing                    | Static frame                                                 | Yes | Yes | Yes |
| Review portal card                    | Open, closed                                                 | Yes | Yes | Yes |
| Festival notice (new)                 | Open, closed                                                 | Yes | Yes | Yes |
| Festival line at the page end (new)   | One state                                                    | Yes | Yes | Yes |
| Language chip or switcher button (new) | Closed, open                                                | Yes | Yes | Yes |
| Culture note, note list (new)         | With the "Unverified" mark, with "Today"                     | Yes | Yes | Yes |

### Page templates

| Template    | Use                                                        | Rules                                                                 |
| ----------- | ---------------------------------------------------------- | --------------------------------------------------------------------- |
| Home        | The first page of a language                               | Place navigation. Notice slot. Decoration slots. Language control     |
| List        | Course, Script, Dictionary, culture notes                  | Place navigation. Title, helpers, list                                |
| Detail      | Dictionary entry, culture note, unit page                  | A way back as the first item. Helpers                                 |
| Task        | Lesson step, quiz, review item                             | No place navigation. No decoration. Close, progress, actions          |
| End         | Lesson end, review end                                     | The drawing of the skin. One next action                              |
| Form        | Sign in, create account, Settings                          | No decoration. Errors with text                                       |
| Overlay     | "Report a problem", "Your languages"                       | A bottom sheet on a phone, a side panel on desktop                    |
| State       | Loading, offline, load error                               | A text and one action                                                 |
| Portal      | Review portal of the native speaker                        | No place navigation, no decoration, 48 px targets                     |

### Parts that are missing

1. Screens: Progress (A, C), "You" (B), the leave dialog, the sound check, the step types listening, matching and tracing, account recovery, the install prompt, the feature notices.
2. Tokens for space, size, shape and elevation. The values exist in the rules. They have no names. The motion tokens exist, with the short names of the mockups.
3. The states hover, pressed, busy and "audio failed" for each control.
4. Widths between a phone and a desktop (600 to 1000 px), and a phone on its side.
5. A layout rule for 200% text at 320 px. The new files pass at 360 px. At 320 px, each file has overflow.
6. The icon set: grid, line width, the rule for a new icon.
7. Drawing rules for motifs: line width, the count of colors, the smallest size.
8. The writing guide: the fixed terms, tone, text budgets.
9. Right to left, and a translated interface.
10. Input for Japanese (IME), and the second level of the "Writing" place.
11. The festival skins after the 2 that are drawn, and each language skin with a native speaker check.
12. The public site (Astro) and e-mail: the standard must say if they follow it.

### One comparison table

This is the one table that compares the 3 options in this file.

| Topic                         | A: Warm desk                                              | B: Word path                                                                 | C: Today                                                     |
| ----------------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Festival: how visible         | High. The band is across the page                         | High. The card drawing and the tile                                          | Low. The notice and the greeting do most of the work         |
| Festival: how much it teaches | Medium                                                    | High. The festival is a word                                                 | High. The greeting is the first line of the page             |
| Festival: build, without the shared part | Small                                          | Medium                                                                       | Small                                                        |
| Culture that the learner sees | Low, but the festival idea is the truest to the custom    | High                                                                         | Medium                                                       |
| Hindi                         | Good                                                      | Good                                                                         | Good                                                         |
| Tamil                         | Good. 2 lines in a row                                    | Fair. 1 column on a phone                                                    | Good. 2 lines in a row                                       |
| Japanese                      | Good. Taller rows. "Writing" needs 2 levels               | Fair. 1 column on a phone. 4 helpers above the bar                           | Good. Taller rows. "Writing" needs 2 levels                  |
| Spanish                       | Weak. 2 tabs                                              | Good. 3 places                                                               | Good. 4 places, no change                                    |
| Hardest language              | Spanish                                                   | Japanese                                                                     | Japanese                                                     |
| 2 languages                   | Good. A chip, but the masthead is full                    | Fair. The logo is the switcher, and the color world changes                  | Good. A chip beside the title                                |
| Add a language                | Fair. Low cost, weak identity, 2 tabs for Spanish         | Fair. Strong identity. Needs the recipe, the column rule and 32 pairs        | Good. The places and the pages do not change                 |
| Add a feature                 | Good. A new thing is a card or a tab. The tab row fills   | Fair. Task pages are strict and clear. The home has room for the path only   | Good. A new activity is a plan step. A new view is a segment |
| Add a designer                | Good. The fewest components and 25 text pairs             | Weak. The most components and states. Tilted tiles and a path that winds     | Good. 29 text pairs. The band needs a clear rule             |
| Where consistency is hard     | The masthead has 2 rows and fills first                   | Tile sizes for each script. Palettes. The contrast of the card drawing       | The band has 3 jobs. The serif titles come from the device   |
| Translated interface          | Fair. Row 2 of the masthead                               | Fair. The place bar at large text                                            | Good                                                         |
| Right to left                 | Good                                                      | Fair. The path must mirror                                                   | Good                                                         |
| Standard: count of rules      | Low                                                       | High                                                                         | Medium                                                       |
| Standard: skin tokens         | 7                                                         | 23                                                                           | 9                                                            |
| In one line                   | Simple, low cost, little culture                          | Rich, high cost, needs the most rules                                        | The most stable structure, the lowest risk                   |
| Rank as a system              | 3                                                         | 2                                                                            | 1                                                            |

### Recommendation for this part

**As a system, the rank is C, then B, then A.** The places of C do not change with the language. Its rows hold each script. A new activity or a new kind of content has a slot: a plan step or a segment. Its skin is small enough for one designer to check. Its weak point is real: it shows the least culture, and its festival decoration is the least visible.

**This file and the README answer different questions.** The README asks: which design is the nearest to the request of the native speaker? Its answer is B, in stages. This file asks: which design is the best base for a standard and for more languages? Its answer is C. The human must weigh the 2 answers.

**The designer supports B as the choice for the app only with 3 rules.** With these rules, the recommendation of the README stays. The reason for B has not changed. It is the friendly design that the native speaker asked for. The festival as a word tile is also the best answer to "help the learner discover more". The tests of this round show that the system problems of B have solutions:

1. **The palette is code.** A recipe makes each language palette from 2 hues, and CI checks the 32 pairs in the 2 themes. The 4 sample palettes pass, with a lowest ratio of 4.75:1. No palette is made by hand.
2. **The column rule.** The language module gives the count of tile columns on a phone. Tamil and Japanese get 1. The standard says that the winding path is not a promise for each language.
3. **Stage 0 before stage 1.** The token split (core, language skin, festival skin) and the script type tokens are built first. Then stage 1 of the README builds on the split, and language 2 costs a skin and not a redesign. The README adds stage 0 to the build size of B.

**Select C if the human does not want these 3 rules.** Select C also if "many languages, many designers" comes first. Then take 2 ideas from the other options. They do not depend on the layout. The ideas are the festival as a word (B) and the band at the top of the page (A).

**Option A** is the lowest cost today and the right choice only if the redesign must be small. As a base for a standard it is the weakest: its skin shows almost nothing of a language, and its navigation depends on the Script tab.

### Open questions for the human

In order of how much each answer changes the work.

1. **Is the main color the brand, or a part of the language skin?** If it is the brand, B loses its color worlds and becomes as thin as A and C. If it is the skin, the brand is the shape, the type and the name.
2. **Which is first: the friendly look now (B) or the lowest cost for each new language and designer (C)?** See the recommendation.
3. **Who confirms the festival list and the notes?** Can a second reader confirm a festival outside the tradition or the region of the first reader? Until then, the proposal is that only festivals that the first reader confirms get a decoration.
4. **Where is the decoration?** The proposal: on the main pages, never on a task page. The other choice is the home page only.
5. **How many days?** The proposal is at most 3 days in a row, and the main days of a longer festival.
6. **Does an unverified festival ship?** The proposal: the note can ship with the "Unverified" mark, and the decoration waits for the native speaker.
7. **When is the second language planned?** If it is near, stage 0 (the token split) is a part of the redesign. If it is far, stage 0 can be smaller.
8. **Will the interface be translated?** If yes, the text budgets become a rule now.
9. **Does the lesson-end drawing change on a festival day?** The proposal is no for version 1.
10. **Where does the standard live, and who owns it?** The proposal is a folder in `docs/` with the tokens as data, and a style sheet page that CI builds from the tokens.

## Checks

The designer ran these checks on the 3 system files on 2026-12-23, after the last change of panel fix round 2, with Playwright (Chromium) and axe-core. Each file has 11 screens and 40 frames. The methods are the methods of the README: see [Checks](README.md#checks). This table has only the results for the system files.

| Check                                                                 | A                 | B                 | C                 |
| --------------------------------------------------------------------- | ----------------- | ----------------- | ----------------- |
| axe (WCAG 2.0, 2.1 and 2.2, levels A and AA): violations              | 0                 | 0                 | 0                 |
| Text nodes whose contrast axe decided, and the lowest ratio           | 1349, 6.35:1      | 1690, 4.89:1      | 1587, 5.97:1      |
| Text on a decoration (geometry of each text line and each decoration) | 0                 | 0, and 1 declared | 0                 |
| Controls and titles that move when the decorations are removed        | 0 of 432          | 0 of 516          | 0 of 396          |
| Targets below 44 px                                                   | 0                 | 0                 | 0                 |
| Sideways scroll at 1300, 360 and 320 px                               | None              | None              | None              |
| Sideways scroll at 360 px with 200% text                              | None              | None              | None              |
| Sideways scroll at 320 px with the text spacing of WCAG 1.4.12        | None              | None              | None              |
| Words on 2 lines (Telugu, Hindi, Tamil, Japanese, Spanish)            | 0 of 150          | 0 of 319          | 0 of 351          |
| Structure: 1 main, 1 h1, heading order, decorations hidden            | 0 problems        | 0 problems        | 0 problems        |
| Ids used 2 times, references with no target                           | 0                 | 0                 | 0                 |
| Script errors, outside requests                                       | 0                 | 0                 | 0                 |
| Smallest Telugu text, and smallest ruby text (furigana)               | 22 px, 14 px      | 22 px, 14 px      | 22 px, 14 px      |
| File size                                                             | 292 KB            | 290 KB            | 246 KB            |

- **Language palettes of B:** the generator checks the 32 text pairs of option B for each sample palette in the 2 themes. Lowest ratios: Hindi 4.75:1, Tamil 4.78:1, Japanese 5.05:1, Spanish 4.81:1.
- **Language skins of C:** the 29 pairs pass. The lowest ratio is 5.97:1, a core pair.
- **The declared case in B:** the festival drawing on the next-lesson card is behind text. It is the text color at 16% opacity. The generator computes the worst case, as if the full drawing is behind the text: 5.23:1 in light and 6.18:1 in dark.
- **The festival notice on a phone (F1a, F1b).** Each value is at 100% text, in a phone frame 738 px high. The "first screen" is the part of the page that the phone shows before the learner scrolls. Its height is the height of the part that scrolls: the frame less the pinned bars. A start value is the distance from the top of that part.
  - A: the first screen is 559 px high. The notice is 125 px high, and the next-lesson card starts at 464 px. Before panel fix round 1 the notice was 281 px high, and the card started at 619 px, below the first screen.
  - C: the first screen is 615 px high. The notice is 133 px high, and the plan starts at 364 px. Before panel fix round 1 the notice was 284 px high, and the plan started at 515 px.
  - B: the first screen is 596 px high. This is the frame of 738 px less the top bar and the place bar. The notice tile of B did not change. The next-lesson card starts at 325 px, and its button ends at 560 px.
- **Contrast that axe did not decide:** 8 nodes in A, 9 in B and 6 in C. They are text below an open sheet, text at the edge of a frame that scrolls, and the large letter of the card in B, which is a decoration.
- **Forced colors:** the designer looked at pictures of F1a for each option with forced colors on. The decorations are hidden in A and B. The notice has an edge. In C the band stays, in the system text color. In panel fix round 1, a script counted the festival drawings that still draw with forced colors: 0 in each file, in a light and a dark contrast theme.
- **Pinned parts:** the system files have the same rule for pinned parts as the option files. See [For the build](README.md#for-the-build) in the README. In panel fix round 2, a Tab walk of the typed answer (L1d) finds 0 hidden controls at 100%, 130%, 150% and 200% text in each file. Before the round it found 2 or 3 at 150% and at 200% text. In B, the link "Skip to places" is the first link of each main page when no bar is pinned.
- **Pictures:** the designer looked at the frames. The device fonts drew real glyphs for Devanagari, Tamil, kana, kanji with furigana, and the Spanish accents. The designer saw no empty box.

**Not checked, or known limits:**

- At 320 px with 200% text, the new files have overflow. In B and C, a helper switch is wider than the screen in the culture note (2 frames each). In A, 15 frames have overflow, for example the button "Review 10 items now" in the due box. They are the same 15 frames as before panel fix round 1. The brief asked for 360 px.
- At 360 px with 200% text, the place bar of B takes 2 rows. This is a property of option B, not of the new files.
- The designer measured with the fonts of one Windows computer. Android, iOS and macOS draw other fonts for Hindi, Tamil and Japanese.
- No screen reader test: this includes `ruby` text. No test with users.
- The `accessibility` agent checked these files in panel run 1 and in panel run 2. It has not checked the changes of panel fix round 2.
- No native speaker checked any text of this round.
