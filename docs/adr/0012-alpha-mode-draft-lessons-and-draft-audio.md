# ADR-0012: Alpha mode for draft lessons and draft audio

- **Status:** Accepted (2026-12-07). The human approved this ADR in chat ("I accept the ADR in #78"). Amended 2027-01-02 (see "Amendments").
- **Date:** 2026-12-06
- **Deciders:** Project owner (human approver); architect-frontend
- **Bead:** OtherTongue-6l7.157
- **Decision record:** in the `--design` field of the bead. The human answered the three panel questions on 2026-12-07 (AH6 to AH8). The human accepted the ADR on 2026-12-07.
- **Spec:** [docs/specs/lessons.md](../specs/lessons.md), section "Alpha mode" (written in this bead)
- **Relation to other ADRs:** This ADR supersedes some accepted rules in part, for alpha packs only. Section 10 lists each rule. Strict mode keeps every one of these rules.

## Context

[ADR-0010](0010-lesson-and-quiz-format.md) section 6 defines the derived verified state of a lesson and strict mode. Strict mode ships only verified lessons. ADR-0010 gives the alpha mode to this ADR.

Human decisions that this ADR applies. Do not change them here.

| # | Decision | Source |
|---|---|---|
| AH1 | Alpha 0 and Alpha 1 can ship lessons and lesson audio that the native speaker has not approved. Each draft lesson shows the banner "Draft lesson, not yet checked by a native speaker". The banner goes away when the speaker approves the lesson. Gate G3 still needs speaker approval of all lesson text and audio. | Human, 2026-12-06 (project memory `draft-lessons-alpha-human-2026-12-06`; bead OtherTongue-6l7.157) |
| AH2 | Alpha 0 is a local-only static PWA for the human and a few friends. No accounts, no sync, device text-to-speech, romanized recall, no on-screen keyboard. | Human, 2026-12-06 (bead OtherTongue-6l7.161; ADR-0010 ADR-H4) |
| AH3 | Alpha 1 has about 5 users, accounts, sync, the keyboard, the dictionary, the problem report and Parler audio. Then gate G3 follows. | Human, 2026-12-06 (project memory `draft-lessons-alpha-human-2026-12-06`) |
| AH4 | Both test phones (iPhone and Android) have a Telugu voice. | Human, 2026-12-06 (bead OtherTongue-6l7.158 notes) |
| AH5 | The native-verified-only rule stays as the strict-mode rule. | Human, 2026-12-06 (bead OtherTongue-6l7.24 notes) |
| AH6 | "#78 agree with the three recommendations": keep the "Did you hear Telugu?" check in Alpha 0; no `screened` Parler clips in Alpha 1 lessons; one origin for Alpha 0, Alpha 1 and production. | Human, 2026-12-07 (PR #78, panel run 1) |
| AH7 | "Learners shouldn't be able to skip quizes". A quiz step with no audio facet has no skip. | Human, 2026-12-07 (PR #78) |
| AH8 | "Keep the audio skip". A step with an audio facet keeps its skip with no penalty. | Human, 2026-12-07 (PR #78) |
| AH9 | "Reading version (Recommended)": with sound off, an audio step shows as an unscored reading version. A "Sound on/off" button in the lesson header changes the saved "Sound steps" setting. | Human, 2026-12-07 (PR #78 and PR #80, design option C) |

These accepted rules stop an alpha pack today:

1. ADR-0008 section 10 "What ships": only `native-verified` items go into built-in lessons.
2. ADR-0006 D9 (intro and rule 6): pack items never use the device voice. Alpha 0 has no pack clips (AH2).
3. ADR-0006 D6 rule 4 limits the items with no audio to 5 %. It also needs audio on every dialogue line.
4. ADR-0006 D12 rule 4: the pack build refuses a listening-only step whose item has no clip.
5. ADR-0002 "Signature" and content packs rule 4: every pack is signed. Alpha 0 has no signing key yet.

## Decision

The pack build gets a second mode, `alpha`. An alpha pack can hold lessons with `agent-checked` records. The build gives each lesson a derived `draft` flag. The app shows the banner on a draft lesson. Lesson clips ship only when `approved`, in both modes. Unreviewed lesson audio comes only from the device voice, with the label "Draft audio". Alpha 0 and Alpha 1 ship alpha packs. Gate G3 and every later build ship strict packs.

| # | Decision | Section |
|---|---|---|
| D1 | The pack build takes `--mode strict` (the default) or `--mode alpha`. The manifest records the mode. The validator has no mode. | 1 |
| D2 | An alpha pack keeps lessons with `agent-checked` records. It leaves out lessons with a ref to a `draft` record. | 2 |
| D3 | A lesson clip ships only in state `approved`, in both modes (AH6). | 2 |
| D4 | Each lesson in the pack has a `draft` flag. The build derives it. Source files never hold it. | 3, 4 |
| D5 | The banner and the label "Draft audio" are visible text. | 5 |
| D6 | In an alpha pack, the device voice can speak a pack item that has no clip. A step with an audio facet and no clip stays. With sound off or no voice, it shows as a reading version. Other quiz steps have no skip. | 6 |
| D7 | One origin for all builds. One version sequence for each pack. The G3 app refuses alpha packs. | 7 |
| D8 | Alpha 0 packs are not signed. Alpha 1 and later packs are signed. | 8 |

## Amendments

Amended 2027-01-02 (bead OtherTongue-cdta.52): section 5, rule 2. The draft banner also shows on the lesson end, and on the end screen of a review session.

- **Lesson end.** On 2026-12-25 the human picked the offered option "Keep the banner (Recommended)" for the draft banner on the lesson end. The app already shows it there.
- **Review session end.** On 2027-01-02 the human decided this in chat: "Yes, show the banner on the review session end, too." This screen is not built yet. The amendment of 2027-01-02 in [ADR-0011](0011-spaced-repetition-scheduler.md#amendments) gives the details.

## 1. Pack modes and how the build selects the mode

1. The pack build takes the option `--mode`, with the value `strict` or `alpha`. With no option, the mode is `strict`. Any other value stops the build with an error.
2. The manifest records the mode in the field `mode` ([ADR-0002](0002-offline-storage-and-sync.md) content packs, rule 1). This is the field of ADR-0010 section 6, rule 5.
3. Only the alpha deploy jobs pass `--mode alpha` (section 7). The strict release workflow always uses strict mode. It refuses a manifest whose `mode` is `alpha` (ADR-0010 section 6, rule 5).
   - [ADR-0014](0014-publish-only-from-a-github-release.md) section 3: one release workflow builds both modes. An alpha release (pre-release, tag `vX.Y.Z-alpha.N`) passes `--mode alpha`. A strict release passes `--mode strict`.
4. Do not select the mode from an environment variable, a branch name or a file in `content/`. The option on the command line is the only input.
5. **The validator has no mode.** `npm run content:validate` runs one set of checks. For each lesson, its report gives the state in each mode: `verified`, `draft` or `left out`. A `draft` or `left out` lesson is a report line, not a failure (ADR-0010 section 6, rule 4). This applies scope cut 1 of the decision record.
6. The app reads the lesson flags (section 3). It reads `mode` only for the check in section 7, rule 4.
7. **Strict invariant.** The strict pack build and the strict release workflow fail if a lesson in the pack has `draft: true`.

## 2. What an alpha pack holds

1. **Records.** Records in state `native-verified` and `agent-checked` can go into lessons. Records in state `draft` never ship ([ADR-0008](0008-content-schema.md) section 10).
2. **Lessons.** The build leaves out each lesson with a ref to a `draft` record. The other lessons are kept. Then the build applies the repeat rule of ADR-0010 section 6, rule 2 to the kept lessons. So an alpha pack never quizzes an item whose teaching lesson was left out.
3. ADR-0010 section 6, rule 3 applies: the build removes left-out lesson IDs from `unit.lessons` and empty units from `track.units`.
4. **Clips on lesson items.** Only a clip in state `approved` ships, as in strict mode ([ADR-0006](0006-tts-model-credits-and-clip-replacement.md) D4 rule 6; AH6). A clip in any other state does not ship. Its item ships with no clip.
5. **No-audio limit.** ADR-0006 D6 rule 4 does not apply to an alpha pack. This covers the 5 % limit and the rule that every dialogue line has audio. The build still prints the counts of ADR-0006 D6 rule 5. ADR-0006 D6 rule 3 stays: no known-bad clip ships.
6. **Dictionary.** Alpha mode does not change the dictionary. `agent-checked` items and `screened` clips ship with the "unverified" label (ADR-0006 D4, Q2), in both modes.
   - [ADR-0017](0017-render-audio-on-a-local-machine.md) section 5: in v1 no `screened` clip ships, in either mode. `agent-checked` items still ship with the label.
7. **Report.** The build prints each draft lesson with the refs and clips that make it draft, as in ADR-0010 section 6, rule 4. The build does not fail on a draft lesson.

## 3. The lesson draft flag

1. Each lesson record in the pack has the field `draft` (boolean). The build writes `true` if the lesson is not verified (ADR-0010 section 6, items 1 and 2). Else it writes `false`.
2. **Audio keys.** An item counts against the lesson if its audio key names an entry that is not `approved`. A key with no audio entry counts the same way. In both cases the clip does not ship, and the lesson flag is `true`.
3. An item with no audio key (ADR-0006 D5 step 6) does not make a lesson draft. Alpha 0 content has no audio keys, so its flag follows the records only.
4. A strict pack has the same field. Every lesson flag is `false` (section 1, rule 7).
5. **Not in source files.** The lesson source schema has no `draft` field (ADR-0010 D4). The build computes the flag on each run. Nobody writes it.
6. **No clip flag.** Only `approved` clips ship in lessons (section 2, rule 4). So the pack has no draft flag for each clip. The dictionary keeps its "unverified" label.

## 4. How the flag clears

1. Nobody sets or clears the flag by hand. Each pack build computes it again.
2. A record becomes `native-verified` only through the speaker's answer and a promotion PR by a maintainer ([ADR-0008](0008-content-schema.md) section 10; [factory.md](../factory.md) hard rule 7).
3. A clip becomes `approved` only through the speaker's answer and a review record ([ADR-0009](0009-generated-audio-build-storage-and-pinning.md) section 6).
4. When the last record and the last clip of a lesson pass, the next pack build writes `draft: false`. The app installs the new pack version ([ADR-0002](0002-offline-storage-and-sync.md) content packs, rules 6 to 8). The banner goes away. The lesson ID and the learner's progress do not change.
5. "The speaker approves the lesson" (AH1) means this: the speaker approved every record and every clip of the lesson. No lesson-level approval exists (ADR-0010 section 6).
6. The flag can come back. If a record is reopened (ADR-0008), the next alpha pack shows the banner again. A strict pack leaves the lesson out. Then the release check of ADR-0010 section 6, rule 6 fails, unless the human names the lesson in the override input.
   - [ADR-0014](0014-publish-only-from-a-github-release.md) section 8: no override input exists in v1. The human fixes or removes the lesson in a PR.
7. **Withdrawn clip.** The PR that withdraws a clip also moves or clears its audio key (ADR-0009 section 6, rule 11). If the key now names a new entry that is not `approved`, the banner comes back. If the key is cleared, the banner does not come back. In an alpha pack, the item then plays with the device voice and the label "Draft audio".

## 5. Banner and labels in the app

1. **Banner.** The text is exactly "Draft lesson, not yet checked by a native speaker". It is English text in the UI message catalog (ADR-0010 section 3, rule 2), not content.
2. **Where it shows.** A lesson with `draft: true` shows the banner at lesson start, on each step and on the lesson end. A lesson with `draft: false` shows no banner.
   - A review session shows the banner on each step copied from a draft lesson. If the session has such a step, a start screen and the end screen also show it ([ADR-0011](0011-spaced-repetition-scheduler.md) section 5, "Review session", item 10).
3. The banner is plain text before the first content of each step. It stays in the reading order on every step. It has no `alert` role and no live region. It does not move the focus.
4. The banner is visible text. It does not use color alone, and it is not only a tooltip or a `title` attribute ([ADR-0006](0006-tts-model-credits-and-clip-replacement.md) D10 rule 6). Its text has a contrast of 4.5:1 or more in both themes. It has an icon and a border, and both stay visible in forced-colors mode.
5. **Draft audio label.** The text is exactly "Draft audio". It is visible text next to each play control that uses the device voice (section 6, rule 2). It is also in the accessible description of the control. The device voice is never reviewed (ADR-0006 D9 rule 6).
6. A step shows the label once, even if it has more than one device-voice control.
7. The accessible name follows ADR-0006 D12 rule 5. In a quiz, the name and the description never give the answer away.
8. The lesson engine does not know about draft state (ADR-0010 section 10, rule 9). The player reads the flag from the pack.
9. Beads OtherTongue-6l7.159 (banner) and OtherTongue-6l7.160 (label) build these rules with the design of bead OtherTongue-6l7.31. A `qa` bead adds NVDA and TalkBack checks for both, and for the sound behavior of section 6.

## 6. Audio in alpha packs

1. **Alpha 0 has no pack clips.** Lesson text plays with the device voice (bead OtherTongue-6l7.158). Alpha 1 adds `approved` Parler clips. Items with no shipped clip keep the device voice.
2. **Device voice for pack items.** In a lesson of an alpha pack, the device voice can speak the `script` of an item that has no shipped clip. A shipped clip always wins over the device voice. ADR-0006 D9 rules 1 to 5 apply, with the "Did you hear Telugu?" check (AH6). If the device cannot speak Telugu, the item shows "No audio for this word" (ADR-0006 D12 rule 3).
   - [ADR-0018](0018-device-voice-for-dictionary-items.md) section 8, row E5: this is a lesson rule only. The dictionary follows ADR-0018.
3. **Device voice control.** Speech starts only when the learner presses the control. A second press stops it. The player stops speech on a skip and when the learner leaves the step. A press after the end plays it again. The slow toggle of ADR-0006 D12 rule 6 sets the speech rate to 0.75.
4. **Steps with an audio facet and no clip.** The alpha pack build keeps such a step. This covers `listening`, a `recall` or `recognition` step with an `audio` prompt, and a `matching` step with an `audio` side. ADR-0006 D12 rule 4 does not apply to an alpha pack.
5. **Sound steps setting.** The app saves the setting "Sound steps", on or off, in the device settings store. It is not synced. The default is on. It stays after G3, in strict packs too.
6. Three controls change the same setting: the Settings screen, a "Sound" toggle button in the lesson header, and the voice-check answer "I cannot hear audio" (ADR-0006 D9 rule 3). The header button has a pressed state. A change applies from the current step, except as the amendment below says. The focus stays on the button.
   - Amendment (bead OtherTongue-6l7.55), from design option C and its PR reviews. The [lessons spec](../specs/lessons.md) section 7 gives the cases.
     - The header button has the fixed name "Sound". Its pressed state shows on or off. This replaces the names "Sound on" and "Sound off".
     - If the current step already shows a reading version or has an answer, a change applies from the next step.
     - A step that counts as a hint (ADR-0010 section 10, rule 5) can change to the reading version. It keeps the outcome `hint`. Rule 8 does not make it `skipped`.
7. **Reading version.** A step with an audio facet shows as a reading version in two cases. Case 1: "Sound steps" is off. Case 2: the item has no shipped clip, and the device has no Telugu voice or the voice-check answer for that voice is "No". The reading version shows the word in script (`lang="te"`), its romanization and its meaning. It is not scored. Its heading is "Reading version: sound is off" in case 1 and "Reading version: no Telugu voice on this device" in case 2.
8. On "Continue", the player sends `skip` to the engine. So the outcome is `skipped`, and no review record is made (ADR-0010 section 10, rules 5 and 6). This is the text-only version of ADR-0006 D12 rule 1. When the step has no play control, the focus goes to the step heading.
9. **Skip rules.** If playback fails on a device that passed the check, the step shows "Audio is not available on this device" (ADR-0006 D12 rule 7) and offers the skip. A skipped step or a reading version never blocks lesson completion. The skip control has a target of 44 by 44 CSS pixels or more. The message is in a polite status region. The focus stays on the play control.
10. **No other skips.** Only a step with an audio facet offers a skip (ADR-0010 section 5, rule 8; AH8). Other quiz steps have no skip (AH7).
11. This answers the question in ADR-0010 section 6.
12. **Strict mode.** ADR-0006 D6 rule 4, D9 rule 6 and D12 rule 4 apply with no change. The device voice never speaks a pack item.
    - [ADR-0018](0018-device-voice-for-dictionary-items.md) section 8, row E6: in strict mode the device voice never speaks a pack item on a lesson screen. It can speak a dictionary item, also on the dictionary entry page of a lesson word.

## 7. Release paths, origin and pack versions

| Step | Users | Pack mode | Signed | Lesson audio | How it ships |
|---|---|---|---|---|---|
| Alpha 0 | The human and a few friends | `alpha` | No (section 8) | Device voice only | Alpha deploy job. Not the strict release workflow. |
| Alpha 1 | About 5 users (AH3) | `alpha` | Yes | `approved` clips, device voice for the rest | Alpha deploy job from `main` that signs in the protected environment (ADR-0002 Q2) |
| G3 and later | All users | `strict` | Yes | `approved` clips only | Strict release workflow (ADR-0010 section 6, rules 5 to 7) |

[ADR-0014](0014-publish-only-from-a-github-release.md) amends this table and rules 3 and 4. Alpha 0 and Alpha 1 ship as alpha releases of the one release workflow (its section 3). That workflow signs in the `release` environment, not from `main` (its section 7). At G3, the release workflow refuses `-alpha.N` tags instead of removing a separate job.

1. **One origin.** Alpha 0, Alpha 1 and production use the same origin for the app shell, the manifest and the packs (AH6; [ADR-0005](0005-hosting-deployment-and-tls.md)).
2. **One version sequence.** Each pack ID has one version sequence for both modes. Each new pack has a higher version than every earlier pack of that ID. So the G3 strict pack replaces the last alpha pack (ADR-0002 content packs, rule 14).
3. Alpha 0 does not use the strict release workflow. Its deploy job builds the pack with `--mode alpha`. The bead that builds the Alpha 0 deploy describes the job in [deploy.md](../deploy.md) (factory.md hard rule 9).
   - [ADR-0014](0014-publish-only-from-a-github-release.md) section 3: Alpha 0 ships as an alpha release (pre-release, tag `vX.Y.Z-alpha.N`) of the one release workflow. No separate deploy job exists.
4. **At G3.** The G3 app refuses a manifest whose `mode` is `alpha`. The alpha deploy job is removed in the same release.
   - [ADR-0014](0014-publish-only-from-a-github-release.md) section 3, rule 5: the release workflow refuses `-alpha.N` tags instead. The G3 release bead adds this.
5. Gate G3 needs speaker approval of all lesson text and audio of units 1 to 9 ([plan](../plan.md) Phase 3). The G3 build is a strict pack. The human checks that it leaves out no lesson of units 1 to 9 (ADR-0010 section 6, rule 7).
6. **From alpha to strict.** Lesson IDs do not change, so progress events stay valid. If strict mode leaves out a lesson, the path screen does not show it. Its events stay in the log, and the path screen ignores them (ADR-0010 section 2, rule 4).

## 8. Pack signature in Alpha 0

Question from the bead: can Alpha 0 ship content packs with no Ed25519 signature? Answer: yes, with the conditions below.

1. An Alpha 0 pack has no signature file. The Alpha 0 app has no signature check.
2. **Why this is safe.** The signature protects against a changed mirror, CDN or separate pack store (ADR-0002 "Signature", item 5). It does not protect against a compromised app server, because that server also sends the app shell. Alpha 0 serves the pack from the app shell origin, over HTTPS (section 7, rule 1).
3. The Alpha 0 app keeps the other checks of ADR-0002 content packs, rule 4. It checks `packId` and `version`. Then it checks the size and the SHA-256 of the pack file. It keeps rules 5 to 14 and the rollback rule ("Signature", item 4).
4. If a pack comes from another origin, a CDN or a separate store, it needs a signature. This section then does not apply to that pack.
5. Alpha 1 is the first build that signs packs. From Alpha 1, the app refuses a manifest with no valid signature. The one exception is an unchanged manifest of an installed version that passed the check. The app does not check its signature again ([ADR-0002](0002-offline-storage-and-sync.md) Content packs rule 4). The app checks its signature again when it installs the version again for an old reader revision (rule 14). No setting turns the check off.
6. **Unsigned packs on a device.** From Alpha 1, the app stores `signed: true` on each pack version that passed the signature check. At start, it treats a pack version with no such value as not installed. It installs the current signed pack before it shows content.
7. **Alpha packs after G3.** At start, the G3 app treats an installed pack whose manifest `mode` is `alpha` as not installed. It installs the current strict pack.
8. The ADR-0002 Q2 key custody must exist before Alpha 1.

## 9. Content PRs and the native speaker label

1. A PR that adds or changes draft lesson content does not need the label `needs native speaker` ([factory.md](../factory.md) section 5). Draft lesson content is a `track`, `unit`, `lesson` or `note` record, or an `agent-checked` record that a lesson refers to. An alpha pack shows it with the banner. A strict pack leaves it out.
2. Hard rule 7 stays. No agent marks content `native-verified`. A promotion PR comes from a maintainer (ADR-0008, H7).
3. A PR still needs the label if it must not merge until the speaker answers a question (factory.md section 5).
4. Native speaker batch beads use the draft lesson report (section 2, rule 7) to choose rows, lowest confidence first.
5. Before G3, every `agent-checked` record that a lesson uses goes into a batch. The linguist does not leave it out as a high-confidence item.

## 10. Changes to accepted rules

Each accepted ADR gets a one-line pointer at the rule. The rule text does not change. Strict mode keeps each rule.

| # | Accepted rule | Strict mode (no change) | Alpha mode (this ADR) |
|---|---|---|---|
| A1 | ADR-0006 D4 rule 6 | Lesson audio ships only in state `approved`. | No change: alpha packs keep it (section 2, rule 4). |
| A2 | ADR-0006 D6 rule 4 | At most 5 % of items with no audio. Every dialogue line has audio. | Does not apply. The counts are printed (section 2, rule 5). |
| A3 | ADR-0006 D9, its intro and rule 6 | The device voice speaks only text that is not in a pack. | The device voice can speak an item with no shipped clip, with "Draft audio" (section 6, rule 2). |
| A4 | ADR-0006 D10 rule 6 | Labels "synthetic voice", "recorded by a native speaker" and "unverified". | Adds the banner and "Draft audio" (section 5). |
| A5 | ADR-0006 D12 rule 4 | The build refuses a listening-only step whose item has no clip. | The step stays, with the device voice, the reading version or the skip (section 6, rules 4 to 9). |
| A6 | ADR-0008 section 10, "What ships" | `native-verified` items go into built-in lessons. | `agent-checked` items also go into lessons, and the lesson has `draft: true` (sections 2 and 3). |
| A7 | ADR-0002 "Signature" and content packs rule 4 | Every pack is signed and verified. | Alpha 0 packs are not signed (section 8). |
| A8 | ADR-0010 section 6, "Alpha mode" and the question after it | Gives the alpha mode to this ADR. | Answered here. ADR-0010 gets a pointer. |

## Options considered

| Option | Advantages | Disadvantages |
|---|---|---|
| A. A pack build mode with a derived lesson flag (chosen) | One content tree. The flag cannot go stale. G3 uses the same build in strict mode. | Two pack modes to test. Alpha packs can hold unreviewed Telugu. |
| B. A `draft` or `approved` field in source lesson files | Easy to read. | Goes stale when an item is demoted (ADR-0010 option C). |
| C. A lesson-level speaker approval record | Matches the words "approves the lesson". | A second approval path. The speaker approves the same items twice. |
| D. Mode from an environment variable or the branch name | No option to pass. | A hidden input. A CI job can pick the wrong mode with no trace. |
| E. A separate alpha content folder | Strict content stays clean. | Two copies of lessons. Merge conflicts. |
| F. `screened` Parler clips in Alpha 1 lessons, with a clip flag | More Parler audio in Alpha 1. | A second flag and label. Unreviewed stress errors. The human cut it (AH6). |
| G. Signed packs in Alpha 0 | One rule for all packs. | Needs the key custody of ADR-0002 Q2 before the first try-out. No gain on one origin. |

## Consequences

- **Good:**
  - Alpha users can learn from day one. The speaker's time goes to the rows that matter (section 9, rule 4).
  - G3 is unchanged: a strict pack, with speaker approval of all lesson text and audio.
  - A promotion clears the flag with no extra step.
- **Bad:**
  - Alpha users can learn a wrong form or a wrong sound. The banner and the label tell them. The speaker's later fixes reach them in the next pack.
  - The device voice is not reviewed, and phones differ.
  - Two pack modes double the pack build tests.
  - The Alpha 0 app has no signature check. Alpha 1 adds it.
- **Follow-up:**
  - Bead OtherTongue-6l7.48: the validator report for both modes (section 1, rule 5). Its acceptance criterion "In release mode, a lesson with an agent-checked item fails validation" conflicts with ADR-0010 section 6, rule 4 and with this ADR. The orchestrator edits it.
  - Bead OtherTongue-6l7.49: `--mode`, the manifest field `mode`, the lesson flag and the strict invariant.
  - Bead OtherTongue-6l7.49: `content/pack-version.json` keeps one version for each pack ID and one SHA-256 for each mode. The web build script passes `--mode` to the pack build: CI runs strict (no option), and the Alpha 0 deploy job passes `--mode alpha`. ([ADR-0014](0014-publish-only-from-a-github-release.md) section 3: an alpha release passes `--mode alpha`.)
  - Bead OtherTongue-6l7.50: no clip flag (section 3, rule 6). The orchestrator edits its notes.
  - Bead OtherTongue-6l7.160: the label now applies to device-voice controls only. The orchestrator edits it.
  - Beads OtherTongue-6l7.158 and OtherTongue-6l7.159: the device voice, the "Sound steps" setting, the header button, the reading version and the banner (design option C of bead OtherTongue-6l7.30).
  - The Alpha 0 deploy bead: the alpha deploy job, with no signature, and its section in deploy.md.
  - The Alpha 1 sync bead: the signature check, the signing job and the reinstall of unsigned packs.
  - The G3 release bead: refuse `mode: alpha` and remove the alpha deploy job. ([ADR-0014](0014-publish-only-from-a-github-release.md): refuse `-alpha.N` release tags instead.)

## Revisit when

- Alpha users report a wrong form that they learned from a draft lesson.
- The speaker cannot keep up, and G3 moves far behind Alpha 1.
- A pack is served from a CDN or a second origin (section 8, rule 4).

## Links

- Spec: [docs/specs/lessons.md](../specs/lessons.md), section "Alpha mode"
- [ADR-0002](0002-offline-storage-and-sync.md), [ADR-0005](0005-hosting-deployment-and-tls.md), [ADR-0006](0006-tts-model-credits-and-clip-replacement.md), [ADR-0008](0008-content-schema.md), [ADR-0009](0009-generated-audio-build-storage-and-pinning.md), [ADR-0010](0010-lesson-and-quiz-format.md)
- [plan](../plan.md) section 3.4 and Phase 3; [factory.md](../factory.md) section 5
