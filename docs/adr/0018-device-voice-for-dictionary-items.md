# ADR-0018: Device voice for dictionary items with no approved clip

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** Project owner (human approver); architect-frontend
- **Bead:** OtherTongue-a2gs
- **Decision record:** in the `--design` field of the bead. The human's scope answer of 2026-12-14 accepted the record. The skeptic answered on 2026-12-15, and the record applies its changes. This ADR stays Proposed until the human accepts it in its PR. There the human reviews the no-audio count (section 6) and the open questions (section 7).
- **Spec:** none. [docs/specs/dictionary.md](../specs/dictionary.md) section 11.2 gives the dictionary audio rules. The implementing bead changes its rules 1 and 3 (Consequences, "Follow-up").
- **Relation to other ADRs:** This ADR amends rules in [ADR-0006](0006-tts-model-credits-and-clip-replacement.md), [ADR-0012](0012-alpha-mode-draft-lessons-and-draft-audio.md) and [ADR-0017](0017-render-audio-on-a-local-machine.md). Section 8 lists each rule and its change. Each amended rule keeps its text and gets a one-line pointer to its row in section 8.

## Context

[ADR-0017](0017-render-audio-on-a-local-machine.md) section 5 ships only `approved` clips, in lessons and in the dictionary, in both pack modes. The native speaker approves clips slowly. So most dictionary items have no clip for a long time.

Two accepted rules then give such an item no audio at all:

1. [ADR-0006](0006-tts-model-credits-and-clip-replacement.md) D9 rule 6: pack items never use the device voice, also when they have no clip.
2. [ADR-0012](0012-alpha-mode-draft-lessons-and-draft-audio.md) section 6, rules 2 and 12: the device voice can speak a pack item only in a lesson of an alpha pack. In strict mode it never speaks a pack item.

So the dictionary shows "No audio for this word" ([ADR-0006](0006-tts-model-credits-and-clip-replacement.md) D12 rule 3) on most items, in Alpha 1 and after G3.

Human decisions and inputs that this ADR applies. Do not change them here.

| # | Decision or input | Source |
|---|---|---|
| DH1 | The device voice is "acceptable" for lessons that are not yet approved and for the dictionary. | Human, 2026-12-10 (bead OtherTongue-6l7.177; ADR-0017 H5) |
| DH2 | "Yes, do it soon (Recommended)": the phone's Telugu voice speaks dictionary words with no approved clip, labelled "Draft audio". | Human, 2026-12-12, in chat (bead OtherTongue-a2gs notes) |
| DH3 | "Alpha and release (Recommended)": the device te-IN voice speaks dictionary items with no approved clip, labelled "Draft audio", in alpha and in release packs. | Human, 2026-12-14, scope answer (bead OtherTongue-a2gs) |
| DH4 | The "Draft audio" text is the same in both modes. | Human, 2026-12-14 (decision record, risks) |
| DH5 | The native speaker prefers the sound of the Android Telugu voice to the iOS voice (Geeta). | Native speaker, 2026-12-13, try-out mockup (bead OtherTongue-a2gs notes) |

Other forces:

- **iOS lone letters.** On iOS the voice Geeta says one letter too short, so vowel length is not audible (bead OtherTongue-6l7.199). Android was good.
- **iOS Silent Mode.** On some iPhones Silent Mode mutes the device voice, but the speech events report success (bead OtherTongue-m29i).
- **Offline first.** Some Android voices need the network. The app cannot know this before it speaks.
- **Low-end phones.** The speech module of bead OtherTongue-6l7.158 exists. The dictionary must not add a second copy.

## Decision

The device `te` voice can speak a dictionary item that has no shipped clip. A dictionary item is a lexeme, a form or an example. This holds in alpha packs and in strict packs. Each such control shows the visible label "Draft audio". The lesson rules stay: the device voice speaks a pack item on a lesson screen only in an alpha pack (ADR-0012 section 6). Lessons get `aria-pressed` on the shared play control. No other lesson behavior changes (section 1, rule 10).

| # | Decision | Section |
|---|---|---|
| D1 | The device voice speaks the NFC `script` of a dictionary item with no shipped clip, in both modes. A shipped `approved` clip always wins. | 1 |
| D2 | Each device-voice control shows "Draft audio", as visible text and in its accessible description. | 2 |
| D3 | With no `te` voice, or a stored answer "No" for the picked voice, the item shows the no-audio text. This is the lesson test (`usableVoice`). After "No", the text gives the reason and a link to the voice check in the settings. | 3 |
| D4 | Failure shows "Audio is not available on this device". The app stores nothing about the source that played. | 4 |
| D5 | A later approved clip replaces the device voice with no migration. | 5 |
| D6 | The pack build prints two no-audio lines. The 5 % limit applies to the lesson line only. | 6 |
| D7 | List rows have no play control. An example uses "No audio for this example". The label does not name the phone. | 7 |

## 1. Scope and source

1. **Where.** This ADR applies to the dictionary screens only: the entry page of [dictionary.md](../specs/dictionary.md) section 11. It applies in alpha packs and in strict packs.
2. **Which items.** A lexeme, each form and each example of the entry page (dictionary.md section 11.2, rule 1). An akshara lexeme is not a dictionary entry (dictionary.md section 2, rule 2), so this ADR does not apply to it.
3. **Clip first.** A shipped `approved` clip always wins over the device voice. The device voice speaks an item only if the item has no shipped clip in the installed pack.
4. **Text.** The voice speaks the `script` of the item, in NFC. It never speaks `ttsText`. That field is a hint for the build-time model ([ADR-0006](0006-tts-model-credits-and-clip-replacement.md) D5 step 4), not for a device voice.
5. **ADR-0006 D9 rules 1 to 5 apply.** One exception: the answer "I cannot hear audio" does not hide dictionary controls (section 3, rule 4). The dictionary uses a `te` voice only, never a voice of another language. The "Did you hear Telugu?" check applies, with one stored answer for each `voiceURI`. The dictionary and the lessons share this answer. Speech starts only from a user gesture. The control name follows D12 rule 5.
6. **One voice pick.** The dictionary uses the voice pick of the speech module of bead OtherTongue-6l7.158 (`apps/web/src/lib/player/voice.ts`). That pick already ranks a voice on the device first (`localService`). The dictionary has no pick of its own. So the voice that speaks is the voice of the stored check answer.
7. **Language module.** The voice language tag (`te`) belongs to the language, not to the dictionary. The dictionary adds no language code of its own. Today the tag is in `voice.ts`. The bead that adds a second language moves it into the per-language module.
8. **Control behavior.** ADR-0012 section 6, rule 3 applies. A press starts speech. A second press stops it. Speech stops when the learner leaves the entry page. The slow toggle of ADR-0006 D12 rule 6 sets the speech rate to 0.75. The dictionary adds one case: one entry page has many play controls, so a press on another play control stops the first one.
9. **Control state.** The control name does not change while it speaks. The control has `aria-pressed="true"` while it speaks and `aria-pressed="false"` when it does not speak. It returns to `false` when speech ends, when a press stops it and when speech fails. The icon also changes, as in a lesson. A "Stop" name is not used.
10. **One shared control.** The dictionary reuses the shared play control of the lesson player where it can (today, for example, `apps/web/src/lib/player/PlayControl.svelte`). The implementing bead adds `aria-pressed` (rule 9) to the shared control, so lessons get it too. For the dictionary the control must also do these things, which it does not do today:
    - It does not depend on "Sound steps" or on the answer "I cannot hear audio" (section 3, rule 4).
    - Each control has its own "Draft audio" description, not one description for the page (section 2, rules 2 and 3).
    - It plays a shipped clip first and uses the device voice only with no clip (rule 3).
    - The romanization in its name has `lang="te-Latn"` (section 2, rule 4).

    These additions must not change lesson behavior. The implementing bead chooses how: options of the shared control, or a dictionary wrapper around it.

## 2. The "Draft audio" label

1. **Text.** The text is exactly "Draft audio", as in ADR-0012 section 5, rule 5. The text is the same in alpha packs and in strict packs (DH4).
2. **On each control.** The label is visible text next to each device-voice play control. It is also in the accessible description of that control (for example with `aria-describedby`).
3. **Why each control.** One entry page can mix clips ("synthetic voice", ADR-0006 D10 rule 6) and the device voice. So one label for the page cannot tell which control uses which source. This is different from a lesson step, which shows the label once (ADR-0012 section 5, rule 6).
4. **Name.** The control name is visible text: "Play", the `script` in a `lang="te"` span, then the main romanization in parentheses (ADR-0006 D12 rule 5). Example: "Play అమ్మ (amma)". The romanization has `lang="te-Latn"` (dictionary.md section 11). The romanization stays visible also for a one-letter lexeme, for example "Play ఆ (aa)". It shows the vowel length that the iOS voice can lose (bead OtherTongue-6l7.199).
5. **Language.** The label is English. It has no `lang="te"`.
6. **Not color alone.** The label is not color alone, and not only a tooltip or a `title` attribute (ADR-0006 D10 rule 6). Its text has a contrast of 4.5:1 or more in both themes. It stays visible in forced-colors mode.
7. **With "Unverified".** An `agent-checked` item shows "Unverified" too (dictionary.md section 11.1). The two labels are separate text. One does not replace the other.
8. **Silent Mode hint.** The Silent Mode hint of bead OtherTongue-m29i shows next to dictionary device-voice controls too, on the devices where that bead shows it. It is visible text in reading order after the control, not only a description or a tooltip.

## 3. No voice, or a "No" answer

1. If the device has no `te` voice, the item shows the no-audio text (section 7, rule 2). The page shows no play control and no "Draft audio" label for that item.
2. If the stored answer for the picked voice is "No", the item shows the no-audio text too. Rules 1 and 2 are the `usableVoice` test of `apps/web/src/lib/player/voice.ts`. Lessons use the same test (ADR-0012 section 6, rule 7, case 2). A control in the settings lets the learner do the check again (ADR-0006 D9 rule 3). This is also the way back from a mistaken "No". So after "No" the no-audio text also says why, as in lessons (ADR-0006 D9 rule 3). The reason is that the device voice did not speak Telugu. It links to that control in the settings. The ux-designer sets the words. If the settings control does not exist yet, the implementing bead adds it.
3. A shipped clip still plays in these cases. The answer is about the device voice only.
4. **"I cannot hear audio" does not hide dictionary controls.** The answer is about the learner, not the voice. In lessons it turns "Sound steps" off (ADR-0012 section 6, rule 6). "Sound steps" is a lesson setting (ADR-0012 section 6, rule 5). It does not hide dictionary controls. This holds whether the learner sets it in the settings, with the lesson header button or with this answer. An entry page needs no sound: the script, the romanization and the meaning are text. After this answer the dictionary does not ask "Did you hear Telugu?" again. A press plays the item (`needsVoiceCheck` of `voice.ts`).
5. **Accepted gap.** A "No" answer hides the device voice for every dictionary item. The app does not try a second `te` voice. This gap comes from PR #147 (bead OtherTongue-6l7.158). This ADR does not fix it.

## 4. Failure, offline and storage

1. **Failure.** The speech module can report `failed`, for example after an `error` event or no start within its time limit. Then the item shows "Audio is not available on this device" (ADR-0006 D12 rule 7). The text is visible next to the control. It stays until the next press of that control or until the learner leaves the page. A polite live region also announces it. The region is on the page, empty, before the first play (dictionary.md section 11.2, rule 6). The region is polite, not `role="alert"`. The failure follows the learner's own press and the focus stays on the control, so nothing is lost if the announcement waits.
2. **Offline.** The dictionary needs no network (dictionary.md section 12). A voice that needs the network fails offline. Rule 1 then applies. The front-end bead tests airplane mode on the Android test phone.
3. **No new storage.** The app stores nothing about which source played. It adds no event type, no setting and no Dexie table. The only stored data is the existing check answer of ADR-0006 D9 rule 3.
4. **Source on each render.** The page reads the clip, or its absence, from the installed pack on each render. The label and the source follow from it.
5. **No bytes in packs.** Packs and the app shell gain no bytes for this ADR. The dictionary reuses the speech module. The device-voice code does not go into the initial load. The existing budgets apply (dictionary.md section 9; initial JS 60 KiB gzip).
6. **Service worker.** No new cache rule.

## 5. A clip replaces the device voice

1. When a later pack version ships an `approved` clip for the item, the clip plays. The "Draft audio" label goes, and the clip label of ADR-0006 D10 rule 6 shows.
2. When a clip is withdrawn and its audio key is cleared (ADR-0012 section 4, rule 7), the device voice comes back, with the label.
3. No migration and no learner event is needed (section 4, rules 3 and 4).

## 6. The no-audio count (ADR-0006 D6 rule 4)

The human confirms this section in the PR of this ADR.

**Effect, for the human.** In v1 no rule gates dictionary audio. A strict release can ship with zero approved clips for the dictionary items that no lesson uses. A lesson word keeps the lesson-line limit (rule 4). The main pressure to review dictionary clips is the printed dictionary line (rule 2) and the "Draft audio" label that learners see.

1. **A device-voice item counts as "no audio".** A dictionary item with no shipped clip counts as an item with no audio, also when the device voice can speak it. Reasons:
   - The build cannot know if a device has a working `te` voice.
   - Nobody reviews the device voice, so it is not reviewed audio.
   - If it counted as audio, the printed dictionary line would show 0 % in every pack. It would hide the review gap, which is the main pressure that is left.
2. **Two lines.** The pack build prints the no-audio count in two lines: lesson items and dictionary items. Each line gives the number of items with an audio slot and no shipped clip, and their share. The counts go into the Review Packet of the content PR (ADR-0006 D6 rule 5).
3. **Which items.** A lesson item is an item that a lesson of the pack uses. A dictionary item is a lexeme, form or example of section 1, rule 2. An item that is in a lesson and in the dictionary counts in each line. The build does not add the two lines together.
4. **The 5 % limit applies to the lesson line only.** In strict mode, ADR-0006 D6 rule 4 checks the 5 % limit on the lesson line. The rule that every lesson dialogue line has audio stays. Above the limit, the path of D6 rule 4 stays: content fixes first, then the human decides.
5. **The dictionary line has no limit in v1.** The build prints it. It does not stop the build. The learner sees the gap as "Draft audio", or as the no-audio text on a device with no usable voice. The human can add a dictionary limit later, when there is data. This adds no new number.
6. **Why not one combined limit.** A combined limit mixes the two lines. Dictionary gaps (lexemes, forms and examples) could then fail a strict release that has no lesson gap. The human would approve such gaps as routine, and a real lesson gap would then look like one more routine approval.
7. **Alpha packs.** ADR-0012 section 2, rule 5 applies: no limit. The build prints both lines.

## 7. Open questions settled here

The decision record left three questions to this ADR. Each rule gives the recommendation. The human can change it in the PR.

1. **List rows have no play control in v1.** Only the entry page has play controls. A search result row, a category row and a synonym link stay as dictionary.md section 7 says: one link, with no control in it. Reasons:
   - A row is one link with all its parts in its name. A button inside a link is not valid HTML, and a second focus stop on each row doubles the tab stops in a list.
   - A list renders up to 50 rows. 50 controls and 50 "Draft audio" labels add DOM on low-end phones and much screen reader speech.
   - The entry page is one press away.
2. **No-audio text for an example.** A lexeme and a form with no audio show "No audio for this word" (ADR-0006 D12 rule 3). An example shows "No audio for this example". An example is often a sentence, so "word" is wrong. The ux-designer can propose other words in the design of the implementing bead. The human approves a change. ADR-0006 D12 rule 3 keeps its sense: visible text, never an empty or disabled play button.
3. **The label does not say that the voice is from the phone.** The visible text stays "Draft audio" (DH4). The same label in lessons and in the dictionary is easier to learn. The legal-privacy check of ADR-0006 D10 rule 6 (a law that asks for a label on synthetic audio) also covers the device voice. If that check asks for more words, one change updates the label in lessons and in the dictionary.

## 8. Changes to accepted rules

Each amended rule keeps its text and gets a one-line pointer to its row. The row gives the change.

| # | Accepted rule | Change |
|---|---|---|
| E1 | ADR-0006 D9, intro and rules 3 and 6 | A dictionary item with no shipped clip can use the device voice, in both modes (sections 1 to 5). Other pack items keep rule 6. The answer "I cannot hear audio" does not hide dictionary controls (section 3, rule 4). |
| E2 | ADR-0006 D10 rule 6 | "Draft audio" also shows in strict packs, on dictionary device-voice controls (section 2). |
| E3 | ADR-0006 D6 rule 4 | A dictionary item with no clip counts as "no audio". The pack build prints two lines. The 5 % limit applies to the lesson line only (section 6). |
| E4 | ADR-0006 D12 rule 3 | An example with no audio shows "No audio for this example" (section 7, rule 2). |
| E5 | ADR-0012 section 6, rule 2 | A lesson rule only. The dictionary follows this ADR. |
| E6 | ADR-0012 section 6, rule 12 | Strict mode: the device voice never speaks a pack item on a lesson screen. It can speak a dictionary item, also on the dictionary entry page of a lesson word (this ADR). |
| E7 | ADR-0017 section 5, rule 1; the paragraph at the end of section 9; "For the human at gate OtherTongue-6l7.170", items 1 and 5; Consequences, Bad | Only `approved` clips ship (no change). The device voice fills dictionary gaps (this ADR). The 5 % limit applies to lesson items only, so the figure of about 95 % approved clips applies to lesson items only (section 6). |

## Options considered

| Option | Advantages | Disadvantages |
|---|---|---|
| A. Device voice in the dictionary, both modes (chosen, DH3) | Every dictionary item can have a sound from day one. No pack bytes. Reuses the speech module. | Unreviewed audio in release packs. iOS lone letters (bead OtherTongue-6l7.199). Phones differ. |
| B. Alpha packs only | Fewer changes to strict rules. | Most dictionary items go silent at G3. The human chose A (DH3). |
| C. No device voice (ADR-0017 status quo) | Only reviewed audio. | Most items have no audio until review catches up. The human rated the voice "acceptable" (DH1). |
| D. Lexemes only, no forms and examples | Less sentence-length device speech. | Saves almost no code. Adds a branch for each item kind. The human heard phrases on both phones. |
| E. Device voice in strict lessons too | Full lesson audio at G3. | Lessons need reviewed audio ([pedagogy](../pedagogy.md) section 8, principle 7; Gate G3). Not asked. |
| F. A device-voice item counts as audio in D6 rule 4 | Fewer items count as gaps. | The printed dictionary line shows 0 % and hides the review gap (section 6, rule 1). With either counting, no rule gates dictionary audio in v1 (section 6, rule 5). |
| G. A separate, higher limit for the dictionary line | Some pressure on dictionary review. | A new number with no data (section 6, rule 5). |
| H. A dictionary voice pick that prefers `localService` | Better offline. | `voice.ts` already ranks it first. A second pick could differ from the voice of the stored check answer. Cut by the skeptic. |

## Consequences

- **Good:**
  - A learner can hear most dictionary items in Alpha 1 and after G3.
  - No pack bytes, no new storage, no new event and no new setting.
  - Approved clips replace the device voice item by item, with no migration.
  - The 5 % limit stays a lesson limit, so G3 needs no approved clips for items that no lesson uses. ADR-0017 "For the human at gate OtherTongue-6l7.170", item 1, assumed about 95 % of all holders.
- **Bad:**
  - Release packs play unreviewed audio. The label tells the learner, and "Draft audio" can look unfinished in a release.
  - In strict mode a lesson word with no approved clip is silent in the lesson, but its dictionary entry page can speak it with the device voice.
  - A learner who answered "I cannot hear audio" still sees dictionary play controls (section 3, rule 4).
  - On iOS a one-letter lexeme (for example ఆ) can sound wrong (bead OtherTongue-6l7.199).
  - On some iPhones Silent Mode mutes the voice with no error (bead OtherTongue-m29i).
  - Many "Draft audio" descriptions on one entry page add screen reader speech.
  - The dictionary line has no limit, so dictionary review can lag with no gate. A strict release can ship with zero approved clips for the dictionary items that no lesson uses (section 6).
- **Follow-up** (the `pm` files or changes these beads):
  - Bead OtherTongue-6l7.73 (entry page) or a new bead: the device-voice controls of sections 1 to 5 and the no-audio texts of section 7. It changes dictionary.md section 11.2, rules 1 and 3, and section 14. Tests: Vitest for the source choice, Playwright with the pretend voice (as `device-voice.spec.ts`), offline, keyboard and axe in both themes.
  - Bead OtherTongue-6l7.50 (pack build): the two no-audio lines and the lesson-line limit of section 6.
  - Bead OtherTongue-6l7.149: the airplane-mode check on the Android test phone and the iPhone, also in the dictionary.
  - Bead OtherTongue-m29i: the Silent Mode hint next to dictionary device-voice controls (section 2, rule 8).
  - A `qa` bead with the label `accessibility`: NVDA and TalkBack checks of an entry page with many "Draft audio" controls (dictionary.md section 13, item 7).
  - The legal-privacy check of ADR-0006 D10 rule 6: if no bead exists, the `pm` files one. It also covers the device voice (section 7, rule 3).

## Revisit when

- Bead OtherTongue-6l7.199 finds no fix for lone letters on iOS. Then consider no device voice for one-grapheme lexemes.
- Learners report wrong sounds from the device voice in the dictionary.
- Approved dictionary clips cover most items. Then consider a dictionary limit (section 6, rule 5).
- A second language ships. Then the voice tag moves into its language module (section 1, rule 7).

## Links

- [ADR-0006](0006-tts-model-credits-and-clip-replacement.md) D6, D9, D10 and D12; [ADR-0012](0012-alpha-mode-draft-lessons-and-draft-audio.md) sections 2, 5 and 6; [ADR-0017](0017-render-audio-on-a-local-machine.md) sections 5 and 9
- [docs/specs/dictionary.md](../specs/dictionary.md) sections 7, 11 and 12; [docs/specs/lessons.md](../specs/lessons.md), section "Alpha mode"
- [plan](../plan.md) section 3.4 and Phase 3
