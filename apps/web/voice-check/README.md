# Device voice check page

A test page that answers one question: can this phone speak Telugu, also installed and offline? It is not part of the learner app. It was made for bead OtherTongue-6l7.176. The phone test is bead OtherTongue-6l7.177. The background is [spike 0001](../../../docs/spikes/0001-tts.md).

The page:

- lists every voice of the browser (name, language, on device or not, default) and says if one is Telugu;
- speaks 20 Telugu items (5 letters, 10 words, 5 lines) with a Telugu voice only. With no Telugu voice, it says so and speaks nothing;
- makes a text report that you can copy;
- works in airplane mode after the first load.

It sends no data. Its content security policy blocks requests from the page (`connect-src 'none'`). Two things are outside the page: GitHub sees the normal requests that load it, and a voice marked "online" can send the test words to the company that makes the voice.

## Address

`https://dkt01.github.io/OtherTongue/` (origin `https://dkt01.github.io`)

The page is not there until you publish it.

## Publish the page (once, on a computer)

1. Merge the pull request of this page. GitHub can start the workflow only from `main`.
2. On GitHub, open the repository. Open **Settings**, then **Pages**. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Open **Actions**, then **Publish voice check page**. Click **Run workflow**, with branch `main`.
4. Wait for the run to pass. The **Publish to GitHub Pages** job shows the address. If it differs from the address above, use the one that the job shows.

## Test a phone

Use at least 1 iPhone (Safari) and 1 Android phone (Chrome). Do these steps on each one.

### 1. In a browser tab

1. Turn the sound up. On an iPhone, also turn silent mode off.
2. Open the address. Wait for **Saved for offline use**.
3. Read the line under **1. Voices**. It says if the phone has a Telugu voice. If it has none, do [Get a Telugu voice](#get-a-telugu-voice) first, but copy a report before you do.
4. Tap **Speak all** and listen. The result "spoke" means only that the browser said so. Judge the sound yourself.
5. Score what you hear from 1 to 5 (correct and natural).
6. Under **3. Report**, type the OS version from the phone settings. Tap **Copy report**.
7. Paste the report into a note or a message to yourself. Fill in the lines under "Tester notes".

### 2. Installed, in airplane mode

1. Install the page:
   - iPhone: in Safari, tap **Share**, then **Add to Home Screen**.
   - Android: in Chrome, open the menu, then tap **Install app** or **Add to Home screen**.
2. With the network still on, open **Voice check** from the home screen. Wait for **Saved for offline use**. An iPhone saves the installed app apart from Safari, so do not skip this step.
3. Close the app fully. Turn on airplane mode. Check that Wi-Fi is off too.
4. Open the app again. The line near the top must say **Mode: installed app, offline**.
5. Tap **Speak all**, listen, and tap **Copy report**. Paste the report next to the first one.
6. If you have more than one Telugu voice, select each one under **Telugu voice to use** and listen. An "online" voice is expected to fail in airplane mode.

### Get a Telugu voice

Menu names differ between OS versions. Write down the steps that worked, and the download size.

- iPhone: **Settings**, **Accessibility**, **Spoken Content** (or **Read & Speak**), **Voices**. Look for **Telugu** and download a voice.
- Android: **Settings**, search for **Text-to-speech**. Open the settings of the speech engine, then **Install voice data**. Look for **Telugu**.

Then close the page, open it again, and check the line under **1. Voices**. If the phone has no Telugu voice to download, that is a result too. Copy the report.

## After the test

1. Paste the reports into the notes of bead OtherTongue-6l7.177 (`bd update OtherTongue-6l7.177 --append-notes "<report>"`). Beads data stays on your computer.
2. To take the page off the internet: on GitHub, open **Settings**, **Pages**, and unpublish the site.
3. On the phone, delete the **Voice check** app.

## For developers

Run these commands from the repository root:

```sh
npm run build:voice-check -w apps/web                                # writes apps/web/voice-check/dist/
npm exec -w apps/web -- vite preview --config voice-check/vite.config.ts   # serves the build on this computer
npm run test:e2e -w apps/web -- voice-check --project=chromium      # Playwright, with a pretend speechSynthesis
npm test -w apps/web -- voice-check                                 # Vitest
```

If you add or rename a built file, add it to the list in `public/sw.js`.
