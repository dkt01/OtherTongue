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
| TalkBack 17.2 | ADB turns TalkBack on, opens the app in Chrome and sends keys. The test reads the text that TalkBack sends to the speech engine from logcat. | Local only, with a phone on ADB. | Passes on an Android 13 phone, two runs in sequence on 2026-12-21. Real swipes and double-taps are not possible on that phone. |
| TalkBack on an emulator in CI | Not tried. | - | Unknown. |

Each platform has one sample test on the sign-in screen. The Core track tests are other beads (OtherTongue-6l7.145, OtherTongue-6l7.17).

## 3. NVDA

### 3.1 Choice

`@guidepup/guidepup` 0.41.0 and `@guidepup/playwright` 0.21.0 (both MIT). The library names the NVDA build that it uses (NVDA 2026.3.2, portable) and its SHA-256. NVDA has the GPL-2.0 licence. The tests download it when they run; the repository and the app do not contain or distribute it.

`@guidepup/setup` is the usual installer. We do not use it. Its optional dependency `@guidepup/record` installs `ffmpeg-static` (GPL-3.0-or-later), which only macOS recordings need. On Windows its `setup` command changes nothing. Its `install` command downloads and unpacks one file. [`install.mjs`](../../apps/web/screenreader/nvda/install.mjs) does the same from the manifest of the pinned library.

`plist`, a dependency of Guidepup that only its macOS code uses, has an advisory in versions before 5.0.1. An `overrides` entry in `package.json` selects a fixed version.

### 3.2 Where it runs

Guidepup lists Windows Server 2022 and 2025 as supported. It does not list Windows 11. The workflow [`screen-reader.yml`](../../.github/workflows/screen-reader.yml) runs the sample on `windows-2025` and on `windows-11-arm`, which is Windows 11 on an Arm processor. GitHub has no x64 Windows 11 runner that is free for this repository.

Result on 2026-12-21 (workflow run 50949188548): the sample passes on both. NVDA says "main landmark, section, Username, edit, required" and "Password, edit, protected, required".

Windows 11 needed one more step. The first runs failed there, because a window of Windows held the front: first "Windows Security", then "Microsoft account". Guidepup moves to the browser by its window title, and could not. The workflow now turns off the firewall of the runner and stops `WWAHost`, the process of the "Microsoft account" window. A new image of the runner can show another window. Then the test fails with "Unable to focus the application window", and the log shows the titles that NVDA read.

`navigateToWebContent` of Guidepup clicks the middle of the page. On the sign-in screen that click pressed "Sign in" and showed the form errors. [`open.ts`](../../apps/web/screenreader/nvda/open.ts) loads the page again after it. New tests use `openWithNvda` from that file.

### 3.3 Local Windows 11

Not verified locally. NVDA takes the keyboard and the focus while the tests run, so the person cannot use the computer. Guidepup stops an NVDA that already runs, and starts it again after the test (from its documentation; not tried).

## 4. TalkBack

### 4.1 What works

Tried on an Android 13 phone with TalkBack 17.2 and Chrome.

1. `adb shell settings put secure enabled_accessibility_services …` turns TalkBack on and off.
2. With TalkBack's developer setting "Log output level" at "VERBOSE", each thing that TalkBack says is a logcat line: `V/talkback: SpeechControllerImpl: Speaking fragment text="…"`. The log tag includes the class name, so `logcat -s talkback` finds nothing.
3. TalkBack follows the input focus. A Tab key (`adb shell input keyevent`) moves the focus, and TalkBack says the name, the role and the state of the new element, for example "Required. Editing. Username. Edit box".
4. `adb reverse` lets Chrome on the phone open the build on the computer at `localhost`, which is a secure context. It connects over IPv4, so the preview server listens on `127.0.0.1`.

What the harness must do, or speech is missing:

- Read a running `logcat`. At "VERBOSE", TalkBack fills the log buffer of the phone in seconds, so a later dump loses lines.
- Load the page again after TalkBack starts. In the runs where the page loaded only before TalkBack started, TalkBack said nothing about the fields.
- Wait until TalkBack is quiet. The phone needs several seconds to load the page.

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

Items 1 to 3 and 6 need speech after a focus change or a key press. The harness can give speech after a Tab key. No test of those items exists yet, and the other keys were not tried.

The keys can also leave the page. After the last control, Tab goes to the toolbar and the address bar of Chrome. There TalkBack reads suggestions from the history of the person. A test must press only as many keys as the page has controls.

Two ways could give real gestures. Neither was tried.

- A device or an emulator with a newer kernel, where `uinput` can make a virtual touchscreen.
- A small accessibility service app for tests only, which sends gestures with `dispatchGesture`. It must be installed on the phone.

The choice is a decision for the human.

### 4.3 What a pass proves

A pass proves that TalkBack asked the speech engine to say the text. It does not prove that a person heard it, or how the voice pronounced it. It does not prove what a swipe reaches, or the order of the swipe navigation.

### 4.4 Emulator in CI

Not tried. A standard Android emulator image with only the Android Open Source Project has no TalkBack. A CI job would need an image or an APK that has TalkBack, and its developer setting. Do not count on it before someone runs it.

### 4.5 Privacy and the state of the phone

The tests run on a phone that a person also uses.

- The harness writes the old values to a file in the temporary folder before the first change. It puts them back at the end, also after a failure. After a stopped run: `npm run sr:talkback:restore -w apps/web`.
- At "VERBOSE", the log can hold text of other apps. The harness clears the log at the end. It leaves notification events out of the speech that it reads.
- TalkBack is off while the test opens its page, and goes off before the test closes its tab. So TalkBack does not read the other tabs.
- A run opens one tab and closes that tab. A run that stops in the middle leaves it open.
- The harness stops TalkBack's question for the notification permission with a permission flag, and removes the flag at the end.
- It does not remove the entry of the test page from the Chrome history.
- The first start of TalkBack on a phone shows a tutorial. The harness closes it. TalkBack then does not show it again.

## 5. Recommendation

1. Write the NVDA tests of KB-13a (OtherTongue-6l7.17) with this harness.
2. Write the TalkBack tests that need only speech after a focus change.
3. Decide how to make gestures (section 4.2) before the gesture items count as blocking.
