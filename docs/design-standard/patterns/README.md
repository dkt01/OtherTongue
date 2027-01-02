# 8. Patterns

A pattern is a rule for how 2 or more components work together on a task of the learner.

| Pattern | File |
| --- | --- |
| Helpers, the first run, a lesson, draft content, sound, offline, "Report a problem" | This file |
| Motivation elements and the "no pressure" rule in use | [Motivation](motivation.md) |
| The first page, the parts for a person with no account, and the move of the progress into an account | [Use without an account](guest-mode.md) |
| Easter eggs | [Easter eggs](easter-eggs.md) |

## Helpers

A helper is a line or a sound that helps the learner read script text. The learner can hide each helper.

1. **The language skin gives the list of helpers.** Telugu has "Romanization", "English" and "Sound". A language with no new script has no "Romanization". Japanese has "Furigana" and "Romaji" ([outlines](../skins/outlines.md)).
2. Each helper has one [helper switch](../components/actions.md#helper-switch). The switches keep their names on each page.
3. **The choice of the learner applies on each screen.** It is saved on the device. Rules 8 and 9 give the places that do not follow it.
4. The switches are on the pages where the learner studies or answers ([templates](../layout-navigation.md#page-templates)).
5. The order of a word and its helpers is always: script, romanization, meaning, sound.
6. A helper line is smaller and quieter than the script text. The script text is never smaller than its helper.
7. The learner can do each task with each helper off. A quiz question always shows.
8. These places keep a helper line when its switch is off, because the learner checks an answer there: the result of a quiz, the table of words at the lesson end, the name of an audio button, and the result of an Easter egg.
9. A page that shows a helper line and has no switch obeys the choice of the learner. **The lists of the Dictionary are the exception.** The dictionary word list, the search results and a category list always show the romanization and the English meaning. They do not follow the switches "Romanization" and "English". The human decided it on 2026-12-13 ([dictionary spec](../../specs/dictionary.md), decision H13). Reason: the Dictionary is a reference, and a row with only the script is of no use to a learner who cannot read the script yet. In the word list, the romanization also gives the order of the rows. H13 also names the entry page, and this rule does not: the standard gives the entry page the helper switches ([Page templates](../layout-navigation.md#page-templates), rule 2). That difference is open, and this rule does not decide it. The human decides: [D26](../changing-the-standard.md#open-decisions), bead OtherTongue-7gd0.
10. The lesson start says: "You can hide the romanization and the English at any time. A quiz question always shows."

The helper model of Telugu, with its casual romanization, is in [the Telugu skin](../skins/telugu.md#helpers).

## The first run

The first run is light. The app does not force a tutorial.

1. The [first page](guest-mode.md#the-first-page) comes before the first lesson. The person starts without an account, signs in or creates an account.
2. After the first sign-in, and after the first start without an account, the app shows one welcome page: "Before you start", with 3 short facts and 2 buttons, "Start lesson 1" and "Skip to lessons".
3. The 3 facts: lessons are short and each is open; English letters are fine for a typed answer; Help is always at the top of a main page.
4. The learner can see the welcome page again from Help: "Show the welcome page again".
5. The home page of a new learner starts with "Welcome. Your first lesson starts with one word." The next-lesson card says "Start here" and has the first word of the course.
6. **A new learner sees no zero and no empty box.** No day count, no streak, no goal and no due card show. A unit header has the count of its lessons and no progress bar: "4 lessons" ([Unit header](../components/learning.md#unit-header), rule 5).
7. On desktop, the card "Good to know" has 3 facts: each lesson is open, words come back for review, and the app works offline. The card is in the side column. Thus it shows only in a window of 60 rem or more ([Home on desktop](../layout-navigation.md#home-on-desktop), rule 6).
8. **The app tells the learner when a feature shows for the first time**, with one [note](../components/feedback.md#note-for-a-new-feature). It does not use a tour with steps, a pointer on a control or a dialog, except ["What's new"](../components/feedback.md#whats-new). "What's new" is a dialog, by decision of the human (2026-12-25). It shows after an update of the app, not when one feature shows for the first time.
9. **A new learner is a learner who has no lesson that is started, done or reset.** Rules 5 to 7 are for that learner. After the learner starts a lesson, the learner is not new. The kicker of the next-lesson card is then "Next lesson", and a unit header has "0 of 4 done". A day count, a streak, a goal and the due card do not depend on this rule. Each of them shows only when its count is 1 or more ([Motivation](motivation.md#rules), rule 3). The mockups do not say when a learner is not new ([R31](../changing-the-standard.md#open-decisions)).

## A lesson

| Page | Parts |
| --- | --- |
| Lesson start | Kicker ("Unit 3 · Lesson 8 · Speech"), draft banner, title, a preview of the words, facts ("3 new words", "9 steps", "Works offline"), the helper switches, then "Back" and "Start lesson" |
| Step | Step header, draft banner, task, content, helper switches, "Report a problem", then the action bar with "Back" and the main button |
| Result | The same step. The action bar becomes the [result bar](../components/feedback.md#result-bar) |
| Lesson end | Draft banner, the lesson-end drawing, "Lesson complete", the list of gains, the table of words, then "Back to the path" and "Do the lesson again" |

1. The main button has the same place on each step. Its label says what it does: "Start lesson", "Next word", "Check", "Continue".
2. "Back" is left of the main button. Before an answer, the line "Back before you answer counts as a hint." is above the buttons.
3. The learner selects an answer and then presses "Check".
4. A result is "Right" or "Not quite". A lesson has no score, no pass mark, no points, no hearts, no level and no timer.
5. The line below "Lesson complete" is a count: "6 right, 2 to review." It is not a grade. In stage 2, one text can be between the title and this line: "Welcome back." ([Learning](../components/learning.md#welcome-back)).
6. The buttons of the lesson end are there from the start. The learner does not wait for a motion.
7. A done lesson opens a page with its words and the button to do it again. On desktop, in a window of 60 rem or more, that page shows beside the path. Below 60 rem it is a page of its own ([Widths between a phone and a desktop](../layout-navigation.md#widths-between-a-phone-and-a-desktop)).
8. A short review has the same step layout. Its header has "Short review · 4 of 10" and the button "Done for now". Its end has counts only: "Done: 10 items answered". That end also shows the [draft banner](../components/feedback.md#draft-banner) if any step of the review is from a draft lesson ([ADR-0011](../../adr/0011-spaced-repetition-scheduler.md#5-due-reviews-in-a-lesson), "Review session", item 10). In stage 2, the goal line and the day line are 2 more counts of that end ([Lines at an end](../components/learning.md#lines-at-an-end)). The end of a short review never has "Welcome back."
9. After a change of page or step, the focus moves to the title of the new page or step ([Accessibility](../accessibility.md#focus)).

## Draft content

1. A lesson that a native speaker did not check has the [draft banner](../components/feedback.md#draft-banner) on its start, on each step, on its end and on its card of the home page. A tile of the path has the tag "Draft".
2. A dictionary entry or a culture note that is not checked has the tag "Unverified" and a line that says so.
3. The words "Draft" and "Unverified" are fixed terms ([Words](../words.md#fixed-terms)).
4. The draft color is `--c-color-draft`, with a dashed edge and the alert icon. No skin and no festival changes it.
5. Draft content is not hidden and not gray. The learner can use it.

## Sound

1. A sound plays only after a press on an [audio button](../components/actions.md#audio-button).
2. The line below the button names the kind of voice: "Synthetic voice".
3. The helper "Sound" hides each audio button. A step that needs sound has a skip. The lesson start says: "Some steps use sound. Each one has a skip."
4. The app has no sound effects: no sound for a right answer, a wrong answer, a lesson end or an Easter egg.
5. A sound that fails does not block the learner ([Audio button](../components/actions.md#audio-button)).
6. The sound check page is **not in this version** ([Layout](../layout-navigation.md#not-in-this-version)).

## Offline

1. The app works offline. A lesson, a review, the dictionary and a festival day need no network.
2. The app has no "offline" banner and no blocked page. Only the sync state changes: the second line of the place "You", and the [sync panel](../components/feedback.md#sync-panel) in Settings.
3. The words of the sync state do not change: "Synced", "Offline", "All synced at 9:41 AM", "Offline. 3 changes waiting".
4. A page that needs the network says so in its text ("It needs a connection.") before the learner opens it.
5. When the first load fails, the page is an [error block](../components/feedback.md#error-block): "The lessons could not load".
6. When a new version is ready, a [notice](../components/feedback.md#notice) says "Update ready." The learner decides when to reload. After the reload, ["What's new"](../components/feedback.md#whats-new) can show the changes of the new version.

## Report a problem

1. "Report a problem" is the last item of each signed-in page ([Button](../components/actions.md#button), variant "Report"). A person with no account has [a text](guest-mode.md#the-text-in-place-of-report-a-problem) in its place.
2. In a lesson step it is the last item of the part that scrolls, above the action bar. It is not beside "Check".
3. It opens a [sheet](../components/feedback.md#sheet-and-side-panel): a native modal dialog. The form keeps the fields and the texts of the app.
4. The form says where the learner was ("You were on: …"), and what the app sends with the message.
5. The form says that the report is public, before the learner sends it.
6. After the sheet closes, the focus is on "Report a problem" again.

## States of a page

Each page has these states. A design is not complete until each is drawn or has a rule.

| State | Rule |
| --- | --- |
| Loading | [Loading block](../components/feedback.md#loading-block), with a text |
| Empty | A text that says what comes here, and one action. A new learner sees no zero ([The first run](#the-first-run)). Example: "You have no learned words yet. Words that you learn in a lesson come here.", with the button "Show all words" |
| End of a list that a filter makes shorter | After the last row: a text that says what comes here, and the one action that shows the other rows. Example: the end of a learned list in the Dictionary has "Words that you learn in a lesson come here." and the button "Show all words" ([Parts of the word list](../components/content.md#parts-of-the-word-list)) |
| Error | [Error block](../components/feedback.md#error-block), or an error text near the control |
| Offline | The page works. See [Offline](#offline) |
| Draft | See [Draft content](#draft-content) |
| Search | The status line says what matches. If words outside the filter match, the button "Show all words" is the next step |

The [dictionary word list](../components/content.md#states-of-the-word-list) has each of these states, with its look.
