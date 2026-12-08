# Home, progress and redo screens: 3 options

- **Bead:** OtherTongue-6l7.32. The human selects in bead OtherTongue-6l7.33.
- **Status:** Options ready, 2026-12-07. Not selected. The `accessibility` agent has not reviewed them yet.
- **Fits with:** the chosen lesson player, [option C of bead 6l7.30](../OtherTongue-6l7.30/README.md). Same colors, banner, helper switches, two-pane desktop layout and button order.

## Short comparison

| | [A: Next lesson first](option-a.html) | [B: Course desk](option-b.html) | [C: One page](option-c.html) |
|---|---|---|---|
| In one line | Home shows one thing to do | Lesson list and lesson side by side | Everything on one page |
| Getting around | Home, then 3 pages | 3 tabs: Lessons, Script, Progress | One page with a filter |
| Redo | Open a row in the list | Buttons beside the chosen lesson | "Redo" button opens a dialog |
| Good at | Calm start. Least to learn | Finding any lesson. Redo is easy to find | Fewest page changes. Speech and script side by side |
| Bad at | Course and progress are one step away | On a phone, the home page is long | Crowded, most of all on a phone and with large text |
| Build size | Smallest | Medium | Largest |

## Recommendation

**Option B.** It is the closest to the player that you chose: the list stays in one pane and the work is in the other. The script path is a tab of its own, so it is equal to the main path (curriculum A10). A done lesson has one clear place for the two redo actions.

If you want the calmest start for friends and family on phones, choose A. A weak point of B that you can fix: on a phone, remove the lesson list below the next lesson and show only the open unit.

## Questions for you

Each question has a default. If you give no answer, the build uses the default.

| # | Question | Default |
|---|---|---|
| 1 | Which option: A, B or C? | B |
| 2 | Which lesson is "Next"? | The first lesson in course order that is not done. The script path uses its own order. So a lesson that you reset becomes "Next". |
| 3 | Are all lessons open, with no locks? | Yes. Then there are no "unlocked" notices. |
| 4 | Is "Start again from scratch" the right name? It resets the done mark, but not your review schedule (ADR-0011 question Q4). | Keep the name. The text under the button and the dialog say what stays. |
| 5 | Is redo for one lesson only, not for a unit or the whole course? | One lesson only. |
| 6 | The app records no speaking or tracing (ADR-0010 section 10, rule 8). Bead 6l7.69 asks for counts of them. Add the records? | No. The progress view says that they are practice and are not counted. The pm changes bead 6l7.69. |
| 7 | How do lists mark draft lessons? In an alpha, almost every lesson is a draft. | The full banner on the next lesson. A short "Draft" tag on each draft lesson, with one line that explains it. |
| 8 | Are the "Romanization" and "English" switches on home the same saved setting as in a lesson? | Yes, one setting for each. |
| 9 | The chosen player's start screen says "about 10 minutes". The app has no such number, and the curriculum says not to state a duration (A2, P14). Remove it in the build? | Yes. Bead 6l7.55 leaves it out. The 6l7.30 files do not change. |

## How to open

Open a file in a browser. Each file is static and self-contained. Each screen shows 4 frames: phone light, phone dark, desktop light and desktop dark. Use the links at the top to go to a screen. Screen numbers are the same in all 3 files, so you can compare them. Nothing works when you press it.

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

The folder has no image files, as in bead 6l7.30.

## What the 3 options share

- **Next lesson** shows its title, its strand and its new words in script, casual romanization and English.
- **Due reviews** are a count only. There is no review session and no review button (ADR-0011 section 5). A lesson starts with up to 10 due items. The screens do not list the due words, because the list would give away answers.
- **Two paths.** The main path has all lessons. The script path has the script lessons only. A done script lesson is done in both. Neither path blocks the other (curriculum A10).
- **Lesson states** use an icon and words: "Done", "Next", "Not started" and "Started, not finished". A started lesson begins again at step 1 (ADR-0010 section 10, rule 4).
- **Draft lessons.** The exact banner of ADR-0012 shows with the next lesson. Lists use a "Draft" tag. A lesson with no draft flag shows neither. Home has no play button, so it has no "Draft audio" label.
- **Progress** shows counts only. No score, duration, level, streak or percentage.
- **First run** has one short tip with "Got it", then help on demand.
- **Offline.** The course and progress are on the device, so there is no offline screen.
- **Settings** is drawn as a link only. Its screen is not part of this bead.

### What each redo action keeps

| | Practice again | Start again from scratch |
|---|---|---|
| What happens | The lesson runs again, from the start screen of the player | The lesson shows as not done. It does not start. |
| Done mark | Stays | Cleared |
| Count of times done | Goes up when you finish | Goes back to 0 |
| Answer history | Stays | Stays. No event is deleted. |
| Review schedule | Stays. New answers count: a wrong answer or a hint brings an item back sooner. An early right answer changes nothing. | Stays |
| Skill counts | Go up | Stay |
| Other lessons | No change | No change |
| Asks to confirm | No | Yes. Focus starts on "Cancel". |

### Where each number comes from

| On screen | Source |
|---|---|
| Unit and lesson titles, strand, new words, draft flag, lesson totals | Content pack (ADR-0010 sections 2 and 3, ADR-0012 section 3). Totals count the lessons that are in the installed pack. |
| Done, started, times done, last activity | `lesson.started`, `lesson.completed` and `lesson.reset` events (`rebuildProgress`) |
| Items due now | ADR-0011 section 5, rule 7 |
| Words and letters in review, "In review" on a letter | Items that have a review card (ADR-0011 section 1) |
| Listening | Review events with an `audio` facet |
| Reading script | Review events with a `script` facet, except `recall` |
| Typed recall | Review events with quiz type `recall` |

The last three rows are a **proposal for bead 6l7.26**, which writes the progress spec. It has not decided them. The event types and their payloads can change there.

**Mock data:** lesson titles, counts, dates and the order of lessons in unit 3 are invented. Unit titles and lesson totals come from the curriculum. Some unit titles are shortened. Words come from `content/te/lexemes` and the curriculum. They are drafts, and no native speaker checked them. The letter records (`akshara`) do not exist yet, so their romanization is sample text.

## Option A: Next lesson first

**Idea:** home shows the next lesson and one button. The course, the script path and progress are one step away.

**Navigation:** hub and spoke. Each page has "Home". A done lesson opens in place in the list and shows the redo actions.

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

**Navigation:** 3 tabs. On a phone, the tabs are at the end of the page, and a lesson opens as its own page with "Lessons" to go back. On desktop, the tabs are at the top.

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

**Idea:** counts, next lesson and all units on one page. Speech and script lessons are in two columns on desktop.

**Navigation:** no tabs. "All lessons" and "Script only" filter the page. "Answers by skill" opens in place. "Redo" opens a dialog.

**Strengths**

1. Progress is visible with no page change.
2. The two strands show side by side, so the script path is easy to understand.
3. It is the densest view, and fast with a mouse.

**Weaknesses**

1. The phone screen is crowded. At 320 px with 200 % text, home is very long.
2. The two columns suggest that speech and script run in pairs. The course order goes across the columns.
3. It has many small controls, so a keyboard user presses Tab many times.

**Who it suits:** a frequent learner on a computer who wants an overview.

## Focus order (for builders)

1. On a new page, move focus to the page heading (`h1`, `tabindex="-1"`). Do not move focus on the first load of the app.
2. Order: header links, helper switches, next lesson with its button, due count, then the lists. In the two-pane layout, the left pane comes first. In B, the lesson list is in the left pane, so each page needs a "Skip to lesson" link before the list.
3. In B, a press on a lesson in the list moves focus to the heading of the lesson pane.
4. B on desktop: the tab bar is first. On a phone it is last, in the DOM and on screen.
5. Unit rows and lesson rows are buttons with `aria-expanded`. Focus stays on the button.
6. The redo and confirm dialogs use native `<dialog>` with `showModal()`. They trap focus and close on Escape.
7. The confirm dialog starts on "Cancel". "Cancel" returns focus to the button that opened the dialog.
8. After a reset, close the dialogs, move focus to the lesson title or row, and announce the result in a status region that is already in the page.
9. A filter or switch keeps focus and uses `aria-pressed` with a fixed name.
10. On a load error, move focus to the error heading. "Try again" is the first button.

## Checks by the designer

These are automated checks of the static files. They are not an accessibility review.

- axe-core, WCAG 2.0 to 2.2 A and AA rules (this includes text contrast): no violations in the 3 files.
- Every button and link in the frames is 44 by 44 CSS px or more.
- Phone frames at 360 px, and at 320 px with 200 % text: no content goes past the frame edge. This test changes the root font size in Chromium. It is not browser zoom on a real phone.
- States use words and icons or border styles, not only color.
- Telugu text has `lang="te"`, a larger size and more line height.

**Not tested:** real phones, screen readers, keyboard use, `forced-colors`, text spacing and landscape. A static file cannot show the focus rules above.

## Accessibility notes

To be added after the `accessibility` review.
