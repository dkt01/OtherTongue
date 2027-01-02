# Spec: guest mode, and how guest progress moves into an account

- **Status:** Proposed (bead OtherTongue-oacy.2). Partly built. Bead oacy.7 built sections 1 and 2, the discard of a guest, and section 6, rule 1. It has no UI, so no person can be a guest yet. After a sign-out before an answer, the code of oacy.7 already makes the person the guest again (section 3, "Sign out", rule 2). Bead oacy.14 built section 7. Bead oacy.8 built the move of section 3 and section 4, rule 3, with no pages. The move has "Add", "Discard", the discard with no question and "Sign out" on the question. It uses the Web Lock of section 3. The rest is not built. In this spec, `oacy.N` is short for the bead ID `OtherTongue-oacy.N`. The beads that build this spec are oacy.7 (state and database), oacy.8 (move), oacy.9 (pages), oacy.10 (question) and oacy.14 (API).
- **Decisions:** [ADR-0002](../adr/0002-offline-storage-and-sync.md), amended 2026-12-29 and 2027-01-01. The human answered on 2026-12-25 (bead oacy.1): "Anyone, state 18+", "Ask first", "Ask: add or discard", "Accounts only" and "Yes" (after a sign-out, the next person can start as a new guest). On 2026-12-29 the human kept the full scope: "Keep all (Recommended)". On 2026-12-31 (bead oacy.5) the human selected the design: "I like option A". On the same day, a second question was about a way out after a sign-in to the wrong account. The human answered: "Yes, add a sign out option".
- **Not in this spec:** the look, the texts and the focus (beads oacy.4 to oacy.6: design standard, [Use without an account](../design-standard/patterns/guest-mode.md)), and the privacy note (bead oacy.3).

## 1. The state "guest"

| State | When | What shows |
|---|---|---|
| Signed out | No current user and no guest | The first page, in place of each page but the privacy note and the account forms. It has the choices "use without an account", sign in and create an account. It says that the app is for adults (18 or older), and it links the privacy note |
| Guest | No current user, and `currentGuestId` is set | The app. Section 5 gives the limits |
| Signed in | `currentUserId` is set | The app. If a guest waits for an answer, the question of section 3 shows first |
| Session ended | `currentUserId` is set, and the server has no session | As today. The person is still the user of the device. The app asks for a sign-in and never offers guest mode |

1. **A choice.** Only a press on "use without an account" makes a guest. The quoted words name the choice. The design gives the final text. After the press, the address that the person opened stays.
2. **No time limit.** A guest has no session, so the 30-day offline limit of ADR-0002, "Local databases", rule 2 does not apply.
3. **Shared device.** To start as a guest after another user, first sign out in Settings. This is also true if the session of that user ended.

## 2. The data on the device

| Where | Key | Value |
|---|---|---|
| `ot-content`, table `device` | `currentGuestId` | The guest of this device, until an answer or a delete |
| `ot-content`, table `device` | `guestMove:<guestId>` | `{ accountId, since }`: the answer was "add", and the copy is not complete. "Sign out" on the question can also remove it (section 3) |
| `ot-content`, table `device` | `cleanUp:<guestId>` | The clean-up list: a guest database that the app must delete |
| `ot-user-<guestId>`, table `kv` | `guestEnded` | The end mark of section 3 ("No question", and step 2 of "Add") |
| `ot-user-<guestId>` | The tables of a user database | The events and the `kv` values of the guest |

1. **ID.** The guest ID is a new random UUID for each guest. It is the `userId` of the guest events. It is not the `deviceId`. The app never sends it.
2. **One log.** The writer and the folds are those of a user. The writer also makes outbox rows, but no sync runs for a guest. The sync panel does not show. Only the press on "use without an account" makes a guest database. The press first puts the new ID on the clean-up list (`cleanUp:<guestId>`). Then it makes `ot-user-<guestId>`. Then, in one write, it stores `currentGuestId` and removes the ID from the list. If the app does not store `currentGuestId`, it deletes the empty database. It does this at once after a failed write, and at the next start after a close. The press and the delete run in the Web Lock of section 3, "One at a time". A later write never makes a guest database again: if the database is gone, the write fails.
3. **Safe changes.** The app makes each change of the `device` table in one transaction. It first checks that the user and the guest are still those that the tab knows. If not, it changes nothing and loads the state again. There is one exception: a sign-up or sign-in that the server accepted always sets `currentUserId`. This is also true if another tab made a guest in the meantime. That guest then waits for the question. The app tells the other tabs, as for a sign-in.
4. **Alpha 0.** A guest is not a current user. So `ot-user-local` keeps the rules of [progress.md section 10](progress.md#10-alpha-0-progress-and-alpha-1-accounts): it never moves, and the app deletes it when the device has a current user.

## 3. The move

The question shows after each way to get a session: sign-up, sign-in, recovery code and mailed reset link. After a sign-up, the recovery codes show first, before any reload of the page. The question takes the place of each page but the privacy note and the pages of the mailed links. It has 2 answers: "add" and "discard". It also has "Sign out", which is a way out and not a third answer. The question is the same for a new account and for an account with progress.

Beads oacy.4 to oacy.6 write the text of the question. It shows the username of the account. It says the following.

- "Add" sends the progress to the server and into this account.
- The progress can be from another person who used this device.
- "Discard" cannot be undone.

**No question.** The guest has lesson progress if `lessons` of the [progress fold](progress.md#3-the-progress-fold) has an entry. The app holds the Web Lock of "One at a time" from the read of the guest log to the end of the discard. In one transaction on the `events`, `outbox` and `kv` tables of the guest database, it reads the complete log and sets the end mark `guestEnded`. It sets the mark only if the log shows no lesson entry.

- **No lesson entry:** after the transaction, the app discards the guest data with no question. This includes the settings of the guest.
- **A lesson entry:** there is no mark. The question shows.
- **The transaction fails:** there is no mark. The app deletes nothing and shows the question.

**The end mark.** The event writer refuses each write to an ended database. This is also true after the discard with no question.

**Unfinished discard.** The app can close, or the write of the discard can fail, after it set the mark. Then `currentGuestId` names an ended database. The app completes the discard at the next start and before a sign-out, also with no current user.

**Counts.** The question shows 3 facts from the guest log. They are the lessons with the status "completed", the items in review, and the date of the last practice ([practice-days.md section 2](practice-days.md#2-days)). The app reads no content pack for them. So a count can include a lesson or an item that the installed pack does not have. If the app cannot read the log, the question shows without the counts.

**More than one guest.** An account can have more than one `guestMove` row, and `currentGuestId` can name a guest too. The question is about one guest at a time. A failed copy shows first: the oldest `since`, then the lowest guest ID. The guest of `currentGuestId` shows last. After the result page, the question shows for the next guest.

**Add.** The app does these steps in this order:

1. In one write, remove `currentGuestId` and store `guestMove:<guestId>` with the account ID.
2. Mark the guest database as ended, in a transaction on its `events`, `outbox` and `kv` tables. The event writer checks the mark in its own transaction and then refuses the event. So another tab cannot store an event that the copy misses.
3. Read all guest events. In one transaction of the account database, add each event whose `id` is not there, with its outbox row. Only `userId` changes. `id`, `deviceId`, `type`, `v`, `occurredAt` and `payload` stay. An event that is there stays as it is and gets no outbox row.
4. In one write, remove `guestMove:<guestId>` and put the guest database on the clean-up list (`cleanUp:<guestId>`). Then delete it.
5. Start a sync. Then show the result page, with no wait for the sync.

At each start and each sign-in, the app first completes steps 2 to 4 for each `guestMove` row of the current user. The steps do not need the network or the first pull.

**Failed copy.** If step 1, 2 or 3 fails, the question shows with an error. If step 1 fails, `currentGuestId` stays, so the state is that before an answer. If the write of step 4 fails, the account already has the progress. Then the app continues with step 5, and the `guestMove` row stays for the next start or sign-in. A **retry** is a later run of steps 2 to 4 for a `guestMove` row that stayed. It occurs at a start, at a sign-in, or after "add" on the question with the error. A retry also occurs after an "add" or a "discard". The tab that got the answer does it for each other guest. Each other tab of that user does it too.

**Discard.** In one write, remove `currentGuestId` (or `guestMove:<guestId>`, after a failed copy) and put the guest database on the clean-up list. Then delete it. Then show the result page.

**Result page.** After "add" or "discard", a page says what the app did. It has one button, "Continue", which opens the app. It shows only in the tab of the answer. The app does not store that the page must show. So after a close or a new load, the app shows with no result page. There is also no result page if a start or a sign-in completes an "add", or after a discard with no question.

**Sign out.** A person can be in the wrong account. "Sign out" on the question ends the session and gives the guest back. It works with no network, as the sign-out in Settings does.

1. **Changes that are not sent.** If the account has changes that are not sent, or the app cannot count them, the current sign-out question shows first. Its number does not include the guest progress. If the person cancels, nothing changes, and the question about the guest progress shows again.
2. **Before an answer.** The app signs out as in Settings: it deletes the database of the account from the device. `currentGuestId` and the guest database stay. The person is the guest again, with the same guest ID and progress. Nothing of the guest goes to the server.
3. **The next session.** This section starts again, for the same account or another one. So a guest with lesson progress gets the question again.
4. **After a failed read of the guest log.** Rule 2 applies. The sign-out does not read the guest log. The next session tries the read again.
5. **After a failed copy.** The row is `guestMove:<guestId>`, and the guest database can have the end mark. The sign-out cancels the "add":
   1. Remove `guestEnded` from the guest database.
   2. In the write that saves the sign-out, also remove `guestMove:<guestId>` and store `currentGuestId`.

   The result is that of rule 2. The progress does not wait for the wrong account. The next sign-in to that account copies nothing before an answer. The order is necessary: after this write, the guest must be able to store events.
6. **Another guest.** After a failed copy, `currentGuestId` can already name a newer guest of this device. Then the sign-out does not do the 2 steps of rule 5. The newer guest is the guest again, and the `guestMove` row waits for its account (section 4, rule 3). So no guest progress is lost. An account can also have more than one `guestMove` row. The sign-out changes only the row of the guest that the question is about. Each other row stays and waits for its account.
7. **Failure.** If the app cannot do a step or save the sign-out, the person stays signed in, and the question shows with an error. No guest progress is lost. If the app closes before it saved the sign-out, the person is still signed in at the next start. What that start does depends on the row of the guest. With `currentGuestId`, it shows the question. With `guestMove:<guestId>`, it does a retry.
8. **During a copy or a discard.** "Sign out" is off in the tab that adds or discards. In another tab, it waits for the Web Lock. Then it signs out only if the checks of "One at a time" pass.

Only "Sign out" on the question cancels an "add". A sign-out in Settings does not change a `guestMove` row. A `410` is not a press on "Sign out": section 4, rule 3 applies.

**Known limit.** This limit is a choice of the author, not an answer of the human. Approval is pending: the human decides at the merge of the PR of bead oacy.16. The account can have the progress while the `guestMove` row stays and a tab shows the question. This occurs in 2 cases:

- One run completes step 3 but not step 4. Then a retry fails at step 2 or 3, and the question shows with an error.
- A tab shows the question after a failed copy. In another tab, a retry completes step 3 but not step 4.

After "Sign out" in the tab that shows the question, the guest also has that progress, and the server can have it too. The person had selected "add" for that account.

**One at a time.** Steps 1 to 4 of "add", a discard and "Sign out" on the question run in one Web Lock for all tabs. With the lock, the app first checks the current user and the row of the guest (`currentGuestId` or `guestMove:<guestId>`). Both must still be as the tab knows them. If not, it changes nothing and loads the state again. So a discard or a sign-out cannot occur during a copy, and a copy cannot start after a discard or a sign-out. If the answer of another tab changed the row, "Sign out" does not sign out. The person can then sign out in Settings, or on the question if it shows again. If that answer failed and did not change the row, "Sign out" does sign out. This occurs if step 1 failed, if the write of a discard failed, or if a retry failed. A retry whose write of step 4 failed is also such a failure, although the account has the progress ("Known limit").

After an "add" or a "discard", each other tab of the same user reads the guest again. It does not load the page again, so new recovery codes stay on screen.

**Result.** The account has the same events as after the same lessons on a second device. So counts add up, and for a setting the latest choice wins. The app does not copy `kv` values, for example the filter of the dictionary and the mark of the install box.

## 4. Deletion and risks

1. **"Delete my progress"** is in Settings, for a guest only. After a confirm step, the app discards the guest data as in section 3. Then the first page shows. Colors, keyboard choices and content packs stay.
2. **Failed delete.** The clean-up list keeps the entry. The app tries again at each start. No page can open that database.
3. **Waiting copy.** A `guestMove` row waits for its account for 18 months at most, as a database that waits for its user (ADR-0002, "Shared devices and sign-out", rule 2). Then the app deletes both. It does this check at each start, for each row of another account, also when no user is signed in. "Sign out" on the question can end the wait earlier (section 3, "Sign out", rule 5). After that, the 18-month limit does not apply to the progress of that guest. If the server answers `410` while that account is the current user, the app deletes both at once. Otherwise, the 18 months apply.
4. **Shared device.** Until a guest deletes the progress or moves it, each person who opens the app on this device continues as that guest. A person who signs in can add that progress to their own account.
5. **No copy.** The browser can delete the progress of a guest. Safari can do it after 7 days of Safari use without a visit. The app cannot know that it occurred. It asks the browser to keep the data at the same moments as for a user (ADR-0002, Q3).

## 5. Pages and requests

| Part | For a guest |
|---|---|
| Learn, Script, lessons, reviews, Dictionary, Help, the privacy note | As for an account |
| "You" and Settings | No username, sync state, email address, recovery codes or sign-out. They have sign in and create an account. Settings also has "Delete my progress" |
| Sign-in, sign-up, recovery, forgotten password, mailed links | The form shows. "Back" goes to the app of the guest |
| Email address page, new recovery codes page, `/review` | The page says that it needs an account, with a way to sign in. It loads no form |
| "Report a problem" | In place of the button, a text says that a report needs an account |

**Requests.** For a guest, the app requests only the app files, the content packs and audio, and the contact address of the privacy note. The app adds no event, setting, guest ID or `deviceId` to these requests. It calls no route that needs a session, with one exception. If the server did not get the sign-out of an earlier user, the app sends that sign-out again. The browser can also send the cookies of that user ([auth.md section 7.1](auth.md#71-cookies)). Only a form that the person sends has account data or typed data. The request log holds the IP address, the time, the page requested and the browser, as for each visitor. After "add", the server gets the events, with the `deviceId` of the guest database.

## 6. Tour, install and "What's new"

1. **Data ready.** For a guest, the data is always ready ([whats-new.md section 1](whats-new.md#1-terms)). So the tour, the day counts and the settings do not wait for a sync. Code that uses the user ID as a key in memory uses the guest ID.
2. **Tour.** It shows one time for a new guest, as for a new account. The event `onboarding.done` moves with "add".
3. **"What's new".** A new guest is as a new account: no popup, and the app writes `release.seen`. After an app update, the popup shows with no wait for a pull.
4. **Install box at the lesson end.** On an iPhone or iPad, it does not show to a guest, and the app does not store the mark "shown". On other devices, it shows as for an account.
5. **Install text in Help and Settings.** On an iPhone or iPad, the text says before the steps that the app on the home screen starts empty, and that guest progress in the browser does not go with it. It does not tell a guest to sign in first. No install text for a guest speaks of synced progress or "your account".

## 7. API

There is one change from the first version of the sync API. Bead oacy.14 built it.

- **Limit:** the server moves an `occurredAt` that is before the account creation minus 365 days up to that limit ([sync.md section 2](sync.md#2-the-form-of-an-event)). The next pull brings the moved time to the device. So guest progress from up to 365 days before the account creation keeps its times.
- **No other change:** there is no migration, no new route and no new error code.
- **Order:** deploy this limit before, or with, the first app that moves progress. The server does not repair stored times.

The other limits stay: 100 events in a push and 10 000 new events in 24 hours. At the quota, the server answers `429`, and the rest of a larger log waits in the outbox.

## 8. Cases

"Test": U is a unit test, E is an end-to-end test, and R is a test with the real API. "Bead" is the `oacy.` number of the bead that adds the test.

### State and database

| # | Case | Result | Test | Bead |
|---|---|---|---|---|
| 1 | No user and no guest: the app opens, also at the address of a lesson | The first page, with a link to the privacy note. There is no guest database and no event | U, E | 7, 9 |
| 2 | Press on "use without an account" | A guest with a new ID. The address stays | U, E | 7, 9 |
| 3 | The storage fails, or the app closes, during the press | No guest. The first page stays, with a message. After a failed write, the app deletes the empty database at once. The app can also close after it made the database and before it stored `currentGuestId`. Then the next start shows the first page and deletes the empty database | U, E | 7, 9 |
| 4 | 2 tabs press | There is one guest. The second tab uses it | U | 7 |
| 5 | A press, after another tab signed in | No guest. The tab shows the signed-in user | U | 7 |
| 6 | A guest finishes a lesson. The app starts again offline, also after 31 days | The same guest, with the progress | U, E | 7, 9 |
| 7 | The session of a user ends, online or offline | The same user, with a request to sign in. No guest and no offer of guest mode | U, E | 7, 9 |
| 8 | A user signs out. The next person starts as a guest | No progress. Nothing of the account shows | U, E | 7, 9 |
| 9 | A guest practices online for some minutes | The app sends no push, no pull and no session request | U, E | 7, 9 |
| 10 | A new guest, after a failed delete of an earlier guest | Another ID and no progress | U | 7 |
| 11 | `ot-user-local` exists, and a guest starts | It stays. The guest has no progress of it | U | 7 |
| 12 | `ot-user-local` exists, and a guest signs in | The app deletes it and copies nothing of it. The guest database stays until the answer | U | 7 |

### Move

| # | Case | Result | Test | Bead |
|---|---|---|---|---|
| 13 | Sign-up or sign-in fails, or there is no network | Still the same guest. Nothing changes | U, E | 8, 10 |
| 14 | Sign-up of a guest with lesson progress | The codes show, then the question, then the result page, then the app | U, E | 8, 10 |
| 15 | The server accepts a sign-up, but another tab made a guest in the meantime | The account is the current user. The codes show before any reload. Then section 3 applies to that guest | U, E | 8, 10 |
| 16 | Sign-in, recovery or reset link, to an account with progress | The same question shows, with the username of that account | U, E | 8, 10 |
| 17 | A guest with no lesson progress gets a session | No question. The guest data goes away. If another tab stores a lesson before the end mark, the app sets no mark and the question shows. After the mark, the write of the other tab fails, also after the discard | U, E | 8, 10 |
| 18 | A guest gets a session, but the read of the guest log fails | The app deletes nothing. The question shows, and both answers work | U, E | 8, 10 |
| 19 | "Add" to a new account | All events are in the account one time. A second device shows the lesson as done | U, R | 8 |
| 20 | "Add" to an account with the same lesson and another daily goal | The completions add up. The latest goal wins | U | 8 |
| 21 | "Add" with no network | The move completes. The events wait in the outbox, and the app sends them later | U, E | 8, 10 |
| 22 | The first pull ends before or after "add" | The same events | U | 8 |
| 23 | The app closes before the answer | The question shows at the next start | U, E | 8, 10 |
| 24 | The app closes after step 1, 2 or 3 of "add" | The next start completes the move with no question and no result page. No event is lost, and no event is stored twice | U | 8 |
| 25 | The move runs again after the server stored the events | No new outbox row. The stored events stay as they are | U | 8 |
| 26 | 2 tabs show the question and give different answers | The first answer counts. The other tab changes nothing and loads the state again. After a failed copy, "add" does not undo a "discard", and "discard" does not stop a copy that runs | U | 8 |
| 27 | Another tab writes a guest event during "add" | If the app stored the event before the end mark (step 2), the event moves. If not, the write fails and the lesson shows the error. No write makes the guest database again | U | 8 |
| 28 | The copy fails, for example with no space | The account does not change, and the guest data stays. The question shows with an error, and both answers work | U, E | 8, 10 |
| 29 | "Add" for account A is not complete. The session of A expires on the server, and user B signs in. A did not sign out, on the question or in Settings | B gets no question and sees nothing of it. It goes to A at the next sign-in of A | U | 8 |
| 30 | As row 29, and A does not sign in for 18 months | The app deletes the guest data | U | 8 |
| 31 | The server deleted the account (`410`) before the answer | The guest again, with the progress | U | 8 |
| 32 | The server deleted the account (`410`) after "add" | The progress goes away with the data of the account | U | 8 |
| 33 | An event 364 days before the account creation, and one 366 days before it | The first keeps its time. The second moves to the limit | R | 14 |
| 34 | A log with more than 10 000 events | The rest stays in the outbox after `429` and goes after `Retry-After` | U | 8 |
| 35 | "Add", then a sign-out before the events are sent | The current sign-out question shows, with the number of changes. If the person confirms, the changes are lost | E | 10 |

### Deletion

| # | Case | Result | Test | Bead |
|---|---|---|---|---|
| 36 | "Discard" | The guest data goes away. The account does not change. The result page shows, then the app | U, E | 8, 10 |
| 37 | "Delete my progress", then confirm, with a second tab open | The data goes away. Both tabs show the first page | U, E | 7, 9 |
| 38 | "Delete my progress", then cancel | Nothing changes | E | 9 |
| 39 | The delete of a guest database fails | The person continues. The next start tries again | U | 7 |
| 40 | The browser deletes all data | The first page, as on a new device, with no message | E | 9 |
| 41 | A guest stops, and another person opens the app | The app shows the progress of that guest (section 4, rule 4) | E | 9 |

### Sign-out from the question, and the result page

| # | Case | Result | Test | Bead |
|---|---|---|---|---|
| 42 | "Sign out" before an answer | The guest again, with the same ID and progress. Nothing of the guest went to the server. The database of the account goes away from the device | U, E | 8, 10 |
| 43 | As row 42. Then a sign-in to the correct account, or a sign-up | The question shows, with the username of that account. "Add" moves all the progress | U, E | 8, 10 |
| 44 | "Sign out" before an answer, with no network | As row 42. The app sends the sign-out request later | U | 8 |
| 45 | "Sign out", and the account has changes that are not sent | The current sign-out question shows first, with the number of changes of the account. Cancel: nothing changes, and the question about the guest progress shows. Confirm: as row 42 | E | 10 |
| 46 | "Sign out" after a failed copy, with the end mark set | As row 42. There is no `guestMove` row and no end mark, and the guest can store a new event. After a sign-in to the same account, the question shows, and the app copies nothing before the answer | U, E | 8, 10 |
| 47 | As row 46, but the app cannot remove the end mark or cannot save the sign-out | The person stays signed in. The question shows with an error. The guest progress stays | U, E | 8, 10 |
| 48 | As row 46, but the app closes after it removed the end mark and before it saved the sign-out | The next start does a retry. No event is lost | U | 8 |
| 49 | As row 46, but `currentGuestId` names a newer guest | The newer guest is the guest again. The older progress waits for its account. The app deletes no guest progress | U | 8 |
| 50 | "Sign out" in one tab during a copy in another tab | "Sign out" waits for the lock. If step 1 stored the `guestMove` row, or step 4 removed it, the tab of "Sign out" does not sign out. It loads the state again. At the start after that load, the app does a retry if there is a `guestMove` row. If the copy did not change the guest row, the tab signs out, as row 42 or 46. This occurs if step 1 failed, or if a retry failed at step 2, 3 or 4 (section 3, "Failed copy") | U | 8 |
| 51 | A tab adds or discards | "Sign out" is off in that tab | E | 10 |
| 52 | "Sign out" after a failed read of the guest log | As row 42. The next session tries the read again | U, E | 8, 10 |
| 53 | 2 tabs show the question. One tab answers, which changes the guest row, and then the other tab signs out | The answer counts. The other tab does not sign out and loads the state again | U | 8 |
| 54 | 2 tabs show the question. One tab signs out, and then the other tab selects "add" or "discard" | The sign-out counts. The other tab changes nothing, loads the state again and shows the guest | U | 8 |
| 55 | The write of step 4 of "add" fails | The result page shows, because the account has the progress. The next start does a retry, which completes step 4. No event is stored twice | U, E | 8, 10 |
| 56 | The app closes or loads again while the result page shows | The app shows, with no question and no result page | E | 10 |
| 57 | As row 46, but the account has a second `guestMove` row, and there is no `currentGuestId` | The guest of the question is the guest again. The other row stays, and its progress waits for its account | U | 8 |
| 58 | A sign-out in Settings, while a `guestMove` row stays | The sign-out does not change the row or the end mark. The progress waits for its account | U | 8 |
| 59 | The app closes, or a write fails, after the end mark of "No question" | The app completes the discard at the next start or before a sign-out, also with no current user | U | 8 |

## Links

- [ADR-0002](../adr/0002-offline-storage-and-sync.md): databases, sync, shared devices, question Q1
- [progress.md](progress.md): events and the fold. [sync.md](sync.md): the API. [whats-new.md](whats-new.md): the popup. [practice-days.md](practice-days.md): day counts and settings
