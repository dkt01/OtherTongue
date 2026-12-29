# Full app redesign, friendlier look: 3 options (2026-12-23)

- **Bead:** OtherTongue-cdta.1. The orchestrator makes the bead in which the human selects.
- **Status:** 3 options are ready. No choice yet. The rounds, in order:
  - The `accessibility` agent reviewed the first version: 0 blockers and 6 majors. Revision round 1 fixed them, and the agent confirmed this in review panel run 1.
  - The motion round (2026-12-23) added the home of a new learner, the motion, a demo that you can use, and the Easter eggs.
  - Review panel run 1 (skeptic, `accessibility` and docs-proofreader) looked at revision round 1, the motion round and the system round. The panel found 0 blockers and 7 majors in total. The skeptic found 4 of them, the `accessibility` agent found 2, and the docs-proofreader found 1. Panel fix round 1 (2026-12-23) changed the files for each major.
  - Review panel run 2 looked at panel fix round 1. The 7 majors are fixed. The panel found 0 blockers and 1 new major: the `accessibility` agent found it. Panel fix round 2 (2026-12-23) changed the files for this major and for the minors of run 2.
  - The panel and the `accessibility` agent have not checked panel fix round 2. See [Accessibility notes, panel run 2](#accessibility-notes-panel-run-2).
- **Why:** the native speaker said that the app is "too engineery" and asked for it to be "more like duolingo". The human asked for 3 distinct designs of the full app, each "user friendly and functional given the original goals of this project".
- **What the native speaker saw:** she saw the home screen of a new learner and the first lesson. The orchestrator reads her feedback as feedback on these 2 parts. This is a reading, not a quotation. Screen 2n and screen 17 of each file show these 2 parts. Start there.
- **The system round:** the festival decorations, other languages and the outline of a design standard are in [SYSTEM.md](SYSTEM.md) and the `option-*-system.html` files. A different agent made them. This file does not describe them. [Recommendation](#recommendation) says how the recommendation of that file and the recommendation of this file go together. The motion tokens of this file are the motion group of that outline.
- **Direction for this bead:** a friendly, warm design that motivates is the goal. The app is for adults, so the design is not childish. The rule "no pressure patterns" stays: no message that blames the learner for missed days, no countdown and no loss message.
- **Changes:** the colors of [uei.42](../OtherTongue-uei.42/README.md) change in all 3 options. Option A also adds parts to the home screen: the home of a new learner, a ring on each unit and 2 counts. Options B and C change the navigation and the home screen. See [Kept and changed](#kept-and-changed-from-the-earlier-designs).

|                     | [A: Warm desk](option-a.html)                   | [B: Word path](option-b.html)                              | [C: Today](option-c.html)                          |
| ------------------- | ----------------------------------------------- | ---------------------------------------------------------- | -------------------------------------------------- |
| Idea                | The structure of today with a warm new look     | A path of word tiles, one task on each screen              | A plan for the day, and the course as topic cards  |
| Places              | Lessons, Script, Progress (as today)            | Learn, Script, Dictionary, You                             | Today, Course, Dictionary, Progress                |
| Home                | Due box, next lesson, list of units             | Next lesson card, due card, path of tiles                  | Plan of 3 steps, the week, your words              |
| Home of a new learner | One card "Start here" with lesson 1 and its first 3 words, then the list of units | One large word, one button, and the path of unit 1. No chip and no count | "Your first day": a plan of 2 steps, and the 3 words to come. The week shows after the first day with practice |
| Lesson              | Two panes on desktop (as today)                 | One column, buttons in a bar at the bottom                 | One card, buttons at the end of the card           |
| Motivation elements | Unit rings, 2 counts                            | Days practiced, daily goal, unit stamp, a list of gains    | Check marks on the plan, the week, word tiles      |
| Lesson end          | A kolam is laid, dots first                     | A marigold opens, with small colored pieces                | A diamond medallion turns into place               |
| Motion | "Ink on paper": short fades, moves of 8 px or less, no bounce | "Bounce and bloom": parts move in the direction of travel and end with a small spring | "The weave": slow and even, the lesson card stays and its content changes |
| Easter eggs | The kolam, the desk and paper: 5 ideas, 1 demo | The marigold, numbers and letter blocks: 5 ideas, 2 demos | The week, the medallion and the cloth: 5 ideas, 2 demos |
| Colors              | Cream, indigo, marigold                         | Kumkum pink, peacock, mango                                | Warm stone, peacock, terracotta                    |
| Shapes and type     | Soft corners, device font                       | Round shapes, pill buttons, rounded device font if present | Small corners, serif titles, ikat band             |
| "Report a problem"  | End of each page. In a lesson: after the panes  | End of each page. In a lesson: end of the step             | End of each page. In a lesson: below the card      |
| New data            | No new event and no new setting. 1 content rule: the sentence of a unit | 1 device setting, and day math on the event log | Day math on the event log, and 1 flag on the device |
| Build size          | Small to medium                                 | Large, in stages 0 to 2                                    | Medium to large                                    |
| As a system ([SYSTEM.md](SYSTEM.md)) | Rank 3 | Rank 2. SYSTEM.md supports B only with 3 rules | Rank 1 |

The build sizes do not hold the festival and language work of SYSTEM.md. See [Recommendation](#recommendation).

## Decide here

The human decides these points. Each point is in [Open questions for the human](#open-questions-for-the-human), under the numbers in brackets. Each decision is written only in that list.

[SYSTEM.md](SYSTEM.md#open-questions-for-the-human) has 10 more questions, on the festivals, the languages and the standard. Its first question changes option B the most: is the main color the brand, or a part of the language skin?

1. **Which option:** A, B, C or a mix (5). For B: the 3 rules of SYSTEM.md (16). This bead has 2 recommendations, and they answer different questions. See [Recommendation](#recommendation).
2. **A day count or not:** any count of days (14), a count of days in a row (1), and what a day is after a change of time zone (6).
3. **The navigation:** B and C change the places that bead uei.43 selected (3).
4. **The size of the build:** which stage of B the drawings show (13), the daily goal (2), and the festival and language work that adds to each size (15).
5. **Smaller points:** the Latin font (4), plan step 1 of C (7), the short fade (8), the first chip of B (9), the script step on day 1 of C (10), the first quiz of lesson 1 (11) and the Easter eggs (12).

## How to open

Open a file in a browser. Each file is one page. It takes the Telugu font from [telugu-font.css](../shared/telugu-font.css) and makes no network request. Each screen has 4 frames: phone light, phone dark, desktop light and desktop dark. Screen 17 has 2 frames. A small script in the file makes the frames from one copy of each screen. With JavaScript off, each screen shows only its phone frame with the light colors. The check boxes at the top hide a frame type. A desktop frame scrolls sideways inside its box on a narrow window. Screen 6a is a small demo: choose an answer and press "Check". The other controls of the static screens do nothing.

**Screen 17, "Try it",** is a demo that you can use with a mouse or a keyboard. It has one phone frame and one desktop frame. It is the path of a new learner: home, the start of lesson 1, the new words, one quiz question, the end of the lesson, and home again with the new progress. You can give a right answer or a wrong answer. Above the frames are 3 buttons: "Start again", "Dark colors" and "Reduce motion". The helper switches, "Report a problem" and the first 2 places of the navigation also work. A control that is not a part of the demo says so in a line of text.

**"Replay the motion"** is a button on screens 6b, 6c, 8, 14a and 15. The motion of these screens plays one time when the screen comes into view. The button plays it again. Screen 17 has no such button: its button "Start again" brings the demo back to its first page.

If the device asks for reduced motion, each file obeys. To see the full motion, turn that setting off on the device.

Each file has 18 screen numbers: 1 to 17, and 2n. A screen number has the same content in the 3 files. With the parts a, b and c of a number, files A and B have 30 screens. File C has 32, because it also has 2b and 2c.

| #   | Screen                                                                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------- |
| 1   | Style sheet: colors with contrast ratios, type with Telugu, shapes, buttons, icons, motif, motivation, motion tokens |
| 2   | Home. Option C also has 2b, "Course", and 2c, the page of one unit, because its home does not show the path         |
| 2n  | Home of a new learner: after the welcome page, with nothing done and nothing due                                    |
| 3   | Script (letters)                                                                                                    |
| 4   | 4a: lesson start. 4b: a done lesson, with redo                                                                      |
| 5   | Lesson step that teaches words: Telugu, romanization, English, audio button, helper switches. B draws word 2 of 3   |
| 6   | Quiz, multiple choice. 6a: not answered. 6b: right. 6c: wrong                                                       |
| 7   | Quiz, typed answer, with the Telugu keyboard                                                                        |
| 8   | Lesson end                                                                                                          |
| 9   | Short review of due items. 9a: an item. 9b: the end                                                                 |
| 10  | Dictionary. 10a: search. 10b: one entry                                                                             |
| 11  | 11a: Welcome (first run). 11b: Help                                                                                 |
| 12  | 12a: Sign in. 12b: Create account, with an error                                                                    |
| 13  | Settings, with the sync state and the "Review queue" entry                                                          |
| 14  | States. 14a: loading. 14b: offline. 14c: load error. 14d: "Draft lesson" banner. 14e: "Update ready"                |
| 15  | "Report a problem": the form open over a quiz step. A sheet at the bottom of a phone, a side panel on desktop       |
| 16  | Review portal of the native speaker. 16a: the Queue, with one open card. 16b: "My answers"                          |
| 17  | "Try it": the first lesson of a new learner, as a demo that you can use. 2 frames, with real transitions            |

**Sample data of a new learner (screens 2n and 17).** Lesson 1 is the real first lesson of the course: unit 1, "Greetings and my name", lesson 1, "Greetings: what is your name?". It is a speech lesson with 12 steps and 5 new words and phrases. Its first step teaches నమస్కారం (namaskaaram, "hello (respectful)"), అవును (avunu, "yes") and థాంక్స్ (thanks, "thanks"). Its second step is a quiz. The content gives that quiz a romanization prompt, "namaskaaram", so the demo shows the same. The demo draws steps 1 and 2, and then the end. The text is from `content/te`, with the casual romanization. It is a draft: a native speaker has not checked it. In the app today, a draft lesson has the banner "Draft lesson, not yet checked by a native speaker". Each lesson is a draft today. The mockups draw the banner on these screens: the home card (2n), the lesson start (4a and 14d, which are the same screen), the word step (5), the lesson end (8) and each step of the demo (17). The build shows the banner on each lesson step (ADR-0012). Screens 6, 7 and 9 do not draw it. See [Still open](#still-open).

**Sample data of the other screens.** The course has 13 units and 113 lessons. Units 1 and 2 are done: 4 lessons each. Unit 3 has 7 of 10 lessons done. So 15 of 113 lessons are done. "Next" is lesson 8 of unit 3, "Mother, father, older brother" (అమ్మ, నాన్న, అన్న). 12 items are due. The Telugu text is from `content/te`. It is a draft: a native speaker has not checked it. The mockups draw the first 6 units in A and C, and the first 5 units in B. The items of screen 16 are invented samples. Their IDs start with `SAMPLE-`, and the screen has no data of a real reviewer.

**Not drawn:** the Progress page (A, C), the "You" page (B), the leave dialog, the sound check, the other step types (listening, matching, tracing), account recovery, the install prompt and the feature notices. For the review portal: the first sign-in notice, the other item types, the audio card, the end of a visit and its load states. They take the style of the selected option.

## The same in all 3 options

- Every lesson is open. Nothing is locked. "Next" marks one lesson, by the rule of [6l7.32](../OtherTongue-6l7.32/README.md#the-next-rule).
- The helper switches "Romanization", "English" and "Sound" keep their names and their behavior. The choice of the learner applies on each screen. The switches are on the screens where the learner studies or answers: home, Script, the lesson start, a done lesson, each lesson step with its result, the review item and the dictionary entry. These screens show a helper line and have no switch: the lesson end (8), the dictionary search (10a), the welcome page (11a), the sign-in pages (12), "My answers" of the review portal (16b), and "Update ready" (14e) in B and C.
- The banner text "Draft lesson, not yet checked by a native speaker" does not change (ADR-0012). The mockups draw the banner on the home card (2n), the lesson start (4a, 14d), the word step (5), the lesson end (8) and each step of the demo (17). The build shows it on each lesson step. Screens 6, 7 and 9 do not draw it. In each option it is a box with an icon, the text and a dashed edge. With large text in a narrow frame, the icon is in the first line of the text. Its text has a contrast of 7.70:1 in the light theme and 9.32:1 in the dark theme.
- "Back" is left of the main button. The line "Back before you answer counts as a hint." stays.
- The result titles are "Right" and "Not quite". There is no score, no pass mark, no points, no hearts, no level and no timer.
- No sound effects. A motion plays one time. When the device asks for reduced motion, nothing moves: a new page, a new step and a sheet get one short fade, and each other change shows at once. See [Motion](#motion).
- A new learner sees no zero and no empty box. A count shows only when it is 1 or more. The week of C shows only after the first day with practice. One part is a preview: "Your words" of C shows the 3 words of lesson 1 with a dashed edge, and a line says that lesson 1 brings them. The home screen says what the first lesson teaches, with real words.
- The colors "ok", "wrong" and "draft" keep their meaning, and each has an icon and words. Color alone carries no meaning. With forced colors (Windows contrast themes), a fill uses the system highlight color, and the current item has a mark that only it has.
- Telugu text uses the app font, Noto Sans Telugu. Its smallest size is 22 px. It is larger than the Latin text near it, and it has more line height. A Telugu word is never split over 2 lines.
- The color choice System, Light or Dark stays in Settings.
- Sign-in comes before the first lesson. The sync state words do not change.
- "Report a problem" is a quiet button at the end of each signed-in screen, also in a lesson, as in the app today. Its form (screen 15) keeps the fields and the texts of the app.
- The review portal (screen 16) keeps the structure, the texts, the rules and the 48 px targets of the built page. Only the style changes. The way in is Settings, then "Review queue". "Back to lessons" returns.

## Option A: Warm desk

**Idea:** keep each screen where it is, and change only the look: cream paper, indigo, a marigold accent and a kolam motif.

**Strengths**

1. The smallest build. The home screen gets new parts. Each other screen keeps its structure, so most tests and most accessibility work of the earlier designs stay valid.
2. No new event, no new setting and no day math. It cannot conflict with the earlier decisions on progress. It needs 1 content rule: the sentence that a unit shows on the home of a new learner.
3. A learner who uses the app now finds each control in the same place.

**Weaknesses**

1. It is the option that is farthest from the request. The home screen is still a list of units that open and close.
2. On desktop, the lesson keeps its two panes. That layout is efficient, but it is a part of the "engineery" impression.
3. It adds almost no motivation: a ring on each unit and 2 counts.

**Who it suits:** a team that wants a better look this week, and a learner who likes a calm tool.

**Home of a new learner (2n):** the line "Welcome. Your first lesson is ready." Then one card, "Start here", with the title of lesson 1, "5 new words and phrases, in 12 steps", the button "Open lesson 1" and the first 3 words. The card has the draft banner. The due box is not there, because nothing is due. In its place, one quiet line says that the words come back for review. A small card shows a sentence that unit 1 teaches: "నమస్కారం! మీ పేరు ఏంటి?". The list of units has unit 1 open. A unit that is not started shows "4 lessons", not "0 of 4 done". After lesson 1, a line at the top says "Lesson 1 is done. 1 of 4 lessons in unit 1."

**Build size: small to medium.**

- Style only: screens 3 to 16. The work is new color and shape tokens in `apps/web/src/app.css`, the kolam and logo drawings, and the kolam on the lesson end.
- New parts on home (2): the ring on a unit row, and the 2 counts "15 of 113 lessons done" and "44 items in review". The done lessons of the open unit are closed, and "Show 7 done lessons" opens them.
- A new state of home (2n). It has the welcome line, the card "Start here" with the first 3 words, and the quiet line in place of the due box. It also has the card with a sentence of unit 1, "4 lessons" in place of "0 of 4 done", and the line after lesson 1. A count and a ring show only from 1.
- Data: the 2 counts and the ring come from the derived state. See [Motivation elements](#motivation-elements). The sentence of unit 1 is an example record of the content pack (`te-ex-greet-ask-name`). The unit record has no field that names a sentence. So the build needs a rule, for example "the first example of the unit", or a new field in the unit record. A new field is a change of the content schema (ADR-0008).
- The lesson engine and the navigation do not change.

**Review portal:** the masthead of the app with the word "Review", soft cards, an indigo edge on the open card and a marigold line on the context box.

## Option B: Word path

**Idea:** the home screen is a winding path of tiles, and each tile shows the first new word of its lesson. A bar at the bottom has 4 places. A lesson shows one task on each screen.

**Strengths**

1. It is the option that is nearest to the request: a path that you can see, large targets, one task on each screen and a small celebration.
2. The path teaches before a lesson starts. Each tile shows a Telugu word with its romanization and its meaning, so the home screen is full of the language and not of numbers.
3. The buttons are in the same place on each step, at the bottom, near the thumb. The dictionary is one tap away from each main page.

**Weaknesses**

1. The largest build. The home screen, the navigation and the layout of each lesson step change. B also has the most pinned parts: a top bar, a place bar, an action bar and a result bar. The mockup shows the rule for pinned parts with a container query of 35em. So a frame less than 560 px high draws no pinned bar at 100% text. In the build, a short phone at 100% text must keep its place bar. See [For the build](#for-the-build).
2. It has the most motivation elements: the days practiced and a daily goal. The day number does not go down after missed days, and the app shows no count of days in a row. But a daily goal can become pressure for some learners. The learner can turn both off, and the daily goal is Off by default. See [Open questions](#open-questions-for-the-human).
3. A path of tiles is longer than a list. The learner scrolls more to see a full unit. Closed units help.

**Who it suits:** a learner who wants the app to pull them in each day, and who uses a phone most of the time.

**Home of a new learner (2n):** the line "Welcome. Your first lesson starts with one word." Then the large card "Start here" with the word నమస్కారం, its romanization and its meaning, and one button, "Open lesson 1". The card has the draft banner. Below it is the path of unit 1: 4 tiles, each with a word. There is no chip at the top: a day count and a goal with a zero look like a debt, so they do not show. The daily goal is Off by default. After lesson 1, the chip "1 day practiced" comes in, and one note says "New: days practiced". The note tells the learner that a feature is now there. On desktop, a small card, "Good to know", has 3 facts: each lesson is open, words come back for review, and the app works offline.

**Build size: large, in 3 stages.**

- **Stage 0** comes from [SYSTEM.md](SYSTEM.md#recommendation-for-this-part). It is the split of the tokens into core, language skin and festival skin, and the script type tokens. It comes before stage 1. The 2 other rules of SYSTEM.md for B are also work: the palette of a language is a recipe that CI checks, and each language gives the count of tile columns.
- **Stage 1** is the look, the navigation, the path and the lesson layout. The path also needs 2 pieces of new logic: the unit stamp, and the first new word of each lesson. Both read data that the app has now: the derived state and the content pack. So stage 1 needs no new data.
- **Stage 2** is the days practiced and the daily goal.
- Structure changes: 2 and 2n (home), 3 (script), 4a, 4b, 5, 6, 7, 8, 9 (the action bar, the result bar, one word on each screen), 13 (Settings moves under "You", new group "Motivation") and the navigation of each main page.
- Style only: 10, 11, 12, 14, 15 and 16. "Report a problem" gets a new place in a lesson: the end of the step, in the part that scrolls, above the action bar.
- New logic in stage 1: the unit stamp, and the first new word of each lesson from the content pack. New logic in stage 2: the count of the days practiced and the daily goal.
- The lesson engine does not change. The 3 words of a "new words" step stay one step, and the player pages through them. "Back" goes to the word before.
- **Which screens show which stage.** These parts are stage 2:
  - The 2 chips at the top of screens 2, 3, 4b and 14e.
  - The "Today" card on the desktop frame of screen 2.
  - The 2 lines on the lesson end (8).
  - The group "Motivation" in Settings (13).
  - The chip and the note on the last page of the demo (17).
- In stage 1 these parts are not there, and the rest of each screen is the same. Screens 2n, 4a, 5, 6, 7, 9, 10, 11, 12, 14a to 14d, 15 and 16 show stage 1 as it is.

**Review portal:** a top bar with the logo, "Review" and "Back to lessons", and no place bar. Round cards, pill buttons and a kumkum edge on the open card. The way in is "You", then Settings, then "Review queue".

## Option C: Today

**Idea:** the home screen is a plan for today with at most 3 steps: review, next lesson, next script lesson. The course is a grid of topic cards. The look is calm and editorial.

**Strengths**

1. It answers the question "what do I do now?" in one screen, for a learner who has 10 minutes.
2. Its motivation has the lowest pressure. The week view shows the days with practice and never a count that can break.
3. On a phone, the lesson and quiz screens keep their structure. On desktop, the lesson becomes one card. The build is smaller than B.

**Weaknesses**

1. The path is 2 taps away: "Course", then a unit. The learner does not see the full course on the home screen.
2. It is farther from the request than B. It is friendly, but it is quiet, and it has less color.
3. Serif titles come from the device, so they look different on each system. On some Android devices the serif font is plain.

**Who it suits:** an adult who learns in short sessions and does not want a game.

**Home of a new learner (2n):** the title "Today" with the greeting నమస్కారం. The plan is "Your first day" and it has 2 steps, not 3: there is no review step, because nothing is due. Step 1 is the first lesson, with the button "Open lesson 1" and then its first 3 words. The button comes first, so that it is in the first screen of a phone at 100% text. Step 2 is the first script lesson, "Vowel letters: a, i and u". Each of the 2 steps has the draft banner. A line below the plan says that step 2 can wait. The week does not show yet. "Your words" shows the 3 words that lesson 1 brings, with a dashed edge. They are a preview, not an empty box. After lesson 1, step 1 has its check mark, the week comes in with the note "New: this week" and a mark on today, and the 3 words are solid tiles.

**Build size: medium to large.**

- Structure changes: 2 (Today), 2b (Course, a new page), 2c (the page of a unit, a new page) and 3 (Script becomes a part of Course).
- A new state of home (2n): the plan "Your first day" with 2 steps, the week that shows after the first day with practice, and the preview of "Your words".
- More structure changes: 8 and 9b (the plan on the end screens, and the week on the lesson end), 13 (new group "Motivation") and the navigation: 4 places.
- Structure changes on desktop only: 4a, 5, 6, 7 and 9a. The lesson becomes one card in place of two panes. The card stays in the page between steps, and only its content changes. So the lesson player keeps one card element for the full lesson. See [Motion of option C](#motion-of-option-c-the-weave).
- Style only: 4b, 10, 11, 12, 14, 15 and 16. On a phone, 4a, 5, 6, 7 and 9a are also style only.
- New logic: the plan steps (also the plan of a new learner), the week view, the word tiles, and one flag on the device for step 1 of the plan.

**Review portal:** the top bar of the app with the word "Review", serif titles and questions, small corners, and the ikat band on the open card.

## Motivation elements

The event log is in [docs/specs/progress.md](../../docs/specs/progress.md). Each event has `occurredAt`, in UTC. No element below needs a new event type.

| Element | Option | Data that it needs | In the event log now? | After missed days, and after a lesson reset |
| ------------------------------------ | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ring on a unit | A | For each lesson of the unit: `status` is `completed` (`docs/specs/progress.md`, section 4, "Unit row"). The number of lessons, from the content pack | Yes (derived state) | Missed days: no change. A lesson reset lowers the ring, as it lowers "n of m done" in the app today |
| "44 items in review"                 | A, B, C | The number of items with a review state                                                                                                         | Yes (`srs.reviewed`)                                                                                          | No change                                                                                                                                             |
| "15 of 113 lessons done" | A, B | For each lesson: `status` is `completed` (the same section, "Lessons done"). The number of lessons, from the content pack | Yes (derived state) | Missed days: no change. A lesson reset lowers the count |
| Lesson end drawing                   | A, B, C | None                                                                                                                                            | Not applicable                                                                                                | No change                                                                                                                                             |
| "3 new words are now in review" | A, B, C | The number of items whose first `srs.reviewed` event came in this run of the lesson. The line does not show when the number is 0 | Yes (`srs.reviewed`) | No change |
| Days practiced: "12 days practiced" | B | The local days that have 1 or more `srs.reviewed` or `lesson.completed` events | Yes, but the log has UTC time only. The device converts to local days | The number does not go down after missed days. A change of time zone can change it: see "Local days". The app shows no count of days in a row. The chip is the same, and the first lesson end says "Welcome back." No message about the gap |
| Daily goal: "14 of 20 answers"       | B       | The number of `srs.reviewed` events of the local day. The goal: Off, 10, 20 or 30 answers                                                       | The count: yes. The goal: no. It is a new setting on the device                                               | The ring starts empty each day. No message about the day before. The learner can set it to Off                                                        |
| Unit stamp | B | `everCompleted` for each lesson of the unit | Yes (derived state) | No change. A lesson reset does not remove a stamp. It lowers the bar "n of m done" of the unit |
| Word on a tile or a unit card        | B, C    | The first new word of the lesson or the unit, from the content pack                                                                             | Not applicable                                                                                                | No change                                                                                                                                             |
| Check mark on a plan step            | C       | Lesson steps: a `lesson.completed` event on the local day, and the strand. Review step: a flag on the device, "a short review ended on this day" | Lesson steps: yes, with the same conversion to local days. Review step: no. The flag is new, on the device    | The plan of today is the same plan. No message                                                                                                        |
| "This week"                          | C       | The local days of this week that have 1 or more `srs.reviewed` or `lesson.completed` events                                                     | Yes, with the same conversion to local days                                                                   | An empty day is an empty circle, as a day in the future. A new week starts empty. No count that can break                                             |
| "Your words"                         | C       | The items that have a review state, and their text from the content pack                                                                        | Yes (`srs.reviewed`)                                                                                          | No change                                                                                                                                             |

Notes:

- **Local days.** The event log has no time zone. The device converts `occurredAt` to its local day when it shows a count. Thus a day count does not go down after missed days, but it can change after a change of time zone. 2 local days can become 1, and then the count goes down by 1. 1 local day can become 2. Two devices in different time zones can show different counts. A count that never changes needs the local day of each event, stored when the event occurs. That is new data. See open question 6.
- **"Done now" and "done one time or more".** The counts and the ring use `status`, so they say what is done now. "Next" and the unit stamp use `everCompleted`, so a reset never moves "Next" and never removes a stamp.
- **The review step of option C.** Step 1 gets a check mark after one short review on that day, also when more items are due. The event log cannot give this fact. An `srs.reviewed` event of a short review has the `lessonId` of the lesson that the step came from, so the log does not show that an answer came from a short review (ADR-0011, section 5, "Review session", rule 6). The rule of this design: the device sets a flag for the local day when a short review ends with 1 or more answers ("Done for now" or the end screen). The plan reads the flag. The limits: the flag is on one device, so a second device does not show the check mark. The flag is lost if the browser deletes the app data. The number of due items comes from the event log, so it is correct on each device.
- **The switches of option B.** Settings has 2 controls: "Daily goal" and "Show the day count". Each control hides its element in 3 places. The places are the chip at the top of the page, the "Today" card on desktop, and the line at the end of a lesson. The text of each control says so. The daily goal is Off by default.
- **The switch of option C.** "Show 'This week' on Today" also hides the week at the end of a lesson. Its text says so.
- **No reminders.** No option sends a notification.
- **Curriculum P14** ("claim only what we measure"): each number above is a count of events. No option shows a level, a duration or a percentage of the language.

## Motion

Each option has its own motion language. The rules below are the same in the 3 options.

- Only `opacity` and `transform` change. No motion changes the layout.
- A motion plays one time. No motion loops without end, and nothing flashes.
- A motion takes 1.5 s or less. The one exception is the end of a lesson: 1.6 s to 2.1 s. The buttons of the lesson end are there from the start, so the learner does not wait.
- No sound.
- A motion never carries meaning alone. Each state also has words, an icon or an ARIA state. Example: a result has the title "Right" or "Not quite" and an icon.
- A right answer and a wrong answer get the same respect. No option shakes a wrong answer.
- Each duration and each easing is a CSS custom property on the app root: a motion token. Screen 1 of each file lists the tokens with their values. A delay is a multiple of a token.
- **Reduced motion.** With `prefers-reduced-motion: reduce`, nothing moves. A new page, a new step, a new word card (B) and an open sheet get one fade of 120 ms (`--mo-fade`). Each other change shows at once, in its end state. The button "Reduce motion" of screen 17 shows the same behavior.
- When a page or a step changes, the focus moves to the title of the new page or step. When a result shows, the focus moves to the heading of the result: "Right" or "Not quite". No live region says the result a second time.

Token names: `--mo-press`, `--mo-press-scale`, `--mo-quick`, `--mo-tab`, `--mo-open`, `--mo-leave`, `--mo-leave-tab`, `--mo-leave-step`, `--mo-step`, `--mo-result`, `--mo-grow`, `--mo-sheet`, `--mo-leave-sheet`, `--mo-stagger`, `--mo-shift`, `--mo-pop`, `--mo-end`, `--mo-end-gap`, `--mo-load`, `--mo-fade`, `--ease-enter`, `--ease-exit`, `--ease-pop`, `--ease-fade` and `--ease-both`. The 3 options have the same names with different values, so a change of option is a change of values.

In the tables, "fade" in the column "With reduced motion" is the fade of 120 ms, and "none" means that the end state shows at once.

### Motion of option A: ink on paper

A part fades in and moves 8 px or less. Nothing bounces. A change of page or step takes 240 ms or less. Only the kolam at the end of a lesson takes its time. `--ease-enter` is `cubic-bezier(.2,0,0,1)`, and `--ease-pop` has the same value.

| Moment | What moves | Time | Easing | With reduced motion | Tokens |
| --- | --- | --- | --- | --- | --- |
| Change of page in the navigation | The content of the new page fades in. The masthead and the tabs do not move | 160 ms | `--ease-fade` (linear) | Fade | `--mo-tab` |
| Open a lesson from home | Home fades out in 120 ms. The lesson fades in and rises 8 px | 240 ms | `--ease-enter` | Fade | `--mo-leave`, `--mo-open`, `--mo-shift` |
| Change of lesson step | The 2 panes come in 8 px from the right, with a fade. The second pane starts 40 ms later. After "Back" they come from the left. The lesson header does not move | 200 ms | `--ease-enter` | Fade | `--mo-step`, `--mo-stagger`, `--mo-shift` |
| Choose an answer | The choice gets its edge and its dot at once. It gets 1.5% smaller and comes back | 120 ms | `--ease-enter` | None | `--mo-quick` |
| "Check" | The button gets 3% smaller while it is pressed. Then the result shows | 90 ms | `--ease-enter` | None | `--mo-press`, `--mo-press-scale` |
| Result "Right" and "Not quite" | The result box fades in and rises 4 px. Its icon grows from 80%. The marks on the choices fade in 80 ms later. The motion is the same for the 2 results | 200 ms | `--ease-enter`, `--ease-fade` | None | `--mo-result`, `--mo-stagger` |
| Growth of the progress mark | The fill of the lesson bar moves to its new length | 320 ms | `--ease-enter` | None | `--mo-grow` |
| Lesson end | The kolam is laid as by hand: the 17 dots show one after the other, then the 8 petals, then the 8 small loops | 2.1 s | `--ease-fade` | None: the full kolam shows | `--mo-pop`, `--mo-end`, `--mo-end-gap` |
| "Report a problem" opens and closes | Phone: the sheet moves up from the bottom edge. Desktop: the panel moves in from the right. The page below gets darker. To close is the reverse | 240 ms to open, 160 ms to close | `--ease-enter`, `--ease-exit` | Fade to open, none to close | `--mo-sheet`, `--mo-leave-sheet` |
| Pressed button | The button, chip or key gets 3% smaller | 90 ms | `--ease-enter` | None | `--mo-press`, `--mo-press-scale` |
| A switch | The check mark of the chip grows from 50%. The helper lines show or hide at once | 120 ms | `--ease-pop` | None | `--mo-quick` |
| Loading | 3 blocks fade to 45% and back, 3 times, 40 ms apart. Then they rest. The text "Loading your lessons…" is there all the time | 1.5 s | `--ease-both` | None | `--mo-load` |
| Return to home with new progress | Home fades in. Then the ring of unit 1 gets its fill, the number of lesson 1 becomes a check mark, and the counts fade in, one after the other | 240 ms, then 0.8 s for the marks | `--ease-enter`, `--ease-fade` | Fade, and the marks show at once | `--mo-open`, `--mo-grow`, `--mo-stagger` |

**Build size of the motion: small.** About 20 CSS rules and the tokens. The kolam is an SVG with one part for each dot and loop. The page and step changes need one enter class, which a Svelte transition can give. No motion library.

### Motion of option B: bounce and bloom

A part moves in the direction of travel: a place comes from its side of the bar, a step comes from the right, and "Back" comes from the left. A part that must be seen ends with a small spring: `--ease-pop` is `cubic-bezier(.34,1.56,.64,1)`. `--ease-enter` is `cubic-bezier(.2,.8,.2,1)`.

| Moment | What moves | Time | Easing | With reduced motion | Tokens |
| --- | --- | --- | --- | --- | --- |
| Change of page in the navigation | The new page comes in 24 px from the side of its place in the bar, with a fade. The mark of the current place grows from 88% | 260 ms | `--ease-enter`, `--ease-pop` | Fade | `--mo-tab` |
| Open a lesson from home | Home fades out in 160 ms. The lesson grows from 92% with a small spring | 340 ms | `--ease-pop` | Fade | `--mo-leave`, `--mo-open` |
| Change of lesson step | The old step moves 48 px to the left and fades out in 160 ms. The new step comes in 48 px from the right. After "Back" the directions are the reverse. On a word step, the word grows from 90%. From word to word in a "new words" step, only the word card changes: it comes in from the right, or from the left after "Back". The action bar does not move | 280 ms | `--ease-exit`, `--ease-enter`, `--ease-pop` | Fade | `--mo-leave-step`, `--mo-step`, `--mo-shift` |
| Choose an answer | The choice gets its edge and its dot at once. It gets 3% larger and comes back | 140 ms | `--ease-pop` | None | `--mo-quick` |
| "Check" | The button gets 6% smaller while it is pressed. Then the result shows | 110 ms | `--ease-enter` | None | `--mo-press`, `--mo-press-scale` |
| Result "Right" | The action bar comes up from the bottom edge with the result. The check mark grows from 30% with a spring. A small marigold turns in. The right choice gets 3% larger one time | 300 ms for the bar, 0.8 s for all | `--ease-enter`, `--ease-pop` | None | `--mo-result`, `--mo-pop`, `--mo-end`, `--mo-quick` |
| Result "Not quite" | The action bar comes up in the same way. The cross fades in. Nothing shakes and nothing springs | 300 ms | `--ease-enter`, `--ease-fade` | None | `--mo-result`, `--mo-quick` |
| Growth of the progress mark | The fill of the lesson bar moves to its new length | 450 ms | `--ease-enter` | None | `--mo-grow` |
| Lesson end | The marigold opens from its center: 4 rings of petals grow and turn, one after the other. Then 14 small pieces move out from the flower to their places. Then the lines of the list of gains rise 12 px | 1.6 s | `--ease-pop`, `--ease-enter` | None: the open flower and the pieces show | `--mo-pop`, `--mo-end`, `--mo-end-gap`, `--mo-step` |
| "Report a problem" opens and closes | Phone: the sheet moves up from the bottom edge. Desktop: the panel moves in from the right. The page below gets darker. To close is the reverse | 320 ms to open, 200 ms to close | `--ease-enter`, `--ease-exit` | Fade to open, none to close | `--mo-sheet`, `--mo-leave-sheet` |
| Pressed button | The button, chip or key gets 6% smaller. A tile of the path gets 3% smaller | 110 ms | `--ease-enter` | None | `--mo-press`, `--mo-press-scale` |
| A switch | The check mark of the chip grows from 50% with a spring. The helper lines show or hide at once | 140 ms | `--ease-pop` | None | `--mo-quick` |
| Loading | 3 blocks fade to 45% and back, 3 times, 40 ms apart. Then they rest. The text "Loading your lessons…" is there all the time | 1.5 s | `--ease-both` | None | `--mo-load` |
| Return to home with new progress | Home comes in from 104%. Then the chip "1 day practiced" grows in, tile 1 gets its "done" mark, the bar of unit 1 grows to 25%, the tile of the next lesson gets 4% larger one time, and the note "New: days practiced" rises 8 px | 340 ms, then 1.1 s for the marks | `--ease-enter`, `--ease-pop` | Fade, and the marks show at once | `--mo-open`, `--mo-pop`, `--mo-grow`, `--mo-stagger`, `--mo-step` |

**Build size of the motion: medium.** About 40 CSS rules and the tokens. The step change needs the old step and the new step in the page at the same time for 160 ms, so the lesson player gets an "out" transition. The page change must know its direction. The marigold has 4 rings and 14 pieces, each as one SVG part. No motion library.

### Motion of option C: the weave

A move is slow and even, with no bounce: `--ease-enter` is `cubic-bezier(.4,0,.2,1)`, and `--ease-pop` has the same value. The card of a lesson stays in its place, and its content changes. The ikat band comes in from the left, as a thread on a loom. The medallion turns into place when a lesson ends.

| Moment | What moves | Time | Easing | With reduced motion | Tokens |
| --- | --- | --- | --- | --- | --- |
| Change of page in the navigation | The content of the new page fades in and rises 6 px. The bar does not move | 280 ms | `--ease-enter` | Fade | `--mo-tab`, `--mo-shift` |
| Open a lesson from home | Home fades out in 160 ms. The lesson fades in, and its card rises 12 px. Then the ikat band of the card grows from the left edge | 420 ms, and 0.8 s with the band | `--ease-enter`, `--ease-fade` | Fade | `--mo-leave`, `--mo-open`, `--mo-grow` |
| Change of lesson step | The card stays. Its new content fades in and rises 6 px. The dot of the current step grows from the left | 340 ms | `--ease-enter` | Fade | `--mo-step`, `--mo-shift` |
| Choose an answer | The choice gets its edge and its dot at once. It gets 1% smaller and comes back | 180 ms | `--ease-enter` | None | `--mo-quick` |
| "Check" | The button gets 2% smaller while it is pressed. Then the result shows | 120 ms | `--ease-enter` | None | `--mo-press`, `--mo-press-scale` |
| Result "Right" and "Not quite" | The result box comes in 8 px from the left, with a fade. Its icon and the marks on the choices fade in 120 ms later. The motion is the same for the 2 results | 360 ms | `--ease-enter`, `--ease-fade` | None | `--mo-result`, `--mo-stagger` |
| Growth of the progress mark | The dot of the current step grows from 40% of its width. On the plan, a check mark grows from 70% | 340 ms for a dot, 600 ms for a check mark | `--ease-enter` | None | `--mo-step`, `--mo-grow` |
| Lesson end | The 3 diamonds of the medallion turn a quarter turn into place, 150 ms apart. Then the center and the check mark show. Then the plan step gets its check mark, and today gets its mark in the week | 1.8 s | `--ease-enter`, `--ease-fade` | None: all parts show in place | `--mo-end`, `--mo-end-gap`, `--mo-pop`, `--mo-grow` |
| "Report a problem" opens and closes | Phone: the sheet moves up from the bottom edge. Desktop: the panel moves in from the right. The page below gets darker. To close is the reverse | 340 ms to open, 220 ms to close | `--ease-enter`, `--ease-exit` | Fade to open, none to close | `--mo-sheet`, `--mo-leave-sheet` |
| Pressed button | The button, chip or key gets 2% smaller | 120 ms | `--ease-enter` | None | `--mo-press`, `--mo-press-scale` |
| A switch | The check mark of the chip grows from 50%. The helper lines show or hide at once | 180 ms | `--ease-pop` | None | `--mo-quick` |
| Loading | 3 blocks fade to 45% and back, 3 times, 40 ms apart. Then they rest. The text "Loading your lessons…" is there all the time | 1.5 s | `--ease-both` | None | `--mo-load` |
| Return to home with new progress | Home fades in. Then step 1 of the plan gets its check mark, today gets its mark in the week, and the 3 word tiles rise 6 px, one after the other | 420 ms, then 1.3 s for the marks | `--ease-enter`, `--ease-fade` | Fade, and the marks show at once | `--mo-open`, `--mo-grow`, `--mo-end-gap`, `--mo-stagger`, `--mo-step` |

**Build size of the motion: small to medium.** About 30 CSS rules and the tokens. The lesson card must stay in the page between steps, so that only its content changes. The medallion is an SVG with 4 parts that turn. No motion library.

## Easter eggs

An Easter egg is a small thing that the learner can find by accident. These rules are the same for each idea:

- It is optional. It is never in the way of a task, and it never holds back a button.
- The learner loses nothing if they never find it. It gives no points, no progress and no count. The app never says "you found 2 of 5".
- It has no sound. It obeys reduced motion: the result shows with no move.
- It is a real button with a name, so a keyboard and a screen reader can use it. It makes no trap. A result that has text is in a polite status line, and it speaks only after a press.
- It never replaces content. A word that the learner must read stays text. The button of an egg comes after the content that it belongs to, and its result comes after the button in the page order.
- It works offline. It needs no network and no new server data.
- It is for adults, and it shows the culture with respect: a craft, a custom of the home or the language. No mascot, no joke about a person and no religious image.
- It is not a copy of an Easter egg of another product.
- **Telugu text.** An idea that shows Telugu text can ship only after the native speaker has verified that text (hard rule 7 of `docs/factory.md`). The table says which ideas have Telugu text. The Telugu in the demos is from `content/te`, and it is a draft.

The festival decorations are a related feature, but they are not an Easter egg in this bead. See [SYSTEM.md](SYSTEM.md).

### Easter eggs of option A: the kolam and the desk

| Idea | Trigger | What happens | Content or data | Telugu text to verify | Build size | Demo |
| --- | --- | --- | --- | --- | --- | --- |
| Draw it again | A press on the kolam of the lesson end | A second kolam is laid in its place: 13 dots, then the loops around them. The next press brings the first kolam back | 2 drawings (SVG) | No | Small | Screens 8 and 17 (lesson end) |
| A new kolam each day | None. The learner sees it after some days | The lesson end has a different kolam for each day of the week, as a home has a new kolam at the door each morning | 7 drawings (SVG) and the local day of the week | No. A caption with the Telugu name of the drawing would need the check | Small to medium | Not drawn |
| The dictionary says hello | The learner searches for a greeting, for example "namaskaaram" or "hello" | The small kolam beside the search field is laid one time, and the greeting is the first result | A list of the greeting entries in the content pack | Yes: it shows dictionary entries, which follow the usual check | Small | Not drawn |
| The paper copy | The learner prints the lesson end or a unit page | The print is a clean sheet of the words of the lesson, with a thin kolam edge and no app controls | A print style sheet. The words are in the content pack | Yes: the words of the lesson, which follow the usual check | Small to medium | Not drawn |
| A note in the margin | A press on the ring of a unit that is done | A small note shows the day on which the learner completed the unit, for example "Done on 12 March". The next press hides it | For each lesson of the unit: the time of its first `lesson.completed` event. The note shows the latest of these times, as a local day. A redo of a lesson does not change the date | No | Small | Not drawn |

### Easter eggs of option B: the marigold, numbers and letter blocks

| Idea | Trigger | What happens | Content or data | Telugu text to verify | Build size | Demo |
| --- | --- | --- | --- | --- | --- | --- |
| Count with the marigold | A press on the marigold of the lesson end | The flower turns a little, and a line below it shows the next number word, from ఒకటి (okati, one) to పది (padhi, ten). Then it starts again | The 10 number words of `content/te` | Yes: the 10 number words and their romanization | Small | Screens 8 and 17 (lesson end) |
| Letter blocks | A press on the quiet button "Letter blocks". It is the last control of the word card, after the meaning and the play button | A line after the button shows the word in its letter blocks, for example న · మ · స్కా · రం, and the blocks jump one after the other. The word of the card stays plain text | The split of each word into letter blocks. A rule can make it, or the content pack can hold it | Yes: the split of each word. A wrong split teaches a wrong reading | Small to medium | Screens 5 and 17 (word steps) |
| Telugu digits | A press on the day chip, after the learner has done the lesson on Telugu digits | The number of the chip shows in Telugu digits, for example ౧౨ for 12. The next press brings the usual digits back. The label for a screen reader does not change | The digit lessons of the content pack, and `everCompleted` for them | Yes: the digits and how a number is written with them | Small | Not drawn |
| The stamp has a date | A press on the stamp of a unit that is done | The stamp is pressed again, and a line shows the day on which the learner completed the unit | For each lesson of the unit: the time of its first `lesson.completed` event. The line shows the latest of these times, as a local day. A redo of a lesson does not change the date | No | Small | Not drawn |
| One more ring of petals | None. It comes at each 10th lesson end | The marigold opens with one more ring of petals. No text, no count and no message say why | The number of `lesson.completed` events | No | Small | Not drawn |

### Easter eggs of option C: the week, the medallion and the cloth

| Idea | Trigger | What happens | Content or data | Telugu text to verify | Build size | Demo |
| --- | --- | --- | --- | --- | --- | --- |
| Yesterday, today, tomorrow | A press on the sentence "Today is Wednesday." in the week card | 3 words show after the sentence: నిన్న (ninna, yesterday), ఇవాళ (ivaala, today) and రేపు (repu, tomorrow). The next press hides them. The words come after the button in the page order | 3 words of `content/te` | Yes: the 3 words and their romanization | Small | Screen 17 (home after lesson 1). Screen 2n has no week |
| Turn the medallion | A press on the medallion of the lesson end | The 2 inner diamonds turn an eighth of a turn and become squares, so the medallion has a different pattern. The next press turns them back | None | No | Small | Screens 8 and 17 (lesson end) |
| Enough | A press on the ikat band of the plan, when each step of the plan is done | The plan shows one line: చాలు (chaalu, "that is enough"). The app tells the learner that they can stop | 1 word. `content/te` has it in the example "వద్దండి, చాలు." | Yes: the word, and that it is natural when it is alone | Small | Not drawn |
| The band counts | None. The learner sees it or not | The ikat band of a unit card has one diamond for each lesson of the unit, and a done lesson has a full diamond. The text of the card gives the same fact | The number of lessons, and `status` `completed` for each lesson, as for the card text | No | Small to medium | Not drawn |
| Your cloth | A press on the ikat band of the Progress page | A strip of cloth shows, with one row for each day on which the learner practiced. A day with no practice has no row, so the cloth has no gap, and it does not get shorter after missed days. A change of time zone can change it by a row, as for a day count | The local days that have events, as for "This week" | No | Medium | Not drawn |

## Kept and changed from the earlier designs

| Earlier design                                                                                     | A: Warm desk                                                                              | B: Word path                                                                                                                                 | C: Today                                                                                                                                         |
| -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| [uei.42](../OtherTongue-uei.42/README.md): layout of its option C, colors of its option A          | Keeps the layout. New colors                                                              | New colors. A bottom bar (phone) or a side rail (desktop) replaces the masthead and tabs. "Settings" and the sync state move to "You"       | New colors. Keeps the masthead with "Help" and "Settings" with the sync state. 4 places replace the 3 tabs                                       |
| [6l7.30](../OtherTongue-6l7.30/README.md) option C: lesson player                                  | Keeps all. New look                                                                       | Keeps the steps, the texts, the switches and the button order. Changes the layout: one column, a bar at the bottom, one word on each screen | Keeps the steps, the texts, the switches and the button order. One card in place of two panes on desktop                                         |
| [6l7.32](../OtherTongue-6l7.32/README.md) option B: home, progress, redo                           | Keeps all. Adds a ring to each unit. The done lessons of the open unit are closed at first | Keeps the due box, the next lesson, the "Next" rule and the two redo actions. Tiles replace the list. Redo is on its own page                | Keeps the "Next" rule and the two redo actions. The due box and the next lesson become plan steps. The list moves to "Course" and to unit pages |
| [6l7.34](../OtherTongue-6l7.34/README.md) option A: dictionary                                     | Keeps all                                                                                 | Keeps the search and the entry page. "Dictionary" is a place in the bar, so the search link in the masthead goes                            | Same as B                                                                                                                                        |
| [6l7.36](../OtherTongue-6l7.36/README.md) option C: welcome page and Help                          | Keeps all                                                                                 | Keeps the one welcome page and the texts. "Help" is at the top of each main page                                                             | Keeps all                                                                                                                                        |
| [6l7.38](../OtherTongue-6l7.38/README.md) option B: problem report                                 | Keeps all. The button is the last item of each page. In a lesson: after the two panes     | Keeps the form and the texts. The button is the last item of each page, above the place bar. In a lesson: the end of the step, above the action bar | Keeps the form and the texts. The button is the last item of each page, above the place bar. In a lesson: below the lesson card               |
| [6l7.215](../OtherTongue-6l7.215/README.md) and [design/keyboard](../keyboard/README.md): keyboard | Keeps the layout. New key colors                                                          | Keeps the layout. New key colors and rounder keys                                                                                            | Keeps the layout. New key colors                                                                                                                 |
| [6l7.264](../OtherTongue-6l7.264/README.md) option B: short review                                 | Keeps all                                                                                 | Keeps the flow and the texts. "Check" is in the bottom bar. A small marigold on the end screen                                               | Keeps the flow and the texts. The entry is step 1 of the plan. The end screen adds the plan, with step 1 done                                    |
| [fx8t.9](../OtherTongue-fx8t.9/README.md) option B: review portal, queue list                      | Keeps all. New look. The entry stays in Settings                                          | Keeps all. New look. The page has no place bar. The entry is in Settings, under "You"                                                        | Keeps all. New look, with the ikat band on the open card. The entry stays in Settings                                                            |
| [kd8s.1](../OtherTongue-kd8s.1/README.md) option B: audio card of the review portal                | Not drawn. It takes the style                                                             | Not drawn. It takes the style                                                                                                                | Not drawn. It takes the style                                                                                                                    |

In each option, the "Report a problem" button stays out of the row of "Back", "Check" and "Continue", and no fixed bar covers it. In B, the action bar and the place bar are not on top of the page: the page scrolls in the space above them. In the mockups, when the viewport is less than 35em high, no bar is pinned in any option, and each bar scrolls with the page. The build rule is written by its effect, not by 35em. See [For the build](#for-the-build).

## Not a copy of another product

The task said: do not copy the trade dress of Duolingo or of another product. Each option has its own identity, from Telugu script and South Indian craft:

- No mascot, no character and no animal. The motifs are a kolam (A), a marigold and word tiles (B), and an ikat band (C).
- No green main color. Green shows only for a right answer, as in the app today.
- No points, hearts, gems, leagues, levels or locked lessons. No sounds. No count of days in a row.
- Option B uses 4 patterns that many learning apps share, and it uses them together. The patterns are a path on the home screen, a place bar at the bottom, a result bar and a ring for a daily goal. The result bar comes up from the bottom edge with "Continue". This combination is the nearest point to Duolingo in this bead. The human must look at it.
- What is different in B: the main color is kumkum pink, not green. Each stop of the path is a word tile: a card with a Telugu word, its helper lines and the lesson title. It is not a round icon button. All tiles are open: nothing is locked, and the app forces no order. There is no mascot and no character. "Back" is in the result bar, left of "Continue". The result has no sound, no points and no hearts. The goal ring is Off by default, and it has no flame and no count of days in a row.
- **How this was checked:** the designer and the reviewers of panel run 1 looked at the mockups by eye. Nobody put the mockups beside pictures of another product, and no record of a comparison exists. A legal check of trade dress was not done. If the human selects B, a person or the `legal-privacy` agent can make that comparison before the build.

## Open questions for the human

1. **Day count (option B).** B shows only "12 days practiced". The number does not go down after missed days. Do you want a count of days in a row in addition? The `accessibility` agent advises against it: the number falls after a missed day, and the learner sees the loss.
2. **Daily goal (option B).** The default is Off: the `accessibility` agent says that it must be. Screens 2, 3, 4b, 8, 13 and 14e draw a learner who chose 20 answers, so that you can judge the goal. Do you want the daily goal in the build at all? The goal is saved on the device only. A goal that syncs needs new work.
3. **Navigation.** Options B and C change the navigation that the human selected in bead uei.43. Is that acceptable?
4. **Latin font.** All options use the fonts of the device, so option B is rounder on Apple devices, and the serif of option C is different on each system. A Latin font that the app hosts would give the same look on each device. ADR-0003 covers only the Telugu font. Do you want that?
5. **Mix.** The colors are tokens, apart from the structure. So "the structure of B with the colors of C" is possible. Tell us if you want a mix.
6. **Local days.** A day count uses the time zone of the device. So "12 days practiced" does not go down after missed days, but it can become 11 or 13 after a change of time zone. The week of C and the Easter egg "Your cloth" can change in the same way. The other choice is to store the local day with each event when it occurs. Then a count never changes, but the event log gets new data. Which do you want?
7. **Plan step 1 (option C).** The check mark of the review step needs a flag on the device, because the event log cannot tell a short review from a lesson. Is a mark that shows on one device only acceptable?

Questions from the motion round:

8. **Reduced motion.** The mockups give a new page, a new step and a sheet a fade of 120 ms when the device asks for reduced motion. Each other change shows at once. The `accessibility` agent accepts the fade. Do you want this short fade, or no motion at all?
9. **The first chip (option B).** A new learner sees no day chip and no goal. After the first lesson, "1 day practiced" comes in with the note "New: days practiced". Is one note at that moment acceptable, or must the chip come in with no note? Screen 2n draws no goal, because the daily goal is Off by default (question 2).
10. **The script step on day 1 (option C).** The plan of a new learner has 2 steps: the first lesson and the first script lesson. Must a new learner see the script lesson on the first day, or only the first lesson?
11. **The first quiz of lesson 1.** In the content, the second step of lesson 1 is a quiz with a romanization prompt, "namaskaaram". So the first question that a new learner answers shows no Telugu script in its prompt. The mockups show the lesson as it is. This is a content decision, not a design decision. Do you want the curriculum agents to look at it?
12. **Easter eggs.** Which ideas do you want in the build? Each option has 5. An idea that shows Telugu text needs the native speaker before it ships. The ideas with no Telugu text do not need her: 3 in A, 2 in B and 3 in C.

Questions from review panel run 1 (the skeptic):

13. **The drawings of B show stage 2.** The recommendation is to build stage 1 of B before the day count and the daily goal. But screens 2, 3, 4b, 8, 13 and 14e of B draw these stage 2 parts. [Option B](#option-b-word-path) lists them under "Which screens show which stage". To judge stage 1, look at screens 2n, 4a, 5, 6, 7 and 17, and think of screen 2 with no chip at the top. Is that sufficient, or do you want a drawing of screen 2 for stage 1?
14. **Any day count?** The home design of bead [6l7.32](../OtherTongue-6l7.32/README.md) showed no streak. "12 days practiced" (B), "This week" (C) and the Easter egg "Your cloth" (C) are not counts of days in a row, but each one shows days. Is a count of this kind inside the earlier decision, or do you want no day count at all? With no day count, stage 2 of B is only the daily goal, and C has no week.
15. **The festival and language work adds to each build size.** The sizes in this file do not hold the work of [SYSTEM.md](SYSTEM.md). That work is the festival feature, stage 0, and a skin with a native speaker check for each new language. The festival feature has a shared part of medium size in each option. The work for the option adds to it: small for A and C, medium for B. Do you want the festival feature in the first build, or later?

Question from review panel run 2 (the skeptic):

16. **The 3 rules for option B.** Do you accept the 3 rules of SYSTEM.md for option B (the palette as a recipe that CI checks, a tile column rule for each language, the token split as stage 0)? [Recommendation](#recommendation) gives the rules. If you do not accept them, the recommendation is option C.

## Accessibility notes

The `accessibility` agent reviewed this bead 3 times: the first version of the 3 option files, the full bead in review panel run 1, and panel fix round 1 in review panel run 2.

### Accessibility notes, panel run 2

The agent checked panel fix round 1 at head f2f2bd6b. The result: 0 blockers and 1 major.

**The 2 majors of run 1 are fixed**

- Text at 150% to 200% has the full frame for the content.
- The words in B are plain text, and "Letter blocks" is a separate button.

**New major, all options.** At 200% text, the pinned Telugu keyboard hid the control that had the focus on the typed answer step (screen 7). This fails WCAG 2.4.11. The cause was panel fix round 1: it pinned the keyboard on top of the page that scrolls.

**Ranking of the agent, no change:** A, then C, then B. B is close to C.

**The findings of run 2, and their state after panel fix round 2 (2026-12-23).** The designer made the fixes. The agent has not checked them.

| Finding of the agent | Where | State |
| --- | --- | --- |
| Major: at 200% text, the pinned keyboard hid the answer field, "Telugu keys", "Check" and "Report a problem". "Back" showed 12 px | All: 7. System files: L1d | Fixed in panel fix round 2. When the keyboard is pinned, the page that scrolls has a `scroll-padding-bottom` as high as the largest keyboard. A Tab walk finds 0 hidden controls at 100%, 130%, 150% and 200% text in the 6 files. The rule and its test are in [For the build](#for-the-build). The numbers are in [Checks](#checks) |
| Minor: the test for pinned bars ran only at 200% text, where nothing is pinned | For the build | Fixed in panel fix round 2. The test runs at 100% text on a viewport 553 px high, at 130% text and at 200% text |
| Minor: the banner and the 3 word previews pushed "Open lesson 1" below the place bar on a phone | C: 2n | Fixed in panel fix round 2. The button is before the 3 words. It ends at 553 px, and the place bar starts at 680 px |
| Minor: at 200% text, the element that had the focus was outside the frame after a change of step | All: 17 | Fixed in panel fix round 2. After each change, the title that has the focus is fully in view. In B, "Next word" scrolls to the new word only if the button stays in view. Still open: at 200% text the new word of B is then above the view |
| Minor: at 200% text, the helper switches and the draft banner fill the first screen of a lesson | All: 4a, 17 | Fixed in part in panel fix round 2. In a narrow frame the banner has less side padding and is shorter: 217 px in A and B (before: 260 px), 260 px in C (before: 346 px). The helper switches did not change: see [Still open](#still-open) |
| Minor: without a pinned place bar, B needs a short way to the 4 places | B: each main page | Fixed in panel fix round 2. The first link of the page is "Skip to places". It shows when it has the focus |

The other minors of run 2 came from the skeptic and the docs-proofreader. Panel fix round 2 made a change for each of them:

- The rule for pinned parts is written by its effect.
- The lesson end has the draft banner.
- "Decide here" has question 16.
- The festival sizes agree in the 2 files.
- Each round has one name.

**Not tested by the agent:** NVDA, TalkBack, VoiceOver, a braille display, a real phone and Safari.

### Accessibility notes, panel run 1

The agent reviewed revision round 1, the motion round and the system round at head 5f386904. The result: 0 blockers and 2 majors. The 2 majors are in option B. The 6 majors of the first review are fixed.

**Ranking of the agent**

1. **A.** It keeps the structure of today, and it has the fewest new controls.
2. **C.** It has one plan and calm motion, and it has room for the content at 200% text.
3. **B.** It has the clearest lesson screen. With the fixes, B is close to C.

**Checked with no finding**

- Reduced motion. The fade of 120 ms is acceptable.
- No animation without end, and no flash.
- Screen 17 by keyboard.
- The lesson end does not block "Continue".
- Each Easter egg is a button with a name.
- The festival decorations are hidden from a screen reader.
- Each script sample has its `lang`.
- The target sizes.

**The findings, and their state after panel fix round 1 (2026-12-23).** The designer made the fixes. The agent checked them in panel run 2: the 2 majors are fixed. The fix for the first major caused the new major of run 2.

| Finding of the agent | Where | State |
| --- | --- | --- |
| Major: at 200% text on a phone, the pinned header and the pinned bottom bar left 28 px (quiz), 0 px (result) and 144 px (Learn) for the content | B: 2, 6, 6b | Fixed in panel fix round 1, in the 3 options. In the mockups, a bar is pinned only when the frame is 35em high or more. The build rule and its test are in [For the build](#for-the-build). The numbers are in [Checks](#checks) |
| Major: the "Letter blocks" egg made the new word a button. A screen reader read the egg instruction for each word, and the focus landed on it | B: 5, 17 | Fixed in panel fix round 1. The word is plain text. The egg is a quiet button after the meaning. In 17, "Next word" keeps the focus, and a polite status line says the new word |
| The daily goal must be Off by default | B | Fixed in panel fix round 1, in the text of Settings (13) and in the build rules. Still open: screens 2, 3, 4b, 8, 13 and 14e draw a learner who chose 20 answers |
| The festival notice pushed the next lesson or the plan below the first screen of a phone | A and C system files: F1a, F1b | Fixed in panel fix round 1. The notice is one compact row. See [SYSTEM.md](SYSTEM.md#rules-for-each-option) |
| "Turn off" opened Settings | System files: F1c | Fixed in panel fix round 1. The link is "Festival settings" |
| The language radios changed the language with no button | System files: L2 | Fixed in panel fix round 1. The button "Switch language" makes the change |
| The language switcher had no name in view | B system file: L1, L2 | Fixed in panel fix round 1. The name of the language is below the app sign |
| The list of the "days" egg was before its button in the page order | C: 2n, 17 | Fixed in panel fix round 1. The list is after the button. The egg is now only on 17, because 2n has no week |
| The kolam corner was behind the large Telugu word at 200% text | A: 6 | Fixed in panel fix round 1. The corner does not show when the frame is narrower than 21em |
| Move the focus to a heading of the result. Do not also say the result in a live region | All: 6b, 6c, 17 | Fixed in panel fix round 1. "Right" and "Not quite" are headings that take the focus. The build note is corrected |
| Furigana was about 12 px, and `ruby` is not tested with a screen reader | System files: L1c | The size is fixed in panel fix round 1: 14 px or more. Still open: the test with a screen reader. See SYSTEM.md |
| The radio group of screen 17 had the name of the group of screen 15, so 15 showed no filled radio | All: 15 | Fixed in panel fix round 1 |
| Some Telugu text was 20 px | B: 5, 10b | Fixed in panel fix round 1: 22 px |

**Not tested by the agent:** NVDA, TalkBack, VoiceOver, a braille display, a real phone, Firefox and Safari.

### First review

The agent reviewed the first version of the 3 files: 0 blockers and 6 majors. Its ranking was the same: A, C, B. Revision round 1 fixed the findings below, and the agent confirmed the 6 majors in panel run 1.

**Fixed after the first review** (revision round 1)

- All: each file has rules for forced colors. The fill of the lesson bar, the unit bars, the review segments, the step dots (C) and the word dots (B) uses `Highlight`. An empty track or dot has an edge. The current place in the bar, the tabs or the rail, the "All lessons / Script" selection (C) and the current keyboard page use `Highlight` with `HighlightText` and an underline. The current dot has an outline. Only the current item has these marks.
- All: a Telugu word stays whole. Each `lang="te"` element has `overflow-wrap: normal`. Latin text in a heading or a table cell can still break inside a long word (`overflow-wrap: anywhere`). Large Telugu text scales to the width of the frame. The table of words on the lesson end becomes a list of blocks in a narrow frame, and keeps its table roles. The unit cards of C use one column in a narrow frame, and the word on a card or a tile scales to its box.
- All: each frame has one `main` region and one `h1`. On a page that has two layouts, the `h1` follows the layout: on a phone the title of the lesson or the headword, on desktop the title of the page.
- A: on desktop, the DOM order of screens 2, 3 and 4b follows the 2 columns: title, list, lesson pane. This is the order of the app today. On a phone the order is title, due box, next lesson, list.
- A: the done lessons of the open unit are closed at first. "Show 7 done lessons" opens them. When the learner looks at a done lesson (4b), they are open.
- B: the chip shows "12 days practiced", with the words in view. "5 days", "in a row" and "Day 5 in a row" are removed from each screen. The goal chip says "14 of 20 answers". In Settings, each of the 2 controls says which 3 places it hides.
- B: "Learn" and "Script" have the switches "Romanization" and "English". The tiles, the next lesson card and the word chips of the lesson start show the romanization and the English.
- B: screen 2 has the `h1` "Learn" (not in view). On a phone, the DOM order is top bar, `main`, place bar. On desktop, the rail is first.
- B: the path of unit 3 shows all 10 lessons, from lesson 1.
- B: screen 5 draws word 2 of 3, with "Back" to the word before.
- B: on a path tile, only the word and the title are bold. The "Next" tag keeps the bold text of each tag.
- C: the 2 segments "All lessons / Script" have no clip, so the focus ring shows.
- C: a unit card is a link to the page of the unit (new screen 2c), with its own `h1` and "Back to Course". The list of lessons below the card grid is removed.
- C: the plan words, the unit cards and "Your words" show the romanization and the English below each word. Screens 2 and 3 have the helper switches.
- C: today in the week view has an underline below its letter, and the sentence "Today is Wednesday."
- C: step 1 of the plan gets a check mark after one short review (drawn on 9b). See [Motivation elements](#motivation-elements) for the data and the limit.
- C: the setting "Show 'This week' on Today" says that it also hides the week at the end of a lesson.
- C: the "Your words" tiles use one color. The play buttons of screen 5 show the word "Play".

### Still open

- Large Telugu text (30 px and more) stops at the width of the frame. So at 200% text size on a phone it grows less than 200%: about 125% to 150%. The smallest Telugu text (22 px) and all Latin text grow to 200%. This keeps a word whole. The app does the same today for its largest word. Panel run 1 has no finding on this point. A check against WCAG 1.4.4 by the `accessibility` agent is still necessary.
- At 320 px with 200% text, some boxes scroll sideways. This size is not a required check. At 360 px with 200% text, and at 320 px with 100% text, no box scrolls sideways. The boxes at 320 px with 200% text are:
  - All options: the key area of the keyboard, as in the keyboard design.
  - All options: screen 16, by 25 px. "romanization" in the chip "Show romanization" is one long word.
  - Option A: screens 1, 2, 2n, 3, 8 and 17, by 30 px or less. "Review 10 items now" is cut. Screens 2n and 17 have the same cause as screens 2 and 3.
  - Option B: screen 1, by 3 px.
- **No pinned bar at large text.** When no bar is pinned, the place bar is at the end of the page, and the learner scrolls to it. The action bar of a lesson step is after the content of the step. This is the price of the room for the content. In B, the link "Skip to places" is then the first link of each main page. The `accessibility` agent saw this behavior in panel run 2 and asked for that link.
- **The mockup shows the rule for pinned parts with a container query of 35em.** That query is not the build rule. A frame less than 560 px high is below 35em at 100% text, so it draws no pinned bar. In the mockups, these are the frames of screens 14a, 14b and 14c in each option, and of 9b in A. A short phone at 100% text, with a visible viewport of about 553 px, is in the same state. In the build, such a phone must keep its place bar. Text scaling on a phone often does not change the `em` of a media query, so the build measures the pinned parts. See [For the build](#for-the-build).
  - The build rule changes 2 states of the result "Not quite" of B. At 130% text in a frame of 738 px, the mockup pins the bars, and the content keeps 47%. On a viewport 553 px high at 100% text, the pinned parts of that result are 277 px high (50.1%). In the 2 states, the build does not pin the bars.
  - The designer calculated the values for 553 px from the frames of 738 px. No mockup shows a viewport of 553 px with pinned bars.
- **The helper switches at large text.** At 200% text on a phone, 3 parts fill most of the first screen of a lesson (4a, 17). The parts are the header, the helper switches and the draft banner. On screen 4a, the title starts at 524 px (A), 504 px (B) and 607 px (C) of 738 px. The build can put the helpers behind one button, "Helpers", at large text. This bead does not redesign the header.
- **"Next word" of B at large text.** At 200% text, the word card and the action bar of B do not fit in one screen. After "Next word", the button that has the focus stays in view, so the new word is above the view. A screen reader says the new word from the status line. A learner who looks at the screen must scroll up to see the word. The build must decide this case. For example, it can move the focus to the new word when no bar is pinned.
- **The Telugu keyboard stays pinned.** It is at the bottom edge with at most 56% of the height. On screen 7 at 200% text, the content keeps 325 px of 738 px (44%). Before panel fix round 1 it kept 131 px (A), 212 px (B) and 253 px (C). After panel fix round 2, a control that gets the focus stops above the keyboard.
- **The draft marks are not on each screen.** Screens 6, 7 and 9 do not draw the draft banner. The next-lesson card of screens 2 and 3 has no banner. The lesson rows and the tiles do not draw the "Draft" tag that the lesson list of the app has today. Reason: the fix rounds changed only what the findings need, and these screens were reviewed as they are. The build follows ADR-0012 on each lesson step.
- **The daily goal in the drawings of B.** Screens 2, 3, 4b, 8, 13 and 14e draw a learner who chose 20 answers. The default is Off. Reason: the human must see the goal to judge it (open questions 2 and 13).
- C: in the light theme, the focus ring and the selected segment have the same color. A gap of 3 px separates them, and 3 sides of the ring are on the page color. The dark theme has a ring of a different color.
- B: the first lesson end after missed days says "Welcome back." It is the one text that depends on missed days. It is not a loss message. The human or the `accessibility` agent can remove it.
- Screen 16a follows the built page: a closed card that has all its answers has the tag "Done". "Sent" shows below an answered question of the open card, and as the tag in "My answers".
- A mockup file holds many frames, so one file has many `main` regions and many `h1` titles. That is a property of the mockup file, not of the design. The app has one of each on a page.
- The mockup of A moves the parts of screens 2, 3 and 4b with a script in the desktop frames. The mockup of B has the place bar 2 times in the markup, and CSS shows one. The build renders each layout with one order.

**Still open from the motion round**

- **One more stop on each word card of B.** The quiet button "Letter blocks" is on each word card. A keyboard user and a screen reader user get one more stop for each word. Its result is text in a polite status line, which speaks only after a press. The `accessibility` agent checked the control in panel run 2: the major of run 1 is fixed.
- **The quiz prompt at 200% text.** On a 360 px window, the romanization prompt "namaskaaram" stops at the width of the frame, so it grows to about 140%, not 200%. This is the same rule as for a large Telugu word. A play button with a long word uses 2 lines.
- **Focus in the demo.** After a change of page or step, the focus is on the title of the new page or step, and the title is fully in view. After "Check", it is on the heading of the result. After "Next word" in B, it stays on the button. After the sheet closes, it is back on "Report a problem". A script checks this with the keyboard only. A person has not checked it with a screen reader.

### For the build

- Put the motion tokens in `apps/web/src/app.css`. Do not write a duration or an easing in a component.
- Animate only `opacity` and `transform`. Add a Playwright test with `reducedMotion: 'reduce'` that walks the first lesson and finds no animation that changes `transform`.
- After a change of page or step, move the focus to the title of the new page or step. The element that has the focus must then be fully in view, also at 200% text. Do not use `preventScroll` for this focus, unless the code then scrolls the title into view.
- An Easter egg is a `button` with a name. Its text result is in a `role="status"` region. It never uses an assertive live region, and it never moves the focus. The button comes after the content that it belongs to, and the result comes after the button in the DOM. An egg never makes lesson content a control.
- **Pinned parts.** Pinned parts (header, place bar, action bar, result) stay pinned only while they take 50% or less of the visible viewport height at the current text size. When they take more, nothing is pinned: these parts scroll with the page, in the order of the DOM. The build measures this, for example with a script that compares the heights, or with container units. An `em` media query is not sufficient, because it does not follow the text size setting of each phone. Reason for the rule: at 200% text, the pinned bars of B left 0 px to 144 px for the content.
- The mockups show this rule with a container query of 35em on the frame. That query also removes the pinned bars of a short phone at 100% text. In the build, a short phone at 100% text keeps its place bar.
- **The Telugu keyboard.** The keyboard is the one exception. It stays at the bottom edge, and its height is 56% of the viewport or less. On a step with the keyboard, the other pinned parts stay pinned only while the content keeps 30% of the viewport height or more.
- **No control under the keyboard.** A pinned keyboard is on top of the page that scrolls. That page then has a `scroll-padding-bottom` of the keyboard height or more. This applies to each step that has a keyboard. The mockups use `calc(56cqh + 8px)`, the largest height of the keyboard. So a control that gets the focus stops above the keyboard (WCAG 2.4.11).
- **The test for pinned parts.** A Playwright test runs 3 times. Run 1 is at 100% text on a viewport of 360 by 553 px. Run 2 is at 130% text on a viewport of 360 by 740 px. Run 3 is at 200% text on the same viewport. Each run opens home, a quiz step, a result and a typed answer. On each page it measures the height that is not below a pinned or sticky part. The test fails if this height is less than half of the viewport height. In run 1, the test also fails if the place bar of home is not pinned.
- For the typed answer the limit is 30%, because the keyboard takes up to 56%. The limit comes from the real keyboard height: in the mockups, the content of the typed answer keeps 37% (A), 40% (B) and 40% (C) at 100% text. At 130% text it keeps 31%, 39% and 38%. At 200% text it keeps 44% in each option.
- **The test for the keyboard.** On the typed answer, in each of the 3 runs, the test moves the focus with Tab through each control. For each control that has the focus, the test fails if a part of the control is under the keyboard. It checks the rectangles, and it does a hit test at the center of the control.
- In B, the daily goal is Off by default.
- The draft banner is on each lesson step (ADR-0012): the lesson start, each step and the lesson end. It is also on the lesson card of home. The mockups draw it on the home card (2n), the lesson start (4a, 14d), the word step (5), the lesson end (8) and each step of the demo (17). Screens 6, 7 and 9 do not draw it.
- With large text, the helper switches can go behind one button, "Helpers". Then the content of a lesson step starts in the first screen. The mockups do not draw this button.
- In B, when the place bar is not pinned, the first link of each main page is "Skip to places". The link shows when it has the focus, and it moves the focus to the first place of the bar.

- Each page has one `main` landmark and one `h1`. Each page has a skip link to `main` and a unique page title.
- When the result shows, the lesson player moves the focus to the heading of the result: "Right" or "Not quite". The heading is an `h2` with `tabindex="-1"`. The result is not in a live region, so a screen reader says it one time. In B, the heading is in the action bar.
- In B, "Next word" and "Back" in a "new words" step keep the focus on the button. A polite status line says the new word, for example "Word 2 of 3: అవును, avunu, yes". The romanization is in the line only when its switch is on, and the same is true for the English. The word on the page is text with `lang="te"`. It is not a button. The page scrolls to the new word only if the button that has the focus stays fully in view.
- In B, the action bar must not cover the control that has the focus (WCAG 2.4.11). The mockup has the bar below the part that scrolls, not on top of it.
- The DOM order follows the layout. A on desktop: title, list, lesson pane. B on a phone: top bar, `main`, place bar. B on desktop: rail, top bar, `main`.
- Add automated checks for forced colors (Playwright with `forcedColors: 'active'`, and Chromium started with `channel: 'chromium'`) and for split Telugu words at 320 px, 360 px and 200% text.
- The stacked table of words keeps `role="table"`, `row` and `cell`.
- The form of "Report a problem" stays a native modal dialog, as in the app. The live regions of the review portal do not change.
- The `accessibility` agent reviews each build PR.

**Not tested:** NVDA, TalkBack, VoiceOver, a braille display, a real phone, Firefox, Safari and the focus order of a real build.

## Checks

Done by the designer, with Playwright and Chromium from this repository, on the 3 files of panel fix round 2 (2026-12-23). Each check ran again after the last change of panel fix round 2:

- **Contrast:** the script that builds each file computes each text pair (minimum 4.5:1) and each border or mark pair (minimum 3:1), in both themes. It stops if a pair is too low. Screen 1 of each file shows each ratio. All pairs pass. The draft banner is one of the pairs: 7.70:1 in the light theme and 9.32:1 in the dark theme, in each option.
- **axe-core** (WCAG 2.0, 2.1 and 2.2, levels A and AA): 0 violations in each file, with the 4 frames of each screen in the page. For screen 17, the check also ran in each of 12 states of the demo, in the light and the dark colors: 0 violations.
- **Touch targets:** each link, button and choice is 44 by 44 CSS px or more. On screen 16, each one is 48 by 48 CSS px or more. Exception: the keys of the Telugu keyboard are 40 px high on a phone, and 39 px wide on a 320 px window. That is the size of the current keyboard design.
- **No sideways scroll** at 320 px and at 360 px window width, in the page and in each phone frame.
- **Text at 200%** on a 360 px window: no box scrolls sideways, and no text is cut at a side. This is also true for each of the 12 states of screen 17. For 320 px at 200%, see [Still open](#still-open).
- **Visible content height.** The measure: for the light phone frame of each screen, the height of the part that scrolls, less each pinned part, against the height of the frame. Most frames are 738 px high. The window is 360 px wide.
  - Before panel fix round 1, at 200% text. A: 282 px on home (38%), 297 px on a lesson step (40%), 131 px with the keyboard. B: 144 px on home, 28 px on the quiz, 0 px on a result, 212 px with the keyboard. C: 264 px on home (36%), 262 px on a lesson step, 253 px with the keyboard. So A and C had the same problem as B, in a smaller size.
  - After panel fix round 1, at 200% text. No bar is pinned, so the full frame scrolls: 738 px (100%) on each screen of A, B and C. With the keyboard (screen 7), the content keeps 325 px (44%) in each option.
  - No bar is pinned above about 132% text in a frame of 738 px. At 130% the bars are still pinned, and the lowest values are: A 444 px (60%, home), B 348 px (47%, the result "Not quite"), C 496 px (67%, a lesson step). With the keyboard at 130%: A 228 px, B 286 px, C 278 px.
  - At 100% text the lowest value of a frame of 738 px is 559 px (A), 461 px (B) and 615 px (C). With the keyboard at 100%: A 273 px (37%), B 295 px (40%), C 297 px (40%). The frames of screens 9b, 11b and 14 are shorter (478 px to 698 px), so their values are lower. The lowest is "Update ready" of A: 292 px of 598 px (49%).
  - At 100% text, a frame less than 560 px high is below 35em, so it has no pinned bar: the frames of 14a, 14b and 14c in each option, and of 9b in A.
  - Panel fix round 2 did not change these values.
- **The keyboard and the focus (screen 7).** A script moves the focus with Tab through each control of the 2 phone frames of screen 7, forward and back. For each control that is not a key, it measures the height that is in the frame and above the pinned keyboard. It also does a hit test at the center and at 4 corners of the control. A frame has 9 such controls in A, and 6 in B and C. Before panel fix round 2, 5 controls of each frame were hidden at 150% text and at 200% text. After panel fix round 2, 0 controls are hidden in each option. The text sizes of the walk were 100%, 130%, 133%, 140%, 150%, 175% and 200%. The same walk ran on the typed answer of the 3 system files (L1d). Before panel fix round 2, 2 or 3 controls of that frame were hidden at 150% text and at 200% text. After panel fix round 2, 0 controls are hidden.
- **The first button of screen 2n** ("Open lesson 1"), at 100% text in the phone frame. The frame is 740 px high with its border. A: the button is at 496 px to 552 px, and the place bar starts at 671 px. B: 498 px to 554 px, and 657 px. C: 505 px to 553 px, and 680 px. Before panel fix round 2, the button of C ended at 702 px, below the top of the place bar. At 130% text the button is below the first screen in each option.
- **"Skip to places" (B).** A script checked screens 2, 2n and 13 at 200% text. The link is the first Tab stop. It is 293 by 96 px when it has the focus. Enter moves the focus to "Learn" in the place bar, and "Learn" is in view. At 100% and 130% text the bars are pinned, and the link is not there.
- **Text spacing** of WCAG 1.4.12 at 320 px: no overflow.
- **Split Telugu words:** a scan of each Telugu word in each frame finds 0 words on 2 lines, at 1300 px, 360 px and 320 px, and at 360 px and 320 px with 200% text. With the old rule, the same scan finds split words, so the scan works.
- **Forced colors:** a render with forced colors, in a dark and a light contrast theme. Each fill has the highlight color, each empty track or dot has an edge, and only the current place has the underline. A script reads the computed colors of each mark in each frame. The designer also looked at pictures of screens 2, 2b, 5, 6 and 9, and of 4 states of screen 17 in each option. In panel fix round 1 the designer looked at the draft banner with forced colors on screens 2n, 5 and 6b of B and on screens 2n and 4a of C: the banner has its dashed edge, its icon and its text. In panel fix round 2 the designer looked at screen 8 of each option with forced colors: the banner is the same. The designer also looked at screen 4a at 200% text in each option, and at screen 7 of A at 200% text with the focus on "Check". Not each screen and frame has a picture.
- **Structure:** each frame has one `main` and one `h1` in view, and no heading level is skipped. In a phone frame, the place bar is after `main` in the DOM. Each signed-in screen has one "Report a problem" button.
- **Markup:** no duplicate id, no broken label reference, no script error and no outside request.
- **Telugu text size:** a script reads the computed size of each Telugu text in each app frame. The smallest is 22 px in each option. No Telugu text has a wrap rule that can split a word.
- **Draft banner:** a script finds the banner in view on screens 2n, 4a, 5, 8, 14d and 17 of each option, and on the style sheet (1). No other screen has it. **Screen 15:** each frame shows one filled radio.
- **The demo by keyboard (screen 17):** a script walks the full path with the keyboard only, in each option: the 2 places, a helper switch, "Report a problem" open and closed with Escape, lesson 1 from the start to the end, and home. It ran in the phone frame and the desktop frame, in the light and the dark colors, with a right answer and with a wrong answer. After each change, the focus is on the title of the new page or step, on the heading of the result, or back on the control that opened the sheet. 0 script errors and 0 problems in each run. In panel fix round 1 the walk also ran at 200% text on a 360 px window, where no bar is pinned. In panel fix round 2, a second script checked the focus after each change of page, step or word: the element that has the focus must be fully in its frame, with a hit test at its center. It ran in the 2 frames, with a right and a wrong answer: 0 of 92 changes fail at each of 100%, 130%, 150% and 200% text, and 0 of 184 with reduced motion at 130% and 200%. On the files before panel fix round 2, the same script finds 22 changes at 200% text where the focus is not fully in view. The script now also checks that the draft banner is on the step and that the result is not in a live region. In B it checks that "Next word" keeps the focus, that the status line says the new word, and that the new word is plain text.
- **Motion properties:** in each run, the script reads each animation that runs. Only `opacity` and `transform` change. The longest motion is the lesson end: 2.1 s (A), 1.6 s (B) and 1.8 s (C). No animation and no transition in the 3 files has a duration or an easing that is not a token.
- **Reduced motion:** the same walk with "Reduce motion" on, and with `prefers-reduced-motion: reduce` from the browser. No animation changes `transform`. The longest animation is the fade of 120 ms.
- **Pictures of the motion:** the designer looked at frame sequences of the step change, the result, the lesson end, the Easter eggs and the return to home, in the phone frame of each option.
- **File size:** A 347 KB, B 384 KB, C 353 KB. The limit is 500 KB.

Not tested:

- A screen reader, a real phone, Safari and Firefox.
- The device fonts of iOS, macOS and Android. The checks ran on Windows.
- Keyboard focus order by hand. The source order is the visual order. For screen 17, a script checked the focus, not a person.
- The motion on a slow phone. The frame rate was not measured.
- The Easter eggs with a screen reader.
- The rule for pinned parts on a real phone, with the text size setting of the system.

## Font and license

Each file takes the Telugu font of the app from [telugu-font.css](../shared/telugu-font.css): Noto Sans Telugu, the subset `apps/web/public/fonts/noto-sans-telugu/NotoSansTelugu-wght-subset.2a725e16.woff2`, SIL Open Font License 1.1 (ADR-0003). The drawings and icons are new inline SVG, made for this bead. No file loads an asset from the network.

## Recommendation

**Option B, built in stages 0 to 2, if the human accepts the 3 rules of SYSTEM.md for B. If the human does not accept them, option C.**

**This bead has 2 recommendations. They answer different questions.**

- This file asks: which design is the nearest to the request of the native speaker? The answer is B.
- [SYSTEM.md](SYSTEM.md#recommendation-for-this-part) asks: which design is the best base for a design standard and for more languages? Its rank is C, then B, then A.
- SYSTEM.md supports B only with 3 rules. Rule 1: the palette of each language is a recipe in code, and CI checks each color pair. Rule 2: each language gives the count of tile columns, so the winding path is not a promise for each script. Rule 3: the tokens are split into core, language skin and festival skin before the redesign is built.
- Rule 3 is "stage 0". It comes before stage 1. So the build of B has 3 stages: stage 0 (the token split and the script type tokens), stage 1 (the look, the navigation, the path and the lesson layout) and stage 2 (the days practiced and the daily goal).
- The total build size of an option is the size in this file plus the festival and language work of SYSTEM.md. This file gives small to medium for A, large for B, and medium to large for C. SYSTEM.md adds the festival feature and a skin for each new language. The festival feature has a shared part of medium size in each option. The work for the option adds to it: small for A and C, medium for B.

**Why B is the nearest to the request**

- The complaint is about the feel of the full app, not about its colors. Option A changes the colors and keeps the lists and panes that feel like a tool. Option B changes the parts that the learner touches most: the home screen and the lesson.
- B stays inside the goals of the project. Each lesson is open, the app is for adults, the helpers can be hidden, and nothing blames the learner. B has no count of days in a row, and its day number does not go down after missed days.
- The risk of B is its size and its daily goal. The stages limit both. Stage 1 gives the new look, the path and the new lesson layout, with no new data. The human can then decide on stage 2, the days practiced and the daily goal, with the real app in hand. If stage 2 is built, the daily goal is Off by default, as the `accessibility` agent requires.
- The `accessibility` agent ranks A first and B third, in each of its 3 reviews. Its ranking is about risk: A changes least. In panel run 1, the agent put B close to C. Its ranking did not change in panel run 2. The ranking does not change the recommendation, because the request is for a different feel, and only B and C give it.
- The native speaker is the person who uses the review portal (screen 16). In B, the portal gets the round, warm style of the option. Its structure, its texts and its rules do not change, so she finds each control where it is today.

**The motion round does not change the recommendation. It makes the reason more exact.** The native speaker saw 2 parts: the home screen of a new learner and the first lesson. Screens 2n and 17 show how each option answers that.

- **A** gives that home a welcome line, one card "Start here" and real words. It is better than the home of today. But the list of units and the two panes of the lesson are still there, so the first impression is still that of a tool with a better look. Its motion is quiet, and it does not change that impression.
- **B** changes these 2 parts the most. The home of a new learner is one large Telugu word, one button and a short path. It has no count, no chip and no empty box. The first lesson shows one word on each screen, and the result comes up in the bar near the thumb. The motion gives the lesson a direction, and the lesson end is a small celebration. This is the nearest answer to "more like duolingo" that stays inside the rules of the project.
- **C** answers the home well: "Your first day" has 2 clear steps, and the words to come are in view. Its first lesson is a calm card. A learner who wants energy gets less of it than in B.
- Stage 1 of B is the 2 parts of the feedback: the home and the lesson, with their motion. Stage 0 comes before it and changes nothing that the learner sees. A new learner in stage 1 sees the same home as on screen 2n, because the day chip and the goal do not show at zero. The demo of screen 17 draws stage 2 at its end: the chip "1 day practiced" comes in after lesson 1. In stage 1, that chip is not there, and the rest is the same.
- The motion of B is the largest motion build of the 3, but it needs no motion library. The Easter eggs are optional in each option, and they do not change the choice.

Choose **C** if a calm app, or a stable base for more languages and more designers, matters more than the request for "more like duolingo". Choose **A** if the team must show a better look with a small build, and can do the structure later.
