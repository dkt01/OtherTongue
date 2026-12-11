# Overall visual style and navigation: 3 options

- **Bead:** OtherTongue-uei.42. The human selects in bead OtherTongue-uei.43.
- **Status:** Options ready on 2026-12-11. No option is selected. The `accessibility` agent reviewed them. The designer then fixed the major problems. See [Accessibility notes](#accessibility-notes).
- **Inputs:** [plan, Phase 2](../../docs/plan.md#phase-2--walking-skeleton-deployed), [ADR-0002](../../docs/adr/0002-offline-storage-and-sync.md) ("Sync state in the UI", "Shared devices and sign-out", "Service worker caching"), [ADR-0003](../../docs/adr/0003-telugu-fonts.md), [ADR-0004](../../docs/adr/0004-authentication-and-sessions.md), [sign-in spec](../../docs/specs/auth.md), [progress spec](../../docs/specs/progress.md) section 10.
- **Builds on:** the selected [home screen, 6l7.32 option B](../OtherTongue-6l7.32/README.md) and the selected [lesson player, 6l7.30 option C](../OtherTongue-6l7.30/README.md).
- **Used by:** beads OtherTongue-uei.44, uei.47, uei.49 and uei.73.

## How to open

Open a file in a browser. Each file is static and self-contained. It has the Telugu font of the app inside it. Each screen shows 4 frames: phone light, phone dark, desktop light and desktop dark. A phone frame is 360 by 780 px, and you can scroll inside it. The controls do nothing. The screens have the same numbers in all 3 files.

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
| 10 | First visit after sign-up, with the no-email notice |
| 11 | Settings |
| 12 | Sync states |
| 13 | Sign out with changes that did not sync |
| 14 | "Update ready" notice |
| 15 | Loading |
| 16 | Load error, offline |
| 17 | Sign in: wrong password |
| 18 | Sign in: offline |

## Short comparison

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

- Home is [6l7.32 option B](../OtherTongue-6l7.32/README.md): "Lessons", "Script" and "Progress", a lesson list and a lesson side by side on desktop, and 2 pages on a phone.
- The lesson player is [6l7.30 option C](../OtherTongue-6l7.30/README.md). It has no app navigation during a lesson.
- The switches "Romanization", "English" and "Sound" keep their names. Settings shows the same saved values.
- Romanization is the casual messaging form. The app never shows ISO 15919.
- Done rows say "Redo options". Draft lessons have the banner and the "Draft" tag.

**Option B changes one decided behavior.** In 6l7.32, the tabs "Lessons", "Script" and "Progress" are at the end of the page on a phone, and in the top bar on desktop. In option B, they become a switcher at the top of the page. A new bar with "Learn", "Dictionary" and "Settings" takes the bottom of the phone, and it stays there. Select B only if you agree to this change.

## What the 3 options share

### Sign-up and sign-in

The screens follow the [sign-in spec](../../docs/specs/auth.md).

- Sign-up asks for an invite code, a username, a password and an optional email address. There is no second password field. "Show password" is there for checks.
- Sign-in uses the username, not the email address. A wrong username and a wrong password give the same message.
- There is no passkey button. Passkeys come later (ADR-0004 section 8).
- Recovery codes show once, after sign-up, with "Copy all", "Download" and "I saved these codes".
- An account with no verified email gets the 18-month deletion notice after each sign-in (ADR-0004 section 9).
- Settings has no "Change password", "Sign out on all devices" or "Delete account". They are not in Alpha 1. It does not show the email address, because the API does not send it.
- Not drawn: recover with a code, ask for a reset email, set a new password, `/verify-email`, add an email address, and make new codes. Beads uei.45 and uei.73 build them with the same form parts.

| Error code | Message (proposed) |
|---|---|
| `invalid_credentials` | The username or password is wrong. Check both and try again. |
| `username_taken` | That username is taken. Choose another. |
| `invalid_username` | Use 3 to 32 letters or numbers. You can also use _ - and . between them. |
| `weak_password` | Use 12 characters or more, and do not use a common password. |
| `invalid_invite` | This invite code does not work. Ask for a new one. |
| `invalid_email` | Check the email address. |
| `rate_limited` | Too many tries. Wait {time}, then try again. |
| `busy` | The server is busy. Try again in a moment. |
| No network | You are offline. Connect to the internet to sign in. |

### Sync state

ADR-0002 asks the designer for the wording. Each state has an icon and words, not only a color. Screen 12 draws them. "Sign in again" is the HTTP 401 case.

| State | Short | Line | Detail |
|---|---|---|---|
| All synced | Synced | All synced at {time} | Your progress is saved to your account. |
| Syncing | Syncing | Syncing… | The app is sending your latest answers. |
| Offline | Offline | Offline. {n} changes waiting | Your progress is saved on this device. It syncs when you are online again. |
| N waiting | {n} waiting | {n} changes waiting to sync | You are online. The app tries again by itself. |
| N rejected | {n} not synced | {n} changes could not sync | The server did not accept them. They do not count in your progress. Your other progress is fine. |
| Sign in again | Sign in | Sign in again to sync | Your session ended. {n} changes are safe on this device. |

For builders:

- With nothing waiting, the offline line is "Offline. Saved on this device".
- Use the singular for 1 change.
- If more than one state applies, show the first of these: sign in again, rejected, offline, syncing, waiting, all synced.
- Announce a change politely only for "rejected" and "Sign in again". Do not announce each sync.
- Sign-out with changes that did not sync asks first (screen 13). Focus starts on "Cancel". With nothing waiting, sign-out does not ask.

### "Update ready"

- The text is "Update ready. Reload to use the new version. Your progress is saved." The buttons are "Reload" and "Later".
- The app reloads only after "Reload" (ADR-0002).
- Proposed: do not show the notice during a lesson, because a reload loses the place in the lesson. Show it when the learner leaves the lesson.
- Proposed: "Later" hides the notice until the next app start. Settings, under "About", keeps a "Reload" button (not drawn).
- The notice does not close by itself, and it does not take focus.
- The notice is part of the page, so it scrolls with it. A learner who is far down the page sees it after a scroll to the top. In option B on desktop, it is in the rail.

### Other

- **First run:** one short tip with "Got it". No tour. No "unlocked" notice, because all lessons are open.
- **Dictionary:** screen 6 is a placeholder. Bead 6l7.34 designs it in the chosen style. Show the dictionary entry only when the dictionary exists.
- **Progress:** the tab is in the navigation. Its page is in 6l7.32 and is not drawn again.
- **Colors:** the app follows the light or dark setting of the device. There is no switch in the app.
- **Font:** Noto Sans Telugu for Telugu. The system font for English and romanization (ADR-0003, Q6). Telugu is 20 px or more, with line height 1.8 (1.7 for the large quiz word). The large quiz word gets smaller when its box is narrow, so that it stays whole on one line.

## Option A: Plain tabs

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
2. It shows the least on one phone screen. On a 360 by 780 px phone, "Start lesson" is below the first screen of home. In A and C it is on the first screen. With large text or a short screen, the bar scrolls with the page, and the places are then at the end of it.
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

1. On a phone, the masthead uses about 120 px at the top of home and the other pages with navigation, and the tabs are still at the end of the page.
2. In the light theme, the deep pink accent and the orange-red error color look much the same with tritanopia or no color vision. Errors always have an icon and words.
3. The sharp, dense style is less friendly to a first-time learner. The "Settings" button holds 2 ideas: settings and sync state.

**Who it suits:** a learner who reads and looks up words, on a phone or a computer.

## Recommendation

**Option C.** The audience wants Telugu for family and films, so a fast word lookup is as important as the next lesson. C puts it on every page and does not change any behavior that you already chose. It also gives Other Tongue its own adult look, with the Telugu script as the main element.

Choose **A** if the time to Alpha 1 matters most. Choose **B** if you want the app to feel like a phone app, and you accept the change to the tabs. You can also mix them, for example the navigation of C with the colors of A or B.

## Questions for the human

1. Which option? A mix is possible.
2. Must a person sign in before the first lesson? The screens assume yes, because Alpha 1 saves no progress without an account ([progress spec](../../docs/specs/progress.md) section 10, rule 6). The designer recommends yes.
3. Do you want a light and dark switch in Settings? The screens follow the device setting. The designer recommends no switch for Alpha 1.

## Notes for builders

- **Order, A and C:** header or masthead, the "Update ready" notice, page heading, helper switches, page content. On a phone, the tabs come last. On desktop, the tabs are before the page.
- **Order, B:** on a phone, the "Update ready" notice, the switcher, the page, then the bottom bar. On desktop, the rail (with the notice at its end), then the page. The bar is outside the scroll area, so it does not cover a focused control (WCAG 2.4.11). The notice is inside the scroll area on a phone.
- **B, short screens:** let the bar scroll with the page, with `@media (max-height: 30rem)`. The mockup uses a container query on the phone frame for the same effect.
- **Large quiz word:** the mockups use `font-size: min(var(--te-huge), 19.5cqi)` and `white-space: nowrap`. This fits a word that is up to 5.1 times as wide as the font size. A longer word or a phrase needs a size that the app calculates from its width.
- **C:** give a "Skip to content" link before the masthead.
- **Names:** the header link that shows the sync state needs a name that says where it goes, for example "Settings, all synced".
- Keep the focus rules of [6l7.32](../OtherTongue-6l7.32/README.md#focus-order-for-builders).

## Mock data

Lesson titles, unit titles and words come from `content/te`. No native speaker checked them. The progress counts, the times, the username "Asha", the invite code, the recovery codes, the build number and the storage size are invented. The letter names are written for the mockup.

## Checks by the designer

These are automated checks of the static files in Chromium. They are not an accessibility review.

- axe-core, WCAG 2.0 to 2.2 A and AA rules (this includes text contrast): no violations in the 3 files.
- The contrast ratios on screen 1 are calculated from the color values. All text pairs are 4.5:1 or more. All control borders are 3:1 or more.
- Every button and link in the frames is 44 by 44 CSS px or more.
- Phone frames at 360 px and at 320 px, with 100% and 200% root font size: no content goes past the right edge of the frame. Each large Telugu word is on one line, inside its box.
- Option C: axe-core finds no text below 7:1 (rule `color-contrast-enhanced`).
- The embedded Telugu font loads, and the files request nothing from the network.

**Not tested by the designer:** real phones, screen readers, keyboard use, real browser zoom, text spacing and landscape. For `forced-colors`, the designer looked only at B home and C Settings on a phone.

## Accessibility notes

The `accessibility` agent reviewed the three files on 2026-12-11, before the human selected. It rendered them in Chromium.

The designer then changed the files on the same day to fix the problems in the first list below. **The reviewer has not checked the fixed version.** The designer checked it in Chromium (see [Checks by the designer](#checks-by-the-designer)).

### Ranking

The reviewer gave this ranking before the fixes.

| Rank | Option | In short |
|---|---|---|
| 1 | C | Best. All measured text pairs are 7:1 or more. It has the largest Telugu. The dictionary is one tap away, and no fixed bar covers the page. |
| 2 | A | Close second. It has the least to learn. The Telugu is smaller, and the dictionary is at the end of the phone page. |
| 3 | B | Last. The fixed bar takes space from the page. It has two levels of navigation. |

No option has a blocker. In all options, text contrast is 4.5:1 or more, and control borders are 3:1 or more.

### Fixed after the review

| Option | Severity | Problem found | What changed |
|---|---|---|---|
| All | Major | At 200% text, the end of the large quiz word was cut off on a phone. | The word size is limited to the width of its box. The word stays on one line. |
| A | Major | At 200% text, "Settings" printed over "Other Tongue". | The header wraps, and the button does not shrink. |
| B | Major | The "Update ready" notice left 132 px of page at 320 px with 200% text, and 21 px at 400% zoom. | The notice is inside the scroll area, at the top. On a short screen or with large text, the bottom bar scrolls with the page. |
| B | Major | The current place had a full outline, so it looked like focus. | A fill, a thick bar on one edge, bold and underline. The "Next lesson" card has a thick bar at the top, not a thick colored outline. |
| C | Major | The current "Settings" link and search box had the same border as the focus ring. | A fill, a thick bar at the bottom, bold and underline. |
| A | Not in the review | The current "Settings" link also had a thick full outline. The designer found it during the fixes. | The same style as in C. |
| B | Minor | In forced colors, only bold showed the current place. | The label is also underlined, and the bar shows. |
| B | Minor | At 320 px with 200% text, the switcher labels ran together. | The switcher wraps, with a gap. The bottom bar wraps too. |
| C | Minor | The English meaning was far from the romanization. | The meaning is next to the romanization. |
| C | Minor, partly fixed | Accent and error colors were very close, most of all with tritanopia or no color vision. | The error color is now orange-red. In the dark theme, the two colors are much further apart. In the light theme, see the next list. |

### Still open

| Option | Severity | Problem | Fix |
|---|---|---|---|
| B | Minor | In the dark theme, accent and error colors are close with protanopia. | Change the error color. |
| C | Minor | In the light theme, accent and error colors are still very close with tritanopia or no color vision. The icon and words still show the error. | Keep the icon and words. A builder can try a larger difference in lightness. |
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
10. In the "N rejected" sync message, say what the learner must do, or that nothing is necessary.
11. Add Playwright tests for focus order, reflow at 320 px, 200% text and forced colors. Add NVDA and TalkBack tests for sign-up, sign-in, the sign-out dialog, the sync state and "Update ready".

### Checks done

The reviewer did these checks on the version before the fixes.

- Contrast ratios calculated from the color values, light and dark.
- Color vision simulation (Machado, severity 1.0) of the state colors.
- Chromium: phone frames at 320 px with 100% and 200% root font size, a 256 px tall screen, forced colors emulation, a text spacing override (no clipped box found), and the accessibility tree of the home screen.

### Not tested

- NVDA, TalkBack, VoiceOver, JAWS and braille displays. This includes how they read `lang="te-Latn"`.
- Keyboard use, focus moves and live regions. The mockups are static.
- Real phones, real browser zoom, Windows high contrast themes and Firefox.
- Landscape, `prefers-contrast`, `prefers-reduced-motion` and the on-screen keyboard over form fields.
- Target sizes and axe rules. The designer checked these, and this review did not run them again.
- A wrong quiz answer, the recovery screens and the Progress page. They are not drawn.
