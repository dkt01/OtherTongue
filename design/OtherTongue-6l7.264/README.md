# Review session: 3 options (2026-12-22)

- **Bead:** OtherTongue-6l7.264. The human selects in bead OtherTongue-6l7.265. Bead OtherTongue-6l7.67 builds the screen.
- **Status:** 3 options are ready. No choice yet. The accessibility review is done, and its findings are fixed in the mockups. See "Accessibility notes".
- **Keeps:** home [option B of 6l7.32](../OtherTongue-6l7.32/README.md), the quiz steps of [option C of 6l7.30](../OtherTongue-6l7.30/README.md) and the app colors.
- **Human answers (6l7.262):** at most 10 items. A session is offered even when nothing is due. The screen is needed before gate G3.

| | [A: Start card](option-a.html) | [B: Straight in](option-b.html) | [C: Practice tab](option-c.html) |
|---|---|---|---|
| Way in | Button in the due box, then a start screen | Button in the due box, then item 1 | Due box links to a new tab with the start button |
| Item screen | Full screen, like a lesson | Full screen, 10 segments | Tabs hidden, with an item list on desktop |
| Leave | Close button and a dialog | "Done for now", no dialog | "Back to Practice" or a tab, no dialog |
| End | Separate end screen with a table | Counts only | Counts on top of the Practice tab |
| Page name | Quick review | Short review | Practice |

No option uses the word "Review" as a page name, because the native speaker portal has that name. No option uses the path `/review`. No option shows a score, streak, level or duration (curriculum P14). No screen lists the due words before the session.

## How to open

Open a file in a browser. Each screen has 4 frames: phone light, phone dark, desktop light and desktop dark. A desktop frame scrolls sideways inside its box on a narrow window. The screens have the same numbers in the 3 files. Controls do nothing. Only the screen links at the top and the "Open Practice" links in C move the page.

| # | Screen |
|---|---|
| 1 | Lessons tab: next lesson, more items due than the limit |
| 2 | Lessons tab: no next lesson |
| 3 | Lessons tab: no items due |
| 4 | Progress tab: the three states of the due box |
| 5 | The start |
| 6, 7 | A review item: before the answer (draft lesson, with the banner) and after it (not a draft, no banner) |
| 8 | Leaving |
| 9, 10 | The end: more items ready, and no item due |
| 11 | No items due: the start screen (A), item 1 (B) or the Practice tab (C) |
| 12 | Nothing for this device to review |
| 13 | Answers cannot be saved |
| 14 | The device cannot read its data |
| 15 | Sound off: the due box |
| 16 | The start with Sound off |
| 17 | The end with Sound off and no item ready |
| 18 | No Telugu voice: the due box |
| 19 | No Telugu voice: nothing for this device to review |

The mockups do not draw the loading state. It is the status text "Loading…", as in the lesson player. Offline has no screen of its own: the session uses data on the device. An item with no playable sound behaves as in a lesson.

Telugu words and romanizations come from `content/te/lexemes`. They are drafts. Counts, lesson titles and results are invented.

## Due box text

- `N` is the number of due items that this device can review now. It depends on the Sound setting, and on the Telugu voice and the clips that the device has.
- `S` is the number of items that are not ready now and that become ready when Sound is turned on. `S` is 0 while Sound is on.
- `V` is the number of items that need sound and have no clip, on a device with no Telugu voice. A voice check answer "No" counts as no voice. Turning Sound on does not make these items ready.
- `S` and `V` count due items. When no item is due, they count all items.
- "The sound line" is "S items need sound. Sound is off." For one item: "1 item needs sound. Sound is off."
- "The voice line" is "V items need sound. There is no Telugu voice on this device." For one item: "1 item needs sound. There is no Telugu voice on this device." It uses the words of the lesson reading version.
- A box shows each line only when its number is above 0. With both, the sound line is first.
- `M` is the number that the next session has: the smaller of `N` and 10. Use "1 item is due" for one item.
- The rows with "Sound off" are screen 15. The rows with "No voice" are screen 18. The other rows are for `S` = 0 and `V` = 0.

### A: Quick review

The button has one text in each state: "Start a quick review".

| State | First line | Second line | Button |
|---|---|---|---|
| Next lesson, N above 10 | N items are due for review. | One quick review has up to 10 of them. Your next lesson also starts with up to 10. | Start a quick review |
| Next lesson, N from 1 to 10 | N items are due for review. | Your next lesson also starts with up to 10 of them. | Start a quick review |
| No next lesson, N above 10 | N items are due for review. | One quick review has up to 10 of them. A lesson that you open also starts with up to 10. | Start a quick review |
| No next lesson, N from 1 to 10 | N items are due for review. | Do a quick review, or open a lesson: it starts with up to 10 of them. | Start a quick review |
| No items due | No items are due for review. | You can still do a quick review of up to 10 items. | Start a quick review |
| Sound off, N above 0 | N items are due for review. | The sound line. One quick review has up to 10 items. | Start a quick review |
| Sound off, no due item ready, others ready | No items are due for review. | The sound line. You can still do a quick review of up to 10 items. | Start a quick review |
| Sound off, no item ready, S above 0 | No items are ready for review. | The sound line. | Turn Sound on |
| No voice, N above 0 | N items are due for review. | The voice line. One quick review has up to 10 items. | Start a quick review |
| No voice, no due item ready, others ready | No items are due for review. | The voice line. You can still do a quick review of up to 10 items. | Start a quick review |
| No item ready, S is 0, V above 0 | No items are ready for review. | The voice line. | No button |

### B: Short review

| State | First line | Second line | Button |
|---|---|---|---|
| Next lesson, N above 10 | N items due | A short review has 10 of them and starts at once. Your next lesson also takes up to 10. | Review 10 items now |
| Next lesson, N from 1 to 10 | N items due | It starts at once. Your next lesson also takes up to 10. | Review M items now |
| No next lesson | N items due | It starts at once. A lesson that you open also takes up to 10. | Review M items now |
| No items due | No items due | You can still do a short review of up to 10 items. | Start a short review |
| Sound off, N above 0 | N items due | The sound line. A short review has 10 of them. (For N from 1 to 10: "It starts at once.") | Review M items now |
| Sound off, no due item ready, others ready | No items due | The sound line. You can still do a short review of up to 10 items. | Start a short review |
| Sound off, no item ready, S above 0 | No items ready | The sound line. | Turn Sound on |
| No voice, N above 0 | N items due | The voice line. A short review has 10 of them. (For N from 1 to 10: "It starts at once.") | Review M items now |
| No voice, no due item ready, others ready | No items due | The voice line. You can still do a short review of up to 10 items. | Start a short review |
| No item ready, S is 0, V above 0 | No items ready | The voice line. | No button |

For one item, the button is "Review 1 item now".

### C: Practice

The box is plain text with a short "Open Practice" link.

| State | First line | Second line | Control |
|---|---|---|---|
| Next lesson | N items are due for review. | Your next lesson also starts with up to 10 of them. | Open Practice |
| No next lesson | N items are due for review. | A lesson that you open also starts with up to 10 of them. | Open Practice |
| No items due | No items are due for review. | You can still practice up to 10 items. | Open Practice |
| Sound off, N above 0 | N items are due for review. | The sound line. | Open Practice |
| Sound off, no due item ready, others ready | No items are due for review. | The sound line. You can still practice up to 10 items. | Open Practice |
| Sound off, no item ready, S above 0 | No items are ready for review. | The sound line. | Turn Sound on |
| No voice, N above 0 | N items are due for review. | The voice line. | Open Practice |
| No voice, no due item ready, others ready | No items are due for review. | The voice line. You can still practice up to 10 items. | Open Practice |
| No item ready, S is 0, V above 0 | No items are ready for review. | The voice line. | Open Practice |

### All options

- **No item yet** (no completed lesson): "Finish a lesson, and its items can come back here." There is no button.
- **Count not loaded, or it cannot load:** no box, as today.
- **Script tab:** no box, as today.
- The box now shows also when `N` is 0. Today the Lessons tab hides it.
- After a session: "N more items are ready when you want them." For one item: "1 more item is ready when you want it." With no due item: "No items are due now."
- When no item is ready, there is no "Review more" button and no other session.
- "No item ready" means that no card can be offered, due or not. If all due items need sound but other items are ready, a session holds up to 10 of the other items.
- "Turn Sound on" shows only when it makes at least one item ready (`S` above 0). This applies to the due box, screen 12 and the end screen.
- The start screen (A, C) and the end screen use the same sound line and voice line. Screens 16 and 17 show the sound line.

## Text that replaces "no review session"

[design/OtherTongue-6l7.32](../OtherTongue-6l7.32/README.md) says "There is no review session and no review button". This design replaces that line with: "The due box starts a review session of at most 10 items, also when nothing is due." The builder of 6l7.67 also changes:

- `dueNote` in `apps/web/src/lib/path/view.ts`: the texts above. "Reviews come inside lessons" goes away.
- `Welcome.svelte`: "Words you answer come back later, inside new lessons and in sessions that you can start from the home screen."

## Rules from bead 6l7.263

Bead 6l7.263 puts these rules in an amendment of ADR-0011: [draft PR #479](https://github.com/dkt01/OtherTongue/pull/479). **The human has not accepted it.** If it changes, the design or the copy can change.

1. A session has at most 10 items, the most overdue first. No copy depends on the order.
2. With nothing due, the session has up to 10 items with the earliest due time. An early correct answer does not move the schedule. No copy says which items they are.
3. A session is possible only when a card can be offered. A learner with no completed lesson has none, so there is no button.
4. The count `M` is known before the session starts, also when nothing is due.
5. An item copied from a draft lesson shows the draft banner. Other items in the same session show none. A start screen (A start, C Practice tab) shows it if any item is a draft. The end screen shows none. The text is the exact ADR-0012 text, which says "lesson".
6. The items are chosen once, when the screen opens. A change of the Sound switch before the start chooses again (A and C). B has no start screen, and it needs no new rule. A change on item 1 does not choose the items again. As in a lesson (ADR-0012 section 6), each sound item then shows as a reading version: the word, its romanization and its meaning, the heading "Reading version: sound is off" and "Continue". It is not scored, and it counts as skipped.
7. There is no resume. Saved answers stay. A skipped item stays as it was.
8. While answers are not saved, the learner cannot start another session.
9. If the app cannot read the events, the session shows the error state of screen 14.
10. Each item shows once in a session. A wrong item does not come back in the same session.
11. The "more items" count, the item count and the offer of another session use the current Sound setting. Early items do not add to the due count.
12. The end counts show a "Skipped" row only when it is not 0.

The amendment does not give these. The design assumes them:

13. The home screen can read the Sound setting and what this device can play.
14. "Turn Sound on" in a due box changes the setting. The box then counts again.
15. In B, "Done for now" after 0 answers shows no summary. The page goes back to where the learner started.

## Option A: Start card, then a session like a lesson

**Idea:** a review is a small lesson: start screen, items, end screen.

**Strengths**

1. The learner sees the number of items and sets the switches before item 1.
2. It reuses the start screen, player, end screen and leave dialog. It is the smallest and safest build.
3. Nothing new to learn after the first lesson.

**Weaknesses**

1. It has one more tap before the first item.
2. The close button and dialog are heavier than a session needs, because answers are already saved.
3. The due box is large on a phone, and it has a second button under "Open next lesson".

**Who it suits:** a learner who wants to know what will happen before it starts.

## Option B: Straight in

**Idea:** one tap gives item 1, and the learner can stop at any time.

**Strengths**

1. It is the fastest way to a review.
2. "Done for now" matches the saved-answer model: no warning when nothing is lost.
3. The 10 segments show how much is left at a look. The position text gives the same fact to a screen reader.

**Weaknesses**

1. The Sound switch is on item 1. A learner who turns it off there gets reading versions for the sound items. These items are not scored, so fewer answers count than the number shows.
2. To fit a small phone, the switches are apart: Sound next to Play, Romanization and English below the choices. This differs from the lesson player. At 320 by 568, Play and the first choice show at once, but not all 4 choices.
3. The due box comes before the next lesson, so reviews compete with new lessons.

**Who it suits:** a learner who reviews in short, free moments.

## Option C: A Practice tab

**Idea:** reviews have a fixed place in the app.

**Strengths**

1. The session is one tap away from each tab, also when nothing is due.
2. The count, the Sound switch and the limit have room, and later practice types can go there.
3. On desktop, the item list shows the results during the session.

**Weaknesses**

1. It changes the selected home design: a fourth tab, and a tight tab bar at large text sizes.
2. It is the largest build. The tabs hide during a session, so it needs a second shell state.
3. A first review from the Lessons tab takes 2 taps. The name "Practice" has other meanings in the app: "Practice again" on a lesson, and the speaking and tracing practice on the Progress tab.

**Who it suits:** a learner who makes review a habit of its own.

## Recommendation

**Option A.** It needs no new navigation and no new session rule. The start screen gives a clear place for the count, the Sound switch and the draft banner. It reuses parts that already have tests and accessibility work, which helps the G3 date. The accessibility review also ranked A first.

If the extra tap is a problem, A can later take the "Done for now" button of B. B's direct start needs no new rule. Its cost is that the learner cannot change Sound before the items are chosen.

## Page titles and paths

| Option | Title | Path |
|---|---|---|
| A | Quick review - Other Tongue | `/quick-review` |
| B | Short review - Other Tongue | `/short-review` |
| C | Practice - Other Tongue | `/practice` |

With no due item, the path shows screen 11. With no item to review, it shows screen 12, or screen 19 when only a Telugu voice is missing.

## Focus order (for the builder)

1. A new screen or item: focus on its `h1`, as in the lesson player. The item `h1` is the question. Its description is the position, the note (B, item 1) and, for a draft item, the banner.
2. Item order:
   - A: leave control, switches, question (`h1`), Play, choices, Back, Check or Next.
   - B: "Done for now", question, Play, Sound, choices, Romanization, English, Back, Check or Next.
   - C: "Back to Practice", switches, question, Play, choices, Back, Check or Next.
3. A leave dialog: native `<dialog>`, focus on "Keep going" first. Close returns focus to the leave control.
4. After the session, "Back to lessons" returns focus to the control that started it.
5. Save failure: the message uses `role="alert"`, as in a lesson.
6. Load error: focus on the error heading.
7. C: after a session, focus on the `h1` "Session complete". "Next session" is an `h2` below it. After "Back to Practice", the text "You left the session" goes into a status region that is already in the page.
8. "Turn Sound on": the setting changes, and the box or the page counts again. The button goes away, so the focus must not stay on it.
   - Due box: focus goes to the new control of the box ("Start a quick review", "Start a short review", "Review M items now" or "Open Practice").
   - Screen 12: the page changes to the start screen (A, C) or to item 1 (B). Focus goes to its `h1`, as in rule 1.
   - End screen: focus goes to "Review more". In C, it goes to the start button.
   - In each case, a polite status region that is already in the page says "Sound is on. N items are ready."
9. Each play control that uses the device voice shows "Draft audio" and has it in its description (ADR-0012 section 5, rule 5).

A problem report from this screen uses the screen value `other`.

## Checks by the designer

Automated checks of the static files in Edge (Chromium), 2026-12-22, after the accessibility fixes. They are not an accessibility review.

- axe-core, WCAG 2.0 to 2.2 A and AA rules: no violations in the 3 files.
- Each button, link and choice label in the frames is 44 by 44 CSS px or more.
- At 360 px, and at 320 px with a doubled root font size: no sideways page scroll, and nothing goes past a phone frame. With WCAG text spacing at 320 px: no sideways page scroll.
- Each `aria-describedby` points to an element, and no id repeats.
- B at 320 by 568: the Play button ends at 369 to 413 px (before the fix: 518 to 594 px). The first choice ends at 460 to 504 px, with the "Draft audio" line above it.

**Not tested:** real phones, screen readers, keyboard use, Firefox and landscape.

## Accessibility notes

Reviewed by the `accessibility` agent, 2026-12-22. The review was of the first version of the mockups. No blockers. Ranking: A, B, C. Changes needed before the fix: A small, B medium, C large. The agent checked in Edge: no sideways scroll at 320 px, 200% text or text spacing; right and wrong stay clear in forced-colors. In review panel run 1, the agent checked the changed mockups (commit 8fe23efe): the 4 earlier majors are fixed. It did not check the changes after that run: the "Draft audio" label, screens 18 and 19, the new copy and focus rule 8.

### Majors: found and fixed in the mockups

| Options | Finding | Fix in the mockups |
|---|---|---|
| All | The counts ignored the Sound switch. | The counts show the items that are ready. The sound line gives the rest. With no item ready, there is no "Review more" button. Screens 12 and 15 to 17. Rules 11 and 13. |
| B | A screen reader could miss the notes and the banner before item 1. | They are in the description of the item 1 heading. |
| C | The desktop list had Telugu with no romanization. | Each row has romanization with `lang="te-Latn"`. |
| C | Heading focus skipped the session result. | "Session complete" is the `h1`. "Next session" is an `h2`. |

### Other findings: fixed in the mockups

- **All:** the question is the `h1` of an item, with the position and the banner (draft item) as its description. "N items are still due" is now "N more items are ready when you want them".
- **A:** one name, "Quick review". "There is no resume" is now "You can start a new session at any time". The result table has row headers and shows "With a hint".
- **B:** less height above Play at 320 by 568. A Sound change on item 1 shows sound items as reading versions. The segment bar is hidden from a screen reader, and done segments are filled in forced-colors. "Short review" and "Start a short review" replace "Refresh" and "Review anyway". No summary after 0 answers. "Saved" replaces "Stopped".
- **C:** no running score. Empty list rows are hidden from a screen reader. "You left the session" is in a status region. The tabs and Settings are hidden during a session. The due box is plain text with an "Open Practice" link.

### Open for the builder (6l7.67)

- Test the heading description with NVDA and TalkBack. Screen readers do not all read a description when focus moves.
- Make the status region (C) exist before its text goes into it.
- Follow "Focus order". The mockups cannot show focus.
- Test keyboard use, real phones, Firefox and landscape. Nobody tested them.

### Changes after the review, to agree with draft PR #479

The banner now shows only on draft items and on start screens, not on the A end screen (rule 5). Screen 15 has a third box: no due item ready, other items ready.

### Open for 6l7.263

- Rules 13 to 15 are not in the amendment.
