# KB-0: keyboard device check (throwaway)

Bead OtherTongue-6l7.3. Spec: `docs/specs/keyboard.md`, section 14 items 2 to 4 and Q12.

This page is a spike. Do not reuse it in `apps/`.

## Run

You need Node.js, `adb` on the PATH and USB debugging on the phone.

```sh
node spikes/keyboard-input/serve.mjs          # http://localhost:8099/
adb reverse tcp:8099 tcp:8099                  # Android over USB: the phone sees http://localhost:8099/
```

For an iPhone, use the LAN address of the computer, for example `http://192.168.1.20:8099/`. Safari treats a LAN address as an insecure origin, but the checks here do not need a secure context.

While the server runs, any device on the network that can reach the port can send it requests. By default it listens on `127.0.0.1` only. For an iPhone, start it with `HOST=0.0.0.0`. Stop the server after the check. Treat `results.jsonl` as unauthenticated input.

Each run writes its facts to `results.jsonl` (git-ignored) so the checks can be read without copying text from the phone.

## What to check

1. No OS keyboard opens when you tap the field (item 2).
2. Tap a key button. Focus stays in the field. The caret is where it should be (item 3).
3. Tap the panel padding and the gaps between buttons. Focus stays in the field (Q12).
4. Tap "Telugu keys (toggle)". The OS keyboard opens now, and the field keeps focus. Tap again: the keyboard closes (item 4).
5. "Run automatic checks" inserts text, moves the caret, sends `InputEvent`s and prints the result.

## Results

### Android (2026-12-06)

The log of this run is `results-android-2026-12-06.jsonl` (it holds no personal data). The Chrome, Android and Gboard versions come from adb (`dumpsys package`, `getprop`), because the browser reports a reduced user agent. The log has no tap coordinates.

Device: Nexus 6 (shamu), LineageOS 20 (Android 13, API 33), Chrome 158.0.8127.107, Gboard 18.6.3 as the keyboard. The page was served over `adb reverse` as `http://localhost:8099/`. Taps came from `adb shell input tap` (injected touchscreen events, not a finger). The state of the OS keyboard came from `dumpsys input_method` (`mInputShown`).

| Check | Result |
|---|---|
| Tap on the `inputmode="none"` field | `focusin` fired. No keyboard (`mInputShown=false`). The viewport stayed at 599 CSS px. |
| Tap a key button | One `insertText` input event per tap. Focus stayed in the field. The caret stayed where `setRangeText` and `setSelectionRange` put it. |
| Dispatched `InputEvent` | A listener on the field received it. The field value matched. |
| Tap on a dead area and on the panel padding (far from any key) | Focus stayed in the field. No keyboard. Chrome sent no compatibility `mousedown`. |
| Tap in the middle of a 16 CSS px gap (8 CSS px from each key), and in the padding 9 CSS px from a key | Chrome moved the tap to the nearest key (the `pointerdown` target was the key), and the key fired. The screen has 3.5 device pixels per CSS px, and the adb taps used device pixels. |
| Tap on the page heading (control) | The field lost focus, as expected. |
| Toggle `inputmode` to `text` with blur and refocus (in a `click` handler) | The field had focus again. Gboard opened (`mInputShown=true`, viewport 251 CSS px). |
| Toggle back to `none` with blur and refocus | Gboard closed. The field had focus. Keys still worked. |

Not checked on Android: a toggle in a `pointerdown` handler and a toggle while Gboard composes a word. Other keyboards and browsers, for example Samsung, are not checked. (bead OtherTongue-6l7.3 stays open for these). The tap script moved no finger over a key, so drag and long-press behavior is not covered.

### iOS (2026-12-06)

Device: iPhone 15 Pro Max, iOS 27.2.1 (reported by the owner; the user agent says Safari 27.2 and a frozen "iPhone OS 18_7"), standard iOS keyboard. A person tapped. The page was served over the LAN. The log is `results-ios-2026-12-06.jsonl`. The screen is 430 CSS px wide with 3 device pixels per CSS px.

| Check | Result |
|---|---|
| Tap on the `inputmode="none"` field | `focusin` fired and the caret showed. No keyboard: the viewport stayed at 775 CSS px. |
| Tap a key button | One `insertText` input event per tap. Focus stayed in the field. The caret stayed where it was set. |
| Tap in a gap between keys | `pointerdown` target was the panel. A character was entered (the `click` went to the nearest key). Focus stayed in the field. |
| Tap on the dead area | Focus stayed in the field. No character. The panel padding was not tested on iOS. |
| Tap on the page heading (control) | The field lost focus (`focusout`), as expected. |
| Toggle `inputmode` to `text` with blur and refocus (in a `click` handler) | The iOS keyboard opened (viewport 775 to 453 CSS px). The field had focus. A letter typed on it entered at the end of the value. |
| Toggle back to `none` | The keyboard closed (viewport back to 775). The field had focus. Keys still worked. |
| Caret at `focusin` | `selectionStart` read 0 at `focusin` even when the caret was at the end (5 or 6 a moment later). A controller that reads the edit state in a `focusin` handler gets a wrong caret on iOS. Desktop Chrome reports the real caret. KB-5a reads it after `focusin`. |
| `touchstart` handler | The page has none on the panel. Focus stayed anyway (Q12). |
| Run automatic checks | Inserted text, moved the caret, received the `InputEvent`s. The value matched. |

One unexplained entry: the viewport height changed to 484 and later to 1155 while the field had no focus. It looks like a double-tap zoom and then a pinch (log lines 761 to 801). No keyboard check depends on it. The spec has no `touch-action` rule. KB-14 checks whether the panel needs `touch-action: manipulation`.

### Desktop Chrome (2026-12-06)

Chrome 158.0.8127.108 (read from the installed program) on Windows 11, driven by Playwright mouse input (`desktop-check.mjs`, which needs the `playwright-core` package). The page log is `results-desktop-chrome-2026-12-06.jsonl`. The script output, with the press-without-release state, is `results-desktop-chrome-script-2026-12-06.json`.

| Check | Result |
|---|---|
| Click on a key, in the middle of a gap, on the panel padding and on the dead area | Focus stayed in the field every time. The caret stayed. A click in the gap entered no character (desktop Chrome does not move a click to a key). |
| Mouse down on the gap with no release | Focus stayed in the field (script output, not in the page log). |
| Click on the heading (control) | The field lost focus. |
| Toggle `inputmode` (blur and refocus) | `inputmode` changed to `text` and back to `none`. The field had focus after each. |
| Run automatic checks | Pass (caret at the end, `InputEvent`s received, value matched). |

### Desktop Firefox (2026-12-06)

Firefox 161.0.1 on Windows 11, driven by the owner with a mouse and the physical keyboard. No log was kept. The owner reported the results.

| Check | Result |
|---|---|
| Steps 1 to 5 | Worked the same as on iOS Safari. |
| Click between on-screen keys | No character typed. Focus stayed in the field. |
| Click "Telugu keys (toggle)" | No on-screen keyboard appears. Desktop has none. Typing with the physical keyboard worked. |

Not checked: desktop Safari. The owner decided on 2026-12-06 to skip it for now. It moves to KB-11.
