# Overall visual style and navigation: 3 options

- **Bead:** OtherTongue-uei.42. The selection bead is OtherTongue-uei.43.
- **Status:** Selected by the human, 2026-12-11: the layout of option C with the colors of option A. The `accessibility` agent checked commit `1bc0716` (review panel run 2: PASS). It has not checked the changes that came with the choice. See [Accessibility notes](#accessibility-notes).
- **Inputs:** [plan, Phase 2](../../docs/plan.md#phase-2--walking-skeleton-deployed), [ADR-0002](../../docs/adr/0002-offline-storage-and-sync.md) ("Sync state in the UI", "Shared devices and sign-out", "Service worker caching"), [ADR-0003](../../docs/adr/0003-telugu-fonts.md), [ADR-0004](../../docs/adr/0004-authentication-and-sessions.md), [ADR-0015](../../docs/adr/0015-api-versioning.md) section 5, [sign-in spec](../../docs/specs/auth.md), [progress spec](../../docs/specs/progress.md) section 10.
- **Builds on:** the selected [home screen, 6l7.32 option B](../OtherTongue-6l7.32/README.md) and the selected [lesson player, 6l7.30 option C](../OtherTongue-6l7.30/README.md).
- **Used by:** beads OtherTongue-uei.44, uei.47, uei.49, uei.70, uei.73, uei.75 (the style and navigation) and uei.76 (the color choice).

## Selected: option C with the colors of option A

The human chose on 2026-12-11, in chat, with these exact words:

> "I like the design of option C but the colors of option A.  Yes, the user must sign in before the first leson.  Yes, add a dark/light/system settings choice for light/dark mode."

| Answer | What it means |
|---|---|
| Design | The layout, type and navigation of option C, with the colors of option A, in light and dark |
| Sign-in | A person must sign in before the first lesson |
| Light and dark | Settings has a choice: System, Light or Dark. See [Color choice](#color-choice-system-light-or-dark). |

[option-c.html](option-c.html) holds the selected design. [option-a.html](option-a.html) and [option-b.html](option-b.html) stay as a record, and they did not change.

After the choice, these things changed in `option-c.html`:

- All color tokens are those of option A. This includes error, right, draft, focus and border colors. Screen 1 shows them with their contrast ratios.
- Settings (screens 11 and 13) has the color choice. It replaces the line "Light or dark, as your device is set."
- The recovery code list (screen 9) has more room for its numbers at 200% text.
- The sync state label on screen 12 is "Sign in again", not "Session ended".
- The sign-out dialog (screen 13) has new text. See [Sign out](#sign-out-with-changes-that-did-not-sync).

**Contrast changed.** Before, all text in option C was 7:1 or more. Now all text pairs are still 4.5:1 or more, which WCAG 2.2 AA requires, but some are below 7:1:

| Theme | Text pair | Ratio |
|---|---|---|
| Light | Muted text on side surface | 6.87:1 |
| Light | Muted text on selected | 6.19:1 |
| Light | Accent text on page or card | 6.70:1 |
| Light | Accent text on side surface | 6.09:1 |
| Light | Text on accent button | 6.70:1 |
| Dark | Muted text on selected | 6.09:1 |

The focus ring and the current page still differ by shape. Focus is a full outline. The current page has a fill, a thick bar on one edge, bold and underline.

## How to open

Open a file in a browser. Each file is static. It takes the Telugu font of the app from [telugu-font.css](../shared/telugu-font.css). Each screen shows 4 frames: phone light, phone dark, desktop light and desktop dark. A phone frame is 360 by 780 px, and you can scroll inside it. The controls do nothing, but you can select a color choice in `option-c.html`. The screens have the same numbers in all 3 files.

| # | Screen |
|---|---|
| 1 | Colors, contrast ratios and type scale |
| 2 | Home: next lesson and due reviews (restyles Alpha 0) |
| 3 | Script tab (restyles Alpha 0) |
| 4 | A done lesson (restyles the Alpha 0 lesson page, with the redo buttons of 6l7.32) |
| 5 | Lesson player: a right answer (restyles Alpha 0) |
| 6 | Dictionary: how you get there (placeholder) |
| 7 | Sign in |
| 8 | Create an account, with an error |
| 9 | Recovery codes, shown once |
| 10 | First visit after sign-up, with the notice for no verified email address |
| 11 | Settings (in C, with the color choice) |
| 12 | Sync states, and the notice for changes that could not sync |
| 13 | Sign out with changes that did not sync (drawn offline) |
| 14 | "Update ready" notice |
| 15 | Loading |
| 16 | Load error, offline |
| 17 | Sign in: wrong password |
| 18 | Sign in: offline |

## Short comparison

The designer wrote this comparison before the choice. `option-c.html` changed after it: the "Look" of C is now that of the colors of A.

| | [A: Plain tabs](option-a.html) | [B: Three places](option-b.html) | [C: Masthead and search](option-c.html) |
|---|---|---|---|
| In one line | The app of today, finished | Learn, Dictionary and Settings as 3 places | Learning tabs, with search and Settings always at the top |
| Navigation | 4 tabs and a "Settings" link | Bottom bar (phone) or side rail (desktop) | 3 tabs and a masthead |
| Way to the dictionary on a phone | Scroll to the end of the page | 1 tap, from any page | 1 tap at the top of the page |
| Sync state | A line in the header, always | A mark on "Settings", only when something waits or needs action | A word under "Settings", always |
| "Update ready" | A box above the page content | A box at the top of the page (phone) or at the end of the rail (desktop) | A strip under the masthead |
| Look | White and slate, blue, outlined | Warm paper, teal, rounded cards | Black and white, deep pink, thin rules |
| Density | Medium | Low (most room) | Medium, with the largest Telugu |
| Telugu in a list / in a quiz | 24 px / 56 px | 28 px / 64 px (59 px on a 360 px phone) | 30 px / 72 px (64 px on a 360 px phone) |
| Changes a decided behavior | No. It adds a tab. | **Yes.** See below. | No. It adds a masthead. |
| Build size | Smallest | Largest | Medium |

## What stays decided

These do not change in any option, except where B says so.

- Home is [6l7.32 option B](../OtherTongue-6l7.32/README.md). It has "Lessons", "Script" and "Progress". It shows the list and the lesson side by side on desktop, and as 2 pages on a phone.
- The lesson player is [6l7.30 option C](../OtherTongue-6l7.30/README.md). It has no app navigation during a lesson.
- The switches "Romanization", "English" and "Sound" keep their names. Settings shows the same saved values.
- Romanization is the casual messaging form. The app never shows ISO 15919.
- Done rows say "Redo options". Draft lessons have the banner and the "Draft" tag.

**Option B would change one decided behavior.** In 6l7.32, the tabs "Lessons", "Script" and "Progress" are at the end of the page on a phone. On desktop, they are in the top bar. In option B, they become a switcher at the top of the page. A new bar with "Learn", "Dictionary" and "Settings" takes the bottom of the phone, and it stays there. The human did not select B, so the 6l7.32 behavior stays.

## What the 3 options share

### Wording on home

The home screens use the text of the app today ([`view.ts`](../../apps/web/src/lib/path/view.ts) and [`Home.svelte`](../../apps/web/src/lib/path/Home.svelte)), so a new style changes no words there. The "Progress" tab and the redo buttons come from 6l7.32. The app does not have them yet. The desktop frames do not draw the "Skip to lesson" link of the app. Keep it.

There are 2 exceptions. The screens change these texts on purpose:

| Screen | The app says | The screens say | Why |
|---|---|---|---|
| 16, load error | Your progress is safe on this device. Connect to the internet, then try again. | Connect to the internet, then try again. Progress that already synced is safe in your account. | The browser can delete data on the device (ADR-0002, "Storage durability and eviction", rule 5). |
| 10, first-run tip | The tip ends with "Your progress is saved on this device only." | The tip does not have this sentence. | With an account, progress also syncs to the server. |

### Sign-up and sign-in

The screens follow the [sign-in spec](../../docs/specs/auth.md).

- A person must sign in before the first lesson (decided, 2026-12-11). With no current user, the app shows sign-in, not a lesson.
- Sign-up asks for an invite code, a username, a password and an optional email address. There is no second password field. Instead, "Show password" lets the learner check what they typed.
- Sign-in uses the username, not the email address. A wrong username and a wrong password give the same message.
- There is no passkey button. Passkeys come later (ADR-0004 section 8).
- Recovery codes show once, after sign-up, with "Copy all", "Download" and "I saved these codes".
- An account with no verified email address gets the 18-month deletion notice after each sign-in. Warning emails go to a verified email address only (ADR-0004 section 9).
- Settings has no "Change password", "Sign out on all devices" or "Delete account". They are not in Alpha 1. It does not show the email address, because the API does not send it.
- Not drawn: recover with a code, ask for a reset email, set a new password, `/verify-email`, add an email address, and make new codes. Beads uei.45 and uei.73 build them with the same form parts.

| Case | Message (proposed) |
|---|---|
| `invalid_credentials` | We could not sign you in with that username and password. Check both and try again. |
| `username_taken` | That username is taken. Choose another. |
| `invalid_username` | Use 3 to 32 letters or numbers, all from one alphabet. You can also use _ - and . between them. Some names are reserved. If the app does not accept your name, choose another. |
| `weak_password` | Use 12 characters or more, and do not use a common password. |
| `invalid_invite` | This invite code does not work. Ask for a new one. |
| `invalid_email` | Check the email address. |
| `rate_limited` | Too many tries. Wait {time}, then try again. |
| `busy` | The server is busy. Try again in a moment. |
| `update_required`, on every screen that calls the server | Update needed. This version of the app is too old. Load the new version, then try again. (Button: "Load new version") |
| Offline | You are offline. Connect to the internet to sign in. |

### Sync state

ADR-0002 asks the designer for the wording. Each state has an icon and words, not only a color. Screen 12 draws them. The indicator that is always on screen shows the live state only.

These states differ from the list in ADR-0002 on purpose. "Rejected" is a notice, not a state. "Sign in again" and "Update needed" are new states.

| State | Short | Line | Detail |
|---|---|---|---|
| All synced | Synced | All synced at {time} | Your progress is saved to your account. |
| Syncing | Syncing | Syncing… | The app is sending your latest answers. |
| Offline | Offline | Offline. {n} changes waiting | Your progress is saved on this device. It syncs when you are online again. |
| N waiting | {n} waiting | {n} changes waiting to sync | You are online. The app tries again by itself. |
| Sign in again (HTTP 401) | Sign in | Sign in again to sync | Your session ended. {n} changes are saved on this device. (Button: "Sign in") |
| Update needed (`update_required`) | Update needed | Update needed | This version of the app is too old to sync. {n} changes stay on this device. (Button: "Load new version") |

For builders:

- If more than one state applies, use this order: update needed, sign in again, offline, syncing, waiting, all synced. Show the first that applies.
- With nothing waiting, the offline line is "Offline. Saved on this device". "Sign in again" and "Update needed" then leave out the sentence about changes.
- Use the singular for 1 change.
- On "Update needed", the app stops syncing, keeps all local data and does not sign the learner out ([ADR-0015](../../docs/adr/0015-api-versioning.md) section 5). Bead OtherTongue-uei.70 builds it. This design gives only the row above and the `update_required` message.
- "Load new version" cannot work offline, or when no newer build exists. Bead OtherTongue-uei.70 writes the text for these 2 cases.
- Announce a change politely only for "Update needed", "Sign in again" and a new "could not sync" notice. Do not announce each sync.

### Changes that could not sync

The server can reject a change for good. Such a change leaves the outbox, and it does not count in progress (ADR-0002, "Sync protocol", row "Rejected events"). The rejection is permanent, so it is not a sync state. It is a notice, and the live state still shows.

- **Mark:** a "!" on "Settings", until the learner acknowledges the notice.
- **Notice, in Settings:** "{n} changes could not sync. The server did not accept them, so they do not count in your progress. Your other progress is fine. You do not need to do anything." (Button: "Got it")
- **After "Got it":** the mark and the notice go. Settings keeps one line: "{n} changes could not sync. They do not count in your progress." So the count stays visible, as ADR-0002 asks.
- "Got it" removes its own button. Move focus to the line that stays.
- `{n}` is the total number of rejected changes on this device.
- If more changes are rejected later, the mark and the notice come back. For each user, the app saves the number that the learner closed with "Got it".
- A change that the server can accept later (`unknown_type_or_version`) stays in the outbox. It counts as waiting, not here.

### Sign out with changes that did not sync

Sign-out asks first if the outbox is not empty (screen 13). Focus starts on "Cancel". With an empty outbox, sign-out does not ask.

The number in the dialog is the number of changes in the outbox. Changes that were rejected for good are not in the outbox, so they do not count (ADR-0002).

The end of the dialog text depends on the live state. It does not promise a short wait, because a change that the server cannot accept yet can wait for days:

| State | Text |
|---|---|
| Offline | To keep them, press Cancel and connect to the internet. Sign out later, after they sync. |
| Syncing, or N waiting | To keep them, press Cancel. Sign out later, after they sync. |
| Sign in again | To keep them, press Cancel, connect to the internet and sign in again. |
| Update needed | To keep them, press Cancel, connect to the internet and load the new version. |

### "Update ready"

- The text is "Update ready. Reload to use the new version. Your progress is saved." The buttons are "Reload" and "Later".
- The app reloads only after "Reload" (ADR-0002).
- Proposed: do not show the notice during a lesson, because a reload loses the place in the lesson. Show it when the learner leaves the lesson.
- Proposed: "Later" hides the notice until the next app start. Settings, under "About", keeps a "Reload" button (not drawn).
- The notice does not close by itself, and it does not take focus.
- The notice is part of the page, so it scrolls with it. A learner who is far down the page sees it after a scroll to the top. In option B on desktop, it is in the rail.

### Other

- **First run (placeholder):** screen 10 shows the one short tip of the app today, with "Got it". This design does not decide the first-run guide, help or "unlocked" notices. Bead OtherTongue-6l7.36 designs them.
- **Dictionary:** screen 6 is a placeholder. Bead 6l7.34 designs it in the chosen style. Show the dictionary entry only when the dictionary exists.
- **Progress:** the tab is in the navigation. Its page is in 6l7.32 and is not drawn again.
- **Colors:** by default, the app follows the light or dark setting of the device. The selected design lets the learner change this. See the next section.
- **Font:** Noto Sans Telugu for Telugu. The system font for English and romanization (ADR-0003, Q6). Telugu is 20 px or more, with line height 1.8 (1.7 for the large quiz word). The large quiz word gets smaller when its box is narrow, so that it stays whole on one line.

### Color choice: System, Light or Dark

Settings, under "This device", has a group named "Colors" with 3 radio buttons: "System", "Light" and "Dark". "System" is the default. Only `option-c.html` draws it. The mockup does not change its colors when you select one.

For builders (bead OtherTongue-uei.76):

- **Saved on this device.** Save it in the device settings store, `ot-settings` (ADR-0002, "Local databases"). It stays after sign-out. The designer proposes that it is per device and not synced, unless a spec says otherwise.
- **At once.** A selection changes the colors immediately. There is no "Save" button. Focus stays on the radio button.
- **Every screen.** It also applies to the sign-in, sign-up and recovery screens.
- **"System".** The app follows `prefers-color-scheme`, also when the device changes while the app is open.
- **`color-scheme`.** Set the CSS property and the meta tag to `light dark`, `light` or `dark`, so that native controls and scrollbars match.
- **`theme-color`.** [`index.html`](../../apps/web/index.html) has 2 `theme-color` meta tags with media queries. For "Light" or "Dark", set both to the page color of that theme (`#ffffff` or `#111827`). For "System", restore them.
- **Styles.** Today the styles change with `@media (prefers-color-scheme: dark)` in more than one CSS file. Each of them must obey the choice too.
- **No flash at start.** The page must have the right colors at its first paint. The settings store is asynchronous, so also keep a copy of the choice in `localStorage`. Read it with a small script in `<head>`. The script must be a file of the app, not inline, because the Content-Security-Policy is `script-src 'self'`. It must also work offline. If the read fails, use "System".
- **As built (bead OtherTongue-uei.76).** The `localStorage` copy of "No flash at start" is key `otTheme`. ADR-0002 "Local databases" lists it since 2026-12-12. It is there so that the first paint has the chosen colors. It holds only `light` or `dark` ("System" removes it), so it has no personal data, and it stays after sign-out. The setting in `ot-settings` wins over the copy. The head script is [`theme.js`](../../apps/web/public/theme.js).
- **Installed app.** The start screen of an installed app takes its colors from the web app manifest. The manifest cannot follow the choice, so that screen can differ from it for a moment.
- **Forced colors.** In forced colors, the colors of the user win, whatever the choice. Use native radio buttons, and do not set `forced-color-adjust: none`.
- **Markup.** Use a `fieldset` with the `legend` "Colors". Connect the hint with `aria-describedby`. Each label is 44 by 44 CSS px or more.

## Option A: Plain tabs

The designer wrote the 3 option descriptions and the recommendation before the choice. `option-c.html` changed after them.

**Idea:** keep the look and the layout of Alpha 0, and add the smallest possible navigation.

**Navigation:** one row of tabs: "Lessons", "Script", "Progress" and "Dictionary". "Settings" is a link in the header. The sync line is in the header too. On a phone, the 4 tabs are in 2 rows at the end of the page.

**Strengths**

1. It is the smallest build. The current styles and layouts stay, so there is little risk of new defects.
2. All places are equal and have a text label. There is nothing new to learn.
3. The page has the least decoration, so the Telugu text stands out.

**Weaknesses**

1. On a phone, the dictionary is at the end of a long page. A person who wants one word during a film must scroll first.
2. It looks like a prototype. It has little character of its own.
3. The tab row is full. A fifth place does not fit well.

**Who it suits:** a learner who mostly does the next lesson, and a project that wants Alpha 1 soon.

## Option B: Three places

**Idea:** a phone app with 3 clear places. Everything else is inside them.

**Navigation:** "Learn", "Dictionary" and "Settings" in a bottom bar on a phone and a side rail on desktop. Inside "Learn", a switcher shows "Lessons", "Script" and "Progress". Sign-in and sign-up have the same kind of switcher.

**Strengths**

1. Each place is 1 tap away, close to the thumb. On a screen of normal height, this is true from any scroll position.
2. It is the calmest and warmest. Cards and large text are easy to scan.
3. It has room to grow: the family tree and the keyboard practice can go into these places.

**Weaknesses**

1. It changes the decided place of the tabs, and it has 2 levels of navigation.
2. It shows the least on one phone screen. On a 360 by 780 px phone, "Open next lesson" is below the first screen of home. In A and C it is on the first screen. With large text or a short screen, the bar scrolls with the page, and the places are then at the end of it.
3. It is the largest build: a new app shell, a rail, and a scroll area that must keep focused controls visible. When all is synced, the learner sees no sync mark.

**Who it suits:** a daily learner on a phone who also looks up words often.

## Option C: Masthead and search

**Idea:** learning stays as decided. The 2 things that a learner needs at any time, a word lookup and the account, are at the top of every page.

**Navigation:** a masthead with "Search the dictionary" and "Settings". Under it on desktop, or at the end of the page on a phone, the tabs "Lessons", "Script" and "Progress".

**Strengths**

1. The dictionary is a search box at the top of every page. This fits the goal to understand family talk and films.
2. It keeps all decided behavior. The tabs stay about learning only.
3. It has the highest contrast and the largest Telugu. It looks like a reading product for adults. The sync state is always visible in words.

**Weaknesses**

1. On a phone, the masthead uses about 120 px at the top of each page with navigation. The tabs are still at the end of the page.
2. In the light theme, the deep pink accent and the orange-red error color look much the same with tritanopia or no color vision. Errors always have an icon and words.
3. The sharp, dense style is less friendly to a first-time learner. The "Settings" button holds 2 ideas: settings and sync state.

**Who it suits:** a learner who reads and looks up words, on a phone or a computer.

## Recommendation before the choice

This was the designer's advice. The human chose the layout of C with the colors of A.

**Option C.** The audience wants Telugu for family and films, so a fast word lookup is as important as the next lesson. C puts it on every page and does not change any behavior that you already chose. It also gives Other Tongue its own adult look, with the Telugu script as the main element.

Choose **A** if the time to Alpha 1 matters most. Choose **B** if you want the app to feel like a phone app. B also needs your yes to the change of the tabs. You can also mix them, for example the navigation of C with the colors of A or B.

## Decisions

All 3 questions are closed on 2026-12-11 by the words in [Selected](#selected-option-c-with-the-colors-of-option-a).

| # | Question | Decision |
|---|---|---|
| 1 | Which option? | The layout, type and navigation of C, with the colors of A. |
| 2 | Must a person sign in before the first lesson? | Yes. Alpha 1 saves no progress without an account ([progress spec](../../docs/specs/progress.md) section 10, rule 6). |
| 3 | Is there a light and dark choice in Settings? | Yes: System, Light or Dark. The designer had recommended no switch for Alpha 1. |

## Notes for builders

- **Order, A and C:** header or masthead, the "Update ready" notice, page heading, helper switches, page content. On a phone, the tabs come last. On desktop, the tabs are before the page.
- **Order, B:** on a phone, the "Update ready" notice, the switcher, the page, then the bottom bar. On desktop, the rail (with the notice at its end), then the page. The bar is outside the scroll area, so it does not cover a focused control (WCAG 2.4.11). The notice is inside the scroll area on a phone.
- **B, short screens:** let the bar scroll with the page, with `@media (max-height: 30rem)`. The mockup uses a container query on the phone frame for the same effect.
- **Large quiz word:** the mockups use `font-size: min(var(--te-huge), 19.5cqi)` and `white-space: nowrap`. This fits a word that is up to 5.1 times as wide as the font size. A longer word or a phrase needs a size that the app calculates from its width.
- **C:** give a "Skip to content" link before the masthead.
- **Names:** the name of the link that shows the sync state must say where the link goes. An example is "Settings, all synced". The "!" mark adds ", 1 new notice" to the name of "Settings".
- **Colors:** take the values from screen 1 of `option-c.html`.
- **Recovery codes:** give the list `padding-inline-start: 2.5em`, so that its numbers stay in the box at 200% text.
- Keep the focus rules of [6l7.32](../OtherTongue-6l7.32/README.md#focus-order-for-builders).

## Mock data

Lesson titles, unit titles and words come from `content/te`. No native speaker checked them. The progress counts, the dates, the times, the username "Asha", the invite code, the recovery codes, the build number and the storage size are invented. The letter names are written for the mockup.

## Checks by the designer

These are automated checks of the static files in Chromium. They are not an accessibility review.

- axe-core, WCAG 2.0 to 2.2 A and AA rules (this includes text contrast): no violations in the 3 files. The designer ran it on `option-c.html` again after the color change, at 320 px and 360 px with 100% and 200% root font size.
- The contrast ratios on screen 1 are calculated from the color values. All text pairs are 4.5:1 or more. All control borders are 3:1 or more.
- Every button and link in the frames is 44 by 44 CSS px or more.
- A script measured the layout of screens 2 to 18. It used phone frames at 360 px and 320 px, and desktop frames at 960 px, each with 100% and 200% root font size. It found this:
  - No element or text crosses the left or right edge of its frame.
  - No text goes outside its button, tab or box.
  - No text or icon prints over another.
  - The sign-out dialog fits in the height of its frame, and it scrolls.
- Each large Telugu word is on one line, inside its box, at the same widths and text sizes.
- Option C, after the color change: axe-core (rule `color-contrast-enhanced`) finds text below 7:1. All of it is blue and white at 6.70:1, in the light theme. The [table of pairs](#selected-option-c-with-the-colors-of-option-a) lists every pair below 7:1.
- Option C, after the color change: the layout script found no problem on screens 2 to 18, and every color choice label is 44 by 44 CSS px or more.
- Option C, color vision simulation (Machado, severity 1.0) of the accent and error text colors: they differ clearly with protanopia, deuteranopia and tritanopia, in both themes. With no color vision, they look much the same.
- The Telugu font from `../shared/telugu-font.css` loads, and the files request nothing from the network.

**Not tested by the designer:** real phones, screen readers, keyboard use, real browser zoom, text spacing and landscape. For `forced-colors`, the designer looked only at B home and C Settings on a phone, before the color change. The color choice was not checked in forced colors.

## Accessibility notes

The `accessibility` agent reviewed the three files on 2026-12-11, before the human selected. `option-c.html` changed after the choice, and the agent has not checked that change. The agent rendered the files in Chromium. The designer then fixed the problems in [Fixed after the first review](#fixed-after-the-first-review).

The reviewer checked this first set of fixes on 2026-12-11, at commit `80d845e` (review panel run 1). All 10 fixes work. The header fix of option A covered the phone only.

That run found more problems. The designer fixed them. See [Fixed after panel run 1](#fixed-after-panel-run-1). Review panel run 2 checked these fixes at commit `1bc0716`: PASS.

### Ranking

The reviewer gave this ranking in the first review, before the fixes and before the choice. `option-c.html` changed after it: not all text in C is 7:1 or more now.

| Rank | Option | In short |
|---|---|---|
| 1 | C | Best. All measured text pairs are 7:1 or more. It has the largest Telugu. The dictionary is one tap away, and no fixed bar covers the page. |
| 2 | A | Close second. It has the least to learn. The Telugu is smaller, and the dictionary is at the end of the phone page. |
| 3 | B | Last. The fixed bar takes space from the page. It has two levels of navigation. |

No option had a blocker. In all options, text contrast is 4.5:1 or more, and control borders are 3:1 or more.

### Fixed after the first review

| Option | Severity | Problem found | What changed |
|---|---|---|---|
| All | Major | At 200% text, the end of the large quiz word was cut off on a phone. | The word size is limited to the width of its box. The word stays on one line. |
| A | Major | At 200% text, "Settings" printed over "Other Tongue". | The header wraps, and the button does not shrink. |
| B | Major | The "Update ready" notice left 132 px of page at 320 px with 200% text, and 21 px at 400% zoom. | The notice is inside the scroll area, at the top. On a short screen or with large text, the bottom bar scrolls with the page. |
| B | Major | The current place had a full outline, so it looked like focus. | A fill, a thick bar on one edge, bold and underline. The "Next lesson" card has a thick bar at the top, not a thick colored outline. |
| C | Major | The current "Settings" link and search box had the same border as the focus ring. | A fill, a thick bar at the bottom, bold and underline. |
| A | None given | The current "Settings" link also had a thick full outline. The designer found it during the fixes. | The same style as in C. |
| B | Minor | In forced colors, only bold showed the current place. | The label is also underlined, and the bar shows. |
| B | Minor | At 320 px with 200% text, the switcher labels ran together. | The switcher wraps, with a gap. The bottom bar wraps too. |
| C | Minor | The English meaning was far from the romanization. | The meaning is next to the romanization. |
| C | Minor, partly fixed | Accent and error colors were very close, most of all with tritanopia or no color vision. | The error color is now orange-red. In the dark theme, the two colors are much further apart. In the light theme, see the next list. |

### Fixed after panel run 1

"None given" means that the designer found the problem, so it has no severity.

| Option | Severity | Problem found | What changed |
|---|---|---|---|
| A | Major | At 200% text on desktop, the header tabs printed over the name and each other. | The header and the tabs wrap. |
| A, C | Minor | At 320 px with 200% text, the phone tabs overlapped or ran together. | The tabs wrap. |
| All | Minor | At 200% text, "Download" went outside its button. | The buttons wrap onto more rows. |
| All | Minor | At 200% text, "(respectful)" ran into the "Right" mark. | The answer wraps, and the mark moves to its own row. |
| B | Nit | At 200% text, the desktop rail cut off the name "Other Tongue". | The rail is wider with large text, and the name wraps. |
| All | None given | At 200% text, the sign-out dialog was taller than the phone. The designer found it. | The dialog scrolls. |
| B | None given | At 320 px with 200% text, one Telugu word was 3 px wider than its box. The designer found it. | The box has less side padding. |

Panel run 1 also found problems in the text and the behavior. The designer fixed these:

- "Could not sync" is a notice that the learner can close. It does not hide the live sync state.
- Deletion warnings go to a verified email address only.
- The "Update needed" state and the `update_required` message are new.
- The sign-out text fits each sync state, and it says which changes count.
- The load error does not promise that data on the device is safe.
- The first-run tip is marked as a placeholder, and the changes to the app text are listed.
- The username rule includes "one alphabet". The wrong password message does not blame the learner.
- The "could not sync" notice says that the learner does not need to act.
- Long sentences are shorter, one table column has a new name, and "Show password" is explained.

### Fixed after the choice

| Option | Severity | Problem | What changed |
|---|---|---|---|
| C | Minor | In the light theme, accent and error colors were very close with tritanopia. | The colors of A are far apart with tritanopia. |
| C | Minor | At 200% text, the numbers of the recovery codes crossed the box edge. | The list has more room at its start. A and B did not change. |
| All | Minor | Nothing said where focus goes after "Got it". | See [Changes that could not sync](#changes-that-could-not-sync). |
| All | Minor | "Wait for the sync" suggested a short wait. | New text in the README and in C. A and B still draw the old text. |
| All | Minor | "Load new version" cannot work offline or with no newer build. | Noted for bead OtherTongue-uei.70. |
| All | Minor and nit | Some sentences in this file were long or unclear. | Rewritten. |
| C | Nit | Screen 12 said "Session ended" for the state "Sign in again". | C uses "Sign in again". A and B did not change. |

### Still open

The rows for A and B are a record. Those options were not selected.

| Option | Severity | Problem | Fix |
|---|---|---|---|
| B | Minor | In the dark theme, accent and error colors are close with protanopia. | Change the error color. |
| C | Minor | With no color vision, accent and error colors look much the same, in both themes. The designer measured this after the color change. | Keep the icon and words on every error. |
| C | Minor | The search link looks like a text field. The Dictionary page has two search boxes. | Use a real search field, and show only one. |
| C | Minor | The masthead is tall at 200% text. | Make the gaps smaller. |
| A | Minor | Two header links go to Settings. Dictionary needs many key presses on a phone. | Use one link. Add a skip link to the tabs. |

### Requirements for builders (all options)

1. Fit the large quiz word to the screen at 200% text. Do not break a Telugu cluster.
2. Use a native `<dialog>` for sign-out. It must scroll when the text is large. Focus starts on "Cancel" and returns to "Sign out".
3. In forms, put only the field name in the `<label>`. Connect the hint and the error with `aria-describedby`. Set `aria-invalid`. After a failed submit, move focus to the error summary, and link it to the field.
4. Sign-in and sign-up must allow paste and password managers. Set `autocapitalize="none"` on the username and the invite code.
5. Keep an empty status region in the page for "Update ready". Put only the sentence in it. After "Later", move focus to the page heading.
6. Announce "Copied" after "Copy all". If the learner presses "Continue" without the check box, say what to do. Do not disable the button without a reason on screen.
7. Add `header`, `nav` and `main` landmarks, a skip link, and one `h1` and a unique title on each page.
8. Mark the current page with `aria-current` and a shape, not only a color. Only focus has a full outline.
9. In the quiz, keep an icon and words for right and wrong answers. The right and wrong colors look the same with red-green color vision deficiency.
10. In the "could not sync" notice, say what the learner must do, or that nothing is necessary. The proposed text does this.
11. Add Playwright tests for focus order, reflow at 320 px, 200% text and forced colors. Add NVDA and TalkBack tests for sign-up, sign-in, the sign-out dialog, the sync state and "Update ready".
12. Do not disable pinch zoom (no `user-scalable=no` or `maximum-scale`). On a phone, the large quiz word does not grow with the text size, so zoom is how a learner makes it larger.

### Checks done

The reviewer did these checks in the first review, on the version before the fixes.

- Contrast ratios calculated from the color values, light and dark.
- Color vision simulation (Machado, severity 1.0) of the state colors.
- Chromium, phone frames at 320 px with 100% and 200% root font size.
- A 256 px tall screen, and forced colors emulation.
- A text spacing override (no clipped box found).
- The accessibility tree of the home screen.

### Not tested

- NVDA, TalkBack, VoiceOver, JAWS and braille displays. This includes how they read `lang="te-Latn"`.
- Keyboard use, focus moves and live regions. The mockups are static.
- Real phones, real browser zoom, Windows high contrast themes and Firefox.
- Landscape, `prefers-contrast`, `prefers-reduced-motion` and the on-screen keyboard over form fields.
- Target sizes and axe rules. The designer checked these, and this review did not run them again.
- A wrong quiz answer, the recovery screens and the Progress page. They are not drawn.
