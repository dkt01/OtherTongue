# 8. Patterns: use without an account

A person can use the app without an account. The [guest mode spec](../../specs/guest-mode.md) calls this person a guest. The spec owns the states and the data. It also owns the move into an account and the delete. This file owns the parts on the screen, their states and the focus. [Words](../words.md#texts-of-guest-mode) owns each text. The documents say "guest". The app never shows that word.

The design is option A, "Same places", of bead OtherTongue-oacy.4. The human selected it on 2026-12-31: "I like option A" (bead OtherTongue-oacy.5). The mockups are in [option-a.html](../../../design/OtherTongue-oacy.4/option-a.html). A guest finds each part where a person with an account finds it.

## Rules for each part

1. **No pressure.** "Sign in" and "Create an account" are on the first page, on "You" and in Settings. A page that needs an account has "Sign in". No other page has them. In each place they are links, because they open a page. They have the [button](../components/actions.md#button) look. The app shows no prompt, no badge, no count and no message about a loss. No text says what the guest did not do.
2. **Structure of each new page.** This rule is for the first page, the question, the result page and the page that needs an account. Each has one `main` landmark, one `h1` and the [page title](../words.md#page-titles) of Words. Its first link is "Skip to main content" ([Structure for a screen reader](../accessibility.md#structure-for-a-screen-reader), rules 1 and 2).
3. **A text that explains a control is its description** (`aria-describedby`). The text stays in view. This applies to the hints of the first page, of the rows of Settings and of "Sign out". It also applies to the explanation of each answer of the question.
4. A username in a text is bold, and it has the `lang` of its script.
5. With forced colors each main control is in view as a system control. A button is a system button ([Button](../components/actions.md#button), rule 5), and a link is a system link. This applies to each new page and to each confirm step. The build checks each built control (beads OtherTongue-oacy.9, oacy.10 and oacy.15).

## The first page

The page shows when the device has no current user and no guest. It takes the place of each page but the privacy note and the account forms. It is a page of the [template "Form"](../layout-navigation.md#page-templates): the panel with the greeting, then the content. It has no place navigation and no "Report a problem". It is not the welcome page of the [first run](README.md#the-first-run), which a new guest sees after the choice.

The parts, in DOM order:

| Order | Part | Form |
| --- | --- | --- |
| 1 | Title "Welcome" | `h1` |
| 2 | The [result line of a delete](#delete-my-progress) | Only after a delete. Text in `--s-color-text-muted` |
| 3 | The statement for adults | Text, before the choices |
| 4 | "Choose how to start." | Text |
| 5 | The 3 choices | A list. Each item has a control with the button look, of the full width (large for the first), then its hint |
| 6 | The link to the privacy note | A [link](../components/actions.md#link) alone in its row, below the choices |

| Choice | Element | Variant |
| --- | --- | --- |
| "Start without an account" | `button`. Only a press makes a guest | Main, large, wide |
| "Sign in" | A link with the button look, to the sign-in form | Second, wide |
| "Create an account" | A link with the button look, to the form that creates an account | Second, wide |

| State | What shows |
| --- | --- |
| Rest | As above |
| The app makes the guest | The button has `aria-disabled="true"`, and a second press does nothing. It has no busy text, because the wait needs no network |
| Guest made | The page at the address that the person opened shows. The focus goes to its title |
| The storage fails | The [storage message](../words.md#the-first-page) is below the hint of the first button, as an [error text](../components/input.md#text-field) with the alert icon and `role="alert"`. The button is at rest again, and it keeps the focus. A second press tries again. The press empties the alert region, and a failure fills it again |
| Offline | No change. "Start without an account" needs no network. The 2 forms say that they need a connection, as today |
| After a delete | The result line shows. The focus goes to the title, and the line is its description ([Focus](../accessibility.md#focus), rule 14) |

Each account form has a [way back](../components/navigation.md#way-back):

| Person | Form | Way back |
| --- | --- | --- |
| Signed out, with no guest | Sign in, create an account | "Back to Welcome" |
| Signed out, with no guest | Recovery code, forgotten password, the pages of the mailed links | As today: "Back to sign in" |
| Guest | Sign in, create an account | The page that the person came from: "Back to Learn", "Back to You" or "Back to Settings". From a page that needs an account, "Back to Settings". With a directly opened address, "Back to Learn" |
| Guest | Recovery code, forgotten password, the pages of the mailed links | "Back to Learn". It goes to the app of the guest ([spec](../../specs/guest-mode.md#5-pages-and-requests)) |

## The sign that the progress is on this device only

A guest has no sync state. 3 parts say where the progress is.

| Part | For a guest |
| --- | --- |
| The place "You" | The second line is "This device", where an account has its sync state. It has no icon ([Place bar and rail](../components/navigation.md#place-bar-and-rail), rule 2) |
| The page "You" | The text "You use the app without an account.", then the buttons "Settings" and "Help". Then the group "On this device" with the [device panel](../components/feedback.md#device-panel) and its 2 links "Sign in" and "Create an account". Then the group "Progress", as for an account. The page has no username and no sign-out |
| Settings | The first group is "On this device", with the device panel and no links. It is where "Sync" is for an account ([Settings group](../components/content.md#settings-group), rule 10) |

## The question about the progress

The [spec](../../specs/guest-mode.md#3-the-move) says when the question shows. It takes the place of each page but the privacy note and the pages of the mailed links. It shows again at each start until the person answers. It has the top row of the welcome page (the logo tile and the app name) and "Report a problem". It has no place navigation.

A guest with no lesson progress gets no question and no message. The page shows after the app read the guest log, or after the read failed. Thus no part comes in later. While the app reads, its loading page ("Loading…" in a status region) shows, and no other page. If the code of the question does not load, the app shows with no question. The next start or sign-in tries again.

The parts, in DOM order:

| Order | Part | Form |
| --- | --- | --- |
| 1 | Title "Progress on this device" | `h1`. The focus goes to it |
| 2 | Who is signed in, and what the progress is | 2 texts. The username is bold |
| 3 | The counts | A [tip box](../components/content.md#card) with the info icon and a list with the name "The progress on this device" |
| 4 | The error of a failed step | Only after a failure. An [error summary](../components/input.md#text-field), with rule 5 of the text field |
| 5 | The 2 answers | A radio group in a `fieldset`. The `legend` is the question. Each answer is a box ([Check box and radio group](../components/input.md#check-box-and-radio-group), rule 3). The short name of an answer is the name of its radio button (`aria-labelledby`), and the explanation is its description |
| 6 | The link to the privacy note | The same link as on the first page. "Add" sends the progress to the server, so the link is before "Continue". The human asked for it on 2026-12-31 (bead OtherTongue-oacy.17): "Yes, make sure there's a link to the privacy note" |
| 7 | "Nothing changes before you press “Continue”." | A hint |
| 8 | "Choose an answer." | A polite status region, empty until a press with no selection |
| 9 | "Continue" | Main, large. The only button that answers |
| 10 | "Sign out": a hint, then the button | See [Sign out](#sign-out-from-the-question) |
| 11 | "Report a problem" | As on each signed-in page |

Rules:

1. **A selection changes nothing.** Only "Continue" answers. Nothing is selected when the question first shows. The one exception is a failed copy (rule 6). Thus one press does not discard, and A needs no confirm step (WCAG 3.3.4). The question has 2 answers and no "not now".
2. **"Continue" with no selection** gives "Choose an answer." in `--c-color-wrong-text` with the alert icon ([Off](../components/README.md#off), rule 1). The region is in the first render. The focus stays on "Continue". The text goes away when the person selects an answer.
3. **The counts** are the facts of the [spec](../../specs/guest-mode.md#3-the-move). A count of 0 shows, because it is a fact and not a motivation element. A guest who has no date of a last practice gets no line for it. If the app cannot read the guest log, the page has no box.
4. **The link to the privacy note** opens the note. When the person comes back, the question shows again, and the focus goes to its title. Nothing changed, and the app does not keep the selection. After a failed copy, the question still shows its error, and rule 6 applies.
5. **More than one guest.** The question is about one guest at a time ([spec](../../specs/guest-mode.md#3-the-move)). After the result page, the next question shows. The focus goes to its title. A [line below the title](../words.md#the-question) says that this is different progress. It is the description of the title ([Focus](../accessibility.md#focus), rule 14).
6. **A failed copy.** While the error of a failed copy shows, "Add it to this account" is selected. This applies also at a new start, and after the privacy note. The account can already have the progress ([spec](../../specs/guest-mode.md#3-the-move), "Known limit"). Thus "Discard it" and its result page have their [texts for a failed copy](../words.md#the-question) if step 1 of "Add" was complete. These texts do not say what the server or the account has. If step 1 failed, they keep their normal texts. After "Sign out" and a new sign-in, the question and its result pages also have their normal texts. In the cases of "Known limit", those texts can be wrong about the account and the server.

### States of the question

| State | What shows | The focus |
| --- | --- | --- |
| Rest | As above | The title |
| No network | The explanation of "Add" gets its [second text](../words.md#the-question). Both answers and "Sign out" work | No change |
| The app adds or discards | "Continue" is [busy](../components/README.md#busy): "Adding…" or "Discarding…". The radio buttons, "Continue" and "Sign out" have `aria-disabled="true"`, and a press does nothing. The link and "Report a problem" stay on, because they change no progress. A polite status line says the busy text one time | Stays on "Continue" |
| "Add" failed | The error summary with the text of a failed copy. "Add it to this account" is selected. "Continue" tries again. Both answers work (rule 6) | The error summary |
| "Discard" failed | The error summary with its [text](../words.md#the-question). "Discard it" is selected | The error summary |
| "Sign out" failed | The error summary with its text. The selection does not change | The error summary |
| Another tab answered, or signed out | This tab changes nothing and loads the state again | The title of the page that then shows |

The summary has one text at a time: the text of the last failure. The text is the description of the summary (`aria-describedby`), so a screen reader says it with the focus. It has no links, because no field has the error.

### Sign out from the question

"Sign out" is a way out for a person who is in the wrong account. It is not a third answer. The human asked for it on 2026-12-31 (bead OtherTongue-oacy.5): "Yes, add a sign out option". The [spec](../../specs/guest-mode.md#3-the-move) says what it does.

| Point | Rule |
| --- | --- |
| Place | After "Continue", as the last part of `main` above "Report a problem". It is not in the `fieldset`, and not in the row of "Continue" |
| Look | The [danger button](../components/actions.md#button), because it removes the data of the account from the device, as "Sign out" in Settings does |
| Text | The label "Sign out". Before it, the [hint](../words.md#the-question), which is its description |
| While the app adds or discards | `aria-disabled="true"` and the off look. It stays in the tab order |
| While the app signs out | The button is [busy](../components/README.md#busy): "Signing out…". The radio buttons and "Continue" are off. A polite status line says the busy text one time. The sign-out waits if another tab adds or discards |
| Offline | It works |
| Answers or comments of Review that are not sent | The app first tries to send them one more time, as Settings does. It shows "Sending your Review answers…" in a polite status line. "Sign out" has `aria-disabled="true"` meanwhile. If one is still not sent, the sign-out question of the app shows with the count ([review portal spec](../../specs/review-portal.md#8-client), section 8, rule 13) |
| Changes that are not sent, or a count that the app cannot read | The sign-out question of the app shows first, with its texts. It is a native modal dialog, and the focus starts on "Cancel". Its number does not include the guest progress |
| "Cancel" or Escape in that dialog | Nothing changes. The focus goes back to "Sign out" |
| The confirm button of that dialog | The dialog closes. The focus goes to "Sign out", which is busy |
| The sign-out is complete | The person is the guest again. The page at the address shows, with no result page. A [line](../words.md#the-question) is below its title, as muted text, until the person leaves the page. It is the description of the title ([Focus](../accessibility.md#focus), rule 14). The focus goes to the title. The second line of "You" is "This device". After a failed copy, the page can show a newer guest ([spec](../../specs/guest-mode.md#3-the-move), "Sign out", rule 6). Thus the line names the progress from the question |
| The sign-out fails | The person stays signed in, and the question shows with the [error text](../words.md#the-question). The focus goes to the error summary |

## The result page

After "Add" or "Discard", a page says what the app did. It shows only in the tab of the answer. It has the top row of the question and "Report a problem". It has no place navigation.

1. The parts: the title (`h1`), the result text and the button "Continue" (main, large).
2. The focus goes to the title. The result text is its description ([Focus](../accessibility.md#focus), rule 14).
3. The page stays until the person presses "Continue". If no other question waits, the app then shows, and the focus goes to the title of its page. If the progress of another guest waits, the question about it shows.
4. The page has 2 versions: ["Progress added" and "Progress discarded"](../words.md#the-result-page). With no network, "Progress added" has its second text. After a failed copy, "Progress discarded" has its second text (rule 6 of the question).

## A page that needs an account

The email address page, the page for new recovery codes and the review portal need an account. A guest who opens one of them gets the [template "State"](../layout-navigation.md#page-templates): a title, a text that names the page, and one action. The action is "Sign in", a link with the button look (main, large). The page loads no form. The focus goes to the title.

On the email address page and the page for new recovery codes, the place navigation stays, and the place "You" is current. A way back, "Back to Settings", is the first item of `main`. The review portal keeps its own top bar. It has no place navigation and no way back in `main`.

## The text in place of "Report a problem"

For a guest, a [quiet note](../components/feedback.md#note-for-a-new-feature) (rule 4) with the info icon is in the place of the button. It is on each page that has the button for an account. It is the last item of the page, or of the part that scrolls on a lesson step. It has no link and no button. It is not a live region.

## Delete my progress

1. The row is the third row of the group "Account" of Settings, where "Sign out" is for an account. It has the name, the hint and the [danger button](../components/actions.md#button) "Delete my progress".
2. A press opens a [sheet](../components/feedback.md#sheet-and-side-panel). It is a native modal dialog. The title is its name (`aria-labelledby`), and its first text is its description (`aria-describedby`). The focus goes to the title.
3. The actions are "Cancel" (main) and "Delete my progress" (danger). "Cancel", "Close" and Escape change nothing, and the focus goes back to the button of the row. A press on the scrim does not close the sheet.
4. While the app deletes, the danger button is [busy](../components/README.md#busy): "Deleting…". "Cancel" and "Close" are off, and Escape does nothing. A polite status line says the busy text one time.
5. If the app cannot save the delete, the sheet stays open. The [error text](../words.md#delete-my-progress) is above the actions, with the alert icon and `role="alert"`. The focus stays on the danger button, and a second press tries again. The press empties the alert region, and a failure fills it again.
6. After the delete, [the first page](#the-first-page) shows, in this tab and in each other tab, with the result line below its title. The focus goes to the title. The delete needs no network.
7. The app can save the delete and then fail to delete the database ([spec](../../specs/guest-mode.md#4-deletion-and-risks), rule 2). The app shows no error then. The first page shows as in rule 6. The app tries again at each start. This also applies to "Discard".

## Install texts

The install card of Help, the install box and the install row of Settings do not change their look. Only their words and their order change for a guest ([texts](../words.md#install-texts-for-a-guest)).

1. No install text for a guest has "your account", "synced" or "sign in".
2. On an iPhone or iPad, the first item is a [tip box](../components/content.md#card) that says that the app on the home screen starts empty. No text says before it that installing keeps the progress.
3. On an iPhone or iPad, the install box at the end of a lesson does not show to a guest ([spec](../../specs/guest-mode.md#6-tour-install-and-whats-new), rule 4).
4. The page can be open in a browser that is not Safari on an iPhone or iPad. Thus the texts say "this browser". The 3 steps name Safari, as today.
5. The texts say that an app in the Dock of a Mac, and a second browser, start empty. Nobody tested these 2 statements. The builder tests each one before its text ships. If no test confirms a statement, the builder uses its [text for that case](../words.md#install-texts-for-a-guest).

## What does not change

These parts are as for an account: the welcome page with its tour, the lesson pages, the Dictionary, Help (but its install card) and the privacy note. The groups "Motivation", "Festivals", "Reading" and "About" of Settings are also as for an account. The colors, the keyboard choice and the content packs stay after a delete.

## Differences from the mockups

The mockups of option A draw the screens 1 to 14, 6b and 13b. These points differ from them or are not drawn:

- Not drawn: the busy states, the failed "Discard", the failed sign-out and the failed delete.
- Also not drawn: "Choose an answer.", the sign-out question, the line after a sign-out, the line of a next question and the page titles.
- Screen 9 shows the result of a normal "Discard". The result of a "Discard" after a failed copy is not drawn.
- The hint of "Delete my progress" has one more sentence, because each person who uses the device continues with the progress (screens 5 and 11).
- The sheet of the delete says "the downloaded lessons and their sound", not "content packs" (screen 11).
- The screens 6, 6b and 7 show the rules of this file.

## Tests

1. NVDA and TalkBack: the screen reader says the result line after a delete and the result of each answer. It also says the storage message, the text of each failed step, the failed delete and each busy text. It also says the line after a sign-out, the line of a next question and the sending text. A person can answer the question and the sign-out question.
2. Keyboard only, in Chromium and in Firefox: the question with "Sign out", the sign-out question and the delete sheet. In the sheet and in the dialog, the focus goes in, Escape closes it, and the focus goes back to the button.
3. Forced colors: the label of each main button and main link is in view (rule 5 of [Rules for each part](#rules-for-each-part)).
