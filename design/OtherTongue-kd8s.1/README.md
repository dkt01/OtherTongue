# Blind audio review card and vulgar content warning: 3 options

- **Bead:** OtherTongue-kd8s.1. The choice bead is OtherTongue-kd8s.2.
- **Date:** 2026-12-13
- **Status:** Options ready for the human to choose. The `accessibility` agent added its notes. See [Accessibility notes](#accessibility-notes). Private publishing of the options is still open, because the artifact tools were off. The human opens the local files.
- **Inputs:** bead kd8s (epic), fx8t.33, fx8t.36, fx8t.32, 7yp1.14 and fx8t.10, the [fx8t.9 design](../OtherTongue-fx8t.9/README.md) (the portal design; the human chose its option B, as-is, in bead OtherTongue-fx8t.10 on 2026-12-12), [ADR-0009](../../docs/adr/0009-generated-audio-build-storage-and-pinning.md) section 3 rule 10, [ADR-0016](../../docs/adr/0016-native-speaker-review-portal.md), [ADR-0017](../../docs/adr/0017-render-audio-on-a-local-machine.md), and the listening list of bead 6l7.45 (on its branch).
- **No real data.** All items are invented samples. The vulgar item has the ID `SAMPLE-V1`. An audio card shows no ID. No file holds a vulgar word, in Telugu or English.
- **Telugu text.** తమ్ముడు, అమ్మ, అక్క and నువ్వు అంటే నాకు చాలా ఇష్టం come from `content/seed/raw/`. నమూనా పదం ("sample word") is the placeholder on the vulgar item. It does not come from the seed, and no native speaker has checked it.
- **Warning text.** It is sample text. Bead 7yp1.14 writes the real text.
- **Generated markup.** A script that is not in the repo makes the 3 HTML files. Nobody edits them by hand. The build copies the design, not the markup.

## What the reviewer needs

All rules of [fx8t.9](../OtherTongue-fx8t.9/README.md#what-the-reviewer-needs) stay. These rules are new. They apply to all 3 options.

**Blind review**

- A clip has a position number only, for example "Clip 3". No row ID, hash or repeat mark shows.
- The card shows the Telugu text, because the reviewer judges whether the voice says it. It shows no romanization and no English.
- The queue row shows the position number only, not the text. So 2 rows with the same text do not look the same in the list.
- No duration, time counter or waveform shows. Each of these can show that 2 clips are the same.
- The server puts the clips in random order. The clips of a group stay together. The order does not change after the review set loads (open point 12).
- The server never puts the 2 clips of a repeat pair next to each other. This is a new rule (open point 13).
- A group (a "set" in ADR-0009 section 3 rule 10) has 2 or more clips of one text, with the note "approve at most one". It is the only link between clips that the screen shows. The mockups show a group of 4 clips, because ADR-0006 D5 step 2 makes 4 candidates.

**Play**

- Nothing plays by itself. The clip comes from the server. The portal never uses device speech.
- The play button shows the state: loading, Play, Stop, Play again, Retry, or not loaded and offline.
- The questions are not ready until the clip has played one time to the end. Skip and Not sure are always ready.
- The live region stays silent while a clip plays.

**Answers**

- No score, wrong-sound answer or verdict is chosen at the start.
- An approve needs both scores and the wrong-sound answer. A "not approve" needs no score.
- The portal never shows batch rules or approval bars to the reviewer. It never shows `-`, which is the batch file value for no answer (ADR-0009 section 3 rule 10).
- The status in the header is Sending, Sent, or "Not sent. Try again" (ADR-0016 section 7). The mockups draw "Sent", "Not sent. Try again" and "Offline". No screen draws "Sending".

**Already built into the mockups** (from the accessibility notes of fx8t.9):

- One live region for each screen. An alert only for "Not sent".
- Native radio groups with a `legend`. The chosen answer has a check icon and a thick border.
- The names of the play buttons and the scales hold the position number. A play button is "Play clip 3", then "Stop clip 3", "Play again, clip 3" or "Retry clip 3". A scale is "Correct sounds, clip 3, 1 to 5": the visible label plus hidden text.
- The open item is a disclosure (`aria-expanded`), and the queue is a list.
- "Not sent. Try again" is a button. The header wraps at 320 px.
- `scroll-padding-top` for the sticky row, and rules for short screens, reduced motion, more contrast and forced colors.
- No single-letter shortcuts.

The build must also do these things, which a static mockup cannot show:

- Move focus to the heading of the next item after Save, Skip or a verdict.
- Use `h1` for the item heading and give each route a `<title>`. The mockups use lower heading levels, because one page holds 64 frames.
- Put the wrong-sound answers and the verdict answers in random order, as the fx8t.9 rule says. The scales stay 1 to 5.

## How to open

Open a file in a browser. Each file is static and works with no network. It takes the Telugu font from [telugu-font.css](../shared/telugu-font.css). Each screen shows 4 frames: phone light, phone dark, desktop light and desktop dark. Phone frames are 360 by 780 px. Desktop frames are 960 by 680 px. A frame scrolls. Where a frame says "Scrolled down", it shows the lower part of the card. The radio buttons can be tapped. No other control does anything, and there is no sound. The 3 files have the same screen numbers.

| File | Option |
|---|---|
| [option-a.html](option-a.html) | A: One full card, move the approval |
| [option-b.html](option-b.html) | B: Verdict first, pick one in a group |
| [option-c.html](option-c.html) | C: Player bar, verdict saves, approve locks |

**Checks run** (Playwright, Chromium):

- Phone frames at 360 px and 320 px wide, and desktop frames: no horizontal overflow in the 64 frames of each file.
- All buttons, links, radio buttons and summaries in view are 48 by 48 px or more. The controls inside a closed "Scores" section were not measured. They are the same components as the open ones.
- The warning and its 3 actions fit with no scroll at 320 by 640 and 320 by 568, at 100 % text only. At a 200 % root font size and 320 by 640, the warning screen scrolls in all 3 options. The first action ends 315 to 515 px below the visible area.
- Screens 3, 9, 10 and 13 to 16 at 320 by 640 with a 200 % root font size: no horizontal overflow, and no target under 48 px.
- The files make no network request.

**Not checked:** screen readers, a real phone, keyboard-only use, real browser zoom, the reduced motion and more contrast rules, axe, and the shape of the Telugu glyphs by a native reader. The `accessibility` agent checked contrast, 200 % text, text spacing and forced colors on the first mockups.

## Screen list

| # | Screen |
|---|---|
| 1 | Queue with audio clips and a group with a warning |
| 2 | Audio card: the clip is loading |
| 3 | Audio card: playing |
| 4 | Audio card: played, answers chosen |
| 5 | Audio card: not approve, with no scores |
| 6 | Audio card: approve with answers missing |
| 7 | Audio card: the clip did not load (Retry) |
| 8 | Audio card: offline |
| 9 | A group of 4 clips: approve at most one |
| 10 | A group: the second approve |
| 11 | After a save or a skip: Undo |
| 12 | An answer is not sent |
| 13 | Content warning before vulgar items |
| 14 | Vulgar item: skip and do not include |
| 15 | Turn off vulgar items: confirm |
| 16 | After Skip group, or after turn off |

## Comparison

| | [A: Full card](option-a.html) | [B: Verdict first](option-b.html) | [C: Player bar](option-c.html) |
|---|---|---|---|
| Order on the card | Play, scores, wrong sound, verdict | Play, verdict, then scores | Play (bottom), scores, verdict (bottom) |
| How a clip is saved | **Save and open next** | **Save and open next** | A tap on the verdict |
| Where Play is | In the card | In the card | In a bar at the bottom |
| Taps to approve one clip, with Play | 6 | 6 | 5 |
| Taps to not approve, with Play | 3 | 3 | 2 |
| A second approve in a group | Not taken. Move it or keep the first. | Not possible: one single choice | Locked for the other 3 until the first is removed |
| Questions in a group of 4 | 16 question groups | 1 choice, then 3 questions | 1 clip selector, then 3 questions for the selected clip |
| Taps to approve 1 of 4, with Play | 12 | 9 | 11 |
| Scroll length of a group of 4 at 360 by 780 | About 4.6 visible heights | About 2.6 | About 2.2 (of the area above the bar) |
| Warning | Opens in place in the queue | Full screen | In the queue list, group closed |
| Do not include | In the sticky row | Below the choices | In the bottom bar |
| Long page | Longest | Short until Approve | Short, but 2 fixed areas |
| Risk of a wrong tap | Low | Low | Medium to high |

## Option A: One full card, move the approval

**Idea:** All questions for a clip are on one card, and nothing is saved before Save.

**Strengths:**

- The order is the same as in the email listening list: scores, wrong sound, verdict. The reviewer scores before the verdict.
- A save step stops a wrong tap from becoming an answer.
- It is the closest to the fx8t.9 design and to one simple page for each item. It is the cheapest to build and to test.

**Weaknesses:**

- The card is long. On a phone, the verdict and Save are below the fold.
- A group of 4 clips is 4 full cards, one under the other: 16 question groups. It is very long, and the reviewer scrolls far to compare 2 clips. At a 200 % root font size on a 320 by 640 phone, it is about 14 visible heights.
- The question to move the approval is one more step to read. It can come on each of the other 3 clips.

**Suits:** A reviewer who works with care and wants one fixed order.

## Option B: Verdict first, pick one in a group

**Idea:** Choose the verdict first; the scores show only when they are needed.

**Strengths:**

- A "not approve" is short: Play, Not approve, Save.
- A group is one question, "Which clip do you approve?", with 4 clips and "Approve none". Two approvals are not possible. A tap on another clip moves the approval. The question is ready after each clip is played or skipped.
- The full-screen warning shows nothing else. It is the clearest place to stop.

**Weaknesses:**

- The verdict comes before the scores, so the scores can follow the verdict. That can weaken the rating data.
- The page grows after Approve. A screen reader user must learn that new questions appeared.
- A group has a different model from a single clip. One tap saves the other 3 clips as Not approve, which is final, and their scores are in closed sections. The full-screen warning also leaves the queue style of the fx8t.9 design.

**Suits:** A reviewer who knows at once if a clip is good.

## Option C: Player bar, verdict saves, approve locks

**Idea:** Play and the verdict stay under the thumb, and a tap on the verdict saves.

**Strengths:**

- Play and replay are always in reach. In a group, 4 Play buttons are in one row, so the reviewer can compare the clips without a scroll.
- It needs the fewest taps for a single clip.
- The warning is in the queue. The reviewer can skip the group without opening it.

**Weaknesses:**

- A wrong tap saves a verdict. Undo is the only safety. The 2 save buttons need a fixed order, which is against the random-order rule.
- The sticky row at the top and the bar at the bottom leave a small area for the scales, on a short phone or with large text. At a 200 % root font size on a 320 by 640 phone, the group bar is 339 px and leaves 96 px.
- In a group of 4, the reviewer selects the clip in the card, and the selector can scroll out of view. A locked Approve needs a second action to move an approval. The warning takes most of the narrow queue column on desktop.

**Suits:** A reviewer who does many clips in short visits and uses one hand.

## Recommendation

Choose **option A**, with the group choice of option B.

Why:

- **Better rating data.** Scores come before the verdict, in the same order as the listening list. The noise check compares scores, so their quality matters. In a group, the choice of B comes before the scores. This is the one place where the recommendation gives up that order.
- **The save step.** An approve or a reject is important. ADR-0009 treats a "not approve" as a reject of the clip.
- **The group choice of B.** It is the only design where a second approve cannot happen. It needs no error message and no lock. A group of 4 makes this more important: A alone needs 16 question groups and 12 taps, and B needs 1 choice and 9 taps. It replaces the per-clip verdicts of A on screens 9 and 10. It adds little work. One choice saves 3 final rejects (open point 8).
- **The warning of A.** It keeps the queue style, and at 100 % text it fits at 320 by 568. The space left is small (13 px), so the text of 7yp1.14 must be about 35 words or fewer. With larger text, the warning does not fit: the screen scrolls, and the 3 actions come after the text. This is true for all 3 options.

If the human wants the fewest taps for single clips, choose C and add a confirm setting. For a group of 4, B needs fewer taps than C.

## Open points for the human

These points need a decision. Most of them go to the ADR-0009 amendment (bead fx8t.31).

| # | Point | What the mockups do |
|---|---|---|
| 1 | ADR-0016 section 7 says online only, with no prefetch and no Cache Storage. Bead fx8t.33 says prefetch 5 clips into Cache Storage. | Screen 8 shows both: a loaded clip and a clip that is not loaded. |
| 2 | The fx8t.9 design lists the state "Saved on phone". ADR-0016 section 7 keeps no review data on the device. | The header shows "Sent", "Offline" or "Not sent. Try again". No screen draws "Sending". |
| 3 | A master in a set has no repeat pair (ADR-0009 section 3 rule 10). So 2 clips with the same text outside a group are a repeat pair, and the text identifies every such pair. ADR-0009 does not say if the list shows text. The tool of 6l7.45 shows it. | The text shows only in the open item. This does not remove the risk. fx8t.31 must accept the risk or design against it. |
| 4 | In My answers, the reviewer can see and change old answers. For a clip, the reviewer can look up the first scores when the repeat plays. A read-only answer does not stop this. | Not drawn. Proposal for fx8t.31: for a clip, My answers and a Done row show the position number and "Answered" only, with no text, scores or verdict, until the export. Undo is for the last answer only. |
| 5 | An audio row has no "Not sure" state. Both Not sure and Skip give `-`. | Both buttons stay, as in the fx8t.9 design. |
| 6 | Answers are append-only. No route removes one. So Undo cannot make a clip unanswered again. | Undo opens the item again. The last answer stays until a new one. This also applies to the fx8t.9 design for text items. |
| 7 | An approve with a low score or a wrong sound becomes a reject (ADR-0009 standing verdict). Should the card say so before Save? | It says nothing, as the listening list does. |
| 8 | In a group, each clip that is "not approve" gets a reject, and a reject is final (ADR-0009 question Q10). With 4 clips, the reviewer rejects 3 or 4, also a clip that sounds good. | B says "Clips 6, 7 and 8 are saved as Not approve", and one tap does it. A and C need a tap for each clip. |
| 9 | The reviewer can turn vulgar items off. Only the admin can turn them on (bead fx8t.35). | A confirm step (screen 15), not Undo. |
| 10 | No document says what a "group of vulgar items" is, or which value "do not include" stores. Vulgar audio also comes to the portal (bead 7yp1.21), and no document says how these rules apply to a clip. | A group is the vulgar items that follow each other in one batch. No mockup shows a vulgar clip. Proposal: "do not include" is about the word, so only the text item has it, and a clip has Approve, Not approve, Not sure and Skip. Proposal: the vulgar clips are one block after one warning. The server puts them in random order inside the block, not among other clips. A group stays together in the block. |
| 11 | A screen reader can speak the Telugu text with a device voice before the reviewer plays the clip. | The text is not part of a button name. Test with TalkBack. |
| 12 | No document says if the random clip order is fixed after the review set loads. | The mockups assume that it is fixed: the server makes one order for each reviewer and review set and keeps it. A reload or a later visit shows the same order and position numbers. Proposal for fx8t.31. |
| 13 | "Never puts the 2 clips of a repeat pair next to each other" is a new rule. ADR-0009 section 3 rule 10 asks for random order only. | A mockup cannot show it. fx8t.31 accepts or drops it. A very small review set cannot always obey it. |

## Accessibility notes

Reviewer: `accessibility` agent, 2026-12-13. Method: the agent read the DOM and CSS of the 3 files. It calculated contrast and color vision numbers. It ran its own Playwright (Chromium) scripts on the phone frames: 360 and 320 px, root font size 200 %, forced colors and text spacing. No screen reader ran. The base notes of [fx8t.9](../OtherTongue-fx8t.9/README.md#accessibility-notes) still apply. This section gives only what is new. The mockups are not changed for these findings. The build of the chosen option fixes them.

The group numbers below refer to the first 2-clip mockups. See [Group of 4 (checked after the fix)](#group-of-4-checked-after-the-fix).

**Result: no blocker, 7 majors.** 3 majors apply to all options. 4 apply to option C only. A keyboard or screen reader user can finish each option, if the build fixes the findings.

### What is good

- No accessible name, title or announcement shows a row ID or a hash of a clip, or that 2 clips are the same. No vulgar word appears. `SAMPLE-V1` shows only on the meaning item, not on a clip.
- Play buttons and scales name the clip number. The ends of each scale are in the radio names ("1 (wrong)", "5 (real person)").
- Each state has text or shape, not only color. A chosen answer has a check icon and a thick border. A control that is not ready has a dashed border. Forced colors keeps both.
- The smallest new contrast is 3.96 in light and 3.76 in dark (button border in the open item header, needs 3). New text is 6.1 or more. Warning text is 7.8 or more. Borders of the warning, rule and alert boxes pass.
- With a color vision deficiency, the yellow warning background and the red error background can look almost the same. In the light theme, the color difference (CIELAB Delta E 1976) is 23 with typical vision and 7 with simulated tritanopia. In the dark theme, it is 38 with typical vision and 10 to 11 with simulated protanopia and deuteranopia. Their icons and words differ. Keep them.
- The agent found no target under 48 px in the frames that it measured. No text was clipped with text spacing overrides or at 320 px and 100 % text.

### Findings for all 3 options

- [MAJOR] option-a.html:1483 (B:1451, C:1533): the name of the focused Play button changes to "Stop clip 3" when the clip starts. TalkBack and NVDA can speak this over the start of the clip, and can lower the clip volume. The reviewer can then score a good clip as wrong. Fix: keep one button element and the name "Play clip 3" during playback. A press plays the clip again from the start. Show "Playing" as plain text outside the live region. If the build needs Stop, make it a separate button.
- [MAJOR] option-a.html:2616 (B:2512, C:2590): some actions remove the focused control ("Approve clip 6 instead", "Keep clip 5", "Move back", "Remove approval from clip 5", "Show the items", "Keep them on", "Turn off", "Open the group again"). The build list covers only Save, Skip and verdict (WCAG 2.4.3). Fix: move focus to the verdict group that changed, or to the new heading. When "Turn off vulgar items?" opens, move focus to its heading. "Keep them on" returns focus to the link that opened it.
- [MAJOR] option-a.html:653: at 320 by 640 px and 200 % text, the sticky item header is 126 px for one clip and up to 217 px for a group, in a 435 px scroll area. On the vulgar item it is 252 px in A and 182 px in B and C. `scroll-padding-top` is 120 px, so a focused control can be fully under the header (WCAG 2.4.11, 1.4.10). Fix: make the header static on short screens or with large text, or set `scroll-padding-top` from the real header height.
- [MINOR] All 3 files: questions that are not ready use `aria-disabled` on native radios. A browser still selects them, and the reason is not linked to them. Fix: block the change from click and keys, and add `aria-describedby` to each group.
- [MINOR] option-a.html:2375 (C:2427): "Approve at most one" is plain text. A user who moves by controls misses it until a second approve. Fix: link it with `aria-describedby` to each verdict control of the group.
- [MINOR] All 3 files: "Loading clip 3" is announced, but "ready" is not. The end of a clip unlocks the questions without a message. Fix: announce "Clip 3 is ready" and, after the clip ends, "You can answer now".
- [MINOR] option-a.html:2210 (B:2102, C:2260): the offline banner says "Connect, then tap Play", but Play stays not ready. Fix: make Play ready when the connection returns, or show Retry. Announce the change.
- [MINOR] All 3 files: at 200 % text, తమ్ముడు breaks into 2 lines (తమ్ము and డు), which can read as 2 words. Fix: limit the large Telugu size so that one word fits on one line at 320 px.
- [MINOR] All 3 files: one hidden element is `role="status"` on most screens and `role="alert"` on screen 12. A role that changes is not reliable. Fix: keep 2 regions, one of each.
- [MINOR] All options (a build rule, with no line): loading and media metadata can show a repeat. Do not use native `audio` controls, because they speak the duration. Set no media session title with an ID. Serve each clip by position with `Cache-Control: no-store`, or load all clips in the same way, so a repeat does not load faster.
- [MINOR] All options: a reviewer who cannot hear a clip clearly cannot judge it. Some deaf and hard-of-hearing people are in this group. A weak speaker, silent mode or a Bluetooth delay can also make a good clip sound wrong. Fix: ask before the first audio batch if the reviewer can hear the clips well. Add one help line: "No sound, or the start is cut off? Check the volume and play again. If you are not sure, tap Not sure." Skip and Not sure stay ready, with no penalty text.

### Option A: One full card

- One fixed set of questions. Nothing appears or moves when an answer changes. This is the most predictable page for a screen reader.
- [MINOR] option-a.html:2616: a second Approve is not taken, and "Approve clip 6 instead" changes clip 5 off screen. Fix: end the message with "Two buttons follow". After the move, announce "Clip 6 approved. Clip 5 is now Not approve".
- [MINOR] option-a.html:2359: a group is 8 question groups and a long scroll. Fix: keep the "Clip 5" and "Clip 6" headings, or use the group choice of B.
- [MINOR] option-a.html:3229: "Do not include" is 8 px from Skip in the sticky row. A tremor can hit it. Fix: use the place in B, below the choices. Keep Undo.

### Option B: Verdict first

- A "not approve" needs the fewest questions. The group is one native radio question. The full-screen warning shows nothing else.
- [MINOR] option-b.html:2493: in the group question, each arrow key press moves the approval, swaps the score sections and announces a change (WCAG 3.2.2). Fix: keep the order "scores for clip 5, scores for clip 6" at all times. Only the "you can leave this out" state changes. Announce the move once, after the user stops.
- [MINOR] option-b.html:1555: "Approve" adds 3 questions with no message. Fix: announce "3 questions added" and link the sentence "If you approve..." to the verdict group.
- [MINOR] option-b.html:2219: "Clip 6 is saved as Not approve" shows before Save. It tells the reviewer that the answer is already saved. Fix: "will be saved as".
- [MINOR] option-b.html:2989: the full-screen warning replaces the page. Fix: move focus to its heading, not to "Show the items".

### Option C: Player bar

- [MAJOR] option-c.html:1380: the player bar is after `main` and after all other queue rows. A screen reader or keyboard user must pass each remaining clip to reach Play, which they need first, and then go back (WCAG 2.4.3, 1.3.2). Fix: put the bar in the DOM inside the open item, after the Telugu text, and position it at the bottom with CSS. Put Play above the scales, so the visual order and the focus order agree.
- [MAJOR] option-c.html:1019: at 320 by 640 px and 200 % text, the bar is 345 to 435 px. The scroll area is 90 px after Play, 48 px while loading and 28 px in a group. The verdict buttons are cut off. The short-screen rule at line 1092 does nothing, because `.dock` is not positioned. Fix: with large text or a short screen, put the bar in the scroll area.
- [MAJOR] option-c.html:1655: a tap on a verdict saves. "Not approve" rejects a clip, and Undo is at the top of the next card. TalkBack, tremor and switch users can save a wrong answer (WCAG 3.3.4). Fix: add a Save step as in A.
- [MAJOR] option-c.html:2411: in a group, a radio pair in the card selects which clip the bar saves. The pair can scroll out of view. Buttons are named "Approve 6". The bar has one status line, so the lock text replaces the loading, playing or failed state of each clip. Fix: give each clip its own section with Play, state and verdict. Use the full name "Approve clip 6".
- [MINOR] option-c.html:3017: the closed group reads 3 rows "hidden". Fix: replace them with the count in the warning text.
- [MINOR] option-c.html:3111: Skip and "Do not include" are side by side under the thumb. Fix: as for A.

### Group of 4 (checked after the fix)

The `accessibility` agent checked screens 9 and 10 with Playwright (Chromium), phone light frame, and read the markup.

- No name, attribute or announcement shows a hash, a row ID or a repeat.
- Every play button, scale and verdict names its clip. Option C shows only the number on Play, and the name is "Play clip 5".
- At 360 px, at 320 px, and at 320 px with 200 % text: no horizontal overflow, and no target under 48 px. In B, the closed score sections were opened.
- Text spacing overrides clip nothing. With emulated forced colors, the chosen radio stays clear, with the check icon.
- Focus order: A and B follow the visual order. C still has the player bar after all queue rows (major, above).
- No new color was added. Contrast was not calculated again.
- [MINOR] option-b.html:2248: "Clips 6, 7 and 8 are saved as Not approve" is not linked to the radio group or to "Save all 4". A reviewer who moves by Tab can reject 3 clips and not hear it. Fix: add `aria-describedby` to both, and announce the sentence after a choice.
- [MINOR] option-b.html:2237: no screen shows a skipped clip in a group. Fix: show "Skipped" as text with Undo, mark its radio as not available with the reason, and leave it out of the "Not approve" sentence.
- [MINOR] option-b.html:2549: after the approval moves, "Save all 4" is not ready and no text says why. Fix: show and link "Add the scores for clip 6".
- [MINOR] option-a.html:2430: "Each clip needs a verdict or a skip" does not name the missing clips and is not linked to Save. Fix: name the clips and link the sentence.
- Not tested: TalkBack, NVDA, keyboard moves, real browser zoom, Windows forced colors and a real phone.

### Cognitive load

|                            | A                  | B                | C                          |
| -------------------------- | ------------------ | ---------------- | -------------------------- |
| New content after a choice | None               | Scores appear    | The card changes and saves |
| Group of 2                 | Long, 8 questions  | 3 numbered steps | 2 places to watch, lock    |
| Cost of a wrong tap        | Low                | Low              | High                       |

### Order

1. **Option A: best.** It is the most predictable, and it has a save step.
2. **Option B: close second.** It is shorter and has the better group question. Its page changes need messages.
3. **Option C.** It needs a new focus order, a new layout for large text and a save step.

The agent agrees with the design recommendation: option A with the group choice of B. Also take the place of "Do not include" from B. Then fix the B finding about arrow keys (option-b.html:2493).

### Not tested

- TalkBack on Android 13 and NVDA on Windows 11: speech over the clip, volume lowering, the live regions, and speech of the Telugu text before Play.
- Keyboard-only use in Chrome and Firefox. The controls in the mockups do nothing, so focus moves were not tested.
- Real browser zoom, a real phone with large system text, landscape and short-screen media queries. The 200 % result comes from a root font size in a resized mockup frame.
- `prefers-reduced-motion` and `prefers-contrast` (rules exist, not rendered). Forced colors on Windows (Chromium emulation only, on some screens).
- Telugu glyph shapes by a native reader. Play states of a group that the mockups do not draw.
- axe-core. `qa` writes automated TalkBack, NVDA and Playwright tests with the label `accessibility` at build time: play, answer, second approve, move approval, Undo, offline and warning.
- VoiceOver, JAWS and braille are advisory and were not tested.
