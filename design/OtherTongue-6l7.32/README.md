# Home, progress and redo screens: 3 options

- **Bead:** OtherTongue-6l7.32. The human selects in bead OtherTongue-6l7.33.
- **Status:** Option B selected by the human, 2026-12-07. The `accessibility` agent re-checked commit 8a2aeb6: no blockers or majors remain. It did not check later changes. See [Accessibility notes](#accessibility-notes).
- **Fits with:** the chosen lesson player, [option C of bead 6l7.30](../OtherTongue-6l7.30/README.md). Same colors, banner, helper switches, two-pane desktop layout and button order.

## Selected: option B

The human chose option B on 2026-12-07. The orchestrator sent these exact words to the designer:

> "I choose option B.  I accept the recommended next behavior. Accept other defaults"

[option-b.html](option-b.html) holds the selected design. [option-a.html](option-a.html) and [option-c.html](option-c.html) stay as a record.

## Short comparison

The designer wrote this comparison before the choice.

| | [A: Next lesson first](option-a.html) | [B: Course desk](option-b.html) | [C: One page](option-c.html) |
|---|---|---|---|
| In one line | Home shows one thing to do | Lesson list and lesson side by side | Everything on one page |
| Getting around | Home, then 3 pages | 3 tabs: Lessons, Script, Progress | One page with a filter |
| Redo | Open a row in the list | Buttons beside the chosen lesson | "Redo" button opens a dialog |
| Good at | Calm start. Least to learn | Finding any lesson. Redo is easy to find | Fewest page changes. Speech and script side by side |
| Bad at | Course and progress are one step away | On a phone, the home page is long | Crowded, most of all on a phone and with large text |
| On a phone | Short home page | Long home page | Crowded |
| Access ranking | Best | Close second, acceptable with the fixes | Worst |
| Build size | Smallest | Medium | Largest |

## Recommendation before the choice

This was the designer's advice. The human chose option B.

**Option A.** The designer changed the advice from B to A after the review.

- A is better on a phone, for access and for build size. The first testers use phones.
- B is better only on desktop, and because redo is easier to find.

The main weak point of A was that redo is inside a list row.

## Decisions

All 9 questions are closed on 2026-12-07 by the words in "Selected: option B".

| # | Question | Decision |
|---|---|---|
| 1 | Which option? | B |
| 2 | Which lesson is "Next"? | [The "Next" rule](#the-next-rule) |
| 3 | Are all lessons open? | Yes, with no locks and no "unlocked" notices. |
| 4 | What is the name of the reset action? | "Start again from scratch". The text under the button and the dialog say what stays. The other name, "Mark as not done", is not used. |
| 5 | How much can a learner redo at once? | One lesson only. |
| 6 | Are there new records for speaking and tracing? | No. The progress view says that they are practice and are not counted. The pm changes bead 6l7.69, also for the "Typed recall" row. |
| 7 | How do lists mark draft lessons? | The full banner on the next lesson. A short "Draft" tag on each draft lesson, with one line that explains the tag. |
| 8 | Do home and the lesson player share the helper switches? | Yes. One saved "Romanization" switch and one saved "English" switch. |
| 9 | Does the player start screen keep "about 10 minutes"? | No. Bead 6l7.55 leaves it out. The 6l7.30 files do not change. |

## Follow-ups for the build of option B

1. **Two layouts.** The phone and desktop layouts differ. Build and test both. On a phone, the list and the lesson are two pages. On desktop, they are two panes. Tabs, focus moves, headings and the skip link differ too.
2. **How redo is found.** The learner presses a done lesson in the list. The lesson page or pane then shows "Practice again" and "Start again from scratch". Home and the list rows do not say that redo exists. The builder must keep every done row able to open. Check with alpha users that they find redo. Option A had the text "Redo options" on done rows. Add it to B only with a new decision.
3. **No "Next" state.** Screen 11 of option B now draws it, on a phone and on desktop, in light and dark. The `accessibility` agent has not checked this drawing.
4. **Progress data.** Bead 6l7.26 must add "ever completed" to `rebuildProgress` (see the "Next" rule), and decide "Reading script" (see "Where each number comes from").
5. **Accessibility.** Meet [Build requirements for option B](#build-requirements-for-option-b).

## The "Next" rule

The human accepted this rule on 2026-12-07. The two strands are speech and script. "Furthest" means furthest in course order.

1. **A strand with a completed lesson** offers its first lesson that is not done after its own furthest completed lesson.
2. **A strand with no completed lesson** offers its first lesson after the furthest completed lesson of any strand.
3. **"Next"** is the earliest in course order of the lessons that the two strands offer.
4. **First run.** Nothing is completed. "Next" is the first lesson of the course.
5. **Script path.** "Next" on the script path is the lesson that the script strand offers. With nothing completed at all, it is the first script lesson.
6. **Reset.** A reset lesson still counts as completed in steps 1 and 2. So a reset never moves "Next". The reset of an early lesson shows that lesson as "Not started" (screen 8). ADR-0011 section 5, step 4 reads reset lessons in a similar way. `rebuildProgress` does not give this value yet, so bead 6l7.26 must add it.
7. **Pack changes.** "Furthest" uses all lessons ever completed, at their current place in the installed pack. A removed lesson does not count, and a removed or reordered lesson can make "Next" jump forward or backward, which we accept.
8. **No "Next".** No strand offers a lesson, but some lessons are not done. Then show no "Next". Say how many lessons are not done, and point to the list (screen 11 of options A and B).

### What the rule costs

- **A speech-only learner sometimes sees a script lesson just ahead** as "Next". In unit 3, where the strands alternate, this happens often. The learner opens the speech lesson from the list.
- A script-only learner sometimes sees a speech lesson just ahead on the main path, in the same way. The script path offers script lessons only.
- **A strand that the learner starts late passes over its earlier lessons.** For example, a learner completes script lessons up to unit 9 and no speech lesson. Then "Next" does not offer the speech lessons of units 1 to 9. It works the other way for the script strand too, on both paths. The passed lessons stay "Not started" in the list. No message says that they were passed over.

### Examples

In unit 3, lessons 1, 3 and 5 are speech. Lessons 2, 4 and 6 are script. Units 1 and 2 have speech lessons only.

| Completed | Speech offers | Script offers | "Next" |
|---|---|---|---|
| Nothing | Lesson 1 of unit 1 | The first script lesson | Lesson 1 of unit 1 |
| Units 1 and 2 | Unit 3, lesson 1 | Unit 3, lesson 2 | Unit 3, lesson 1 |
| Units 1 and 2, unit 3 lessons 1 and 2 (screens 2 to 7) | Lesson 3 | Lesson 4 | Lesson 3. Script path: lesson 4. |
| The same, then a reset of lesson 1 (screen 8) | Lesson 3 | Lesson 4 | Lesson 3 |
| Speech only: units 1 and 2, unit 3 lessons 1 and 3 | Lesson 5 | Lesson 4 | Lesson 4, a script lesson just ahead |
| Script only: unit 3 lesson 2 | Lesson 3 | Lesson 4 | Lesson 3, a speech lesson just ahead. The earlier speech lessons are passed over. |
| Everything but 4 earlier lessons (screen 11) | Nothing | Nothing | None |

## How to open

Open a file in a browser. Each file is static and self-contained. Each screen shows 4 frames: phone light, phone dark, desktop light and desktop dark. Use the links at the top to go to a screen. Screens 1 to 10 have the same numbers in all 3 files, so you can compare them. Options A and B also have screen 11. Nothing works when you press it.

| # | Screen |
|---|---|
| 1 | First run, nothing done |
| 2 | Home: next lesson and due reviews |
| 3 | Main path |
| 4 | Script path |
| 5 | Progress |
| 6 | A done lesson: "Practice again" and "Start again from scratch" |
| 7 | Start again from scratch: confirm |
| 8 | After the reset |
| 9 | All lessons done, reviews still due |
| 10 | Loading and content error |
| 11 | Options A and B only: no "Next", but lessons are not done |

The folder has no image files, as in bead 6l7.30.

## What the 3 options share

- **Next lesson** follows the ["Next" rule](#the-next-rule). It shows its title, its strand and its new words in script, casual romanization and English.
- **Due reviews** are a count only. There is no review session and no review button (ADR-0011 section 5). A lesson starts with up to 10 due items. The screens do not list the due words, because the list would give away answers.
- **Two paths.** The main path has all lessons. The script path has the script lessons only. A done script lesson is done in both. Neither path blocks the other (curriculum A10).
- **Lesson states** use an icon and words: "Done", "Next", "Not started" and "Started, not finished". A started lesson begins again at step 1 (ADR-0010 section 10, rule 4).
- **Draft lessons.** The exact banner of ADR-0012 shows with the next lesson, after its title. Lists use a "Draft" tag, and one line explains the tag. A lesson with no draft flag shows neither. Home has no play button, so it has no "Draft audio" label.
- **Progress** shows counts only. No score, duration, level, streak or percentage.
- **First run** has one short tip with "Got it", then help on demand.
- **Offline.** The course and progress are on the device, so there is no offline screen.
- **Letters** read in this order: letter, name ("short e", "long e"), romanization, state.
- **Landmarks.** Each page has one `main`. Links between pages are in a `nav`.
- **Settings** is drawn as a link only. Its screen is not part of this bead.

### What each redo action keeps

| | Practice again | Start again from scratch |
|---|---|---|
| What happens | The lesson runs again, from the start screen of the player | The lesson shows as not done. It does not start. |
| Done mark | Stays | Cleared |
| Count of times done | Goes up when you finish | Goes back to 0 |
| Answer history | Stays | Stays. No event is deleted. |
| Review schedule | Stays. New answers count: a wrong answer or a hint brings an item back sooner. An early right answer changes nothing. | Stays |
| Text under the button | "Runs it again. Keeps your done mark, answers and review schedule." | "Marks it not done. Keeps your answers and review schedule." |
| Skill counts | Go up | Stay |
| Other lessons | No change | No change |
| Asks to confirm | No | Yes. Focus starts on "Cancel". |

### Where each number comes from

| On screen | Source |
|---|---|
| Unit and lesson titles, strand, new words, draft flag, lesson totals | Content pack (ADR-0010 sections 2 and 3, ADR-0012 section 3). Totals count the lessons that are in the installed pack. |
| Done counts | Only lesson IDs in the installed pack. An event for another ID does not count (ADR-0010 section 2, rule 4). |
| "Next" | The ["Next" rule](#the-next-rule) |
| Done, started, times done, last activity | `lesson.started`, `lesson.completed` and `lesson.reset` events (`rebuildProgress`) |
| Items due now | ADR-0011 section 5, rule 7 |
| Items in review, "In review" on a letter | Items that have a review card (ADR-0011 section 1). An item can be a word, a form, a sentence or a letter. |
| Listening | Review events with an `audio` facet |
| Reading script | Review events with a `script` facet, except `recall`, for answers given with no romanization on screen |
| Typed recall | Review events with quiz type `recall` |

The last three rows are a **proposal for bead 6l7.26**, which writes the progress spec. It has not decided them. The event types and their payloads can change there.

**Open for bead 6l7.26.** An answer with romanization on screen does not show that the learner can read the script. The `srs.reviewed` v1 payload does not record what was on screen (ADR-0011 section 4). So bead 6l7.26 must choose: hide romanization on those quiz steps, or record it in a new payload version. Until then, the app cannot count "Reading script" as this table says.

**Bead 6l7.69** lists listening, reading, speaking and writing. "Typed recall" is not writing in Telugu script, because English letters count. The bead needs a change for this third row.

**New pack.** When a pack adds lessons, the totals grow, and the new lessons show as "Not started". The "All lessons done" state then ends. A new lesson becomes "Next" only if the "Next" rule offers it.

**Mock data:** lesson titles, counts, dates and the order of lessons in unit 3 are invented. Unit titles and lesson totals come from the curriculum. Some unit titles are shortened. Words come from `content/te/lexemes` and the curriculum. They are drafts, and no native speaker checked them. The letter records (`akshara`) do not exist yet, so their romanization is sample text.

## Option A: Next lesson first

**Idea:** home shows the next lesson and one button. The course, the script path and progress are one step away.

**Navigation:** hub and spoke. Each page has "Settings" in the same place. Each page except home has "Home". A done row says "Redo options" and opens in place. A row that is not done opens in place with "Open lesson".

**Strengths**

1. A new learner has one clear action.
2. It has the least text on home, so the Telugu words stand out.
3. It is the smallest build.

**Weaknesses**

1. The learner cannot see their place in the course on home.
2. Going between the script path and progress always passes through home.
3. Redo is hidden: the learner must open "All lessons", then the unit, then the lesson.

**Who it suits:** a beginner on a phone who does the next lesson each day.

## Option B: Course desk

**Idea:** a list of lessons on one side, the chosen lesson on the other.

**Navigation:** 3 tabs. On a phone, the tabs are at the end of the page, and a lesson opens as its own page with "Back to list" and the helper switches. On desktop, the tabs are at the top, and "Skip to lesson" goes past the list. It shows on focus (drawn on screen 2). The selected row has a left bar, a fill and the word "Showing".

**Strengths**

1. The place in the course and the next lesson show together.
2. The script path and progress are one press away from anywhere.
3. Every lesson, done or not, opens the same way.

**Weaknesses**

1. The phone and desktop layouts differ, so the build and the tests have two paths.
2. The phone home page is long. The tab bar is in the page flow, so the learner scrolls to reach it. A fixed bar can cover focused controls.
3. Desktop has empty space in the right pane.

**Who it suits:** a learner who moves around the course and redoes lessons.

## Option C: One page

**Idea:** next lesson first, then counts and all units, on one page. Speech and script lessons are in two columns on desktop.

**Navigation:** no tabs. Radio buttons "All lessons" and "Script only" filter the page and the next lesson. "Answers by skill" opens in place, directly after its button. "Redo" opens one dialog. The confirm step shows in the same dialog.

**Strengths**

1. Counts are on the same page as the lessons. Details need one press.
2. The two strands show side by side, so the script path is easy to understand.
3. It is the densest view, and fast with a mouse.

**Weaknesses**

1. The phone screen is still crowded. At 320 px with 200% text, home is very long.
2. The two columns suggest that speech and script run in pairs. The course order goes across the columns.
3. It has many small controls, so a keyboard user presses Tab many times.

**Who it suits:** a frequent learner on a computer who wants an overview.

## Page titles (for builders)

Each page sets a unique `title` (WCAG 2.4.2).

| Page | Title |
|---|---|
| First run | Welcome - Other Tongue |
| A: home | Home - Other Tongue |
| A: lesson list, script path | All lessons - Other Tongue, Script lessons - Other Tongue |
| B: lesson list, script path | Lessons - Other Tongue, Script - Other Tongue |
| B on a phone: one lesson | Family: first words - Other Tongue |
| A and B: progress | Progress - Other Tongue |
| C | Your course - Other Tongue, or Script lessons - Other Tongue with the filter |
| Load error | Lessons could not load - Other Tongue |

## Focus order (for builders)

Build the "All options" and "B" rules. The "A" and "C" rules stay as a record.

### All options

1. On a new page, move focus to the page heading (`h1`, `tabindex="-1"`). Do not move focus on the first load of the app.
2. Order: header links, helper switches, next lesson with its button, due count, then the lists. In the two-pane layout, the left pane comes first.
3. The lesson title comes before the draft banner, in the DOM and on screen.
4. Unit rows and lesson rows are buttons with `aria-expanded`. Focus stays on the button.
5. A filter or switch keeps focus. A switch uses `aria-pressed` with a fixed name.
6. The redo and confirm dialogs use native `<dialog>` with `showModal()`. They trap focus.
7. After a reset, close the dialog, move focus as the option says below, and put the result text in a status region that is already in the page.
8. Loading: the status region is in the page first, then gets "Loading your lessons". The skeleton boxes are hidden from assistive technology.
9. Load error: the alert region is in the page first, then gets the heading and message. Move focus to the error heading. "Try again" is the next stop.

### A

1. Confirm dialog: focus starts on "Cancel". "Cancel" and Escape return focus to "Start again from scratch".
2. After a reset, focus goes to the lesson row.

### B

1. On desktop, the tab bar is first. On a phone it is last, in the DOM and on screen.
2. "Skip to lesson" comes before the lesson list. It moves focus to the heading of the lesson pane.
3. On desktop, a press on a lesson row moves focus to the heading of the lesson pane. The `h1` stays "Lessons", and the lesson title is an `h2`.
4. On a phone, the lesson title is the `h1`. "Back to list" returns focus to the lesson row.
5. Confirm dialog: as in A. After a reset, focus goes to the lesson title.

### C

The redo dialog is one `<dialog>`. Its content changes for the confirm step. Do not open a second dialog.

| Step | Focus goes to |
|---|---|
| "Redo" on a row opens the dialog | "Close" at the top |
| "Start again from scratch" changes the content | "Cancel" |
| "Cancel" or Escape in the confirm step | The content changes back. Focus on "Start again from scratch". |
| "Close" or Escape in the first step | The dialog closes. Focus on the "Redo" button of the row. |
| Confirm the reset | The dialog closes. Focus on the "Open" button of the same row, which replaces "Redo". |

When the dialog content changes, its accessible name follows the new heading.

The filter changes the next lesson card, which is above the filter. Focus stays on the radio button. A status region says which list shows and the title of the next lesson.

## Checks by the designer

These are automated checks of the static files. They are not an accessibility review.

- axe-core, WCAG 2.0 to 2.2 A and AA rules (this includes text contrast) and the heading order rule: no violations in the 3 files. The landmark rule reports only the gallery text outside the frames.
- Every button, link and filter in the frames is 44 by 44 CSS px or more. The skip link counts when it shows.
- Phone frames at 360 px, and at 320 px with 200% text: no content goes past the frame edge. This test changes the root font size in Chromium. It is not browser zoom on a real phone.
- States use words and icons or border styles, not only color.
- Telugu text has `lang="te"`, a larger size and more line height.

**Not tested:** real phones, screen readers, keyboard use, `forced-colors`, text spacing and landscape. A static file cannot show the focus rules above.

## Accessibility notes

The `accessibility` agent reviewed commit f9b9b47 (2026-12-07). The designer wrote this section from the summary that the orchestrator sent. It is not the full text of the review.

### Plain comparison

| Rank | Option | In short |
|---|---|---|
| 1 | A | Best. One task on each page, and the least to learn. |
| 2 | B | Close second. Acceptable with the fixes. |
| 3 | C | Worst. Crowded, with the most controls on one page. |

### Fixed after the review (re-checked from source)

| Option | Severity | Change |
|---|---|---|
| All | Major | Letter tiles say "short e", "long e", "short o", "long o" and the other vowel names. The order is letter, name, romanization, state. |
| B | Major | The selected row and the current tab use a bar and a fill. Only focus has a full outline. |
| C | Major | The redo dialog starts on "Close" at the top. One dialog serves both steps, with a written focus return chain. |
| C | Major | The next lesson is at the top of the page. |
| All | Minor | The draft legend is not hidden, and rows say only "Draft". The title comes before the banner. `main` and `nav` landmarks. Page titles and focus rules written. Redo texts are short. Loading and error live regions. |
| B | Minor | Skip link drawn. Heading levels fixed. "Back to list" on the phone. Helper switches on the phone lesson page. "All lessons done" comes after the `h1`. |
| A | Minor | "Redo options" on done rows. An open row that is not done, with "Open lesson". "Settings" in the same place. |
| C | Minor | Skill panel directly after its button. Row buttons have `aria-describedby`. Radio buttons for the filter. The next card does not look like focus. No zero counts at first run. |

### Still open

These are the known limits after the fixes and the re-check, as recorded before the choice. Decisions 4 and 9 close the name and the duration items.

| Option | Open |
|---|---|
| All | The name "Start again from scratch" (decision 4). The "about 10 minutes" line in the player (decision 9). Almost every row has a "Draft" tag, which is repeated reading. No screen or rule says what the "Romanization" and "English" switches hide. When "English" is off, a screen reader must still get the letter name in word lists. Focus is not defined when "Got it" removes the tip. A screen reader can read a load error twice, from the alert and from the focus move. The reset has no undo, and the focus move can cut off the status message. The light accent color passes AA but not AAA. |
| A | The course, script path and progress are one step from home. Redo is inside a list row. |
| B | The phone home page is long, and the tabs are at its end. The phone and desktop layouts differ, so both need tests. On desktop, no control returns focus from the lesson pane to the chosen row. |
| C | Still crowded, most of all with large text. Many Tab stops. The two columns do not show the course order. The filter changes content above itself. |

### Build requirements for option B

These come from the open items that apply to B. The builders must meet each one, or record why not.

1. Define what the "Romanization" and "English" switches hide on each page.
2. When "English" is off, a screen reader must still get the letter name in word lists.
3. Define where focus goes when "Got it" removes the tip.
4. A screen reader must not read a load error twice, from the alert and from the focus move.
5. The focus move after a reset must not cut off the status message. The reset has no undo, so the confirm step must stay.
6. On desktop, give a way to move focus from the lesson pane back to the chosen row.
7. On a phone, the home page is long and the tabs are at its end. Test that a keyboard, switch and screen reader user can reach the tabs. A tab bar that is fixed must not cover a focused control.
8. Test the phone layout and the desktop layout.
9. In the no "Next" state, the learner must be able to find the lessons that are not done. Each unit row says how many are done.

Known, with no build action: almost every row has a "Draft" tag, which is repeated reading (decision 7). The light accent color passes AA but not AAA, and the target is AA.

### Not tested

Screen readers, real phones and braille were not tested. Keyboard use, `forced-colors`, text spacing and landscape were not tested either. The files are static.
