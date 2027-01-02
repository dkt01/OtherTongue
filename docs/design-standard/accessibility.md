# 13. Accessibility

The target is WCAG 2.2 level AA, in the light theme, the dark theme and with forced colors. Some rules of this project are stricter than WCAG. The `accessibility` agent reviews each design bead and each build PR.

This chapter collects the rules and the checks. A rule that belongs to one topic is in the chapter of that topic, and this chapter links to it.

## Rules

| Topic | Rule | Owner chapter |
| --- | --- | --- |
| Text contrast | 4.5:1 or more for each text, at each size. The standard has no exception for large text | [Color](color/README.md#contrast-rules) |
| Contrast of marks | 3:1 or more for an edge of a control, an icon that carries meaning, a progress fill and the focus ring | [Color](color/README.md#contrast-rules) |
| Color alone | No state has only a color. Each has words, an icon or an edge style | [Principles](principles.md) |
| Target size | 44 by 44 CSS px or more. 48 px in the native speaker review portal (the Portal template). One exception: a key | [Components](components/README.md#rules-for-each-component), [keys](components/input.md#the-height-of-a-key) |
| Focus ring | An outline of 3 px with a gap of 2 px, in `--c-color-focus` | [Color](color/README.md#the-focus-color-is-core) |
| Text size | Each page works at 200% text. No sideways scroll at 320 px with 100% text, and at 360 px with 200% text | [Layout](layout-navigation.md#small-windows-and-large-text) |
| Script text | Larger than Latin text, with more line height. A word is never split. A word at 200% text is never smaller than at 100% text | [Type](type.md#script-type) |
| Motion | Nothing moves with reduced motion. Nothing flashes. No motion loops without end | [Motion](motion.md#reduced-motion) |
| Forced colors | Each page is correct with a Windows contrast theme | [Color](color/README.md#forced-colors) |
| Sound | No sound plays by itself. No sound effect. Each sound step has a skip | [Patterns](patterns/README.md#sound) |
| Time | No task has a time limit | [Principles](principles.md#the-no-pressure-rule) |
| Language of text | Each text of the language has its `lang`. Romanization has the `Latn` tag | [Type](type.md) |

## Focus

1. Each control takes the focus with the keyboard, in the DOM order. The DOM order is the visual order. There are 3 exceptions ([Page templates](layout-navigation.md#page-templates), rule 4). 2 of them are text that takes no focus. The first is the tags of a [dictionary result](components/content.md#dictionary-result) (its rule 4). The second is the message after the field of a [typed answer](components/input.md#typed-answer) in a narrow form (its rule 5). The third is a control. On a tracing step, "Done" takes the focus before "Back", and "Back" shows to the left of "Done" ([lessons spec](../specs/lessons.md), section 11, rule 4).
2. The focus ring shows with `:focus-visible`. No component removes the outline.
3. **No part covers the control that has the focus** (WCAG 2.4.11). A pinned bar is beside the part that scrolls, not on top of it. The page has a `scroll-padding-bottom` for the keyboard panel ([Pinned parts](layout-navigation.md#pinned-parts)). The letter heading of the dictionary word list is pinned on top of the list. A row that gets the focus stops below the pinned heading, and its focus ring is fully in view. A pinned heading button that gets the focus does not move the list (Pinned parts, rule 9, which also gives one method).
4. **After a change of page or step, the focus moves to the title of the new page or step.** The title is then fully in view, also at 200% text. Do not use `preventScroll` for this focus, unless the code then scrolls the title into view. Rule 12 has the one exception: a main page that shows again at a saved position where no part of its title shows.
5. **When a result shows, the focus moves to the heading of the result.** The heading is an `h2` with `tabindex="-1"`. The result is not in a live region.
6. **After "Next word" and "Back" in a "new words" step, the place of the focus depends on the bars.** This rule is for a press that changes the word and not the step. In the 2 cases, a polite status line says the new word ([Word card](components/learning.md#word-card), rule 4). [R33](changing-the-standard.md#decisions-of-the-designer-for-review) records the second case for the review.
    - **The bars are pinned.** The focus stays on the button that the learner pressed. Only the content scrolls, so the button stays fully in view. The content scrolls only if a part of the step dots or of the new word is out of view.
    - **The bars are not pinned.** The focus moves to the new word, and the browser brings the word into view. Reason: the action bar is after the content, and a large word card and the action bar can be too high for one screen. With the focus on the button, the new word can then be above the view.
    - The word is text and not a control ([Word card](components/learning.md#word-card), rule 1). It has `tabindex="-1"`, so the Tab key does not stop on it. It takes the focus only in the second case. After a press with the keyboard, it then has the focus ring of rule 2.
    - While the bars are pinned, the button that the learner pressed can go away when the word changes. The focus then goes to a button that is in the action bar. Example: after "Back" to the first word of the first step, the action bar has no "Back", and the focus goes to "Next word".
    - A new word can change the buttons, and the bars can then be too high to stay pinned ([Pinned parts](layout-navigation.md#pinned-parts), rule 1). The press then has the result of the second case: the focus moves from the action bar to the new word. Only the press has this result. A later change that makes the bars not pinned does not move the focus. Example: the learner turns the phone after the press, and the bars are then not pinned. The focus stays where it is.
    - A Playwright test does the 2 cases in Chromium (`apps/web/e2e/word-step.spec.ts`). The bars are not pinned at 320 by 480 px with 200% text. No person tested the second case with a screen reader ([Not in this version](#not-in-this-version)).
7. When a sheet opens, the focus goes into the sheet. When it closes, the focus goes back to the control that opened it. If no control opened it, the focus goes to the title of the page below, and rule 4 applies to that title. The focus never goes to the body element. Only ["What's new"](components/feedback.md#open-and-close) opens with no press of a control.
8. After "Close" on the festival notice, the focus goes to the title of the next-lesson card. If the page has no such card, the focus goes to the `h1` of the page ([The notice](festivals.md#the-notice), rule 2).
9. A press on a key of the on-screen keys does not move the focus from the text field.
10. An Easter egg never moves the focus.
11. The [dictionary word list](components/content.md#dictionary-word-list) has these focus rules:
    - A jump to a letter moves the focus to the heading button of that letter.
    - When the sheet "Go to a letter" closes with no jump, the focus goes back to the heading button that opened it. The list does not move.
    - A change of the check box does not move the focus, and the page does not scroll. The same applies to a change of the search field ([Search field](components/input.md#search-field), rule 5).
    - The [dictionary spec](../specs/dictionary.md) has the other focus rules of the list, in its sections 16.4 to 16.6: the arrival, "Show all words", "Try again" and the return from a word.
12. **A main page that shows again shows the part that it showed before.** A main page is a page with the place navigation. The rule applies after "Back", after "Forward" and after a reload. It applies while the bars are pinned and while they are not. The human has not approved this rule ([R28](changing-the-standard.md#decisions-of-the-designer-for-review)).
    - After a reload, the focus does not move.
    - After "Back" and "Forward", the page gives the focus as it did before this rule. The focus goes to the title of the page (rule 4). Or it goes to the control that the learner used to leave the page, for example the row of a word ([dictionary spec](../specs/dictionary.md), section 11.3, rule 10). The page then goes to its saved position.
    - If a part of the control that has the focus shows at that position, the control keeps the focus. It comes fully into view, with the smallest scroll. This applies to the title and to each other control.
    - If no part of that control shows at that position, `main` takes the focus. The page stays at the position. For a title, this is the one exception to rule 4. For the row of a word, the learner scrolled away from the row before they left the page. The page does not go back to that row.
    - While `main` has the focus, it has the name of the page: its `aria-labelledby` refers to the `h1`. Thus a screen reader says which page shows again. `main` keeps the name while the window of the app does not have the focus. The focus is on a part that is in view, and it is not on the body element.
    - Each history entry of a main page has a saved position, also when the learner did not scroll the page. The app saves the position at 4 times: when a scroll stops, when the learner clicks, a short time after the entry shows, and when the page goes away. Thus a page that the learner left at its top shows its top again.
    - A page that the learner opens with a place or a link is a new history entry. It does not go to a saved position, and it starts as rule 4 says. This also applies when the page shows its loading blocks first and its content later. The app saves a first position for the new entry in that time, and that position is not one to return to in the same visit.
    - The learner wins. A key, a wheel, a touch that moves, a press of a pointer or a click ends the return to the position. A click with no press of a pointer also ends it, because assistive technology can send such a click. The return also ends when another page shows with no click, and when the content of the page is complete. A new address does not end the return if the history entry keeps its saved position: the page is the same.
    - After the return ends, a move of the focus to a title brings that title into view, as rule 4 says. The page does not go back to the position.
    - The position is a distance from the top of the page, in px. For the [dictionary word list](components/content.md#dictionary-word-list), the [dictionary spec](../specs/dictionary.md) asks for the row of a word and not for a number of px (its section 16.5). The list keeps its place in the history entry: a row, and the distance of that row from the top of the part in view. It writes the place each time the code of this rule saves a position. That code asks the list where its place is, and moves the page there (bead OtherTongue-cdta.73.9).
    - A Playwright test checks this rule on a phone, while the bars are pinned and while they are not, in Chromium, Firefox and WebKit (`apps/web/e2e/places.spec.ts`).
13. "Check" can give only a message. On a step with the on-screen keys, the focus is then in the answer field, and the message is directly after the field ([Typed answer](components/input.md#typed-answer), rule 5). On a step with no on-screen keys, a press on "Check" with no answer keeps the focus on "Check" ([Off](components/README.md#off), rule 1). The [retype after a miss](components/feedback.md#retype-after-a-miss) has its own table for the focus.
14. **A result of the action that opened a page is the description of the title** (`aria-describedby`). The [status region of an end](components/learning.md#the-status-region-of-an-end) keeps its own rule. The title takes the focus, so a screen reader says the title and then the result. Such a result is not a live region: a region that has its text when the page shows can stay unsaid (WCAG 4.1.3). Examples: the [result page](patterns/guest-mode.md#the-result-page) and the first page after a delete. A test can show that a description stays unsaid. Then use a status region that is empty in the first render, and put the text in it after the focus moved. Do not use the 2 methods together.

## Structure for a screen reader

1. Each page has one `main` landmark, one `h1` and a unique page title.
2. The first link of each page is "Skip to main content". "Skip to places" is there when the place bar is not pinned.
3. The place navigation is a `nav` with the name "Main". The current place has `aria-current="page"`.
4. A list is a list. A table of words is a table, and it keeps its roles when it becomes a list of blocks.
5. A decoration has `aria-hidden="true"`: a motif, a festival drawing, the "done" mark of a tile, the line of the path, an icon beside its words.
6. A live region is polite (`role="status"`). A lesson has no assertive live region. The exception is an error outside a lesson that the learner must know at once: its text is an alert (`role="alert"`). The standard names 3 such errors. The first is a part of a page that cannot load ([Error block](components/feedback.md#error-block), rule 6). The others are the storage message of [the first page](patterns/guest-mode.md#the-first-page) and a failed [delete](patterns/guest-mode.md#delete-my-progress) of a guest.
7. A word that the learner must read is text. It is never an image and never only a name of a control.
8. The name of a control starts with the words in view ([Words](words.md#text-for-a-screen-reader)). The one exception is a letter control of the dictionary word list: its name starts with the word "Letter", and the words in view follow in their order ([Letter heading](components/content.md#letter-heading), rule 1).
9. A script quiz can give letter names in English for a screen reader: the setting "Quiz letters as names". The standard does not change it.
10. **A question never gives its answer to a screen reader.** In a recognition question and in a listening question, no accessible name, no alt text and no status line holds the answer. The name of an audio button in such a step is neutral: "Play audio", or "Play audio, item 4" ([Audio button](components/actions.md#audio-button)). The one exception is the letter names of the setting "Quiz letters as names" (rule 9). With that setting on, the names are the accessible text of a script quiz before the result ([ADR-0010](../adr/0010-lesson-and-quiz-format.md#5-quiz-types), section 5, rule 13). The build keeps them. If a screen reader user cannot do the question in this form, the step gives an equivalent exercise that needs no sight. Or it gives a skip with no penalty.

## Checks for each component

A component is complete when each answer is "yes".

1. Does it use only tokens?
2. Does each text pair of the component have a number in [the pair list](color/pairs.md#the-list)?
3. Is each target 44 px or more, at 100% and at 200% text?
4. Is the focus ring fully in view on each surface where the component can be?
5. Does each state have a sign that is not a color?
6. Is the component correct in the dark theme?
7. Is it correct with forced colors: each edge in view, the current item marked, no text lost?
8. Is it correct with reduced motion?
9. Does it grow with 200% text and with the text spacing of WCAG 1.4.12, with no cut text and no script word that gets smaller?
10. Does it hold a long script word, and a script with a line height of 2?
11. Does a screen reader get its name, its role and its state?
12. Does it work with the keyboard only?

## Tests

The build must have these tests. Not each one exists today. Tests 1 to 8 and test 11 are for CI. Tests 9 and 10 need a Windows computer and a phone ([building.md](../building.md#screen-reader-tests)). A design bead names the tests that its screens need.

1. **Contrast:** the check of the pair list for each skin and each theme, in CI ([Recipe](color/recipe.md#what-the-build-must-test)).
2. **Reduced motion:** a Playwright test with `reducedMotion: 'reduce'` walks the first lesson. It finds no animation that changes `transform`.
3. **Forced colors:** Playwright with `forcedColors: 'active'`, and Chromium started with `channel: 'chromium'`. The test runs in the light theme and in the dark theme. It gets the dark theme in 2 ways: from the theme of the device (`prefers-color-scheme: dark`) and from `data-theme="dark"`.
4. **Split words:** a check for a script word on 2 lines at 320 px, at 360 px, and at 200% text.
5. **Sideways scroll:** no page scrolls sideways at the sizes of [Small windows and large text](layout-navigation.md#small-windows-and-large-text).
6. **Axe:** each page has no violation of the WCAG 2.2 AA rules of axe-core.
7. **Script word size at 200% text:** for each script word of a page, the font size at 200% text is not less than the font size at 100% text. The test runs at 320 px, 360 px and 1280 px ([Type](type.md#large-text-and-200)).
8. **Keyboard only:** Playwright journeys with the keyboard only, in Chromium and in Firefox. Each control of the screen takes the focus and works, and the focus ring is fully in view.
9. **NVDA:** on Windows 11, `npm run test:sr:nvda`. The tests are in `apps/web/screenreader/nvda/`.
10. **TalkBack:** on Android 13 over ADB, `npm run test:sr:talkback`. The tests are in `apps/web/screenreader/talkback/`.
11. **Key glyph width at 200% text:** no key glyph is wider than its key at 200% text, and no key glyph is smaller than at 100% text. The test also measures each key label that holds a word, such as "ZWNJ", "ZWJ" and "Space". It runs at 320 px and 360 px, in Chromium and in Firefox ([Input](components/input.md#rules)).

### Tests for pinned parts

A Playwright test runs 4 times. Run 4 is a phone on its side, and it opens only the Dictionary (rule 5).

| Run | Text size | Viewport |
| --- | --- | --- |
| 1 | 100% | 360 by 553 px |
| 2 | 130% | 360 by 740 px |
| 3 | 200% | 360 by 740 px |
| 4 | 100% | 740 by 360 px |

1. Each of the runs 1 to 3 opens the home page, a quiz step, a result and a typed answer.
2. On each page, the test measures the height that is not below a pinned or sticky part. The test fails if this height is less than 50% of the viewport height. For the typed answer the limit is 30%.
3. In run 1, the test also fails if the place bar of the home page is not pinned.
4. On the typed answer, the test moves the focus with Tab through each control. It fails if a part of the control that has the focus is under the keyboard panel. It checks the rectangles, and it does a hit test at the center of the control.
5. Each of the 4 runs opens the Dictionary with a word list of 20 words or more, and it scrolls into the list. Rule 2 applies, and a pinned letter heading counts as a pinned part. The test runs in Chromium and in Firefox ([Pinned parts](layout-navigation.md#pinned-parts), rule 9).
   - The test moves the focus with Tab and with Shift+Tab through the rows and the heading buttons of 2 letters.
   - It fails if a part of the control that has the focus, or a part of its focus ring, is under a pinned letter heading. It checks the rectangles, and it does a hit test at the center of the control.
   - It fails if the list moves when a pinned heading button gets the focus with Shift+Tab. The scroll position must be the same before and after.
   - In run 1 it also fails if the letter heading is not pinned.
   - In each run it fails if the letter heading is pinned while a bar is not.

## Not tested

The mockups were checked with scripts and by the `accessibility` agent, in 3 reviews of bead OtherTongue-cdta.1 ([Accessibility notes](../../design/OtherTongue-cdta.1/README.md#accessibility-notes)). The agent reviewed this standard and its reference page in panel run 1 of PR 490 (2026-12-23). No person tested them with NVDA, TalkBack, VoiceOver, a braille display, a real phone, Firefox or Safari. The focus order of a real build is not tested. Each build PR must say which of these it tested.

## Not in this version

| Part | State |
| --- | --- |
| A palette variant for `prefers-contrast: more` | Not in this version: the standard adds no palette variant. The palette has 4.5:1 or more for text, and forced colors gives a high-contrast look. The rule that the keys have today stays: with `prefers-contrast: more`, the edge of a key is 2 px ([keyboard spec](../specs/keyboard.md), section 7.4). Decision of the designer: [R2](changing-the-standard.md#open-decisions) |
| "Next word" and "Back" with a screen reader, while the bars are not pinned | Not tested. The status line changes, and then the focus moves to the new word ([Focus](#focus), rule 6). A screen reader can then say the word 2 times, or it can cut off the text of the status line. Bead OtherTongue-cdta.69 has the tests with NVDA and TalkBack |
| The button "Helpers" for large text | Not drawn: [L4](changing-the-standard.md#open-decisions) |
| 320 px with 200% text | Some boxes scroll sideways ([Layout](layout-navigation.md#small-windows-and-large-text)). The festival notice has its rule for this size ([The notice](festivals.md#the-notice), rules 7 to 9) |
| `ruby` text (Japanese) with a screen reader | Not tested. The build must test it with NVDA, VoiceOver and TalkBack before Japanese ships |
| Right to left | Not drawn ([Layout](layout-navigation.md#not-in-this-version)) |
| A switch "Reduce motion" in the app | Not in this version: [D7](changing-the-standard.md#open-decisions) |
| A test with users of the logo tile as the language button | Necessary before a second language ships |
