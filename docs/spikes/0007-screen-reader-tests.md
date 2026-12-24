# Spike 0007: Automated screen-reader tests with NVDA and TalkBack

- **Bead:** OtherTongue-uei.10
- **Status:** Done, with limits for TalkBack (section 4). The harness is in [`apps/web/screenreader/`](../../apps/web/screenreader/). It is not throwaway code.
- **Date:** 2026-12-21
- **Author:** qa-tester (agent)

How to run the tests: [building.md, Screen reader tests](../building.md#screen-reader-tests).

## 1. Question

How can automated tests check what a screen reader says in the app, with NVDA on Windows 11 and with TalkBack on Android 13? Where can each run: in CI or only on a local machine?

## 2. Answer

| Platform | How | Where | State |
|---|---|---|---|
| NVDA | [Guidepup](https://www.guidepup.dev) starts a portable NVDA and reads its speech. Playwright drives Chromium. | CI (GitHub-hosted Windows runners). | Passes on Windows Server 2025 and on Windows 11 (Arm). |
| NVDA on a local Windows 11 machine | The same commands. | Local. | Not verified locally. |
| TalkBack 17.2 | ADB turns TalkBack on, opens the app in Chrome and sends keys. The test reads the text that TalkBack sends to the speech engine from logcat. | Local only, with a phone on ADB. | On an Android 13 phone, the samples pass (section 4.1). Real swipes and double-taps are not possible on that phone. |
| TalkBack on an emulator in CI | Not tried. | - | Unknown. |

NVDA has one sample test, on the sign-in screen. TalkBack has four: the sign-in screen, a screen of a signed-in user, a lesson, and a lesson that starts with due reviews. The Core track tests are other beads (OtherTongue-6l7.145, OtherTongue-6l7.17).

## 3. NVDA

### 3.1 Choice

`@guidepup/guidepup` 0.41.0 and `@guidepup/playwright` 0.21.0 (both MIT). The library names the NVDA build that it uses (NVDA 2026.3.2, portable) and its SHA-256. The download is a repackage of NVDA by Guidepup, with a changed configuration. NVDA has the GPL-2.0-or-later licence. The tests download it when they run. The repository and the app do not contain or distribute it.

`@guidepup/setup` is the usual installer. We do not use it. Its optional dependency `@guidepup/record` installs `ffmpeg-static` (GPL-3.0-or-later), which only macOS recordings need. On Windows its `setup` command changes nothing. Its `install` command downloads and unpacks one file. [`install.mjs`](../../apps/web/screenreader/nvda/install.mjs) does the same from the manifest of the pinned library.

`plist`, a dependency of Guidepup that only its macOS code uses, has an advisory in versions before 5.0.1. An `overrides` entry in `package.json` selects a fixed version.

### 3.2 Where it runs

Guidepup lists Windows Server 2022 and 2025 as supported. It does not list Windows 11. The workflow [`screen-reader.yml`](../../.github/workflows/screen-reader.yml) runs the sample on `windows-2025` and on `windows-11-arm`, which is Windows 11 on an Arm processor. GitHub has no x64 Windows 11 runner that is free for this repository.

Result on 2026-12-21 (workflow run 50975218275, commit `53d04a02`, with the firewall rule): the sample passes on both. Later commits of this branch change the TalkBack harness and documents, not the NVDA code. NVDA said:

- "banner landmark, Other Tongue"
- "main landmark, section, Username, edit, required"
- "Password, edit, protected, required"

The changed configuration starts a remote control server in NVDA, on port 6837 of all network interfaces, with a key that is public. Guidepup reads the speech and sends the keys through it, so the server cannot be off. An inbound firewall rule blocks `nvda.exe` from the network. The workflow adds the rule. On a local machine, [`firewall.ts`](../../apps/web/screenreader/nvda/firewall.ts) stops the run before NVDA starts if the rule is not there or the firewall is off. Connections from the same computer pass. A connection from a second computer was not tried.

Windows 11 needed one more step. The first runs failed there, because a window of Windows held the front: first "Windows Security" (the notification of the firewall), then "Microsoft account". Guidepup moves to the browser by its window title, and could not. The workflow turns off the firewall notifications, and keeps the firewall on. It also stops these processes, whose windows can hold the front: `WWAHost`, `UserOOBEBroker`, `Microsoft.AAD.BrokerPlugin`, `CloudExperienceHostBroker`, `SearchHost`, `PickerHost` (the "Windows Security" window), `OneDriveSetup`, `wsl` and the terminal window of `wsl`. The Windows 11 runner is the one that shows such windows, and it does not show the same ones in each run. A new image of the runner can show another window. Then the test fails with "Unable to focus the application window", and the log shows the titles that NVDA read. Stopping `SearchHost` does not remove the Search window: Windows starts a new process at once. So `openWithNvda` also clicks the browser window if the Search window is in front.

`navigateToWebContent` of Guidepup clicks the middle of the page. On the sign-in screen that click pressed "Sign in" and showed the form errors. On other screens it can follow a link or save data. It also presses Tab, then toggles between browse mode and focus mode two times, then presses Escape. By the [NVDA source](https://github.com/nvaccess/nvda/blob/release-2026.3.2/source/browseMode.py), if Tab moves the focus to a field, NVDA goes into focus mode, the two toggles make it a manual focus mode, and Escape does not leave a manual focus mode. So [`open.ts`](../../apps/web/screenreader/nvda/open.ts) makes the page ignore the mouse and the Tab key ([`ignore-input.ts`](../../apps/web/screenreader/nvda/ignore-input.ts)) while Guidepup does these steps, and then lets them through again. This cannot stop NVDA if NVDA moves the focus itself. New tests use `openWithNvda` from that file.

Until 2026-12-24, `open.ts` loaded the page again after these steps instead. Some runs then failed: at the first key, NVDA said only "e", or nothing. NVDA says a typed character, by default, only in an editable control, so "e" shows that the key reached such a control. The likely cause is that NVDA was not yet ready for the new document. This is not proven. One run failed at the second key, and its cause is not known. On a failure, the test logs what NVDA said, the window in front and the focused element.

A separate start page for that click did not work: after the next load, NVDA said nothing on the Windows Server runner.

### 3.3 Local Windows 11

Not verified locally. NVDA takes the keyboard and the focus while the tests run, so the person cannot use the computer. Guidepup stops an NVDA that already runs, and starts it again after the test (from its documentation; not tried).

## 4. TalkBack

### 4.1 What works

Tried on an Android 13 phone with TalkBack 17.2 and Chrome.

1. `adb shell settings put secure enabled_accessibility_services …` turns TalkBack on and off.
2. With TalkBack's developer setting "Log output level" at "VERBOSE", each thing that TalkBack says is a logcat line: `V/talkback: SpeechControllerImpl: Speaking fragment text="…"`. The log tag includes the class name, so `logcat -s talkback` finds nothing.
3. TalkBack follows the input focus. A Tab key (`adb shell input keyevent`) moves the focus, and TalkBack says the name, the role and the state of the new element, for example "Required. Editing. Username. Edit box".
4. `adb reverse` lets Chrome on the phone open the build on the computer at `localhost`, which is a secure context. It connects over IPv4, so the preview server listens on `127.0.0.1`.

Result on 2026-12-22, at commit `8d16c438`, in two runs in sequence of `npm run test:sr:talkback`. Later commits of the branch of bead OtherTongue-uei.10 changed only documents.

| Sample | Result | What TalkBack said |
|---|---|---|
| Sign-in screen, signed out | Passes 2 of 2 | First Tab: "Required. Username. Edit box" (in one run "Required. Editing. Username. Edit box"). Second Tab: "Required. Editing. password. Password. Edit box". |
| Settings screen, signed in | Passes 2 of 2 | "Help. link" |

Playwright reported 6.7 and 7.4 minutes for the two runs, with the build. After the second run, the accessibility services, the accessibility switch and the notification permission flags had the same values as before the first run. The harness also restored the log output level of TalkBack: it deletes its restore file only after that step, and the file was gone.

Bead OtherTongue-dfmt added two samples. Result on 2026-12-22, at commit `890a7cdd`, in two runs in sequence of `npm run test:sr:talkback`. Later commits of that branch change only documents.

| Sample | Result | What TalkBack said |
|---|---|---|
| Fixture lesson | Passes 2 of 2 | "Start lesson. Button", then after that button "Keep letters. Button" |
| Lesson with due reviews, after "Start lesson" and the letter-names dialog | Passes 2 of 2 | "Not checked. In group, option 1 of 2. mountain. Radio button. In Meaning of నది" (in both runs; a run can give "river" in place of "mountain") |

The sign-in sample and the settings sample passed in these runs too. Playwright reported 12.8 minutes for each run, with the build.

At commits `266fdc0a` and `53d04a02`, the sign-in sample failed at the second Tab (bead OtherTongue-x81i). Observed on the phone:

- The second Tab moved the focus to the password field. A script in a temporary build reported the focus events of the page.
- TalkBack did not say the field. It logged `Queued speech item`: the new speech waited for the announcement of the on-screen keyboard. An announcement of autofill came next, and the field was never said.
- While it waited, TalkBack logged `Bad utterance ID: cache_0`, `cache_1` and so on, about two lines each second. The lines started just after the keyboard announcement, the first speech with its own language (`en_US`).
- After the username field got the focus, there were 31 such lines in about 15 seconds. They came again after TalkBack went off and on. In a run with more focus changes, they passed 80 lines and lasted more than 40 seconds.

The conclusion, from these lines: TalkBack fills a speech cache, and the speech engine says nothing new until it ends. So the harness treats these lines as work of TalkBack, and sends a key only after 8 seconds with no speech and no cache line. Both samples passed at commit `f693fbb4` without this wait. Why is not known: the harness changes after that commit, up to `266fdc0a`, changed only messages and logs.

What the harness must do, or speech is missing:

- Read a running `logcat`. At "VERBOSE", TalkBack fills the log buffer of the phone in seconds, so a later dump loses lines.
- Load the page again after TalkBack starts. In the runs where the page loaded only before TalkBack started, TalkBack said nothing about the fields.
- Wait until TalkBack is quiet, after a page load and before each key. The phone needs several seconds to load the page. TalkBack also needs time to fill its speech cache (above).
- Read the address bar before Enter. The bar can lose the first typed key, and Chrome then sends the rest to a web search.
- Poll for the address bar. Right after TalkBack goes off, a screen dump can lack it.

The harness sets the log level through TalkBack's settings screens, and puts it back after the run. It finds the screens by their English text.

### 4.2 What does not work

| Method | Result on the phone |
|---|---|
| `adb shell input swipe` or `input tap` | These events skip TalkBack's touch exploration. A swipe scrolls and a tap clicks, as with TalkBack off. |
| `sendevent` to the touchscreen | SELinux denies the write. |
| `uinput` or `hid` (virtual touchscreen) | Both fail: the kernel of the phone is too old for them. |
| Chrome DevTools over `adb forward` | Chrome offered no DevTools socket. The cause is not known. |

So the tests cannot make a TalkBack swipe or double-tap. These items of [the keyboard specification, section 12.4](../specs/keyboard.md#124-screen-reader-and-device-tests) cannot run with this harness on this phone:

- item 4: a TalkBack double-tap on a key inserts exactly one character;
- item 5: the user reaches a panel key in 3 swipes or fewer.

Items 1 to 3 and 6 need speech after a focus change or a key press. The harness can give speech after a Tab key (section 4.1). No test of those items exists yet, and the other keys were not tried.

The keys can also leave the page. After the last control, Tab goes to the toolbar and the address bar of Chrome. There TalkBack reads suggestions from the history of the person. A test must press only as many keys as the page has controls.

Two ways could give real gestures. Neither was tried.

- A device or an emulator with a newer kernel, where `uinput` can make a virtual touchscreen.
- A small accessibility service app for tests only, which sends gestures with `dispatchGesture`. It must be installed on the phone.

The human decided on 2026-12-21: items 4 and 5 are manual checks. The change of the keyboard specification is in bead OtherTongue-loxj.

With keys only, a test hears the controls that can have the focus, and announcements of the app. It does not hear headings, paragraphs, Telugu prompt text or the order of a swipe. So the TalkBack tests of the Core track (OtherTongue-6l7.145) cannot check these items.

### 4.3 How a test starts signed in, with a course and saved progress

`phone.signIn()` opens a page of the stand-in API on the origin of the test. The page names the test user of the e2e tests in `localStorage`. On the Settings screen of that user, the first Tab went to the Help link, not to the first control: the tap that sets the start of the Tab order lands in the header.

Before each test, the harness deletes the data and the service worker of the origin, with TalkBack off. So a test starts with no user, pack, events, sync cursor or settings. The run also deletes them at its end.

The harness serves a course and saved progress to the phone (bead OtherTongue-dfmt). The browser tests serve them with `page.route`, which the phone cannot use. So a stand-in server on the computer serves them ([`stub.ts`](../../apps/web/screenreader/talkback/stub.ts)), and the preview server forwards `/api` and `/packs` to it:

- The course is a content pack at `/packs/te-core/`. The app installs it as it installs each pack. The e2e build asks for no signature.
- The saved progress is the answer of `GET /api/v1/sync/events`. The app pulls it as the progress of another device of the learner.
- The app pushes its own events first. The stand-in server accepts them with `POST /api/v1/sync/events` and keeps none ([sync spec](../specs/sync.md)).

`phone.serve` sets the course and the saved progress for one test.

This spike does not cover the review session outside lessons ([spaced repetition, section 6](../specs/spaced-repetition.md#review-session)). The review test opens a lesson that starts with due reviews.

In the review test, TalkBack first reads the buttons of the letter-names dialog of the fixture lesson. The test answers it, then finds a choice of a due review.

No sample tests the dictionary. A temporary test with the same course opened `/dictionary` on 2026-12-22, and TalkBack said the search field.

### 4.4 What a pass proves

A pass proves that TalkBack asked the speech engine to say the text. It does not prove that a person heard it, or how the voice pronounced it. It does not prove what a swipe reaches, or the order of the swipe navigation.

### 4.5 Emulator in CI

Not tried. A standard Android emulator image with only the Android Open Source Project has no TalkBack. A CI job would need an image or an APK that has TalkBack, and its developer setting. Do not count on it before someone runs it.

### 4.6 Privacy and the state of the phone

The tests run on a phone that a person also uses.

- Before the first change, the harness writes the old values to a file in `~/.othertongue`. The file lists the accessibility services that were on. The harness deletes the file after it restores the values. The name of the file holds a hash of the serial, so the values go back to the same phone only. It puts them back at the end, also after a failure. After a stopped run: `npm run sr:talkback:restore -w apps/web`.
- At "VERBOSE", the log can hold text of other apps. The harness clears the log at the end. It leaves notification events out of the speech that it reads.
- TalkBack is off while the test opens its page, and goes off before the test closes its tab. So TalkBack does not read the other tabs.
- A run opens one tab and closes that tab. Before it types an address or closes the tab, it checks that Chrome is in front and shows the test origin. If not, it types nothing, and the tab stays open. A run that stops in the middle also leaves it open.
- The output of a run can hold text that TalkBack read from the phone. The sample tests print what TalkBack said.
- The harness stops TalkBack's question for the notification permission with a permission flag, and removes the flag at the end.
- It does not remove the entry of the test page from the Chrome history.
- The first start of TalkBack on a phone shows a tutorial. The harness closes it. TalkBack then does not show it again.

## 5. Recommendation

1. Write the NVDA tests of KB-13a (OtherTongue-6l7.17) with this harness.
2. Write the TalkBack tests that need only speech after a focus change.
3. Check the two gesture items (section 4.2) by hand, as decided.
