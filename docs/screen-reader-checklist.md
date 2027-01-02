# Manual screen-reader checklist for the Core track (advisory)

A person runs these checks with VoiceOver (iOS and macOS), JAWS and a braille display.

- **Status:** Advisory. A failure does not block gate G3 (human decision, 2026-12-05). A failure gets a bug bead.
- **Scope:** Core units 1 to 9 (human decision, 2026-12-06), and the app screens that a learner uses with them.
- **Not here:** NVDA and TalkBack have automated tests ([spike 0007](spikes/0007-screen-reader-tests.md)). Those tests do not have the steps of the parts in this list. A person runs those steps with NVDA and TalkBack:
  - the popup "What's new" (section 5, "What's new popup")
  - the day counts in the top bar (section 5, "Day counts in the top bar")
  - the review audio card (section 13)
  - the "Today" card (section 5, the steps J1 and J3 to J6). An NVDA test does step J2 and a part of step J1. A person runs the other part of J1: the order after the path, and the new account.
  - the day counts at the end of a lesson (section 6.9)
  - the group "Motivation" of Settings (section 10, the steps V1 to V9)

  The "Today" card is not in the layout of a phone, so only step J6 of its steps is for TalkBack. The Telugu keyboard has its own tests ([keyboard spec, section 12.4](specs/keyboard.md#124-screen-reader-and-device-tests)).
- **Source of the expected results:** The app code on 2026-12-24. Nobody has run these steps with these screen readers yet. If the app is correct and a step is wrong, correct this file.

## 1. Before you start

1. Use a test account. Some steps sign out, and sign-out removes the data from the device.
2. Get one invite code for each combination. Section 3 makes a new account with it.
3. Find out if the device has a Telugu (`te-IN`) voice. If it does not, try to add one in the device settings. Select it in the screen reader and turn on automatic language switching. Write down which of these settings you could make.
4. Write down the screen reader and its version, the browser, the device and the OS version.
5. Write down the app build. The report form shows it as "App build" (section 9).
6. Keep "Quiz letters as names" off in Settings until section 8.

| Combination | Browser | Layout |
|---|---|---|
| VoiceOver on iOS | Safari | Phone: one column, the place bar at the end of the page |
| VoiceOver on macOS | Safari | Wide: the rail of places at the left, then the list and the lesson side by side |
| JAWS on Windows | Chrome | Wide |
| Braille display | With one of the three above | Record which one |

## 2. Controls and general rules

| Action | VoiceOver iOS | VoiceOver macOS (VO = Control+Option) | JAWS |
|---|---|---|---|
| Next or previous item | Swipe right or left | VO+Right or VO+Left | Down or Up arrow |
| Activate | Double-tap | VO+Space | Enter or Space |
| Next heading | Rotor on "Headings", then swipe down | VO+Command+H | H |
| Next control | Swipe right | Option+Tab (Safari) | Tab |
| List the headings, links or form fields | Rotor | VO+U | Insert+F6, Insert+F7, Insert+F5 |
| Close a dialog | Use the button in the dialog | Escape | Escape |

These rules apply to each step. A step fails if a rule fails.

- **Name, role and state.** The reader gives each control its visible name, its type and its state (pressed, checked, expanded, unavailable, current). The exact words differ between readers.
- **Focus.** After a new page or step, the reader is on the item that the step names. It is not at the top of the browser, and it is not lost.
- **Telugu.** With a Telugu voice and language switching, Telugu text is in the Telugu voice. The next English text is in the English voice. The romanization passes if the reader says the word or its letters, in any voice. It fails if the reader skips it. If you cannot set up the voice or the switching, mark the language checks "Not run".
- **Once.** A status message is read one time. It does not repeat.
- **Color.** Right, wrong and the current state are words, not only a color or an icon.

**Record a result** for each step ID: Pass, Fail or Not run. Use the table in section 12. For a failure, write the words that the reader said. Do not copy text from other apps or personal data into a result. For each failure, ask `qa` to file a bug bead with the label `accessibility`.

## 3. Account screens

| ID | Do | Expected result |
|---|---|---|
| A1 | Open the app signed out. | The heading is "Sign in". The fields are "Username" and "Password", both required. "Show password" is a checkbox, not checked. |
| A2 | Activate "Sign in" with both fields empty. | The reader moves to the group "There is a problem". It gives the number of fields to check and one link for each. |
| A3 | Activate one of those links. | The focus is in that field. The reader says the field is invalid and reads its error. |
| A4 | Turn the network off. Then read the page. Turn the network on. | A status line says that sign-in needs a connection. |
| A5 | Activate "Create an account". | The heading "Create your account" has the focus. Each field reads its hint: "Invite code", "Username", "Password", "Email (optional)". |
| A6 | Create the account. | The heading "Save your recovery codes" has the focus. The codes are a numbered list. The reader can get to "Copy all" and "Download". |
| A7 | Activate "Copy all". | The reader says the result of the copy. |
| A8 | Activate "Continue" without the checkbox. | The reader says: Save the codes, then check "I saved these codes". |
| A9 | Check "I saved these codes". Activate "Continue". | The welcome page opens (section 4). |

## 4. Onboarding and Help

| ID | Do | Expected result |
|---|---|---|
| O1 | Read the welcome page of the new account. | Heading "Before you start". Headings "Lessons are short", "English letters are fine", "Help is always here". |
| O2 | Read the example word. | The Telugu word is in the Telugu voice. Then the two romanized spellings. |
| O3 | Activate "Skip to lessons". | The home screen opens. |
| O4 | Activate the link "Help". | The heading "Help" has the focus. |
| O5 | Activate "Show the welcome page again". | The welcome page opens with the focus on its heading. It has "Close", not "Start lesson 1". |
| O6 | Activate "Close". | Help returns. The focus is on "Show the welcome page again". |
| O7 | Read the section "Install the app", if it shows. | The install steps are a list. "Install", if it shows, is a button. |

## 5. Learn, Script and You

| ID | Do | Expected result |
|---|---|---|
| H1 | Open the home screen. List the landmarks. | A banner, a navigation "Main" and a main region. The first link is "Skip to content". |
| H2 | Activate "Skip to content". | The reader is in the main region. |
| H3 | Read the navigation "Main". | Links "Learn", "Script", "Dictionary" and "You". "You" also gives the sync state, for example "You, Synced". The open one is the current page. |
| H4 | Read the group "Helpers". | "Romanization" and "English" are toggle buttons with their pressed state. |
| H5 | Turn "English" off. Read the next-lesson card and a tile of the path. Turn it on. | The state changes to not pressed. The meanings of the words are not read. |
| H6 | Read the next-lesson card. | A line with the unit and lesson number, for a new account "Start here · Unit 1 · Lesson 1 · Speech". Then the first new word in the Telugu voice, its romanization and meaning, the title as a heading, the draft banner text if the lesson is a draft, and one link: "Open lesson 1" for a new account, "Open next lesson" after that. The large letter behind the text is not read. |
| H7 | Read the path. | Each unit is a heading with a button. The button gives "Unit N", the title, the count line, and expanded or collapsed. The count line is "n of m done". For an account with no lesson started, it is "m lessons". |
| H8 | Open a closed unit. | The button says expanded. The lessons are a list. Each tile is a link with the first new word, its romanization and meaning, the number and title, the strand, the state ("Next", "Done", "Started, not finished" or "Not started") and "Draft" for a draft lesson. |
| H9 | Phone: activate a tile. | The lesson page opens. The focus is on the lesson title. |
| H10 | Phone: activate "Back to the path". | The focus is on the same tile. |
| H11 | Wide: activate a tile that is not "Next". | The lesson shows beside the path. The focus is on its title. For the tile "Next", the focus is on the title of the next-lesson card. |
| H12 | Wide: activate "Back to the path". | The focus is on the same tile. The reader says that this tile is the current item. No other tile is the current item. |
| H13 | Open the place "Script". | The heading "Script" has the focus. Under "Letters", each item gives the letter, its name and "In review" or "Not yet in review". With the helper "Romanization" on, each item also gives the romanization, after the name. |
| H14 | Open the place "You". | The heading "You" has the focus. The page gives the name of the account, the links "Settings" and "Help", and the headings "Sync" and "Progress". Each count is read with its words, for example "0 lessons done of …". |
| H15 | Read "Answers by skill" and "Lessons by unit". | Two lists. Each skill gives the counts of right, hint and wrong. Each unit gives its count of done lessons. |
| H16 | After you finish a lesson (section 6), open that lesson. | The state is read as one line, for example "Done · 1 time · last activity 3 December". The check mark of the tag "Done" is not read. The link "Practice again" and the button "Start again from scratch" are read, each with its explanation. |
| H17 | Activate "Start again from scratch". | A dialog "Start this lesson again from scratch?" opens. The focus is on "Cancel". The reader cannot leave the dialog. |
| H18 | Activate "Cancel". | The focus is on "Start again from scratch". |

### Next-lesson card, word tile and focus after a lesson

The NVDA tests in `apps/web/screenreader/nvda/learn-script.sr.ts` do steps F1 to F7 in the wide layout. These tests open a unit with a click event, so a person checks that step with each screen reader. Run steps F1 to F7 by hand with TalkBack on Android, and with the screen readers of section 1. Use a new account for F1 to F5. For F6 and F7, the place must show a next-lesson card. If it shows no card, mark the step "Not run".

| ID | Do | Expected result |
|---|---|---|
| F1 | Open "Learn". Read from the heading "Learn" to the end of the next-lesson card. | The reader reads these parts of the card: the line with the unit and lesson number, and the first new word. It also reads the romanization and meaning of the word, the title, the draft text and the link. The romanization shows only when "Romanization" is on. The meaning shows only when "English" is on. The title is a heading of level 2. The draft text shows only for a draft lesson. The reader does not read the large letter behind the text. |
| F2 | Open "Script". Read from the heading "Script" to the end of the next-lesson card. | The reader reads these parts of the card: the line "Next script lesson" with the unit and lesson number, and the letters of the lesson. It also reads the romanizations and names of the letters. Then it reads the title, the draft text and the link "Open script lesson". The romanizations show only when "Romanization" is on. The names show with "English" on or off. The title is a heading of level 2. The draft text shows only for a draft lesson. The reader does not read the large letter behind the text. |
| F3 | On "Learn", open the unit of a tile that is not "Next", if it is closed. Activate that tile. Use no key and no touch after that. | The focus is on the title of the lesson. The reader says the title by itself, as a heading. Phone: the lesson page opens, and the heading has level 1. Wide: the lesson shows beside the path, and the heading has level 2. |
| F4 | Activate "Back to the path". | The focus is on the same tile, and the reader says the tile by itself. Wide: it also says that the tile is the current item. |
| F5 | On "Script", do F3 and F4. | As in F3 and F4. |
| F6 | On "Learn", activate the link of the next-lesson card. Finish the lesson (section 6). Activate "Back to the path". Use no key and no touch after that. | The focus is on the heading "Learn" of level 1. The reader says it by itself. |
| F7 | Do F6 on "Script". | The focus is on the heading "Script" of level 1. The reader says it by itself. |

### Day counts in the top bar

Run these steps with NVDA on Windows and with TalkBack on Android. Also run them with the screen readers of section 1. The automated screen reader tests do not have these steps. Row 89 of the [practice days spec](specs/practice-days.md#10-case-table) asks for a manual test. Steps K1, K7 and K8 are that test.

The top bar shows the day counts only when the data of the account is on the device. Thus continue only when the place "You" says "Synced". Use the real date of the device. A count shows from the first page that you open after the counts are ready. Thus, if a step finds no count, open another place and come back.

| ID | Do | Expected result |
|---|---|---|
| K1 | Use an account that did not see the day count before, for example a new account. Finish a lesson (section 6) and activate "Back to the path". Use no key and no touch after that. | The home screen opens, and the focus is not lost (E4). The reader does not say a count by itself, and it does not say the text "New: days practiced" by itself. |
| K2 | Read the banner from its start. | Before the link "Help", the reader says the day count: the days practiced, then the days in a row. After step K1 with a new account, the words are "1 day practiced, 1 in a row". An account with more practice has other numbers, for example "12 days practiced, 5 in a row". The reader can say the count in 2 or 3 parts, with a pause between them. That is correct. The reader says no other word for the count: not "dot", not "image", not "link" and not "button". |
| K3 | Read the main region from the heading "Learn". | After the helpers "Romanization" and "English" comes the text "New: days practiced. The count at the top shows the days on which you practiced, and the days in a row. You can hide it in Settings." It is text in the order of the page, with no control. If the account saw this text before, it is not there: mark this step "Not run". |
| K4 | Open the place "Script", and then the place "Learn". Read the main region. | The text "New: days practiced" is not there. The banner has the day count on each of the 2 pages. |
| K5 | Move through the page with the Tab key. On a phone, move from control to control. | The focus does not stop on a count. In the banner, it stops only on "Help". |
| K6 | Use an account with a daily goal, and finish a lesson with a quiz today. Read the banner. If the account has no daily goal, set one in Settings first (section 10, step V4). | After the day count, the reader reads the answers of today and the goal, for example "14 of 20 answers today". It does not read the ring. |
| K7 | Turn on the animations of the device. On the day after a day with practice, finish the first lesson of the day and activate "Back to the path". Read the day count at once. | The reader says the new counts, for example "3 days practiced, 3 in a row". It never says the count of the day before, in this example "2". It does not say the count by itself. |
| K8 | Keep "Learn" open. On a second device with the same account, finish a lesson. On the first device, wait until the place "You" says "Synced" again. Use no key and no touch while you wait. If you have no second device, mark this step "Not run". | The reader does not say a count by itself. When you read the banner after that, it has the counts with the lesson of the second device. If the account had no practice today before this step, the number of days is 1 more. |

### The "Today" card on desktop

With NVDA on Windows, run steps J1 and J3 to J6. With the screen readers of section 1 that have the wide layout, run steps J1 to J6. With TalkBack on Android, run only step J6. An NVDA test does step J2 for an account with practice and a daily goal. For step J1, it finds only the region and the heading. Thus, with NVDA, check by hand that the region comes after the path, and check the new account. The automated screen reader tests do not have the other steps. Row 89 of the [practice days spec](specs/practice-days.md#10-case-table) asks for a manual test of the card too. Steps J4 and J5 are that test.

The card is only on "Learn", and only in the wide layout: the window is 960 px wide or more at 100% text. The card shows when the top bar shows a day count or the daily goal. Do steps K1 and K2 first. Use an account with practice.

| ID | Do | Expected result |
|---|---|---|
| J1 | Open "Learn". List the headings and the landmarks of the main region. | After the path, the main region has a region "Today" with a heading "Today" of level 2. A new account with no practice has no such region and no such heading: it has the heading "Good to know". |
| J2 | Read the card from its heading. | With a daily goal and answers today, the reader first reads the answers of today and the goal, for example "14 of 20 answers today". Then it reads the day count: the days practiced, then the days in a row, for example "12 days practiced, 5 in a row". Then it reads the last line, for example "44 items in review, 21 of 127 lessons done". The reader can say a row in 2 or 3 parts, with a pause between them. That is correct. The numbers are the numbers of the banner (K2 and K6). The reader says no other word for a count: not "dot", not "image", not "link" and not "button". It reads no ring and no flower. |
| J3 | Move through the page with the Tab key. | The focus does not stop in the card. |
| J4 | Turn on the animations of the device. On the day after a day with practice, finish the first lesson of the day and activate "Back to the path". Read the card at once. | The reader says the new counts, for example "3 days practiced, 3 in a row". It never says the count of the day before, in this example "2". It does not say the count by itself. |
| J5 | Keep "Learn" open. On a second device with the same account, finish a lesson. On the first device, wait until the place "You" says "Synced" again. Use no key and no touch while you wait. If you have no second device, mark this step "Not run". | The reader does not say a count by itself. When you read the card after that, it has the counts of the banner, with the lesson of the second device. |
| J6 | Open "Script", then "Dictionary", then "Learn". Then make the window narrow, or open "Learn" on a phone. Read the main region each time. | "Script" and "Dictionary" have no region "Today" and no heading "Today". "Learn" has the card in the wide window (J1). In the narrow window and on a phone, "Learn" has no region "Today" and no heading "Today". The banner has the day count on each page. |

### What's new popup

Run these steps with NVDA on Windows and with TalkBack on Android. Also run them with the screen readers of section 1. The popup needs a build with a release text that the account did not see yet. It opens some seconds after "Learn" shows, only if you use no control. Thus start the app and then only listen or read.

To get such a build before a release has a text, add a sample entry to `apps/web/src/lib/whats-new/releases.json` in your own copy of the repository. Do not commit it. Then run the app as in [dev-setup.md](dev-setup.md). On Android, forward the port in `chrome://inspect` on the computer, so that the phone opens the app at `localhost`. Use an account that did the first-run tour or a lesson before. After a run closes the popup, add an entry with a higher version for the next run. Start the app again after each change of the file.

| ID | Do | Expected result |
|---|---|---|
| W1 | Open the app on "Learn" and use no control. | A dialog "What's new" opens by itself. The focus is on its heading "What's new". The reader can say "What's new" 2 times, for the dialog and for the heading. This is not a failure. |
| W2 | Open the app again with a new release text. Start to read the page at once, with the arrow keys (NVDA browse mode) or with swipes (TalkBack). Do not activate an item. | The popup can open while you read, at most 4 seconds after "Learn" shows. Write down if it opens, what the reader says, and if the focus is on its heading. A reader can send a key or a touch to the app: then no popup opens in this start. Write down which happens. |
| W3 | Read the popup from the top. | After the heading "What's new" come the button "Close", then for each release a heading "Version …" and a list, then the button "Close" again. The reader says the number of items of each list. No item is a link or a control. |
| W4 | Try to move out of the popup. | The reader cannot reach the page below. |
| W5 | Close it: with Escape (NVDA), and in another run with the Back gesture (TalkBack), with "Close" at the top and with "Close" at the end. | The focus is on the heading "Learn". After the next start, the popup does not open. |
| W6 | In the first half second of the popup, activate "Close". | It can do nothing (the popup ignores an early press of a pointer). An activation after that closes it. Write down if the first activation closed the popup. |

## 6. Lesson player

Open the lessons from the path. The step numbers apply to a lesson with no due reviews. A new account has none. If the lesson starts with due reviews, find the quiz type by its heading.

- To go to a later step, activate "Continue" or "Done". On an open quiz step, activate "Show answer" first. If the step then asks you to type the right answer, activate "Check" with the field empty, and then "Continue without typing".
- To do a step again, leave the lesson and open it again. It starts at step 1.
- After "Check" or "Show answer", the result is in the action bar, below the step. The focus is on the heading of the result. The reader says the heading and then the text of the result, one time.

| Lesson | ID in the address `/lesson/<id>` |
|---|---|
| Unit 1, "Greetings: what is your name?" | `te-lesson-hello-name` |
| Unit 3, "Vowel letters: a, i and u" | `te-lesson-vowel-letters-1` |
| Unit 5, "Reading family words, part 1: sisters and brothers" | `te-lesson-family-script-reading-1` |
| Unit 5, "Many letter styles: home and family words" | `te-lesson-fonts-home-family` |
| Unit 6, "Rice, water and milk" | `te-lesson-food-rice-water-milk` |
| Unit 7, "Telugu digits 1 to 3" | `te-lesson-digits-1-3` |

A step that needs sound shows as a reading version if the device has no Telugu voice and the word has no recorded clip. Mark such a step "Not run".

### 6.1 Start, steps and leaving

Use `te-lesson-hello-name`.

The NVDA test in `apps/web/screenreader/nvda/word-step.sr.ts` does the "Next word" part of step L6, with a test lesson. It has one run with the header and the action bar in view. It has one run with large text in a small window, where they scroll with the page. No automated TalkBack test does this part.

Results for the "Next word" part of step L6:

- **NVDA, bars in view:** Pass. Run of 2027-01-02 in CI, on the runners `windows-2025` and `windows-11-arm`, with NVDA 2026.3.2 and Chrome for Testing 161.
- **NVDA, bars scroll with the page:** Fail, in the same run and on both runners. NVDA said "Word 2 of 3: అక్క, akka, older sister" and then "Telugu (not supported), అక్క". Thus it read the new word two times. It did not stop the first text. Bug bead: OtherTongue-cdta.132. The test expects this result until the bug is fixed.
- **TalkBack:** Not run yet.

| ID | Do | Expected result |
|---|---|---|
| L1 | Open the lesson. | The focus is on the title. The reader also says "Draft lesson, not yet checked by a native speaker", while the lesson is a draft. |
| L2 | Read the start screen. | The count of words and steps, the switches "Romanization", "English" and "Sound", and the buttons "Back" and "Start lesson". |
| L3 | Activate "Start lesson". The first time, the page "Learn letters by name?" shows. | Its heading has the focus. "Use letter names" and "Keep letters" are two equal buttons. |
| L4 | Activate "Keep letters". | Step 1 opens with the focus on the heading "New words". |
| L5 | Read the header. Then read the group "Helpers", after the content of the step. | The header: "Leave lesson" (button), a progress bar "Lesson progress: step 1 of N reached", and "Step 1 of N". The group "Helpers": the three switches. |
| L6 | Read the content of the step. Then activate "Next word". | The step shows one word. "Word 1 of 3" is read before the word. After "Next word", the focus stays on the button if the header and the action bar do not scroll with the page. If large text on a small screen makes them scroll with the page, the focus moves to the new word. "Word 2 of 3" and the new word are read one time, with the romanization and the meaning only if these helpers are on. |
| L7 | Activate the play button of the word. With the device voice, the first time opens the dialog "Check the sound". | The focus is on "Did you hear Telugu?". The reader can reach "Play a test word" and the three answers. |
| L8 | Activate "Play a test word", then "Yes, continue". | The test word plays. The dialog closes. The focus is on the play button that you used. |
| L9 | Activate the play button again. | The word plays. The label "Draft audio", or the clip label, is read with the button. |
| L10 | Activate "Slow, 0.75×". | It is a toggle button and becomes pressed. |
| L11 | Activate "Next word" again. On the last word, the same button is "Continue". Activate it. | "Word 3 of 3" and the last word are read. Then the focus is on the heading of the next step. |
| L12 | On step 2, read "Back". Activate it. | "Back before you answer counts as a hint." is read with "Back". The heading says "Step 1, earlier, read only". "Earlier step. Read only." and "Step 2 now counts as a hint." are read. The step shows its last word, and "Back" then goes to the word before. |
| L13 | Activate "Return to step 2". | Step 2 has the focus. "This step now counts as a hint. You can still answer." is read. |
| L14 | On step 2, turn "Sound" off. Activate "Show answer", then "Continue". | Step 3 opens with the focus on the heading "Reading version: sound is off". The reader reads the word, "Read it. This step is not scored." and the reason. |
| L15 | Turn "Sound" on. | "Sound is on. It applies from the next step." is read. |
| L16 | Activate "Leave lesson". | A dialog "Leave this lesson?" opens and reads its text. The reader cannot leave the dialog. |
| L17 | Activate "Keep learning". | The dialog closes. The focus is on "Leave lesson". |
| L18 | Activate "Leave lesson". In the dialog, activate "Leave lesson". | The lesson closes. Phone: the focus is on the lesson title. Wide: the focus is on the heading of the home screen. |

### 6.2 Recognition quiz (pick one)

| ID | Do | Expected result |
|---|---|---|
| R1 | `te-lesson-hello-name`, step 2. | The heading "Choose the meaning". The choices are one radio group "Meaning of …" with their position, for example 1 of 3. |
| R2 | Activate "Check" with no choice. | "Choose an answer." is read. |
| R3 | Choose "yes". Activate "Check". | The focus is on the heading "Not quite". "Not quite", "yes" and the right answer "hello (respectful)" are read. The main button is now "Continue". |
| R4 | Read the choices. | A list "Choices". "Your answer" and "Correct answer" are read with the two choices. |
| R5 | Step 6. Choose "my name is". Activate "Check". | "Right", "You chose the right answer" and the word are read. |
| R6 | Step 7 (meaning to romanization). | The radio group is "Romanization of What is your name?". The right answer is "mee peru enti". |
| R6a | Make the text larger or the window smaller, until the button "Check" is out of view while the first choice is in view. An example is a browser zoom of 300% or more. Move the focus to the first choice with Tab. Do not select a choice. Press Enter. A reader with a browse mode must be in its focus mode. After this step, set the text and the window back. | The focus moves to the button "Check". The reader says the button, and then "Choose an answer." If the reader does not say "Choose an answer.", the step fails. |
| R6b | Choose a choice with the arrow keys. Then press Enter on that choice. A reader with a browse mode must be in its focus mode. | Enter does the same as "Check". The focus is on the heading of the result. The result is read one time. |
| R7 | `te-lesson-vowel-letters-1`, step 9 (letter to sound). | The group is "Sound of" and the letter. The choices are "Choice 1" and so on, each with a button "Play audio, choice N". |
| R8 | Choose a sound that you did not play. Activate "Check". | "Play the answer you chose before you check it." is read. |
| R9 | `te-lesson-digits-1-3`, step 4 (digit to meaning). | The group is "Meaning of" and the digit ౧. The right answer is "the digit 1 (one)". |
| R10 | `te-lesson-digits-1-3`, step 7 (meaning to digit). | The choices are Telugu digits. The reader says each one. |
| R11 | `te-lesson-digits-1-3`, step 8. Activate "Show answer". | "Counted as a hint" and the right answer are read. The focus is on the heading "Counted as a hint". |
| R12 | `te-lesson-family-script-reading-1`, step 8 (sound to word). | The heading "Choose the word". A button "Play audio, item 8". The group "Word for item 8". The reader says each Telugu word. |
| R13 | Play the sound. Choose అన్న ("anna", "older brother"). If you do not read Telugu, choose the word that the Telugu voice says as "anna". If you cannot read Telugu and cannot match the sounds of the choices, mark this step "Not run". Otherwise, activate "Check". | "Right" and the word are read. |

### 6.3 Listening quiz

| ID | Do | Expected result |
|---|---|---|
| S1 | `te-lesson-hello-name`, step 3. | The heading "Listen, then choose the meaning". A button "Play audio, item 3". No text gives the answer. |
| S2 | Activate the play button. | The audio plays. The reader does not show or say the word as text. |
| S3 | Choose "yes" and activate "Check". | "Right" and the word are read. |
| S4 | On a new listening step, activate "Skip this step". | The next step opens with the focus on its heading. |
| S5 | `te-lesson-vowel-letters-1`, step 6 (sound to letter). | The group is "The letter that you hear, item 6". The reader says each letter choice. Write down if the Telugu voice says the letter, its name or nothing. |

### 6.4 Matching quiz

| ID | Do | Expected result |
|---|---|---|
| M1 | `te-lesson-vowel-letters-1`, step 12 (sound to letter). | The heading "Match the pairs". The instruction is read. One combo box for each row, each unavailable, with "Play sound N first." |
| M2 | Activate "Play audio, sound 1". | The sound plays. The reader says "You can now choose a match for sound 1." |
| M3 | Open the combo box "Match for sound 1". | It lists the letters. You can choose one. |
| M4 | Activate "Check" with rows left empty. | "Play each sound, then choose a match in every row." or "Choose a match in every row." is read. |
| M5 | Play all sounds. Give sounds 1 and 2 the letter that you hear. Give sound 3 the letter of sound 1. Activate "Check". | "2 of 3 pairs right on the first try" and the right pair for sound 3 are read. Each row gives "Right" or "Wrong". |
| M6 | `te-lesson-food-rice-water-milk`, step 12 (sound to meaning). Play each sound. Match the sound "annam" (అన్నం) with "cooked rice", "neellu" (నీళ్ళు) with "water" and "paalu" (పాలు) with "milk". | As M1 to M4, with meanings in the combo boxes. After "Check", "3 of 3 pairs right on the first try" is read. |
| M7 | `te-lesson-digits-1-3`, step 10 (digit to meaning). | Each combo box has a Telugu digit as its label. All rows are available at once. |

### 6.5 Recall quiz (type the word)

| ID | Do | Expected result |
|---|---|---|
| T1 | `te-lesson-hello-name`, step 10. | The heading "Type the word". A field "Type the Telugu word". The reader also reads the English question and "English letters, or your phone’s Telugu keyboard." |
| T2 | Press Enter or "Check" with the field empty. | "Type an answer." is read. |
| T3 | Type `xxx`. Press Enter. | "Not quite", "You typed xxx" and the word నమస్కారం are read, one time. The focus moves to the heading "Not quite". |
| T3a | Move to the next control, again and again, until you are on the field. | A field "Now type the right answer" and its hint "English letters, or your phone’s Telugu keyboard." are read. |
| T3b | Leave the field empty. Press Enter. | The focus stays in the field. "Type an answer." is read one time. A button "Continue without typing" now follows the field. |
| T3c | Type `xxx`. Press Enter. | "That does not match. Compare it with the answer above." is read. |
| T3d | Press Enter again. | The focus moves to "Continue". "That does not match. Compare it with the answer above. You can continue." is read. No count of tries is read. |
| T4 | On step 11, type `naa peru`. Press Enter. | "Right" and the word are read. |
| T5 | On step 12, type or paste అవుమ (the right word is అవును). Press Enter. | The difference is read as a sentence: "Akshara 3: you typed మ, expected ను". |
| T5a | Move to the field "Now type the right answer". Type or paste అవును. Press Enter. | The focus moves to "Continue". "That is right." is read one time. |

### 6.6 Typing quiz (type in Telugu letters)

No lesson of units 1 to 9 has a typing step on 2026-12-22. Mark these "Not run" until one does.

| ID | Do | Expected result |
|---|---|---|
| Y1 | Open a typing step. | The heading "Type the word in Telugu". A field "Your answer in Telugu letters" with its hint, and a button "Telugu keys". |
| Y2 | Activate "Telugu keys". Type a key. | The focus is in the panel "Telugu keyboard". The reader gives the English name of the key. |
| Y3 | Type English letters and check. | The reader says that this step takes Telugu letters only. The focus is in the field. |
| Y3b | Keep the English letters. Move the focus to "Check" and press it. | The focus moves to the field. The reader says the field. Then it says one time that this step takes Telugu letters only. A second reading of that text is a failure. It can occur, because the text is also the description of the field. |
| Y4 | Empty the field. Move the focus to "Check" and press it. | The focus moves to the field. The reader says the field, and then "Type an answer." one time. |
| Y5 | Type a wrong word in Telugu letters and check. | The focus moves to the heading "Not quite". The reader says the result and the right word one time. The keyboard panel is closed. |
| Y6 | Move to the field "Now type the right answer". Activate "Telugu keys". Type a wrong word. Then press the Enter key of the panel. | The focus is in the field. The reader says "That does not match." and each difference. |
| Y7 | Type the right word and check. | The focus moves to "Continue". "That is right." is read. The field is read only, and the button "Telugu keys" is gone. |

### 6.7 Note, lettering and tracing steps

| ID | Do | Expected result |
|---|---|---|
| X1 | `te-lesson-vowel-letters-1`, step 2. | The heading "Note". The note text is read. Then a list of the three letters, each with its romanization and meaning. |
| X2 | Step 3. | "Practice · not scored" and the heading "Trace …" with the letter's name. "You can press Done with no tracing." is read. |
| X3 | Move through the controls with Option+Tab, Tab or a swipe. | The reader can read the guide letter. The reader does not read the drawing area. The group "Helpers" and "Report a problem" come next. Then "Done" is the first button of the action bar. |
| X4 | Activate "Clear", then "Done". | The next step opens. No result or error is read. |
| X5 | `te-lesson-fonts-home-family`, step 2. | The heading "The same word in other lettering". A list of 5 items. Each gives the name of the lettering and the word. |

### 6.8 End of the lesson

| ID | Do | Expected result |
|---|---|---|
| E1 | Finish the lesson. | The focus is on "Lesson complete". The count of right answers and answers to review is read. |
| E2 | Read the table "Words in this lesson". | The columns "Word", "Romanization" and "Meaning" are read with each cell. |
| E3 | Read the install box, if it shows. Activate "Not now". | A section "Install Other Tongue". After "Not now", the focus is on the button "Back to the path". |
| E4 | Activate "Back to the path". | The home screen opens. The focus is not lost. |
| E5 | Finish a lesson that you do for the first time. Read from the heading to the table. Do not read the install box here: it comes after the table, and E3 tests it. | The reader does not read the drawing. The count line is read. Then a list with 1 item is read, for example "3 new words are now in review". After a second run of the same lesson, no list is there. |

### 6.9 Day counts at the end of the lesson

Run these steps with NVDA on Windows and with TalkBack on Android. Also run them with the screen readers of section 1. The automated screen reader tests do not have these steps. Row 68 of the [practice days spec](specs/practice-days.md#10-case-table) asks for them.

The end of a lesson shows the day counts only when the data of the account is on the device. Thus continue only when the button "You" says "Synced". Use the real date of the device. For C3, use an account that finished a lesson on the day before. For C6, use an account that finished a lesson before, but had no practice on the 7 days before today or longer. If you have no such account, mark the step "Not run".

| ID | Do | Expected result |
|---|---|---|
| C1 | Finish the first lesson of the day. After the last step, use no key and no touch. | The focus is on "Lesson complete", and the reader says it. Then the reader says the 2 counts one time, for example "3 days practiced, 3 in a row". It says them by itself: the focus does not move. |
| C2 | Read from the heading to the table. | After the count line comes a list. Its last item is the day line: "3 days practiced, 3 in a row", read as one item. The reader does not say "dot", and it does not read the flower. Directly after the list, the reader reads the same words one more time. This is not a failure. |
| C3 | Turn on the animations of the device. On the day after a day with practice, finish the first lesson of the day. Listen, and then read the day line at once. | The reader says the new counts, for example "3 days practiced, 3 in a row". It never says the count of the day before, in this example "2". |
| C4 | On the same day, activate "Do the lesson again" and finish the lesson. | The reader says "Lesson complete", and it does not say the counts by itself. The day line is in the list when you read the page. |
| C5 | Use an account with a daily goal. Finish lessons until the answers of today reach the goal. Read the list. If the account has no daily goal, set one in Settings first (section 10, step V4). | The list has the item "22 answers today. You reached your goal of 20.", with the numbers of the account. It is read as one item. Before the answers reach the goal, the list has no item about a goal. |
| C6 | With the account that did not practice for 7 days or more, finish a lesson. Read from the heading. | After "Lesson complete" comes the text "Welcome back.". The reader does not say it by itself. No text says how many days passed, and no text says that a count ended. The day line says "1 in a row". |
| C7 | After C6, finish a lesson again on the same day. Read from the heading. | The text "Welcome back." is not there. |
| C8 | With TalkBack, put a finger on the day line and move it along the line. With NVDA, move the mouse pointer along the day line, with the mouse tracking of NVDA on. Then scroll the end and do the step again. | At each point of the line, the reader says the 2 counts, for example "3 days practiced, 3 in a row". It is not silent on the line, and it does not say "dot". The mark of TalkBack is around the day line, also after the scroll. |

## 7. Dictionary

| ID | Do | Expected result |
|---|---|---|
| D1 | On the home screen, activate the place "Dictionary". Then activate it again. | After the first time, the focus is on the heading "Dictionary", and the reader says it. No keyboard opens. After the second time, the focus is in the search field "Search words", with "Telugu, romanized or English". On iOS, the keyboard opens. |
| D2 | Read "Only learned words". | A checkbox, checked. |
| D3 | Type `a`. Wait. | One message with the count of words is read once. If you learned no words, it says so. |
| D4 | Type `30` in place of `a`. Wait. | The message 'Type the number as a word, for example "thirty".' is read. |
| D5 | Type `water`. Wait. | One message with the count of words. The focus stays in the field. If you learned no words, it says so. |
| D6 | Activate "Show all words", if it shows. If not, turn "Only learned words" off. | The new count is read. After "Show all words", the focus is on the first result. After the checkbox, it stays there. |
| D7 | Read one result. | One link with the Telugu word, the romanization, the meaning and "Unverified" if it shows. The Telugu part is in the Telugu voice. |
| D8 | Activate the result. | The focus is on the Telugu headword. Phone: the reader can get to "Back to results". |
| D9 | Read the entry. | The "Unverified" text, the headings "Meaning" and, if present, "Forms", "Examples" and "Synonyms". |
| D10 | Activate "Show ISO 15919". | The button says expanded. The ISO form is read after it. |
| D11 | Play a clip, if the entry has one. | A toggle button with the word, its romanization and the voice label. An item with no clip says that it has no audio. |
| D12 | Phone: activate "Back to results". | The focus is on the result that you opened. |
| D13 | Type `zzzz`. Wait. | "No words found. Check the spelling, or try the English word." |
| D14 | Turn "Only learned words" on again. | The checkbox is checked. |

## 8. Quiz letters as names

| ID | Do | Expected result |
|---|---|---|
| N1 | In Settings, check "Quiz letters as names". | The checkbox is checked. Its explanation is read. |
| N2 | Run S5, R7 and M1 again. | Before the result, the reader gives English letter names, for example "long aa". It does not say the Telugu letter. The letter can stay on the screen. |
| N3 | Answer and check. | After the result, the reader gives the letter and its name. |
| N4 | On an open script quiz step, activate "Use letters instead", then "Use letter names". | The reader says "Letter names off." and "Letter names on." |
| N5 | Activate "Show the letter names you have seen". | The focus is on the group "Names and sounds from this lesson". Each item gives the letter names and a play button. The Telugu letters are not read. |
| N6 | Leave the lesson. Uncheck "Quiz letters as names" in Settings. | The checkbox is not checked. |

## 9. Problem report form

"Report a problem" is at the end of each signed-in screen.

**Warning:** A sent report is public on GitHub. Use only the text `Screen reader checklist test` for P6. Tell the owner the issue number so that the owner can close it.

| ID | Do | Expected result |
|---|---|---|
| P1 | In a lesson, activate "Report a problem". | A dialog "Report a problem" opens with the focus on its heading. The reader cannot leave the dialog. |
| P2 | Read the form. | "You were on" with the lesson, the group "What kind of problem?" with 4 radio buttons, and the field "What happened?" with its character count. |
| P3 | Read the rest. | "Sent with your message", the warning "Your report is public.", "Send public report", and links that say they open in a new tab. |
| P4 | Activate "Send public report" with nothing filled in. | The focus moves to the first radio button. "Choose what kind of problem it is." is read. |
| P5 | Turn the network off. | "Connect to the internet to send this report." is read. "Send public report" is unavailable. Turn the network on. |
| P6 | Choose "Accessibility", type the test text and send. | "Sending…" is read. Then the focus is on "Report sent", with a link to the issue. |
| P7 | Activate "Back to the lesson". | The focus is on "Report a problem". The lesson is at the same step. |
| P8 | Open the form from the home screen. Activate "Close". | The focus is on "Report a problem". |

## 10. Settings and sign-out

| ID | Do | Expected result |
|---|---|---|
| G1 | Open the place "You". Activate the link "Settings". | The heading "Settings" has the focus. The first link is "Back to You". Headings "Sync", "Motivation", "Festivals", "Account", "This device", "Reading", "About". The heading "Festivals" shows only when the installed pack has a festival. |
| G2 | Read "Colors" and "Telugu keyboard". | Two radio groups with their names and hints. The chosen button is checked. |
| G3 | Change "Colors". Then select the choice that was checked before. | Each time, the new button is checked. The focus does not move. |
| G4 | Activate "Sign out". If all changes synced, it signs out at once. | The heading "Sign in" has the focus. |
| G5 | Sign in again. Turn the network off, finish one step of a lesson, and activate "Sign out" in Settings. | A dialog with its title opens with the focus on "Cancel". Its text is read. Activate "Cancel", then turn the network on. |

### The group "Motivation"

Run these steps with NVDA on Windows and with TalkBack on Android. Also run them with the screen readers of section 1. The automated screen reader tests do not have these steps.

The group has 2 settings: "Daily goal" and "Show the day count". Each one hides something in 3 places: the top bar, the "Today" card of the wide layout, and the end of a lesson. "Daily goal" hides the goal. "Show the day count" hides the days practiced and the days in a row. Use an account with practice, so that the top bar has a day count (section 5, step K2). Continue only when the place "You" says "Synced". For V4 and V6, the account must have 1 or more quiz answers today: finish a lesson with a quiz first. Do the steps in their order. Directly after Settings opens, the 2 controls can be unavailable for a moment, and "Daily goal" can have no choice. That is correct.

| ID | Do | Expected result |
|---|---|---|
| V1 | Open Settings (G1). List the headings. | The heading "Motivation" has level 2. It comes directly after the heading "Sync". |
| V2 | Move to the first control of the group "Motivation". | The reader says the group "Daily goal" and its hint: "Counts the answers that you give each day. Nothing happens when you miss the goal. “Off” hides the goal at the top, on the “Today” card on desktop, and at the end of a lesson or a short review. Saved with your progress." For the radio button of that control, it says the name, the state and the place, for example "Off, radio button, checked, 1 of 4". An account that never set a goal has "Off" checked. |
| V3 | Read the choices of the group. | 4 radio buttons: "Off", "10 answers", "20 answers" and "30 answers". One of them is checked. |
| V4 | Select "20 answers". With a keyboard, first put the focus on the checked choice with the Tab key. Then use the arrow keys. On a phone, activate the choice. Open "Learn". Read the banner. | In Settings, the reader says "20 answers" and that it is checked. With the arrow keys, the focus moves to each choice on the way, and the reader says each one. At the end, the focus is on "20 answers". On a phone, the focus stays on the choice that you activated. The reader says no other message. On "Learn", the banner has the answers of today and the goal, for example "14 of 20 answers today" (section 5, step K6). |
| V5 | Open Settings. Move to "Show the day count". | A check box "Show the day count", checked. The reader says its hint: "Counts the days on which you answered 1 item or more, and the days in a row up to today. Turn this off to hide the 2 counts at the top, on the “Today” card on desktop, and after a lesson or a short review. The app sends no reminders. Saved with your progress." The group has no second check box, and no control for the days in a row. |
| V6 | Uncheck "Show the day count". Open "Learn". Read the banner. In the wide layout, read the region "Today" too. | In Settings, the reader says that the check box is not checked. The focus does not move. On "Learn", the banner and the region "Today" have no days practiced and no days in a row. The reader reads nothing in the place of the 2 counts. The goal of step V4 stays. |
| V7 | Finish a lesson. After the last step, use no key and no touch. Then read from the heading to the table. | The focus is on "Lesson complete", and the reader says it. The reader does not say a count by itself. The page has no day line. |
| V8 | In Settings, check "Show the day count" again. Select "Off" in "Daily goal". Open "Learn". Read the banner. | Each control says its new state. On "Learn", the banner has the day count again (section 5, step K2), and it has no goal. |
| V9 | Select "10 answers". Wait until the place "You" says "Synced". On a second device with the same account, wait until its place "You" says "Synced". Then open Settings on that device. If you have no second device, sign out on the same device. Then sign in again (section 1, item 1). Wait until the place "You" says "Synced". Then open Settings. | The group "Daily goal" has "10 answers" checked, and "Show the day count" is checked: the 2 settings are those of the account. |

## 11. Braille display

Run H1, H7, L5, R1 to R4, T1 to T3, D1, D5, D7 and P2 with the display on. Then check these.

| ID | Do | Expected result |
|---|---|---|
| B1 | Read a heading, a button, a checkbox and a radio button. | The display shows the name, the type and the state of each. |
| B2 | Press the routing key on a button. | The button activates. |
| B3 | Type a romanized answer in the recall field with the display keys. | The field shows the text. The cursor is at the end. |
| B4 | With no Telugu braille table, read each word of `te-lesson-hello-name`, step 1. Keep "Romanization" on. | Write down what the display shows for each Telugu word. The romanization follows the word. |
| B5 | Read a Telugu word with a Telugu (Bharati) braille table, if the reader has one. | The display shows the word in Telugu braille. |
| B6 | Do N1. Then run N2 with the display on. Then do N6. | In N2, before the result, the display shows the letter names. It does not show the letter. |
| B7 | Check a quiz answer. | The result shows on the display, or the reader can move to it after the question. |

## 12. Results

Copy this table. Add one row for each step that you run. Put the copy in the bead that asked for the run. Do not commit it.

| ID | Screen reader, browser, device | Pass, Fail or Not run | What the reader said (failures) | Bug bead |
|---|---|---|---|---|
| | | | | |

## 13. Review audio card (TalkBack)

A person runs these steps with TalkBack on an Android phone: the automated TalkBack tests do not cover this card. Use an account that has an audio review set. Use a test set with made-up clips. Do not copy the text of a real set into a result. Record the results in the table of section 12.

| ID | Do | Expected result |
|---|---|---|
| K1 | Open `/review`. Move through the list of cards. | Each card says "Listen" and its clip number, for example "Clip 3". A card with a state also says "Answered", "Skipped" or "Final". No card says the Telugu text of a clip. |
| K2 | Open a clip card. Move to the play button. | It says "Play clip N, button". The name has no Telugu text. |
| K3 | Activate "Play clip N". | The clip plays. TalkBack says nothing over the clip. The name of the button does not change. |
| K4 | Wait for the end of the clip. | "You can answer now" is read one time. |
| K5 | Before you play a clip, move to "Approve". | It is read as unavailable, and "Play the clip to the end" is read with it. A double tap does not select it. |
| K6 | Play the clip and select "Approve". | "3 questions added" is read. Each scale says its name and the clip number. |
| K7 | Activate "Save and open next". | The focus is on the line of the next card. |
| K8 | In a group, select one clip, then another. | After the second choice, TalkBack reads one time that the approval moved, then which clips are not rejected. "Move back" selects the clip that was approved before and moves the focus to it. |
