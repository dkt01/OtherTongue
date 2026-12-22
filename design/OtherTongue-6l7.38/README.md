# "Report a problem": 3 options

- **Bead:** OtherTongue-6l7.38. The human selects in bead OtherTongue-6l7.39.
- **Date:** 2026-12-22.
- **Status:** The accessibility review is done. The human has not selected an option.
- **Spec:** [problem report](../../docs/specs/problem-report.md).
- **Style:** [uei.42](../OtherTongue-uei.42/README.md) (layout of its option C, colors of its option A). The colors come from `apps/web/src/app.css`. The header and tabs are simplified.

Open [option-a.html](option-a.html), [option-b.html](option-b.html) and [option-c.html](option-c.html) in a browser. Each screen shows phone and desktop, light and dark. The controls do nothing. Telugu text is from `content/te` and is a draft. Build number 42 and issue number 42 are examples.

## A: One page

A "Report a problem" button in Settings and on Help opens one normal page: warning, category, message, fixed values, Send.

- **Strengths:** It is the smallest build (one route, two buttons). It has no dialog or overlay to manage. Everything is visible before Send.
- **Weaknesses:** The report cannot say which lesson. The screen is always "Settings" or "Other". To find the button, the learner must leave the lesson. The learner then loses the place in the lesson. On a phone, the form needs scrolling.
- **Who it suits:** learners who report rarely and can describe the problem in words.

## B: Sheet over the current screen

A quiet link at the end of each signed-in screen, also in the lesson player, opens a bottom sheet on a phone or a side panel on a desktop.

- **Strengths:** The report records the screen and lesson automatically. The learner does not lose their place. On a desktop, the lesson stays on screen while they type.
- **Weaknesses:** It needs a dialog with focus handling and a phone keyboard check. Many screens get a new link. The sheet is long, so Send is below the fold. Most of the public warning is also below the fold. On a desktop, the lesson text is dimmed, and the panel covers part of it.
- **Who it suits:** learners who see a mistake during a lesson and want to report it at once.

## C: Three steps with a preview

A "Report a problem" button in the lesson bar and a button on Help open a full-screen flow: choose, write, then check a preview of the public issue.

- **Strengths:** It shows most clearly what becomes public. Each step is short. It records the lesson.
- **Weaknesses:** It takes the most taps and is the largest build. The app must keep the lesson state and handle Back in each step. The preview must stay equal to what the server publishes.
- **Who it suits:** careful learners who are not familiar with GitHub.

## Comparison

| | A | B | C |
|---|---|---|---|
| Records the lesson | No | Yes | Yes |
| Learner keeps the place in a lesson | No: must leave the lesson | Yes | Yes |
| Taps from a lesson to Send, not counting typing | Leave the lesson first | 3 | 4 |
| Screens with an entry point | 2 | All signed-in screens | Lessons and Help |
| Build size | Small | Medium | Large |

## Recommendation

**Option B.** A learner is well placed to find mistakes in Telugu content. B records the lesson where they happen. A native `<dialog>` supplies much of the focus handling, so the extra work over A is moderate. Choose **A** if a small build with low risk matters more than knowing the lesson.

## The same in all 3 options

- The warning uses the text of spec section 5, with two differences in the mockups. They add the lead "Your report is public." C step 2 shows a short form. The spec section 5 text wins.
- Before Send, the learner sees the category, message, app build, and screen or lesson.
- Offline: "Connect to the internet to send this report." Send is disabled. The draft is in memory only. There is no queue and no stored draft. On reconnect, the learner presses Send.
- Closing the form, a sign-out, an account change or a reload discards the draft.
- Links go to the privacy note and to the private security instructions.
- Category names are proposals: "App problem", "Mistake in lessons or words", "Accessibility", "Something else".

## Messages for the builder

Rows that are not marked as drawn use the error box of the "Private text refused" screen. Words that are not in spec section 5 are proposals.

| Case | Text and action |
|---|---|
| Sending | The button says "Sending…" and is disabled. |
| Empty or too long message | "Write a message of 1 to 2,000 characters." |
| Request still running (`409 report_pending`) | "Your report is still being sent. Check again soon." Then "Check or send report", with the same ID. |
| Connection lost after Send | Drawn as "Outcome not confirmed": "We could not confirm that your report was sent." Then "Check or send report". |
| Sent | Drawn as "Confirmation": "Report sent" with a link to the public issue. |
| Session expired | "Sign in again to send a report. Your draft will be cleared." Then "Sign in". |
| Request limit | "Too many tries. Try again in N seconds." The draft stays. |
| Service refusal | "We could not send your report. Try again later." The draft stays. |
| Outcome unknown, no more retry | "We could not confirm that your report was sent. Check the public issue list before you create a new report." No Send button. |

## Notes for the builder

- Wrap each known Telugu phrase in `lang="te"`.
- Open the privacy link in a new tab. It must not replace the form or discard the draft.

## Checks

The designer checked that buttons, links and choices are 44 by 44 CSS px or more (stricter than WCAG 2.2 AA), and looked at sample screens in Edge. This is not an accessibility review. Keyboard use, screen readers, 200% text and real phones are not tested.

## Accessibility notes

Reviewed 2026-12-22 on the static mockups, in desktop Edge. **Ranking: A, then B, then C.** No option has a blocker. All 3 can meet WCAG 2.2 AA.

**All options**

- Passes: text contrast is 6.7:1 or more in both themes. Borders are 3.76:1 or more. In A and B, the categories are native radios. In C, they are 4 buttons. Errors and states use words, not only color.
- Major, for the build: errors and status boxes are at the top of the form, but the learner is at Send. Keep the live region in the page from the start, or move focus to the message. Set `aria-invalid` on a text field with an error and connect the error to it.
- Minor, for the build: keep an unavailable Send in the Tab order (`aria-disabled="true"`) and connect the offline message to it. Connect the character count to the field, and do not announce each keystroke. Show the lesson title with the lesson ID.

**A: most accessible.** One normal page, one column, no dialog. Minor: the long warning comes before the fields. The learner must leave the problem, then remember it. The report does not record the lesson.

**B: good with fixes.** Fixed in the mockup: the two-column categories were cut off at 200% text on a 320 px screen. Minor: a modal dialog hides the lesson from a screen reader, so show "You were on: ..." in the sheet. For the build, use a native `<dialog>` with `showModal()`. Name it with its heading. Move focus inside on open. Close on Escape. Return focus to the entry button. After Send, move focus to "Report sent". The phone keyboard must not cover the focused field. Set the side panel width to `min(26rem, 100%)`.

**C: good with fixes, most work.** Fixed in the mockup: the entry button now says "Report a problem", and the "Outcome not confirmed" screen has Close instead of Back. Minor: more taps, and the warning repeats above the preview. For the build: on each step, move focus to the heading and set the page title. Browser and Android Back must go one step back and keep the draft.

**Not tested:** NVDA, TalkBack, real phones, keyboard order and focus return, text spacing, Firefox, and dark theme by eye. The built form needs screen reader and keyboard tests.
