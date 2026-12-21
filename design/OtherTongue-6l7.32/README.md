# Home, progress and redo screens: 3 options

- **Bead:** OtherTongue-6l7.32. The human selects in bead OtherTongue-6l7.33.
- **Status:** Option B selected by the human, 2026-12-07. The `accessibility` agent checked commit 42a5304: no blockers or majors. It has not checked later changes. See [Accessibility notes](#accessibility-notes).
- **Fits with:** the chosen lesson player, [option C of bead 6l7.30](../OtherTongue-6l7.30/README.md). Same colors, banner, helper switches, two-pane desktop layout and button order.

## Selected: option B

The human chose option B on 2026-12-07. The orchestrator sent these exact words to the designer:

> "I choose option B.  I accept the recommended next behavior. Accept other defaults"

"The recommended next behavior" means the ["Next" rule](#the-next-rule) as it was then. After these words, the review found that the rule could pass over lessons, and this cost was written down. On the same day, the human granted one more round with these words, as the orchestrator sent them:

> "I agree with all 3."

The orchestrator gave the 3 points as follows:

1. Change the "Next" rule: a speech strand with no completed lesson offers the first speech lesson. The script path with no completed script lesson offers the first script lesson.
2. Keep option B, and add "Redo options" to finished lesson rows.
3. Fix the minor findings of review panel run 4.

The next review found that a learner could still lose the early letters from the Script tab. The orchestrator recommended this change:

> "Script tab: 'Next' is the first script lesson that the learner never completed."

The human answered on the same day, as the orchestrator sent it:

> "1. I agree with the recommendation."

This changes step 5 of the "Next" rule. A reset lesson counts as completed. The rule for the main "Next" does not change.

[option-b.html](option-b.html) holds the selected design. [option-a.html](option-a.html) and [option-c.html](option-c.html) stay as a record.

## Short comparison

The designer wrote this comparison before the choice.

| | [A: Next lesson first](option-a.html) | [B: Course desk](option-b.html) | [C: One page](option-c.html) |
|---|---|---|---|
| In one line | Home shows one thing to do | Lesson list and lesson side by side | Everything on one page |
| Getting around | Home, then 3 pages | 3 tabs: Lessons, Script, Progress | One page with a filter |
| Redo | Done rows say "Redo options". A row opens in place. | Done rows say "Redo options". The buttons are on the lesson page, one tap from the list. | "Redo" button opens a dialog |
| Good at | Calm start. Least to learn | Finding any lesson | Fewest page changes. Speech and script side by side |
| Bad at | Course and progress are one step away | On a phone, the home page is long | Crowded, most of all on a phone and with large text |
| On a phone | Short home page | Long home page | Crowded |
| Access ranking | Best | Close second, acceptable with the fixes | Worst |
| Build size | Smallest | Medium | Largest |

## Recommendation before the choice

This was the designer's advice. The human chose option B.

**Option A.** The designer changed the advice from B to A after the first review.

- A is better on a phone, for access and for build size.
- B is better on desktop.

When the designer gave this advice, the lesson list of B did not say "Redo options". Only the lesson page of B showed the redo buttons. Now the done rows of A and B both say "Redo options".

## Decisions

All 9 questions are closed on 2026-12-07 by the words in "Selected: option B".

| # | Question | Decision |
|---|---|---|
| 1 | Which option? | B |
| 2 | Which lesson is "Next"? | [The "Next" rule](#the-next-rule) |
| 3 | Are all lessons open? | Yes, with no locks and no "unlocked" notices. |
| 4 | What is the name of the reset action? | "Start again from scratch". The text under the button and the dialog say what stays. The other name, "Mark as not done", is not used. |
| 5 | How much can a learner redo at once? | One lesson only. |
| 6 | Are there new records for speaking and tracing? | No. The progress view says that they are practice and are not counted, and it has a "Typed recall" row. Bead 6l7.69 built this. |
| 7 | How do lists mark draft lessons? | The full banner on the next lesson. A short "Draft" tag on each draft lesson, with one line that explains the tag. |
| 8 | Do home and the lesson player share the helper switches? | Yes. One saved "Romanization" switch and one saved "English" switch. |
| 9 | Does the player start screen keep "about 10 minutes"? | No. Bead 6l7.55 leaves it out. The 6l7.30 files do not change. |

## Follow-ups for the build of option B

1. **Two layouts.** The phone and desktop layouts differ. Build and test both. On a phone, the list and the lesson are two pages. On desktop, they are two panes. Tabs, focus moves, headings and the skip link differ too.
2. **How redo is found.** Each done row says "Redo options". The words are part of the row link, not a separate target. One tap opens the lesson page or pane with "Practice again" and "Start again from scratch". A closed unit does not show its rows, and the next lesson card does not mention redo. Check with alpha users that they find redo.
3. **No "Next" state.** Screen 11 of option B now draws it, on a phone and on desktop, in light and dark. The `accessibility` agent checked commit 42a5304 and found no blockers or majors.
4. **Progress data.** Bead 6l7.26 must add "ever completed" to `rebuildProgress` (see the "Next" rule), and decide "Reading script" (see "Where each number comes from").
5. **Accessibility.** Meet [Build requirements for option B](#build-requirements-for-option-b).
6. **Check "Next" with alpha users.** A speech-only learner may often be offered a script lesson. A learner who starts the script late sees the main "Next" move back (see [What the rule costs](#what-the-rule-costs)).

## The "Next" rule

The human accepted the first form of this rule, then agreed to change steps 2 and 5, and then step 5 again (all on 2026-12-07). The two strands are speech and script. "Furthest" means furthest in course order.

1. **A strand with a completed lesson** offers its first lesson that is not done after its own furthest completed lesson.
2. **What a strand with no completed lesson offers to the main "Next":**
   - The speech strand offers the first speech lesson.
   - The script strand offers its first script lesson after the furthest completed lesson of any strand. This is not the Script tab (step 5).
3. **The main "Next"** is the earliest, in course order, of the lessons that the two strands offer in steps 1 and 2.
4. **First run.** Nothing is completed. The main "Next" is the first lesson of the course.
5. **The Script tab.** Its "Next" is the first script lesson, in course order, that the learner never completed. Steps 1 and 2 do not apply to it. So the Script tab and the main "Next" can show different script lessons.
6. **Reset.** A reset lesson still counts as completed in steps 1, 2 and 5. So a reset never moves the main "Next" or the Script tab "Next". The reset of an early lesson shows that lesson as "Not started" (screen 8). ADR-0011 section 5, step 4 reads reset lessons in a similar way. `rebuildProgress` does not give this value yet, so bead 6l7.26 must add it.
7. **Pack changes.** "Furthest" uses all lessons ever completed, at their current place in the installed pack. A removed lesson does not count. After a pack removes or moves lessons, the main "Next" can jump forward or back. We accept this. A new script lesson at an early place becomes the Script tab "Next".
8. **No "Next".** The main path has no "Next" when no strand offers a lesson. The Script tab has none when every script lesson was completed at least once. The two are separate. If lessons are not done and there is no "Next", say how many, and mark the units that hold them. Screen 11 of option B draws this for the main path. The Script tab uses the same pattern, which is not drawn. [The Script tab with no "Next"](#the-script-tab-with-no-next) defines it.

### The Script tab with no "Next"

Bead OtherTongue-6l7.68 defines this state. It is not drawn. The layout is the one of screen 11. The heading and the text take the place of the next script lesson card. The Script tab shows no due reviews, as on screen 4. The letter grid stays.

| Case | Heading | Text |
|---|---|---|
| Every script lesson is done | All script lessons done | You did all 8 script lessons that are in the app now. |
| Every script lesson was completed once, and 1 is not done (a reset) | No next script lesson | 1 script lesson is not done. Open it from the list. |

In the second case, each unit row with a script lesson that is not done says how many, for example "1 not done". The skip link is "Skip to message". The numbers are examples.

### What the rule costs

**The main "Next" can still pass over lessons, and no message tells the learner.**

- **Script lessons, for a speech-first learner.** The script strand offers the main "Next" a lesson near the learner's place. The main "Next" does not offer the earlier script lessons. The Script tab does.
- **A speech lesson opened out of order.** A learner completes a later speech lesson from the list. The speech strand continues from it. The earlier speech lessons are not offered anywhere, because there is no speech tab.
- **A script lesson opened out of order.** The main "Next" does not offer the earlier script lessons. The Script tab does.

The passed lessons stay "Not started" in the list.

The Script tab passes over no script lesson that the learner never completed. A speech strand with no completed lesson passes over nothing.

**The main "Next" can also move back.** A speech-first learner has no completed script lesson. Then they complete the first letters lesson from the Script tab. The main "Next" moves back to the second letters lesson. It offers script lessons in order until the script strand reaches the speech position. No message says why. The card shows the strand and the unit.

**Other costs:**

- A speech-only learner sometimes sees a script lesson just ahead as the main "Next". In unit 3, where the strands alternate, this happens often.
- A script-only learner has the first speech lesson as the main "Next".
- The Script tab can offer a lesson that is far behind the main "Next".

### Examples

The lesson types of unit 3 are assumed here. Lessons 1, 3, 5, 7, 9 and 10 are speech, and lessons 2, 4, 6 and 8 are script. The mockups draw lessons 1 to 6 and 8. Units 1 and 2 have speech lessons only. "L" is a lesson of unit 3.

| Completed | Speech offers | Script strand offers to the main "Next" | Main "Next" | Script tab "Next" |
|---|---|---|---|---|
| Nothing | Unit 1, lesson 1 | L2 | Unit 1, lesson 1 | L2 |
| Units 1 and 2 | L1 | L2 | L1 | L2 |
| Units 1 and 2, L1, L2 (screens 2 to 7) | L3 | L4 | L3 | L4 |
| The same, then a reset of L1 (screen 8) | L3 | L4 | L3 | L4 |
| Units 1 and 2, L1, L2, then a reset of L2 | L3 | L4 | L3 | L4 |
| Speech only: units 1 and 2, L1, L3 | L5 | L4 | L4 (L2 is passed over) | L2 |
| Script only: L2 | Unit 1, lesson 1 | L4 | Unit 1, lesson 1 | L4 |
| Speech first: units 1 and 2, L1, L3, L5, L7 | L9 | L8 | L8 (L2, L4 and L6 are passed over) | L2 |
| The same, then L2 from the Script tab | L9 | L4 | L4 (moved back from L8) | L4 |
| Or the same, then L8 from the main "Next" | L9 | First script lesson of unit 4 | L9 (L2, L4 and L6 are passed over) | L2 |
| Everything but 4 earlier lessons, one of them L4 (screen 11) | Nothing | Nothing | None | L4 |

## How to open

Open a file in a browser. Each file is static and self-contained. Each screen shows 4 frames: phone light, phone dark, desktop light and desktop dark. Use the links at the top to go to a screen. Screens 1 to 10 have the same numbers in all 3 files, so you can compare them. Options A and B also have screen 11. The controls inside the frames do nothing.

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

Bead 6l7.69 built the Progress tab with the three rows above. "Typed recall" is not writing in Telugu script, because English letters count.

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

**Navigation:** 3 tabs. On a phone, the tabs are at the end of the page, and a lesson opens as its own page with "Back to list" and the helper switches. On desktop, the tabs are at the top, and "Skip to lesson" goes past the list. It shows on focus (drawn on screen 2). The selected row has a left bar, a fill and the word "Showing". Done rows say "Redo options".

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

Each page sets a unique `title` (WCAG 2.4.2). For option B, use the rows "First run", "B: lesson list, script path", "B on a phone: one lesson", "A and B: progress" and "Load error".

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
9. Load error: move focus to the error heading, also on the first load of the app. This is the exception to rule 1. Do not use `role="alert"`, so a screen reader reads the error once. "Try again" is the next stop.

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

### Fixed after the review

The agent re-checked these fixes in the source of commit 8a2aeb6. The load error changed later: it has no `role="alert"` now.

| Option | Severity | Change |
|---|---|---|
| All | Major | Letter tiles say "short e", "long e", "short o", "long o" and the other vowel names. The order is letter, name, romanization, state. |
| B | Major | The selected row and the current tab use a bar and a fill. Only focus has a full outline. |
| C | Major | The redo dialog starts on "Close" at the top. One dialog serves both steps, with a written focus return chain. |
| C | Major | The next lesson is at the top of the page. |
| All | Minor | The draft legend is not hidden, and rows say only "Draft". The title comes before the banner. `main` and `nav` landmarks. Page titles and focus rules written. Redo texts are short. A loading status region. |
| B | Minor | Skip link drawn. Heading levels fixed. "Back to list" on the phone. Helper switches on the phone lesson page. "All lessons done" comes after the `h1`. |
| A | Minor | "Redo options" on done rows. An open row that is not done, with "Open lesson". "Settings" in the same place. |
| C | Minor | Skill panel directly after its button. Row buttons have `aria-describedby`. Radio buttons for the filter. The next card does not look like focus. No zero counts at first run. |

### Still open

These are the known limits after the fixes and the re-check, as recorded before the choice. Decisions 4 and 9 close the name and the duration items.

| Option | Open |
|---|---|
| All | The name "Start again from scratch" (decision 4). The "about 10 minutes" line in the player (decision 9). Almost every row has a "Draft" tag, which is repeated reading. No screen or rule says what the "Romanization" and "English" switches hide. When "English" is off, a screen reader must still get the letter name in word lists. Focus is not defined when "Got it" removes the tip. The reset has no undo, and the focus move can cut off the status message. The light accent color passes AA but not AAA. |
| A | The course, script path and progress are one step from home. Redo is inside a list row. |
| B | The phone home page is long, and the tabs are at its end. The phone and desktop layouts differ, so both need tests. On desktop, no control returns focus from the lesson pane to the chosen row. |
| C | Still crowded, most of all with large text. Many Tab stops. The two columns do not show the course order. The filter changes content above itself. |

### Build requirements for option B

These come from the open items that apply to B. The builders must meet each one, or record why not.

1. Define what the "Romanization" and "English" switches hide on each page.
2. When "English" is off, a screen reader must still get the letter name in word lists.
3. Define where focus goes when "Got it" removes the tip.
4. On a load error, also on the first load, move focus to the error heading, with no `role="alert"`.
5. The focus move after a reset must not cut off the status message. The reset has no undo, so the confirm step must stay.
6. On desktop, give a way to move focus from the lesson pane back to the chosen row.
7. On a phone, the home page is long and the tabs are at its end. Test that a keyboard, switch and screen reader user can reach the tabs. A tab bar that is fixed must not cover a focused control.
8. Test the phone layout and the desktop layout.
9. In the no "Next" state, each unit row with lessons that are not done says how many, for example "1 not done". The skip link is named "Skip to message", because the pane holds no lesson.
10. When the layout changes between phone and desktop (rotation, zoom, window size), keep the focus on the same control, or on the heading of the same lesson.
11. Add automated tests. Playwright tests the focus rules under "All options" and "B", on the phone and desktop layouts. Automated NVDA and TalkBack runs cover the lesson list, the Script tab, redo, reset, the load error and the no "Next" state.
12. Check 320 px reflow, 200% text, text spacing, forced colors and landscape on both layouts.
13. Check with alpha users how often a speech-only learner is offered a script lesson.
14. The helper switches are in the same place on every state of a page that shows the lesson list or a lesson.

Known, with no build action: almost every row has a "Draft" tag, which is repeated reading (decision 7). The light accent color passes AA but not AAA, and the target is AA.

### As built (bead OtherTongue-6l7.68)

1. **Helper switches** (build requirement 1). On the lesson list, the Script tab and a lesson page, "Romanization" hides the romanization in word lists and letter tiles. "English" hides the English meaning of a word. Titles and other interface text stay.
2. **Letter names** (build requirement 2). The name of a letter ("long a") shows when "English" is off, in word lists, letter tiles and lessons, on screen and to a screen reader. A word list reads letter, name, romanization.
3. **"Got it"** (build requirement 3). Focus goes to the button of the first lesson.
4. **Back to the row** (build requirement 6). The pane ends with a "Back to the list" button.
5. **Browsers** (build requirement 11). Playwright runs the focus tests in Chromium and in Firefox. The screen reader runs are in bead OtherTongue-6l7.145.
6. **Not in this build:** the "Progress" tab (built in bead OtherTongue-6l7.69, see below) and the "Settings" link, which has no screen yet.
7. **Phone order.** On a phone, the next script lesson comes before the list, as the focus order rule says. Screen 4 draws it after the list.
8. **Text that differs from the drawing.** The draft line says "Draft means: not yet checked by a native speaker." A letter tile that is not in review shows "Not yet", and a screen reader hears "Not yet in review". With one lesson, the no "Next" text uses the singular.

### As built (bead OtherTongue-6l7.69)

1. **Progress tab.** The address is `/progress`, the title is "Progress - Other Tongue", and the `h1` "Progress" takes the focus when the tab opens. The tab has no chosen lesson. An address like `/progress/te-lesson-1` shows the same page.
2. **Numbers.** "Lessons done of total" counts the lessons of the installed pack that are done now, and a lesson that was reset is not done. An event for another lesson ID does not count. The three skill rows come from `rebuildProgress`, so one answer can count in two rows. "Items in review" is the number of items that have a review card.
3. **Due box.** With no due item, it says "No items are due for review." and has no note. The design shows only the case with due items.
4. **Layout.** On a wide screen, the counts and skills are the left column and "Lessons by unit" is the right column. On a phone, one column. The mock draws the Settings link in the page title row. The built page keeps it in the masthead, as on the other tabs.
5. **Words.** No text says a level, duration, percentage, score or streak. The tab bar has no icons, as in the other tabs.

### Not tested

Screen readers, real phones and braille were not tested. Keyboard use, `forced-colors`, text spacing and landscape were not tested either. The files are static.
