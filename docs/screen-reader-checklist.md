# Manual screen-reader checklist for the Core track (advisory)

A person runs these checks with VoiceOver (iOS and macOS), JAWS and a braille display.

- **Status:** Advisory. A failure does not block gate G3 (human decision, 2026-12-05). A failure gets a bug bead.
- **Scope:** Core units 1 to 9 (human decision, 2026-12-06), and the app screens that a learner uses with them.
- **Not here:** NVDA and TalkBack have automated tests ([spike 0007](spikes/0007-screen-reader-tests.md)). The Telugu keyboard has its own tests ([keyboard spec, section 12.4](specs/keyboard.md#124-screen-reader-and-device-tests)).
- **Source of the expected results:** The app code on 2026-12-22. Nobody has run these steps with these screen readers yet. If the app is correct and a step is wrong, correct this file.

## 1. Before you start

1. Use a test account. Some steps sign out, and sign-out removes the data from the device.
2. You need an invite code for section 4, because it makes a new account.
3. Find out if the device has a Telugu (`te-IN`) voice. Record the answer.
4. Write down the screen reader and its version, the browser, the device and the OS version.
5. Write down the app build. The report form shows it as "App build" (section 9).
6. Keep "Quiz letters as names" off in Settings until section 8.

| Combination | Browser | Layout |
|---|---|---|
| VoiceOver on iOS | Safari | Phone: one column, tabs at the end of the page |
| VoiceOver on macOS | Safari | Wide: list and lesson side by side, tabs at the top |
| JAWS on Windows | Chrome | Wide |
| Braille display | With one of the three above | Record which one |

## 2. Controls and general rules

| Action | VoiceOver iOS | VoiceOver macOS (VO = Control+Option) | JAWS |
|---|---|---|---|
| Next or previous item | Swipe right or left | VO+Right or VO+Left | Down or Up arrow |
| Activate | Double-tap | VO+Space | Enter or Space |
| Next heading | Rotor on "Headings", then swipe down | VO+Command+H | H |
| Next control | Swipe right | Tab | Tab |
| List the headings, links or form fields | Rotor | VO+U | Insert+F6, Insert+F7, Insert+F5 |
| Close a dialog | Use the button in the dialog | Escape | Escape |

These rules apply to each step. A step fails if a rule fails.

- **Name, role and state.** The reader gives each control its visible name, its type and its state (pressed, checked, expanded, unavailable, current). The exact words differ between readers.
- **Focus.** After a new page or step, the reader is on the item that the step names. It is not at the top of the browser, and it is not lost.
- **Telugu.** With a Telugu voice, the reader says Telugu text in that voice. With no Telugu voice, write down what it says.
- **Once.** A status message is read one time. It does not repeat.
- **Color.** Right, wrong and the current state are words, not only a color or an icon.

**Record a result** for each step ID: Pass, Fail or Not run, with the words that the reader said for a failure. Use the table in section 11. Do not copy text from other apps or personal data into a result. For each failure, ask `qa` to file a bug bead with the label `accessibility`.

## 3. Account screens

| ID | Do | Expected result |
|---|---|---|
| A1 | Open the app signed out. | The heading is "Sign in". The fields are "Username" and "Password", both required. "Show password" is a checkbox, not checked. |
| A2 | Activate "Sign in" with both fields empty. | The reader moves to the group "There is a problem". It gives the number of fields to check and one link for each. |
| A3 | Activate one of those links. | The focus is in that field. The reader says the field is invalid and reads its error. |
| A4 | Turn the network off. Then read the page. Turn the network on. | A status line says that sign-in needs a connection. |
| A5 | Activate "Create an account". | The heading "Create your account" has the focus. Each field reads its hint: "Invite code", "Username", "Password", "Email (optional)". |
| A6 | Create the account. | The heading "Save your recovery codes" has the focus. The codes are a numbered list. "Copy all" and "Download" are reachable. |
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

## 5. Home, Script and Progress

| ID | Do | Expected result |
|---|---|---|
| H1 | Open the home screen. List the landmarks. | A banner, a navigation "Main" and a main region. The first link is "Skip to content". |
| H2 | Activate "Skip to content". | The reader is in the main region. |
| H3 | Read the navigation "Main". | Links "Lessons", "Script", "Progress". The open one is the current page. |
| H4 | Read the group "Helpers". | "Romanization" and "English" are toggle buttons with their pressed state. |
| H5 | Turn "English" off. Read the lesson card. Turn it on. | The state changes to not pressed. The meanings of the words are not read. |
| H6 | Read the next lesson. | A line with the unit and lesson number, the title as a heading, the draft banner text, the words and the open button. |
| H7 | Read the unit list. | Each unit is a heading with a button. The button gives "Unit N.", the title, the count of done lessons, and expanded or collapsed. |
| H8 | Open a closed unit. | The button says expanded. The lessons are a list. Each row gives the number, title, strand and state ("Next", "Not started" or "Done"). |
| H9 | Phone: activate a lesson row. | The lesson page opens. The focus is on the lesson title. |
| H10 | Phone: activate "Back to list". | The focus is on the same lesson row. |
| H11 | Wide: activate a lesson row. | The focus is on the lesson title in the second pane. The row says "Showing". |
| H12 | Wide: activate "Back to the list". | The focus is on the same lesson row. |
| H13 | Open the tab "Script". | The heading "Script" has the focus. Under "Letters", each item gives the letter, its name, the romanization and "In review" or "Not yet in review". |
| H14 | Open the tab "Progress". | The heading "Progress" has the focus. Each count is read with its words, for example "0 lessons done of …". |
| H15 | Read "Answers by skill" and "Lessons by unit". | Two lists. Each skill gives the counts of right, hint and wrong. Each unit gives its count of done lessons. |
| H16 | After you finish a lesson (section 6), open that lesson. | "Practice again" and "Start again from scratch" are read, each with its explanation. |
| H17 | Activate "Start again from scratch". | A dialog "Start this lesson again from scratch?" opens. The focus is on "Cancel". The reader cannot leave the dialog. |
| H18 | Activate "Cancel". | The focus is on "Start again from scratch". |

## 6. Lesson player

Open the lessons from the unit list. The step numbers apply to a lesson with no due reviews. A new account has none. If the lesson starts with due reviews, find the quiz type by its heading.

| Lesson | ID in the address `/lesson/<id>` |
|---|---|
| Unit 1, "Greetings: what is your name?" | `te-lesson-hello-name` |
| Unit 3, "Vowel letters: a, i and u" | `te-lesson-vowel-letters-1` |
| Unit 6, "Rice, water and milk" | `te-lesson-food-rice-water-milk` |
| Unit 7, "Telugu digits 1 to 3" | `te-lesson-digits-1-3` |

If the device has no Telugu voice and the word has no recorded clip, a sound step shows as a reading version. Run L14 then. Mark the listening and audio steps "Not run".

### 6.1 Start, steps and leaving

Use `te-lesson-hello-name`.

| ID | Do | Expected result |
|---|---|---|
| L1 | Open the lesson. | The focus is on the title. The reader also says "Draft lesson, not yet checked by a native speaker", while the lesson is a draft. |
| L2 | Read the start screen. | The count of words and steps, the switches "Romanization", "English" and "Sound", and the buttons "Back" and "Start lesson". |
| L3 | Activate "Start lesson". The first time, the page "Learn letters by name?" shows. | Its heading has the focus. "Use letter names" and "Keep letters" are two equal buttons. |
| L4 | Activate "Keep letters". | Step 1 opens with the focus on the heading "New words". |
| L5 | Read the header. | "Leave lesson" (button), "Step 1 of N", the three switches, and a progress bar "Lesson progress: step 1 of N reached". |
| L6 | Read the word list. Activate the second word. | Each word is a toggle button. The second one becomes pressed, and the large word changes. |
| L7 | Activate the play button of the word. With the device voice, the first time opens the dialog "Check the sound". | The focus is on "Did you hear Telugu?". The reader can reach "Play a test word" and the three answers. |
| L8 | Activate "Play a test word", then "Yes, continue". | The test word plays. The dialog closes. The focus is on the play button that you used. |
| L9 | Activate the play button again. | The word plays. The label "Draft audio", or the clip label, is read with the button. |
| L10 | Activate "Slow, 0.75×". | It is a toggle button and becomes pressed. |
| L11 | Activate "Continue". | The focus is on the heading of the next step. |
| L12 | Activate "Back". | The heading says "Step 1, earlier, read only". The notice "Earlier step. Read only." is read. |
| L13 | Activate "Return to step 2". | Step 2 has the focus. |
| L14 | Turn "Sound" off before a listening step, then go to it. | The heading "Reading version: sound is off". The word, "Read it. This step is not scored." and the reason are read. |
| L15 | On an open quiz step, activate "Back" and then return. | Before you go, "Back" reads "Back before you answer counts as a hint." After you return, the reader says that the step counts as a hint. |
| L16 | Activate "Leave lesson". | A dialog "Leave this lesson?" opens and reads its text. The reader cannot leave the dialog. |
| L17 | Activate "Keep learning". | The dialog closes. The focus is on "Leave lesson". |

### 6.2 Recognition quiz (pick one)

| ID | Do | Expected result |
|---|---|---|
| R1 | `te-lesson-hello-name`, step 2. | The heading "Choose the meaning". The choices are one radio group "Meaning of …" with their position, for example 1 of 3. |
| R2 | Activate "Check" with no choice. | "Choose an answer." is read. |
| R3 | Choose a wrong answer. Activate "Check". | "Not quite", the answer that you chose and the right answer are read. The button is now "Continue". |
| R4 | Read the choices. | A list "Choices". "Your answer" and "Correct answer" are read with the two choices. |
| R5 | On the next quiz step, choose the right answer and activate "Check". | "Right. You chose the right answer" and the word are read. |
| R6 | Step 7 (meaning to romanization). | The radio group is "Romanization of" and the English word. |
| R7 | `te-lesson-vowel-letters-1`, step 9 (letter to sound). | The group is "Sound of" and the letter. The choices are "Choice 1" and so on, each with a button "Play audio, choice N". |
| R8 | Choose a sound that you did not play. Activate "Check". | "Play the answer you chose before you check it." is read. |
| R9 | `te-lesson-digits-1-3`, step 7 (meaning to digit). | The choices are Telugu digits. The reader says each one. |
| R10 | On a new quiz step, activate "Show answer". | "Counted as a hint" and the right answer are read. The focus is on "Continue". |

### 6.3 Listening quiz

| ID | Do | Expected result |
|---|---|---|
| S1 | `te-lesson-hello-name`, step 3. | The heading "Listen, then choose the meaning". A button "Play audio, item 3". No text gives the answer. |
| S2 | Activate the play button. | The audio plays. The reader does not show or say the word as text. |
| S3 | Choose an answer and check it. | As R3 or R5. |
| S4 | On a new listening step, activate "Skip this step". | The next step opens with the focus on its heading. |
| S5 | `te-lesson-vowel-letters-1`, step 6 (sound to letter). | The group is "The letter that you hear, item 6". The reader says each letter choice. Write down if the Telugu voice says the letter, its name or nothing. |

### 6.4 Matching quiz

| ID | Do | Expected result |
|---|---|---|
| M1 | `te-lesson-vowel-letters-1`, step 12 (sound to letter). | The heading "Match the pairs". The instruction is read. One combo box for each row, each unavailable, with "Play sound N first." |
| M2 | Activate "Play audio, sound 1". | The sound plays. The reader says "You can now choose a match for sound 1." |
| M3 | Open the combo box "Match for sound 1". | It lists the letters. You can choose one. |
| M4 | Activate "Check" with rows left empty. | "Play each sound, then choose a match in every row." or "Choose a match in every row." is read. |
| M5 | Fill all rows with one wrong pair. Activate "Check". | "N of M pairs right on the first try" and the right pair for each missed row are read. Each row gives "Right" or "Wrong". |
| M6 | `te-lesson-food-rice-water-milk`, step 12 (sound to meaning). | As M1 to M5, with meanings in the combo boxes. |
| M7 | `te-lesson-digits-1-3`, step 10 (digit to meaning). | Each combo box has a Telugu digit as its label. All rows are available at once. |

### 6.5 Recall quiz (type the word)

| ID | Do | Expected result |
|---|---|---|
| T1 | `te-lesson-hello-name`, step 10. | The heading "Type the word". A field "Type the Telugu word". The reader also reads the English question and "English letters, or your phone’s Telugu keyboard." |
| T2 | Press Enter or "Check" with the field empty. | "Type an answer." is read. |
| T3 | Type a wrong answer. Press Enter. | "Not quite", "You typed …" and the word are read. The focus moves to "Continue". |
| T4 | On the next step, type the right answer. | "Right" and the word are read. |
| T5 | Answer one step in Telugu letters with one akshara wrong. | The differences are read as sentences, for example "Akshara 2: you typed …, expected …". |

### 6.6 Typing quiz (type in Telugu letters)

No lesson of units 1 to 9 has a typing step on 2026-12-22. Mark these "Not run" until one does.

| ID | Do | Expected result |
|---|---|---|
| Y1 | Open a typing step. | The heading "Type the word in Telugu". A field "Your answer in Telugu letters" with its hint, and a button "Telugu keys". |
| Y2 | Activate "Telugu keys". Type a key. | The focus is in the panel "Telugu keyboard". The reader gives the English name of the key. |
| Y3 | Type English letters and check. | The reader says that this step takes Telugu letters only. The focus is in the field. |

### 6.7 Tracing step

| ID | Do | Expected result |
|---|---|---|
| X1 | `te-lesson-vowel-letters-1`, step 3. | "Practice · not scored" and the heading "Trace …" with the letter's name. "You can press Done with no tracing." is read. |
| X2 | Move to the next control with Tab or a swipe. | "Done" is the first button of the step. The drawing area is not read. |
| X3 | Activate "Clear", then "Done". | The next step opens. No result or error is read. |

### 6.8 End of the lesson

| ID | Do | Expected result |
|---|---|---|
| E1 | Finish the lesson. | The focus is on "Lesson complete". The count of right answers and answers to review is read. |
| E2 | Read the table "Words in this lesson". | The columns "Word", "Romanization" and "Meaning" are read with each cell. |
| E3 | Read the install box, if it shows. Activate "Not now". | A section "Install Other Tongue". After "Not now", the focus is on the page heading. |
| E4 | Activate "Back to the path". | The home screen opens. The focus is not lost. |

## 7. Dictionary

| ID | Do | Expected result |
|---|---|---|
| D1 | On the home screen, activate "Search the dictionary". | The focus is in the search field "Search words", with "Telugu, romanized or English". On iOS, the keyboard opens. |
| D2 | Read "Only learned words". | A checkbox, checked. |
| D3 | Type `a`. Wait. | "Type 2 or more letters." is read once. |
| D4 | Type `30` in place of `a`. Wait. | Type the number as a word, for example "thirty". |
| D5 | Type `water`. Wait. | One message with the count of words. The focus stays in the field. If you learned no words, it says so. |
| D6 | Turn "Only learned words" off, or activate "Show all words". | The new count is read. |
| D7 | Read one result. | One link with the Telugu word, the romanization, the meaning and "Unverified" if it shows. The Telugu part is in the Telugu voice. |
| D8 | Activate the result. | The focus is on the Telugu headword. Phone: "Back to results" is reachable. |
| D9 | Read the entry. | The "Unverified" text, the headings "Meaning" and, if present, "Forms", "Examples" and "Synonyms". |
| D10 | Activate "Show ISO 15919". | The button says expanded. The ISO form is read after it. |
| D11 | Play a clip, if the entry has one. | A toggle button with the word, its romanization and the voice label. An item with no clip says that it has no audio. |
| D12 | Phone: activate "Back to results". | The focus is on the result that you opened. |
| D13 | Type `zzzz`. Wait. | "No words found. Check the spelling, or try the English word." |

## 8. Quiz letters as names

| ID | Do | Expected result |
|---|---|---|
| N1 | In Settings, check "Quiz letters as names". | The checkbox is checked. Its explanation is read. |
| N2 | Run R7, S5 and M1 again. | Before the result, the reader gives English letter names, for example "long aa". It does not say the Telugu letter. The letter can stay on the screen. |
| N3 | Answer and check. | After the result, the reader gives the letter and its name. |
| N4 | On a script quiz step, activate "Use letters instead", then "Use letter names". | The reader says "Letter names off." and "Letter names on." |
| N5 | Uncheck "Quiz letters as names" in Settings. | The checkbox is not checked. |

## 9. Problem report form

"Report a problem" is at the end of each signed-in screen.

**Warning:** A sent report is public on GitHub. Use only the text `Screen reader checklist test` for R-6. Tell the owner the issue number so that the owner can close it.

| ID | Do | Expected result |
|---|---|---|
| R-1 | In a lesson, activate "Report a problem". | A dialog "Report a problem" opens with the focus on its heading. The reader cannot leave the dialog. |
| R-2 | Read the form. | "You were on" with the lesson, the group "What kind of problem?" with 4 radio buttons, and the field "What happened?" with its character count. |
| R-3 | Read the rest. | "Sent with your message", the warning "Your report is public.", "Send public report", and links that say they open in a new tab. |
| R-4 | Activate "Send public report" with nothing filled in. | The focus moves to the first radio button. "Choose what kind of problem it is." is read. |
| R-5 | Turn the network off. | "Connect to the internet to send this report." is read. "Send public report" is unavailable. Turn the network on. |
| R-6 | Choose "Accessibility", type the test text and send. | "Sending…" is read. Then the focus is on "Report sent", with a link to the issue. |
| R-7 | Activate "Back to the lesson". | The focus is on "Report a problem". The lesson is at the same step. |
| R-8 | Open the form from the home screen. Activate "Close". | The focus is on "Report a problem". |

## 10. Settings and sign-out

| ID | Do | Expected result |
|---|---|---|
| G1 | Activate the link "Settings". | The heading "Settings" has the focus. Headings "Sync", "Account", "This device", "Reading". |
| G2 | Read "Colors" and "Telugu keyboard". | Two radio groups with their names and hints. The chosen button is checked. |
| G3 | Change "Colors". | The new button is checked. The focus does not move. |
| G4 | Activate "Sign out". If all changes synced, it signs out at once. | The heading "Sign in" has the focus. |
| G5 | Sign in again. Turn the network off, finish one step of a lesson, and activate "Sign out" in Settings. | A dialog with its title opens with the focus on "Cancel". Its text is read. Activate "Cancel", then turn the network on. |

## 11. Braille display

Run H1, H7, L5, R1 to R4, T1 to T3, N2, D1, D5, D7 and R-2 with the display on. Then check these.

| ID | Do | Expected result |
|---|---|---|
| B1 | Read a heading, a button, a checkbox and a radio button. | The display shows the name, the type and the state of each. |
| B2 | Press the routing key on a button. | The button activates. |
| B3 | Type a romanized answer in the recall field with the display keys. | The field shows the text. The cursor is at the end. |
| B4 | Read a Telugu word with no Telugu braille table. | Write down what the display shows. The romanization is reachable near the word. |
| B5 | Read a Telugu word with a Telugu (Bharati) braille table, if the reader has one. | The display shows the word in Telugu braille. |
| B6 | Run N2 with the display. | Before the result, the display shows the letter names. It does not show the letter. |
| B7 | Check a quiz answer. | The result shows on the display, or is reachable after the question. |

## 12. Results

Copy this table. Add one row for each step that you run. Put the copy in the bead that asked for the run. Do not commit it.

| ID | Screen reader, browser, device | Pass, Fail or Not run | What the reader said (failures) | Bug bead |
|---|---|---|---|---|
| | | | | |
