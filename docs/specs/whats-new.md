# Spec: the "What's new" popup and the release texts

- **Status:** Proposed (bead 6l7.271.2). The event is built: bead 6l7.271.13 built the server check, and bead 6l7.271.14 built the client part. Bead 6l7.271.4 built the file, its check and the decision in `apps/web/src/lib/whats-new/`. Bead 6l7.271.5 built the popup on home. Bead 6l7.271.7 built the release-notes script, and bead 6l7.271.8 adds the `/release-notes` skill. The row in Settings is not built yet: bead 6l7.271.6 builds it. This spec writes each bead ID without its prefix `OtherTongue-`.
- **Decisions:** the human answered on 2026-12-25: the popup shows in a new app version, the account keeps what the user saw, and the look comes from 3 design options. On 2026-12-26 the human selected option A, "Sheet" (bead 6l7.271.10).
- **Not in this spec:** the look, the fixed texts, the focus and the motion (bead 6l7.271.11, design standard). The event `release.seen`, the order of versions, `releaseSeen` and `rejectedRelease` are in [progress.md section 2.1](progress.md#21-the-last-release-text-that-the-user-saw).

## 1. Terms

| Term | Meaning |
|---|---|
| Release text | One entry of the data file: the changes of one release that a user can see |
| Newest text | The release text with the highest version in the build |
| Seen version | The higher one of `releaseSeen` and `rejectedRelease`. If both are `null`, there is no seen version |
| Home | The app is on home when it shows the place Learn and no lesson is chosen. Script, and Learn with a chosen lesson, are not home |
| Visit | The time from when home comes on the screen until the user leaves it. A visit starts with an app start on home, with a sign-in, or with a return from another page, from Script or from a chosen lesson |
| Start | A load of the page. "Reload" on "Update ready" is a start |
| Data ready | The device has the data of the account: the account was made in this page load, or a sync of the account ran to its end on this device at any time (`dataReady` in `apps/web/src/lib/onboarding/decide.ts`). For a guest, the data is always ready ([guest-mode.md section 6](guest-mode.md#6-tour-install-and-whats-new)) |

## 2. The data file

`apps/web/src/lib/whats-new/releases.json` is the one source of the release texts. The build bundles it. The release-notes script copies the items of a release into the GitHub release, word for word.

```json
[
  {
    "version": "0.1.0-alpha.3",
    "items": [
      "The app has a new look and 4 places: Learn, Script, Dictionary and You.",
      "After a wrong typed answer, you can type the right answer."
    ]
  }
]
```

The texts above are examples. Bead 6l7.271.9 writes the real entry.

`npm test` fails if the file breaks one of these rules:

1. The file is a list. An empty list is correct. An entry has `version` and `items`, and no other field.
2. `version` matches the pattern of `release.seen` ([progress.md section 2](progress.md#2-payload-schemas)). It has no `v`.
3. The newest entry is first. Each version is lower than the one before it, by the order of [progress.md section 2.1, rule 2](progress.md#21-the-last-release-text-that-the-user-saw). So `0.1.0` comes before `0.1.0-alpha.10`, and that comes before `0.1.0-alpha.3`. No version is there twice.
4. An entry has 2 to 5 items. An item has 140 characters at most.
5. An item matches `^[A-Z][A-Za-z0-9 .,:;'"()!?%/-]*\.$`. It has no two spaces together and no web address (`://` or `www.`). Thus the same characters are correct as plain text in the app and in Markdown. An item has no Telugu script, because a plain string cannot carry `lang="te"`.

A release with no change that a user can see has no entry. Keep the entries of old releases, because Settings shows them all. The only reason to remove one is the size limit (section 6, rule 4).

### Rules for the text

The app and the release page are public. The author and the reviewer check these rules:

1. Say what the user can do now, in plain English. Name only changes that are in the release. The [words chapter](../design-standard/words.md#whats-new-texts) of the standard also applies (rule 3 of "What's new texts"), for example digits for each number and no exclamation mark.
2. Do not use a bead ID, a PR number, a technical term, the name of a person or the name of another product.
3. Do not put private data or details of a home network in the text.
4. For a security fix, do not say how to attack an older version. Do not use the popup as the only security notice (progress.md section 2.1, rule 3).
5. Do not say that Telugu content is checked, unless a native speaker verified it.
6. The human approves the text by the merge. The entry merges before the release. If the release gets another version number, change the entry first.
7. A later correction of a text does not show the popup again.

## 3. The decision

The decision is a pure function of facts, as `tourDue` is. The checks run in this order. The first match gives the result.

| # | Check | Result |
|---|---|---|
| 1 | The build has no release text, or the newest text is the same as the seen version or lower | **Nothing** |
| 2 | New account: it was made in this page load. Or the data is ready, `releaseSeen` is `null`, the tour is not done and no lesson has progress | **Write**: no popup. Write `release.seen` with the version of the newest text |
| 3 | A message of section 5 has priority, the storage failed, or the tab is hidden | **Later visit** |
| 4 | The user used a control in this visit, or left home | **Next start** |
| 5 | The data is not ready | **Later visit** |
| 6 | None of the above | **Show** |

**Nothing** and **Next start** end the decision for this user in this page load. So do **Write** and **Show**, also if the event cannot be stored. After **Later visit**, the next visit to home decides again.

**What shows.** With no seen version, only the newest text shows. With a seen version, the texts with a higher version show, newest first, 3 at most. If there are more, a line says that the user can find more release texts in Settings.

**What is stored.** The user closes the popup: the app writes the version of the newest text (progress.md section 2.1, rule 4). If the popup goes away in another way, for example with a page load, the app writes nothing.

### Cases

In each row, the newest text is `0.1.0-alpha.3`, nothing of section 5 shows and the user does not use a control, unless the row says otherwise. "Old account" means that the tour is done or a lesson has progress.

| Case | Result |
|---|---|
| Update from alpha.2: old account, no seen version | Show the newest text only |
| One new release: seen `0.1.0-alpha.3`, newest `0.1.0-alpha.4` | Show the text of alpha.4 |
| 4 skipped releases: seen `0.1.0-alpha.3`, texts for alpha.4 to alpha.7 | Show alpha.7, alpha.6 and alpha.5, then the line about Settings. On close, write `0.1.0-alpha.7` |
| New account, also if the app starts on Script | Write, before the tour. No popup, also not after the tour |
| Old account on a new device, the first pull ends in time | Decide with the pulled events: nothing if the account saw the newest text, or else show |
| Signed out, and no guest | No popup and no decision: the first page is in place of home. The first visit after the sign-in, or after the start as a guest, decides |
| Second account on the same device | Decide from the events of that account only. What the first account saw does not count |
| Second device online, the first device closed the popup and synced | Nothing. The pull brings the event before the decision. If the pull does not end in time, the popup can show again |
| Second device offline | Show, if its own log has no event for this version. Each device can then write its own event. Both events stay in the log, and the highest version wins |
| Sign-in on a new device, the first pull does not end in time | Later visit. Write nothing |
| Roll back to a build with a lower newest text | Nothing. The seen version stays |
| Release with no entry, the user saw the last text | Nothing. The newest text did not change |
| Storage that fails: the log cannot be read | Later visit. Home shows "The lessons could not load" with "Try again". A press on "Try again" does not start a decision |
| Storage that fails: the event cannot be stored at the close | The popup closes. It can show again at the next start |
| 2 open tabs | Each visible tab can show it until one tab stores the event. A tab that decides after that shows nothing. The second close writes no event |
| The user used a control before the popup opened | Next start |
| The app starts on Script or on a chosen lesson, then the user goes to home | No popup on the first page. Home decides when it comes on the screen, with no new load (section 4, rule 2) |

A new account whose event was not stored can see the newest text at a later start. We accept this. We also accept one more case. A new account has progress on device B, but device A did not pull it yet. Device A then writes the version, and the popup does not show on device B.

## 4. When the app decides

1. **A visit with a load.** Home has a load step (`apps/web/src/lib/path/load.ts`). It runs when the app starts on home, after a sign-in and after a return from a page that is not Learn or Script. The app first reads the sync state (`lastSuccessAt`), then the event log. If the event log is read first, a sync that ends between the two reads can make the log look complete when it is not. The log gives `releaseSeen` and `rejectedRelease`. Checks 1, 2 and 3 run then, before the app decides the tour. A result ends the decision for this visit. The write does not delay home or the tour. A load from "Try again" or "Check again" starts no decision.
2. **A visit with no load.** Learn and Script, with or without a chosen lesson, are one component, and a change between them runs no load step. So the change to home starts the decision, unless the decision for this user already ended in this page load (section 3). The app makes the two reads of rule 1, in the same order, and runs checks 1, 2 and 3. The times of rules 5 and 7 start when home comes on the screen. If the load step still runs then, the visit starts when it ends. If the content of home does not show, because the load failed, the result is "Later visit".
3. **A load on Script or on a chosen lesson.** The load step makes the reads of rule 1 and runs only checks 1 and 2, before the app decides the tour. Thus a new account gets its event before the tour ends. If these checks give no result, the first visit to home decides.
4. **Wait for the pull.** If checks 1, 2 and 3 give no result, home shows and the user can use it. The app waits until a sync of this page load runs to its end. A sync counts if `lastSuccessAt` is later than the start of the page load. A wrong clock can cost the wait, or show the popup one more time.
5. **Longest wait: 3 seconds,** from the time that the content of home shows. There is no wait if the device is offline, the session has expired, or a sync of this page load already ran to its end.
6. **After the wait.** The app reads the sync state again, then the event log. It then makes all 6 checks with the new facts. If the pull did not end, it decides with the data on the device. Check 5 stops a new device.
7. **Last moment: 4 seconds** after the content of home shows. If the popup is not open then, for example because its chunk did not load, it does not open in this visit. The result is "Later visit". Thus the popup never opens late.
8. **Use of a control.** In a visit with a load, the app starts to listen when the lazy code of section 6, rule 2 is loaded. The load step loads this code before its reads, so the app always listens before the content of home shows. We accept that the app misses a use of a control in the short time before that, for example a skip link, or a report form that opens and closes. "Update ready" can also show in that time: section 5 gives the result. In a visit with no load, the app listens from the start of the visit. The press that brought the user to home does not count. The app stops listening when the popup opens. A press of a pointer, a key, a click or a turn of the mouse wheel counts, on each part of the page. A screen reader can send a click only. A focus that the app moves does not count. The first use ends the wait. The control works as always.
9. **Failure.** An error in a step gives no popup and no message. It never stops home.

## 5. Which message wins

The first one in this list wins:

1. "Update needed".
2. "Update ready", until the user presses "Later".
3. The recovery codes, also while a request for new codes runs.
4. The welcome tour.
5. "What's new".

- While a message of 1 to 4 shows or is due, the popup waits for a later visit. If "Update ready" showed at any time in the visit before the popup opens, the result is "Later visit", also after a press on "Later". When the welcome tour ends, home comes on the screen again. This is a later visit.
- Just before it opens, the app checks that no dialog is open. If one is open, the result is "Later visit". Thus two overlays never show at the same time.
- The notice about an email address and the festival notice are parts of the page, not overlays. They do not stop the popup, and they stay below it.
- If "Update ready" comes while the popup is open, the popup stays. The notice is on the page below.

The popup opens by itself only on home. It never does so in a lesson, in `/review`, on a sign-in page, or on a link to another page (for example `/script`, `/you` or `/lessons/<id>`). After such a start, the first visit to home decides (section 4, rules 1 to 3).

**Settings.** The row "What's new" opens the same popup with all release texts, newest first. This is an action of the user, so sections 3 and 4 do not apply. On close, the app writes the version of the newest text by the same rule as on home. With an empty file, the row is not there.

## 6. Code and size

1. **Initial JS.** It has almost no room: 63.9 KiB of 64 KiB on 2026-12-25. So it holds only the calls that start the decision (in the load step, and at a change to home with no load), the place where the popup shows, and the import of rule 2 in `main.ts`. The code in `Home.svelte` that collects the facts for the tour (`syncedNow` and `tourNow`) moves to the lazy code of rule 2. Bead n1rg makes more room.
2. **On demand.** The decision, the listener of section 4, rule 8 and the version of the newest text load with the home data. The build takes this version from the data file and puts it in as a constant, as it does with `__APP_BUILD__`. The popup, its style and all release texts are in one other lazy chunk. The app loads that chunk only when checks 1 to 3 give no result, or for the row in Settings. So with an empty file it does not load. There is one exception. If another tab applies a new version, the old chunks go away. So `apps/web/src/main.ts` has a list of chunks that it loads when a new version is ready. Add the popup chunk to that list. The chunk then loads also when no popup is due. The import call adds a few bytes to the initial JS. The popup chunk itself does not count there.
3. **Offline.** The service worker precaches each JS and CSS file, except those of `/review`. So the texts of a build are always there with that build, also offline.
4. **Budgets.** The budgets for the initial JS and CSS do not change. The popup chunk has at most 6 KiB (gzip) for JS, CSS and texts together. Bead 6l7.271.5 adds this limit to `scripts/check-bundle-size.mjs`. Each new entry makes the chunk larger. If an entry breaks the limit, remove the oldest entries from the file in the same PR. Keep at least the 3 newest entries. The GitHub releases keep the old texts.
5. **One compare function.** The file check, the decision and the event code use the same pattern and the same function for the order of versions. The first of beads 6l7.271.4 and 6l7.271.14 that merges adds them in `apps/web/src/lib/events/`.
6. **Tests.** The file check takes the full entries as an argument. The decision reads only the newest version. Thus the app passes a list with the one constant of rule 2. If the file is empty, the app passes an empty list. So each unit test can pass its own entries. An end-to-end build has no release text, so that the popup covers home in no other end-to-end test. A test of the popup makes a build with its own texts (`apps/web/e2e/lib/releases.ts`). A production build always has the data file.

## 7. What does not change

- There is no database migration and no new route. The only API change is the new event type `release.seen` (bead 6l7.271.13).
- No ADR needs an amendment. "Update ready" and the service worker rules of [ADR-0002](../adr/0002-offline-storage-and-sync.md) stay as they are.
- The device keeps no second copy of the seen version, for example in `localStorage`. The event log is the only store.

## Links

- Event: [progress.md section 2.1](progress.md#21-the-last-release-text-that-the-user-saw), [sync.md section 7](sync.md#7-add-an-event-type)
- Version tags: [ADR-0014](../adr/0014-publish-only-from-a-github-release.md), section 2. "Update needed": [ADR-0015](../adr/0015-api-versioning.md), section 5
- Look: [What's new](../design-standard/components/feedback.md#whats-new) in the design standard. The human selected the design in bead 6l7.271.10
