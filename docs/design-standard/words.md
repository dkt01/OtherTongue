# 12. Words in the interface

This chapter is the guide for the text that a learner reads in the app. The guide for project documents is [writing-guide.md](../writing-guide.md). The 2 guides agree: plain words, short sentences and American spelling.

The standard does not own the text of the language (a word, a meaning, a romanization, a culture note). That text is content. A native speaker verifies it.

## Voice

The voice is a calm adult who knows the language and respects the learner.

1. **Say what is true and what to do next.** "Your progress is safe on this device. Connect to the internet, then try again."
2. **Short sentences with plain words.** One fact in each sentence. No idiom, because many learners read English as a second language.
3. **Speak to the learner as "you".** The app does not say "I". It says "we" only for a suggestion of the course: "the lesson that we suggest".
4. **No exclamation mark.** The mockups have none. A right answer is "Right". A lesson end is "Lesson complete".
5. **No praise that the app cannot know is true.** Do not write "Great job", "Perfect" or "Amazing". Say what the learner did: "3 new words are now in review".
6. **Never blame the learner.** A wrong answer is "Not quite". An error says what occurred and what to do. The app does not say "Oops" or "Sorry".
7. **No pressure** ([principles](principles.md#the-no-pressure-rule)): no "Do not miss", no "Only 2 left", no "You lost", no "Keep it up".
8. **No message about what the learner did not do.** "Nothing happens when you miss the goal."
9. **Say where a value is saved** when the learner changes a setting. A setting that stays on the device says: "Saved on this device." A setting that syncs says: "Saved with your progress." It does not say "Saved on this device.", because the value is then also on each other device of the learner. The 2 settings that sync are "Daily goal" and "Show the day count" ([Motivation](patterns/motivation.md#stage-2), rule 8). The second text is a decision of the designer ([R15](changing-the-standard.md#open-decisions)).
10. **Say what a control hides or removes** before the learner presses it: "Sign out. Removes your data from this device."
11. **No claim about the learner or the culture as a whole.** "Many Telugu families celebrate …", not "Telugu people celebrate …" and not "Happy Sankranti" to the learner.
12. **No jargon.** Write "items due", not "SRS queue". Write "the keyboard of your device", not "IME".

## Form

1. **Sentence case** for each title, button and label: "Open next lesson", "Report a problem". A kicker is upper case through the style sheet, not in the text.
2. **A button is a verb with its object:** "Start lesson", "Review 10 items now", "Show all words". "Back", "Check", "Continue", "Close" and "Skip" are the short forms.
3. **A link or a way back names the page that it goes to:** "Back to the path", "About Sankranti".
4. **Digits for each number:** "3 new words", "Step 5 of 9". The app does not write a number as a word.
5. **Counts with their noun:** "12 items due", "4 of 4 done". A count with 1 has the singular: "1 learned word".
6. A sentence ends with a full stop. A title, a button, a label and a tag have none.
7. The middle dot " · " separates short facts in one line: "Unit 3 · Lesson 8 · Speech".
8. A busy text ends with the character "…": "Sending…", "Loading your lessons…".
9. Quotation marks around a name of a control or an answer are curly: “mother”.
10. A text of the language in an English sentence has its `lang`, and its romanization and meaning follow it: "అవును, avunu, yes".
11. A date in a text is a local day of the device.

## Fixed terms

Use each term for one thing only. Do not use a second word for the same thing. The terms are the words of the mockups and of the app today. The last column is a proposal of the designer.

| Term | Meaning | Do not write |
| --- | --- | --- |
| Learn, Script, Dictionary, You | The 4 places | Home, Course, Alphabet, Profile, Account |
| Help, Settings | The pages | FAQ, Preferences, Options |
| unit, lesson, step | The parts of the course. A unit has lessons. A lesson has steps | chapter, level, module, exercise |
| the path | The list of the tiles of a place | map, tree, journey |
| Next | The tag of the lesson that the app suggests | Current, Up next, Locked |
| Done, Not started, "Started, not finished" | The states of a lesson. "Started, not finished" is one term, with its comma. It is the state of a lesson that the learner started and did not complete ([Word tile](components/learning.md#word-tile), rule 10) | Completed, Passed, Finished, New, In progress |
| Lesson complete, Unit complete | The titles of an end | Congratulations, You passed |
| Right, Not quite | The 2 results of an answer | Correct, Wrong, Incorrect, Oops |
| Check, Continue, Back, Next word | The actions of a step | Submit, Previous |
| Continue without typing | The way on while a [retype](#retype-texts) is open | Skip, Give up, Skip typing |
| review, item, items due, in review | A word, a letter, a phrase or an example that the learner answered comes back as an item. Thus "item" is the term for each kind of thing that is in review. An item is due when its time comes | flashcards, overdue, backlog, to do |
| Short review, Done for now | The review that starts from the due card, and its way out | Practice session, Quit, Give up |
| Romanization, English, Sound | The 3 helpers of Telugu | Transliteration, Translation, Audio |
| Draft | A lesson that a native speaker did not check | Beta, Unreviewed |
| Unverified | A dictionary entry or a note that a native speaker did not check | Unconfirmed, Draft (for an entry) |
| Learned, learned words | A word that the learner has in review. "Learned" is the tag of such a word in a list of the Dictionary. The check box is "Only learned words" | Known, Mastered, Studied, Done (for a word), My words |
| A to Z | The order of the dictionary word list, in the status line | Alphabetical, Sorted, A–Z |
| Go to a letter | The action of a letter heading in the dictionary word list, and the title of its sheet ([texts](#texts-of-the-dictionary-word-list)) | Jump, Index, Go to, Alphabet |
| Synthetic voice | A sound that a machine made | AI voice, TTS |
| Synced, Offline | The 2 short sync states | Saved (for sync), No connection |
| Report a problem | The way to send feedback | Feedback, Contact us, Bug |
| What's new | The sheet with the changes of a release, and its row in Settings ([texts](#whats-new-texts)) | Release notes, Changelog, Updates |
| Culture notes, Festival today, Festival look today | The parts of the festival feature. For an "expected" date, the terms are "Festival about now", "Festival look about now" and the tag "About now" ([The notice](festivals.md#the-notice), rule 5) | Holidays, Events, Theme |
| days practiced | The day count of stage 2: the count of the days with practice. A missed day does not change it. It is not the streak, which is a different count with the term "in a row" ([the streak](#the-streak)) | streak, in a row |
| in a row | The streak: the count of the practice days in a row, up to today. The words follow the number, and the number follows the days practiced: "12 days practiced", then "5 in a row". A sentence that explains the count says "the days in a row" | streak, day streak, Day 1, consecutive days, chain |
| sign in, sign out, create an account | The account actions | log in, log out, register, sign up |
| without an account | The use of the app by a person who has no account. The documents say "guest", and the app never shows that word ([texts](#texts-of-guest-mode)) | guest, anonymous, local mode |
| This device | The device that the person uses now. The second line of "You" of a person with no account has this name. The [Settings group](components/content.md#settings-group) for the settings of the device has it too | Local, offline (for this) |
| add, discard | The 2 answers of the question about progress that is not in an account | merge, import, keep, remove |
| Delete my progress | The action that removes the progress of a person with no account | Reset, Clear, Erase |

In the row of the lesson states, do not write "Finished" for a done lesson. The term "Started, not finished" keeps its word "finished".

The text "Draft lesson, not yet checked by a native speaker" belongs to [ADR-0012](../adr/0012-alpha-mode-draft-lessons-and-draft-audio.md). The texts of "Report a problem", of the review portal and of the sync states are the texts of the app today. A design bead does not change them.

A new term enters this table in the PR that adds it.

### The streak

The streak is a count of practice days in a row. The human decided that the app shows it ([D3](changing-the-standard.md#answered-decisions)), and selected its design ([L8](changing-the-standard.md#answered-decisions)). "Streak" is the word of the documents. The app never shows that word. The fixed term in the app is "in a row", after the days practiced (the table above). The rules of the voice apply to each text of the streak. Thus no text says that a streak ended, and no text says "Keep it up" or "Do not miss" ([Motivation](patterns/motivation.md#the-streak)).

1. The number of the streak has no noun of its own. It takes "days" from the days practiced before it. Thus "5 in a row" is never in view, and never in a text for a screen reader, without the days practiced before it.
2. A count of 1 is "1 in a row". This is the regular form. The app does not write "Day 1" or "first day".
3. In one line, the middle dot is between the 2 facts: "12 days practiced · 5 in a row" (rule 7 of [Form](#form)). For a screen reader, a comma is in the place of the dot: "12 days practiced, 5 in a row".
4. The exact texts are in [Texts of the day counts and the daily goal](#texts-of-the-day-counts-and-the-daily-goal).

## Retype texts

These are the texts of the [retype after a miss](components/feedback.md#retype-after-a-miss). "Retype" is the word of the documents. The app does not show it.

| When | Text |
| --- | --- |
| Label of the field | "Now type the right answer" |
| The result of a `recall` step, if the target has other spellings | "Also accepted: kalu." The text gives each casual romanization of the target after the first one, with a comma between them. The spellings have `lang="te-Latn"` |
| No match, the result has differences | "That does not match." Then one sentence for each difference, as in the result: "Akshara 3: you typed మ, expected ను." Each akshara has `lang="te"`. A space is the word "space" |
| No match, the result has no differences (English letters, or Telugu and English letters together) | "That does not match. Compare it with the answer above." |
| The spelling is another word | "That spelling is another word." |
| English letters on a typing step | "This step takes Telugu letters only." The language skin gives the name of the script |
| Empty field, first and second check | "Type an answer." |
| After the third check with no match | "You can continue." It follows the reason. An empty field has no reason, so this is then the only text |
| Right | "That is right." |

No text gives the number of tries, says "try again" or blames the learner.

## What's new texts

These are the fixed texts of ["What's new"](components/feedback.md#whats-new) and of its row in Settings ([Settings group](components/content.md#settings-group)).

| Where | Text |
| --- | --- |
| Title of the popup. It is also the accessible name of the dialog | "What's new" |
| Heading of a release | "Version 0.1.0-alpha.3": the word "Version", then the version of the release text, as the data file has it. It has no "v", no date and no name of a release |
| Button of the bar | "Close" |
| Main button at the end | "Close" |
| Line for older releases | "You can read older changes in Settings, under “What's new”." |
| Row in Settings: the name | "What's new" |
| Row in Settings: the hint | "The changes in each version of the app." |
| Row in Settings: the button | "Show what's new" |

1. The apostrophe in "What's new" is the straight one (U+0027), in each of these texts. The check of the release texts permits the same character, and no curly apostrophe ([spec](../specs/whats-new.md), section 2, rule 5 of the check).
2. The quotation marks in the line for older releases are curly, because they are around the name of a row (rule 9 of [Form](#form)).
3. The text of a change is not a fixed text. The data file gives it, and the spec has its rules and its check. It is a text of the app, so the [Voice](#voice) and the [Form](#form) apply: digits for each number, no exclamation mark and no jargon.
4. No text of the popup says how many releases the learner did not see, or how long the learner was away.

## Texts of the Festival dates row

These are the fixed texts of the row "Festival dates" of Settings ([Settings group](components/content.md#settings-group)).

| Where | Text |
| --- | --- |
| Row in Settings: the name | "Festival dates" |
| Row in Settings: the hint | "The 2027 dates of moving festivals come from Telangana G.O.Rt.No.1743 (28 November 2026), Andhra Pradesh G.O.Rt.No.2231 (30 November 2026) and Government of India F.No.12/2/2023-JCA (16 July 2026)." |

1. The hint names the orders that the date rows of the app cite. A new year of rows changes the hint. A PR that changes it changes this table.

## Texts of the review line and the table of words

These are the texts of 2 parts of a lesson end. The review line is the first line of the [list of gains](components/learning.md#list-of-gains). The [table of words](components/content.md#table-of-words) is below that list. Each text has a noun for the kind of its items. The numbers are examples.

| The items of the list | Review line | With a count of 1 | Caption of the table | First column head |
| --- | --- | --- | --- | --- |
| Each item is a word | "3 new words are now in review" | "1 new word is now in review" | "Words in this lesson" | "Word" |
| Each item is a letter | "3 new letters are now in review" | "1 new letter is now in review" | "Letters in this lesson" | "Letter" |
| Each item is a phrase | "3 new phrases are now in review" | "1 new phrase is now in review" | "Phrases in this lesson" | "Phrase" |
| The list has 2 kinds or more, or each item is an example | "3 new items are now in review" | "1 new item is now in review" | "Items in this lesson" | "Item" |

1. **The record of an item gives its kind.** The ID of an item does not give it: the ID of a phrase has no mark of its kind. A form has the kind of its lexeme. Thus a form of a phrase is a phrase. 3 kinds have a noun:
   - **A letter** is a script item: a lexeme with `part_of_speech` `akshara` ([lessons spec](../specs/lessons.md), section 3). A vowel sign, the anusvara and a doubled consonant are also script items, so each of them is a "letter" in these texts. The app has the same noun in 2 other texts. The Script place has the heading "Letters" above the list of the script items of its lessons. A quiz whose choices are all script items in Telugu script has the task "Choose the letter", or "Listen, then choose the letter".
   - **A phrase** is a lexeme with `part_of_speech` `phrase`, for example "What is your name?".
   - **A word** is each other lexeme. A numeral is a word. For example, `te-digit-1` is a numeral whose script is one digit. The lessons spec has the same limits in its part "Decodable words".
2. **An example record has no noun of its own.** An example can be a sentence or a shorter text. Thus the app does not call it a sentence. A list that has an example record is "items", also when each item of the list is an example.
3. **A list with 2 kinds or more is "items".** 2 words and 1 letter are "3 new items". 1 phrase and 2 words are "3 new items". "Item" is the term for each thing that is in review ([Fixed terms](#fixed-terms)).
4. A count of 1 has the singular of its noun, and "is" in the place of "are" (rule 5 of [Form](#form)). The caption has no count. Thus it has the plural also for a table with 1 row. The column head has the singular.
5. **Each part names its own list.** The review line names the items that this run put into review. The caption and the column head name the rows of the table. Thus the 2 parts can have different nouns at one lesson end. An example is a lesson with 2 new letters and 1 new word, for a learner who has the word in review already. The review line is "2 new letters are now in review". The caption is "Items in this lesson", and the column head is "Item".
6. The column heads "Romanization" and "Meaning" are the same for each kind.
7. **The rule is for these 2 parts only.** This version does not change 2 other sets of texts, and they say "word" for each kind. The first set is the texts of a "new words" step: "New words", "Word 2 of 3" and "Next word". Bead OtherTongue-6l7.189 changes the texts of a step whose items are letters, so that they say "letter". The second set is one fact of the lesson start: "3 new words" (`StartScreen.svelte`). Bead OtherTongue-6l7.277 changes that fact, so that it names the kind of the new items. That bead also records the decision for the step texts of a phrase lesson. The names in the documents do not change with the kind: "table of words", "word card" and "word list".
8. **The human has not approved 2 sets of these texts** ([R29](changing-the-standard.md#open-decisions)). The first set is the review line for a phrase. The second set is each caption and each first column head for letters, for phrases and for "items".

**The app today differs from this table in 1 point.**

- **The table has the caption "Words in this lesson" and the column head "Word" for each kind.** Bead OtherTongue-cdta.116 gives the caption and the column head the noun of the kind of the rows ([L10](changing-the-standard.md#open-decisions)).

The review line of the app has each text of the column "Review line". Since version 24 of the standard, the app reads the kind of an item from its record (bead OtherTongue-cdta.57). Before, it read the kind from the ID, and a phrase was a "word".

## Texts of the day counts and the daily goal

These are the fixed texts of the stage 2 parts ([Day count and daily goal](components/learning.md#day-count-and-daily-goal)). The numbers are examples. The last column gives the text for a count of 1, where it differs.

| Where | Text | With a count of 1 |
| --- | --- | --- |
| Day chip: the days practiced | "12 days practiced" | "1 day practiced" |
| Day chip: the streak | "5 in a row" | "1 in a row" |
| Day chip: the text for a screen reader | "12 days practiced, 5 in a row". Before the next practice: "12 days practiced" | "1 day practiced, 1 in a row" |
| Goal chip: in view, and the text for a screen reader | "14 of 20 answers today" | "1 of 20 answers today" |
| "Today" card: the title | "Today" | |
| "Today" card: the goal row | "14 of 20", then "answers today" | "1 of 20", then "answers today" |
| "Today" card: the day row | "12 days", then "practiced", then "5 in a row" | "1 day", then "practiced", then "1 in a row" |
| "Today" card: the last line | "44 items in review · 21 of 127 lessons done" | "1 item in review · 1 of 127 lessons done" |
| An end: the goal line | "22 answers today. You reached your goal of 20." The first sentence is bold | The least goal is 10, so this line has no count of 1 |
| An end: the day line | "12 days practiced · 5 in a row". The first fact is bold | "1 day practiced · 1 in a row" |
| An end: the status region | "12 days practiced, 5 in a row" | "1 day practiced, 1 in a row" |
| A lesson end after 7 or more missed days | "Welcome back." | |
| The note for the new feature | "New: days practiced. The count at the top shows the days on which you practiced, and the days in a row. You can hide it in Settings." The first sentence is bold | |
| Settings: the name of the group | "Motivation" | |
| Settings: the name of the first control, and its 4 choices | "Daily goal". "Off", "10 answers", "20 answers", "30 answers" | |
| Settings: the hint of "Daily goal" | "Counts the answers that you give each day. Nothing happens when you miss the goal. “Off” hides the goal at the top, on the “Today” card on desktop, and at the end of a lesson or a short review. Saved with your progress." | |
| Settings: the name of the second control | "Show the day count" | |
| Settings: the hint of "Show the day count" | "Counts the days on which you answered 1 item or more, and the days in a row up to today. Turn this off to hide the 2 counts at the top, on the “Today” card on desktop, and after a lesson or a short review. The app sends no reminders. Saved with your progress." | |

1. A count of 1 has the singular of its noun (rule 5 of [Form](#form)): "1 day practiced", "1 item in review". The streak has no noun of its own, so "1 in a row" has the same words as "5 in a row".
2. The count of the goal chip can be more than the goal: "22 of 20 answers today". The word "today" is in view in the chip at each width ([Goal chip](components/learning.md#goal-chip), rule 3).
3. **The hint of "Show the day count" does not say that a number stays after a missed day.** That sentence is not true for the streak. The hint also does not say that the streak starts again at 1 ([Motivation](patterns/motivation.md#stage-2), rule 3).
4. **No hint says "Saved on this device." or "on this device only".** The 2 settings sync, so each hint ends with "Saved with your progress." (rule 9 of [Voice](#voice)).
5. Each hint has 4 sentences, which is the budget of a hint ([Text budgets](#text-budgets)). The hint of "Daily goal" in the mockups has 6 sentences. The standard does not have 2 of them: "The goal is Off until you choose a number." and "It starts again each day." The control shows the first fact, and the words "each day" give the second. Without these 2 sentences, the word "it" of "Nothing happens when you miss it." has no noun. Thus the standard says "Nothing happens when you miss the goal." No sentence of a hint has more than 25 words.
6. The quotation marks around “Off” and “Today” in the hints are curly, because they are around the name of a choice and of a card (rule 9 of [Form](#form)). The hint of "Show the day count" says "Turn this off", because a check box has no choice with the name "Off".
7. **No text of these parts is about a loss.** No text has one of these words: "streak", "lost", "lose", "missed", "broke", "broken", "ended", "left", "keep it", "hurry", "expire". The one text that depends on missed days is "Welcome back.", which the human decided to keep ([D23](changing-the-standard.md#answered-decisions)).
8. "Welcome back." has a full stop and no name of the learner. The app has no longer form of this text.
9. The 2 hints are texts of the designer ([R15](changing-the-standard.md#open-decisions)). The hint of "Show the day count" is the hint of the mockups of option A, which the `accessibility` agent accepted, with 3 changes. It names the short review. Its second sentence is shorter, with 25 words. That sentence starts with "Turn this off to hide the 2 counts", and it does not have the words "in 3 places". The hint of "Daily goal" says "at the end of a lesson or a short review". This hint says "after a lesson or a short review" for the same place, because the shorter words keep the sentence at 25 words. Its last sentence is "Saved with your progress." The note is the note of the mockups of option A, with no change.

## Texts of the dictionary word list

These are the fixed texts of the [dictionary word list](components/content.md#dictionary-word-list). The numbers and the letters are examples. The last column gives the text for a count of 1, where it differs. The [dictionary spec](../specs/dictionary.md) has the texts of the status line also, in its section 16.4, except the loading text (rule 8). A PR that changes one of them changes the 2 documents.

| Where | Text | With a count of 1 |
| --- | --- | --- |
| Status line, while the list loads | "Loading the dictionary…" | |
| Status line, the check box is on | "54 learned words, A to Z." | "1 learned word, A to Z." |
| Status line, the check box is off | "278 words, A to Z." | "1 word, A to Z." |
| Status line, the check box is on and the learner has no learned word | "You have no learned words yet. Words that you learn in a lesson come here." | |
| Status line, the check box is on and each learned word is a word that the list does not show | "No learned words to show here yet. Words that you learn in a lesson come here." | |
| Status line, the app cannot read the learned words | "Your learned words could not be read." | |
| Text after the last word of a learned list | "Words that you learn in a lesson come here." | |
| Button of the empty state, and button after the last word of a learned list | "Show all words" | |
| Tag of a learned word | "Learned" | |
| Skip link | "Skip the word list" | |
| Letter heading: the texts in view | "M", "28 words", "Go to a letter" | "F", "1 word", "Go to a letter" |
| Letter heading that is a button: the name | "Letter M, 28 words. Go to a letter" | "Letter F, 1 word. Go to a letter" |
| Letter heading that is plain text: the name | "Letter M, 3 words" | "Letter F, 1 word" |
| Sheet: the title. It is also the accessible name of the dialog | "Go to a letter" | |
| Sheet: the button of the bar | "Close" | |
| Sheet: a letter button, the texts in view | "M", "28 words" | "F", "1 word" |
| Sheet: a letter button, the name | "Letter M, 28 words" | "Letter F, 1 word" |
| Error, when the code of the list does not load | "The word list did not load. You can still search." | |
| Button of that error | "Try again" | |

1. A count of 1 has the singular of its noun (rule 5 of [Form](#form)).
2. **The status line says the order.** "A to Z" is in each count text, so a screen reader user hears the order of the list. The order is that of the romanization that each row shows.
3. No text gives a count of 0. The empty state says what comes here ([The first run](patterns/README.md#the-first-run), rule 6).
4. **No text of the list is about what the learner did not do** (rule 8 of [Voice](#voice)). "You have no learned words yet." is the fact that the learner needs, and the next sentence says where learned words come from. The human decided that the empty state has a short text ([Dictionary word list](components/content.md#dictionary-word-list)).
5. The texts in view of a letter heading are in its name, in the same order. The name starts with the word "Letter" ([Letter heading](components/content.md#letter-heading), rule 1).
6. The error text is a text of the designer ([R24](changing-the-standard.md#open-decisions)). It says what is true and what the learner can do (rule 1 of [Voice](#voice)). The spec asks for an error with "Try again", and it does not give the words.
7. No text says that the list leaves out a word. The list does not have the 9 Telugu digits, and the counts do not count them (dictionary spec, section 16.1).
8. "Loading the dictionary…" is the loading text that the Dictionary has today, and it does not change. The spec gives the same words in the table of its section 16.4.

## Texts of guest mode

These texts are exact. A curly apostrophe and curly quotation marks are part of them. **ravi** is the username of the account, in bold. The rules are in [Use without an account](patterns/guest-mode.md). The build writes no other text for these parts.

### Page titles

| Page | Title |
| --- | --- |
| The first page | "Start - Other Tongue" |
| The question | "Progress on this device - Other Tongue" |
| The result page | "Progress added - Other Tongue" or "Progress discarded - Other Tongue" |
| A page that needs an account | "This page needs an account - Other Tongue" |

The first page has the `h1` "Welcome". Its page title is not "Welcome", because the welcome page of the tour has that title.

### The first page

| Place | Text |
| --- | --- |
| Title | "Welcome" |
| Statement for adults | "Other Tongue is for adults (18 or older)." |
| Before the choices | "Choose how to start." |
| First choice, and its hint | "Start without an account". "You need no invite code. Your progress is saved on this device only." |
| Second choice, and its hint | "Sign in". "For a person who has an account." |
| Third choice, and its hint | "Create an account". "You need an invite code." |
| Link to the privacy note | "Your data in Alpha 1 (privacy note)" |
| Storage message | "The app could not save on this device, so it did not start. Free some space on the device, or use a window that is not private. Then try again." |
| Way back of the other account forms, with no guest (as today) | "Back to sign in" |

### The progress on this device

| Place | Text |
| --- | --- |
| Second line of "You" | "This device" |
| Page "You", first text | "You use the app without an account." |
| Heading of the group | "On this device" |
| Device panel, in bold | "Your progress is saved on this device only." |
| Device panel, second text | "No copy is on our server. An account syncs your progress to our server and to your other devices." |
| Rows of Settings, and their hints | "Sign in": "For a person who has an account." "Create an account": "You need an invite code." |
| In place of "Report a problem" | "“Report a problem” needs an account." |

### The question

| Place | Text |
| --- | --- |
| While the app reads the guest log (as today) | "Loading…" |
| Title | "Progress on this device" |
| First text | "You are signed in as **ravi**." |
| Second text | "This device has progress that is not in an account. It can be yours, or it can be from another person who used this device." |
| Counts | "3 lessons done", "14 items in review", "Last practice: December 29". A count of 1 has the singular: "1 lesson done", "1 item in review" |
| Question | "What do you want to do with this progress?" |
| Answer "add" | "Add it to this account". "The app copies this progress into the account **ravi** and sends it to our server. For a setting, such as your daily goal, the latest choice counts." |
| "Add" with no network, also | "You are offline. The app sends it when you are online again." |
| Answer "discard" | "Discard it". "The app deletes this progress from this device. Nothing goes to our server. You cannot undo this." |
| Link to the privacy note | "Your data in Alpha 1 (privacy note)" |
| Answer "discard" after a failed copy | "Discard it". "The app deletes this progress from this device. You cannot undo this." |
| A next question: the line below the title | "This is different progress. This device had more than one set of progress that was not in an account." |
| Hint above "Continue" | "Nothing changes before you press “Continue”." |
| Button | "Continue" |
| No answer selected | "Choose an answer." |
| Busy | "Adding…", "Discarding…", "Signing out…" |
| Hint of "Sign out" | "Wrong account? If you sign out, the app removes the data of **ravi** from this device. The progress that is not in an account stays here." |
| Button | "Sign out" |
| Sending, before the sign-out | "Sending your Review answers…" |
| After the sign-out: the line below the title of the page | "You are signed out. The progress from the question is still on this device." |
| Failed copy | "**The app could not add the progress.** The progress is still on this device. Free some space on this device, then try again. Or discard the progress." |
| Failed discard | "**The app could not discard the progress.** The progress is still on this device. Try again." |
| Failed sign-out | "**The app could not sign you out.** You are still signed in as **ravi**. The progress is still on this device. Try again." |

The failed copy does not say that the account did not change. In 2 rare cases, the account can already have the progress ([guest mode spec](../specs/guest-mode.md#3-the-move), "Known limit"). Thus the texts of "Discard" after a failed copy also do not say what the account or our server has.

The sign-out question of the app keeps its texts. This version changes none of them.

### The result page

| Place | Text |
| --- | --- |
| Title after "Add" | "Progress added" |
| Text after "Add" | "It is now in the account **ravi**. It syncs to our server and to your other devices." |
| Text after "Add", with no network | "It is now in the account **ravi**. You are offline. The app sends it to our server when you are online again." |
| Title after "Discard" | "Progress discarded" |
| Text after "Discard" | "The app deleted it from this device. The account **ravi** did not change." |
| Text after "Discard" of a failed copy | "The app deleted it from this device." |
| Button | "Continue" |

### A page that needs an account

| Place | Text |
| --- | --- |
| Title | "This page needs an account" |
| Text | "“Email address” is a page for a person with an account. You use the app without an account." The name in quotation marks is the page: "Email address", "Recovery codes" or "Review queue" |
| Action | "Sign in" |
| Way back | "Back to Settings" |

### Delete my progress

| Place | Text |
| --- | --- |
| Row, and its button | "Delete my progress" |
| Hint of the row | "Removes your progress and your learning settings from this device. You cannot undo this. Until you delete it, each person who opens the app on this device continues with your progress." |
| Sheet title | "Delete your progress?" |
| First text | "The app deletes your progress and your learning settings from this device, for example your daily goal. No copy is on our server, so you cannot undo this." |
| Second text | "Your colors, your keyboard choice and the downloaded lessons and their sound stay on this device. After the delete, the app shows its first page." |
| Buttons | "Cancel", "Delete my progress" |
| Busy | "Deleting…" |
| Failed delete | "The app could not delete your progress. Try again." |
| Result line of the first page | "Your progress is deleted from this device." |

The learning settings are the settings that the app saves with the progress, for example the daily goal. "Content pack" is a word of the documents. The app never shows it, because it is jargon ([Voice](#voice), rule 12).

### Install texts for a guest

A guest sees no sync box and no "Sign in to Other Tongue first" note in the install steps. The other texts of the install card, box and row do not change, except as the table says.

| Place | Text |
| --- | --- |
| With an install button: the first text of the card in Help, and of the box at a lesson end | "Installing helps this device keep your progress. It is not a guarantee: the browser can still delete app data." |
| Browser menu, Help: the first text of the card | "Installing helps this device keep the data of the installed app. It is not a guarantee: the browser can still delete app data." |
| iPhone or iPad, Help: the tip box, first | "**The app on the home screen starts empty.** It keeps its own data. Your progress in this browser does not go with it." |
| iPhone or iPad, Help: after the tip box | "Installing helps this device keep the progress that you make in the app on the home screen. It is not a guarantee: the device can still delete app data." |
| iPhone or iPad, Help: after the 3 steps, in place of the text of today that tells a person to sign in again there | "Your progress in this browser stays in this browser. This browser and the app on the home screen do not share progress." |
| iPhone or iPad, Settings, "Not installed": the hint | "The app on the home screen starts empty. Your progress in this browser does not go with it." |
| Browser menu: after the text about the menu, the tip box (if a test confirms it) | "**In Safari on a Mac, the app in the Dock starts empty.** It keeps its own data. Your progress in Safari does not go with it." |
| The same tip box, if no test confirms it | "**In Safari on a Mac, the app in the Dock can start empty.** Then your progress in Safari does not go with it." |
| Browser menu, no item | "If the menu has neither item, keep using Other Tongue here. The app works offline." |
| Browser menu, in another app (if a test confirms the last 2 sentences) | "Is this page open inside another app, for example a chat app? If so, you can open it in Safari, Chrome or another browser, and install from there. That browser starts empty. Your progress here does not go to it." |
| The same, if no test confirms it | "Is this page open inside another app, for example a chat app? If so, you can open it in Safari, Chrome or another browser, and install from there. That browser can start empty. Then your progress here is not in it." |
| Settings, "Installed", the browser did not agree | "The browser did not agree to keep this app’s data, so it can delete it, for example when space is low." |
| Settings, "Installed", the browser cannot promise | "This browser cannot promise to keep app data." |

## Text budgets

The interface is in English. A translated interface is not decided: **Open: [D18](changing-the-standard.md#open-decisions).** These rules make the layout ready for it, and for 200% text. The budgets are a proposal of the designer, made from the texts of the mockups.

| Text | Budget | Check |
| --- | --- | --- |
| Place label | 1 word, 10 characters or less | The bar at 320 px with a label that is 40% longer |
| Second line of the place "You" | 13 characters or less. "Update needed" is the longest. The limit of a place label does not apply to it | It can use 2 lines with large text |
| Helper switch | 1 word | At 360 px with 200% text |
| Tag | 1 or 2 words | It stays on one line |
| Main button, second button | 5 words or less | It can use 2 lines. It has no fixed width. 2 exceptions can use more than 2 lines: the label of "Read about …" in the festival notice, and the label of the audio button of a greeting ([Button](components/actions.md#button), rule 3) |
| Quiet button that is a link | 1 sentence | It wraps |
| Kicker | 5 short facts or less | It wraps |
| Lesson title | No limit of the standard. The content gives it | It wraps. It can break inside a long word |
| Notice, banner | 2 sentences or less | It wraps |
| Note for a new feature | A name in bold, then 2 sentences or less | It wraps |
| Hint of a setting | 4 sentences or less | It wraps |
| Status line | 2 short sentences or less: "You have no learned words yet. Words that you learn in a lesson come here." | It wraps |
| A change in "What's new" | 140 characters or less, and 2 to 5 changes for a release. The [spec](../specs/whats-new.md) owns these 2 limits (section 2) | `npm test` checks the data file. It wraps |

1. A translated text can be 30% to 40% longer. A text in an Indic script is also taller.
2. No text is cut with "…". A text wraps.
3. No text is in an image.
4. The mockups have 3 tight places: the place bar at 200% text (it takes 2 rows), a helper switch at 320 px with 200% text, and the button "Review 10 items now" in a narrow box.

## Text for a screen reader

1. A control with no words in view has a name that says what it does: "Leave lesson", "Close the Sankranti notice".
2. A name does not have the word "button" or "link".
3. A progress mark has a text: "Lesson progress: step 5 of 9 reached".
4. A text for a screen reader says the same as the text in view. It does not add a fact that a sighted learner does not get.
5. The language of each text is correct in the markup: `lang="te"` for Telugu script, `lang="te-Latn"` for romanization.
