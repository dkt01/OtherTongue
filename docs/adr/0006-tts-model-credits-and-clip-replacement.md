# ADR-0006: Text-to-speech model, credits and clip replacement

- **Status:** Accepted (by the project owner in chat, 2026-12-06). Changed 2026-12-14: the D10 credit text follows ADR-0007 Q12 (bead OtherTongue-fx8t.53). Change proposed 2026-12-19, and proposed until its PR merges: D10 item 2 lists the credits list of sources (bead OtherTongue-vjtr.4). Change proposed 2026-12-30, and proposed until its PR merges: D7 rule 2 raises the true-peak limit of the encoded file to −0.5 dBTP (bead OtherTongue-rad1). The rule also takes the peak for the peaky-clip exception from the master.
- **Date:** 2026-12-06
- **Deciders:** Project owner (human approver); architect-backend
- **Bead:** OtherTongue-i3w.5
- **Relation to other ADRs:** When accepted, this ADR supersedes in part [ADR-0007](0007-content-licence-and-source-use.md): risk R7 and the "IndicTTS custom licence" row of section 6 (the email recommendation). The human decided not to send the email (H5). This ADR also closes ADR-0007 risk R6 (D11).

## Context

Synthetic speech is the main audio path ([plan](../plan.md) section 1). A build step makes one audio clip for each word, example and lesson line. The clips ship in content packs and play offline ([ADR-0002](0002-offline-storage-and-sync.md)). The device voice speaks only text that the app cannot know in advance.

[Spike 0001](../spikes/0001-tts.md) (bead OtherTongue-iq3.7) tested the open Telugu models. The native speaker rated 76 clips blind on 2026-12-05. The results:

- **Indic Parler-TTS** (voice "Lalitha"): median "correct sounds" 4, median "natural" 3. 24 of 27 clips were good. 2 clips had stress on the wrong syllable (03 అక్క, 11 కళ్ళు). Screening removed 1 clip (20 వంద: the model said more than the word).
- **SYSPIN** female and male: median "correct sounds" 1. Most words had wrong sounds.
- **No model passed rule 3** of the spike (no clip with a score of 2 or lower). The human relaxed rule 3: a model can pass with a few bad clips. Each bad clip must be regenerated or replaced before it ships. This ADR must set the maximum share of bad clips.
- **ASR screening ranked the models in the speaker's order.** It missed both stress errors (CER 0 on clips that the speaker rated 2). ASR cannot replace the native review of a clip.
- **The test set was short.** It had 22 single words and 5 short phrases. No lesson-length sentence was rated.

Human decisions that this ADR records. Do not change them here.

| # | Decision | Source |
|---|---|---|
| H1 | Indic Parler-TTS is the build-time model. | Human, 2026-12-05 ([spike 0001](../spikes/0001-tts.md), "Decision"); project memory `human-2026-12-06-indic-parler-tts-is` |
| H2 | Ship with the credit line in [spikes/tts/samples/NOTICE.md](../../spikes/tts/samples/NOTICE.md). | Human, 2026-12-05; [ADR-0007](0007-content-licence-and-source-use.md) decision 4 |
| H3 | SYSPIN is not used. | Human, 2026-12-05 |
| H4 | A small number of bad clips is accepted. The pipeline must let a reviewer regenerate or replace a single clip (new seed, different speaker description, or a human recording). | Human, 2026-12-05 (amended rule 3) |
| H5 | No email to IIT Madras. Rely on the Apache-2.0 licence on the model card. Use only the pinned Hugging Face copy. Record the residual risk. | Human, 2026-12-06 (bead OtherTongue-i3w.5 notes; bead OtherTongue-nie closed) |
| H6 | Content and generated audio are CC BY-SA 4.0. No DRM. | [ADR-0007](0007-content-licence-and-source-use.md) (accepted) |

Other forces:

- **Generation is slow.** Parler takes about 12 s for each clip on 4 CPU threads (spike `metrics.json`). 3 000 clips take about 10 hours. The build cannot make all clips again for each release.
- **A rerun can give different bytes.** A fixed seed gives the same audio on the same machine and library versions. PyTorch does not promise the same bytes on a different CPU, a GPU or a new version.
- **iOS Safari limits audio formats.** ADR-0002 asks this ADR to check that iOS plays the chosen format offline from Cache Storage. Spike 0004 asked to keep an AAC fallback until a device test passes.
- **The native speaker is anonymous** ([ADR-0007](0007-content-licence-and-source-use.md) section 5). A voice recording can identify a person.
- **Nothing depends on recordings** ([plan](../plan.md) section 1). Every rule here must work with no human recording.
- **Some learners cannot hear audio.** They are deaf or hard of hearing, or they use the app where sound is not possible.

### Scope

This ADR decides the model, the voice, the inputs that define a clip, the review and replacement rules, the audio format, the credits, the device voice rules and the rules for learners who cannot use audio.

Bead OtherTongue-i3w.1 writes a separate ADR (number 0008 or later) for the pipeline mechanics: the cache key format, where clips are stored, the committed manifest, CI secrets for the gated model, and backups. That ADR must follow the rules here.

### Terms

- **NFC:** Unicode Normalization Form C. Each character has one canonical byte form.
- **LUFS:** Loudness Units relative to Full Scale (ITU-R BS.1770). It measures how loud a clip sounds. **dBTP** is the true peak level.
- **Bad clip:** a clip that screening removed (`screen-failed`), or a clip with a "correct sounds" score of 2 or lower. This is the spike definition.

## Decision

Use Indic Parler-TTS at the pinned commit with voice preset `te-lalitha-v1`, encoded as Opus in a WebM container. A native speaker approves each lesson clip before it ships, and a bad clip goes up a fixed replacement ladder that does not depend on recordings.

### D1. Model and pin

| Item | Value |
|---|---|
| Model | [ai4bharat/indic-parler-tts](https://huggingface.co/ai4bharat/indic-parler-tts), commit `660bc53c64ae83150613264111708a0465211237` |
| Description tokenizer | [google/flan-t5-large](https://huggingface.co/google/flan-t5-large), commit `0613663d0d48ea86ba8cb3d7a44f0f65dc596a2a` (Apache-2.0, not gated). The model config names this repository as its text encoder. The generator uses only its tokenizer files: `config.json`, `spiece.model`, `tokenizer.json`, `tokenizer_config.json` and `special_tokens_map.json`. It does not download the model weights of this repository. |
| Library | `parler-tts` at commit `d108732cd57788ec86bc857d99a6cabd66663d68` |
| Runtime | Python 3.11, `torch==2.5.1` (CPU build), `transformers==4.46.1` (as in `spikes/tts/requirements.txt`) |
| Licence at the pin | Apache-2.0. The model metadata at this commit says `license: apache-2.0` (Hugging Face API, checked 2026-12-06). |

Rules:

1. Download the model and the five tokenizer files only from Hugging Face, at the pinned commits. Do not use other copies. For example, the AIKosh listing says MIT, not Apache-2.0. A different copy can have different files and different terms.
2. Record the SHA-256 of each model file and each of the five tokenizer files after the first download. The generator checks the hashes before each run. If a hash is different, the generator stops.
3. Keep the downloaded model files and tokenizer files. AI4Bharat can withdraw gate access at any time. Apache-2.0 section 2 grants a perpetual and irrevocable licence, so the kept copy stays usable. Keep the copy private to the maintainers. Do not publish it as a mirror. The pipeline ADR (bead OtherTongue-i3w.1) chooses where the copy is kept and how it is backed up.
   - [ADR-0017](0017-render-audio-on-a-local-machine.md) section 9, C12: the copy is on the local machine only, with no backup.
4. Do not change the pin, the library or the runtime versions without a new native rating. The PR that changes them must include the rating (D6, "New voice or new pin"). The change does not touch approved clips, because the build keeps their bytes (D3).
5. The spike script loads the description tokenizer without a pin (`spikes/tts/generate.py`, `load_parler`). The production generator must pass the pinned commit.

### D2. Voice presets

A **voice preset** is a named, frozen pair of speaker name and description text.

| Preset | Speaker | Description text | Status |
|---|---|---|---|
| `te-lalitha-v1` | Lalitha | "Lalitha speaks at a moderate pace with a clear, natural voice. The recording is of very high quality, with very clear audio and no background noise." | Rated by the native speaker, 2026-12-05. Default for all items. |

Rules:

1. Never edit a preset. A changed text is a new preset with a new ID (for example `te-lalitha-slow-v1`).
2. You can use a new preset for a single clip with no batch rating. This is ladder step 3 (D5).
3. You can make a new preset the default for a class of items only after a native rating (D6, "New voice or new pin"). Examples of a class: all bare words, or the second voice in dialogues.
4. The card lists Prakash as a second recommended Telugu speaker. The native speaker has not rated Prakash. Dialogues with two voices need a rated second preset first.
5. Do not present a preset as a real person. Do not use the speaker names in the app UI ([NOTICE.md](../../spikes/tts/samples/NOTICE.md)).

### D3. What defines a clip

These inputs define a synthetic clip. The pipeline records all of them for each clip. A change to one input gives a new clip.

1. Synthesis text, in NFC. By default it is the display text of the item, with a full stop added to a bare word (spike observation 3).
2. Voice preset ID (D2).
3. Seed. The default is `0`.
4. Model repository and commit; description tokenizer repository and commit; library commit; runtime versions (D1).
5. Generation settings (the library defaults at the pin, unless the pipeline ADR records others).
6. Post-processing settings: silence trim and loudness rule (D7).
7. Encoder settings (D7).

A **human recording** is defined by its source file hash, the consent record ID (an opaque ID, D8) and the post-processing and encoder settings.

**Approval attaches to the bytes.** The native speaker approves one encoded file, identified by its SHA-256. The pipeline never makes an approved clip again without a new review. A rerun on another machine can give different bytes, so the build reuses the stored approved file. It does not regenerate it.

### D4. Clip states and review

Each clip has one state:

| State | Meaning | Can ship? |
|---|---|---|
| `generated` | Made by the model. No check yet. | No |
| `screen-failed` | Automatic screening removed it (two signals agree, as in the spike rule). | No |
| `screened` | Signal checks pass. ASR screening found no two-signal failure. | Only on a dictionary item that ships as `agent-checked` with the "unverified" label (Q2). Never in a lesson. [ADR-0017](0017-render-audio-on-a-local-machine.md) section 5: never in v1. |
| `approved` | The native speaker rated it. "Correct sounds" is 4 or higher, and "natural" is 3 or higher. | Yes |
| `rejected` | The native speaker rated "correct sounds" 3 or lower, or "natural" 2 or lower, or marked a wrong sound. | No |

Rules:

1. **No ASR-only acceptance.** ASR screening can remove a clip. It can sort clips for review. It cannot approve a clip. The spike showed that ASR misses stress errors.
2. The screening rule starts as in the spike: remove a clip only if CER is above 0.5 **and** a signal check fails or the length ratio is outside 0.5–2.0. The ASR model is [vasista22/whisper-telugu-medium](https://huggingface.co/vasista22/whisper-telugu-medium) at commit `bc8626d162a43fd3c9febcc34c27e5780815014e` (Apache-2.0). It is pinned like the TTS model. It runs at build time only and never ships.
3. Each clip must meet both bars for `approved`. The "correct sounds" bar is 4, as in spike rule 2. The "natural" bar is 3, because the Parler median was 3. Q1 asks the human to confirm the bars.
4. **Consistency check.** Each production review batch has 3 hidden repeat pairs (the spike also used 3 pairs). A pair disagrees if either score ("correct sounds" or "natural") differs by more than 1 point between the two copies, or if one copy is `approved` and the other is `rejected`. So a pair that crosses the approval bar disagrees, even with a 1-point difference. This rule has not been tried on real review sessions (Q1). If 2 or more of the 3 pairs disagree, do not use the batch. Ask for a second session.
5. The reviewer is `ns-1` or another native speaker with an opaque ID ([ADR-0007](0007-content-licence-and-source-use.md) section 5). The clip record stores the opaque ID only.
6. Lesson audio ships only in state `approved`. This follows [pedagogy](../pedagogy.md) principle 7: a native speaker checks all lesson audio.
   - Alpha packs keep this rule ([ADR-0012](0012-alpha-mode-draft-lessons-and-draft-audio.md) section 10, row A1).
7. If the written text is wrong, fix the content first. Then make the clip again. Do not rate a clip against wrong text.

### D5. Replacement ladder for a bad clip

A clip in state `screen-failed` or `rejected` goes up this ladder. Stop at the first step that gives an `approved` clip. Record each attempt and its result. Step 5 is an optional shortcut. The ladder works without it.

| Step | Action | Limit | Notes |
|---|---|---|---|
| 1 | Check the text. If it is wrong, fix the content item. | — | Not an audio fix. |
| 2 | **New seed.** Same text, same preset. | Seeds 1 to 4 (4 tries) | Cheap. The reviewer hears the candidates side by side and picks one. |
| 3 | **Different preset.** For example a slower pace for short words (spike note: చెయ్యి "too fast"), or a different rated speaker. | 2 presets | Record the preset text. |
| 4 | **Synthesis-text hint.** Change only the text sent to the model, for example punctuation or a space. The display text does not change. | 2 hints | Needs a `ttsText` field in the content schema (bead OtherTongue-i3w.7). The hint must keep the same Telugu letters. A validator checks this. |
| 5 | **Human recording** by a native speaker (D8). Optional. | — | Replaces the synthetic clip for this item, if a consented speaker is available. |
| 6 | **No audio.** The item ships without a clip (D12). | — | The item is listed in the pack report. The device voice does not speak pack items (D9 rule 6). |

- [ADR-0008](0008-content-schema.md#amendment-1-lesson-records-additive-bead-othertongue-6l748) Amendment 1, row "6, rule 3": an `akshara` clip is the exception to the rule that the step 4 hint keeps the same Telugu letters. The clip text follows [ADR-0010](0010-lesson-and-quiz-format.md) section 4. The human confirmed the exception on 2026-12-09 (bead OtherTongue-641).

Candidates from steps 2 to 4 do not count toward the limit in D6. Only the first clip of each item counts.

### D6. Maximum share of bad clips

The amended spike rule 3 asks for this limit. Q3 asks the human to confirm the numbers.

1. **Block limit.** For each preset, put the first-attempt clips into blocks of 50, in review order. A `screen-failed` clip has no native review. It takes its place in the order of the review batch it was screened for. The blocks do not overlap. Count the bad clips in each block. A bad clip is `screen-failed` or has "correct sounds" 2 or lower, so `screen-failed` clips count. A `rejected` clip with "correct sounds" 3 does not count here (rule 5 reports it). The limit is reached in either case:
   - A block has 13 or more bad clips (26 %).
   - After at least 200 clips, the total share of bad clips for the preset is above 15 %. Check this at the end of each block.

   When the limit is reached, look at the bad clips (about 30 minutes). Look for a pattern, for example a word shape or a sentence length. If you find one, pause new generation with that preset. Then decide: a new preset, a text hint rule, a new pin or a new ADR. If you find no pattern, continue and record the look. After such a look, check the total share again only after 200 more clips. This stops repeated looks at the same data. The block check continues for each block.

   Figures (agent calculation, 2026-12-06; exact binomial for one block, simulation for the totals over 3 000 clips):

   | True share of bad clips | One block reaches 13 | Limit reached at least once in 3 000 clips | Median clip of the first trip |
   |---|---|---|---|
   | 11 % (spike rate) | 0.2 % | about 17 % (false alarm) | — |
   | 15 % | 3 % | about 96 % | about 250 |
   | 20 % | 19 % | about 100 % | about 200 |
   | 30 % | 78 % | about 100 % | 50 |

   A sliding window gives many more false alarms, because it is checked after every clip. With 10 bad clips in a sliding window of 50, a model with 11 % bad clips reaches the limit at least once in 17 % of runs by clip 100, 72 % by clip 500 and 93 % by clip 1 000. The median first false alarm is near clip 280. One window alone gives only 4 %. Q3 lists the options.
2. **Sentences first.** The spike rated no lesson-length sentence. Before the first production review batch, run one blind batch of about 20 lesson-length lines with `te-lalitha-v1`. Use the method in "New voice or new pin". If it fails, stop and flag it to the human.
3. **Ship limit.** A known-bad clip never ships. The share of bad clips in a shipped pack is 0 %. Each bad clip is fixed by the ladder or goes to step 6.
4. **No-audio limit.** At most 5 % of the items in a pack can ship with no audio (ladder step 6). Count only items that have an audio slot. Every lesson dialogue line must have audio. If a line has no approved clip, rewrite the line. Above the limit, fix more items with content fixes, presets or hints. If the pack is still above the limit, the human decides: ship it with the gap shown, or move the items to a later pack. Recordings can close the gap, but the pack does not wait for them.
   - Alpha packs: [ADR-0012](0012-alpha-mode-draft-lessons-and-draft-audio.md) section 10, row A2 changes this rule. Strict mode keeps it.
   - [ADR-0018](0018-device-voice-for-dictionary-items.md) section 8, row E3: the build prints a lesson line and a dictionary line. The 5 % limit applies to the lesson line only.
5. The pack build prints these counts: clips for each state, the share of bad clips, the share of `rejected` clips, ladder steps used, items with no audio. The limit in rule 1 uses bad clips only. The share of `rejected` clips shows the review cost. The counts go into the Review Packet of the content PR.

**New voice or new pin.** A new default preset, a new speaker, or a new model pin needs a native rating first. Use the spike method: a blind set of at least 20 clips, with 3 repeat pairs. Include words and lesson-length lines. Report the share of `rejected` clips too. It passes if the median "correct sounds" is 4 or higher and at most 3 clips of 20 are bad (the spike rate). A set of 20 is small. Treat a narrow pass or a narrow fail as a reason to rate 20 more.

### D7. Post-processing and encoding

| Step | Setting | Source |
|---|---|---|
| Silence trim | Frames of 10 ms that are more than 40 dB below the loudest frame count as silence. Keep 100 ms at each end. | Spike (`synth` in `generate.py`) |
| Loudness | Apply one linear gain. Target −16 LUFS integrated. The true peak must stay at −1.5 dBTP or lower. If the two limits conflict, the true-peak limit wins: use the lower gain. Use no limiter and no compressor. A clip with less than 0.4 s of voiced audio is too short for an integrated measurement. For these clips, set the gain so that the true peak is −3 dBTP. | New. Not tested in the spike (rule 5). |
| Codec | Opus, mono, 48 kHz, 32 kbit/s, `-application voip` | Spike (the speaker rated this encoding) |
| Container | WebM (`.webm`, `audio/webm; codecs=opus`) | New (see "Options considered") |
| Metadata | Remove all metadata (`-map_metadata -1`). Write no encoder version tags (`-fflags +bitexact -flags:a +bitexact`). | Spike, plus bit-exact flags. A recording must not carry device or person data. |

Rules:

1. Use the same steps for synthetic clips and human recordings.
2. **Check the encoded file.** Decode the encoded file and measure it again. The true peak of the encoded file must be −0.5 dBTP or lower. Integrated loudness of the encoded file must be within 1 LU of the target, with one exception. The exception is for a clip whose master has a true peak at the limit (−1.5 ± 0.5 dBTP). Such a clip passes with a lower loudness, down to a floor of −23 LUFS. Take the peak for this exception from the master, not from the encoded file, because the encoding moves the true peak. On 44 clips of 2026-12-30, the encoding moved the true peak by −1.7 to +0.9 dB (bead OtherTongue-rad1). A clip below the floor fails. The floor is provisional until the pipeline bead measures the 27 spike clips. Peaky clips (single words, plosives) reach the peak limit before the loudness target, so they need this exception. If a check fails, the build stops for that clip. Short clips (under 0.4 s) skip the loudness check, but keep the peak check. The pipeline bead measures the gap between peak and loudness on the 27 spike clips. Thus the share of clips that use the exception is known. On the same 27 spike clips, the pipeline bead also measures how far the encoding moves the true peak. A synthetic clip that fails a check gets state `screen-failed` and counts as a bad clip in D6. It goes to ladder step 2 (new seed). A recording that fails goes back to the reviewer, who decides on a new take or step 6.
3. **Device test before the first production review batch.** A failed test forces a format change, and a format change makes new bytes. So test first, then review. On one iPhone with the installed PWA, do these steps:
   1. Install a pack.
   2. Go offline.
   3. Close the app, then open it again.
   4. Play 5 clips from Cache Storage through the service worker with the range-request plugin.

   Also test one Android phone, desktop Chrome and desktop Firefox. Record the result in this ADR or in the pipeline ADR.

4. **If the iPhone test fails,** switch the single format to AAC-LC in MP4 (`.m4a`, 48 kbit/s mono). Do not ship two formats: that doubles pack size and the review work.
5. The pipeline bead tests the loudness step on the spike clips. The native speaker hears 5 clips before and after. If the speaker hears a loss, drop the loudness step and keep the spike chain. This check must finish before the first production review batch, because the loudness step changes the bytes that the speaker approves.
6. **Playback path.** Play clips with an HTML `<audio>` element. The source is the clip URL, which the service worker answers from Cache Storage. Do not decode clips with Web Audio `decodeAudioData`. The device test covers this path only.

Size: the spike clips used 3.2–4.7 KB each. 3 000 word clips need about 14 MiB, as in ADR-0002. Lesson lines are longer.

### D8. Human recordings

1. A human recording is optional. Nothing depends on recordings ([plan](../plan.md) section 1).
2. **Consent.** Before the first recording, get written consent from the speaker. The speaker must be 18 or older. The consent must say these things:
   - The licence of the recordings is the licence that the human chooses at Gate G4 ([plan](../plan.md) section 6). If that is CC BY-SA 4.0, as for other content, the grant cannot be taken back for copies that people already have.
   - A clip that is committed to git stays in the git history, also after a later deletion.
   - Anyone can copy the published clips. Anyone can use them to train a model or to clone the voice. The project cannot stop this.
   - A person who knows the speaker can recognize the voice.
   - The credit text (rule 7).
   - How long the project keeps the raw files, and how the speaker asks for deletion (rule 5, Q8).
   - The speaker can withdraw consent to the use of their voice at any time. Then the project stops using the clips in new packs and removes them from current packs. The project cannot recall copies that people already have, and it cannot remove the clips from git history.

   The human writes the final consent wording (Q9). Keep the consent private, outside git and beads (as in bead OtherTongue-wuc). The clip record stores only an opaque consent record ID (for example `rc-1`). Keep the consent record for as long as the project publishes any clip from that speaker, and at least as long as the repository or a project pack with the clip is public. A clip in git history counts as published, because anyone can still get it from a public commit. Copies in forks and in downloaded packs also stay, so the project must be able to show the permission.

3. **Anonymity.** `ns-1` asked not to be named. A recording can still identify `ns-1` to people who know the voice. The speaker decides if this is acceptable. If not, use only ladder steps 2–4 and 6.
4. **Never publish raw recordings.** Publish only the processed clip (D7). Keep the raw source file private, outside the public repository.
5. **Retention of raw files.** The human decides how long to keep raw files (Q8). Recommendation: keep the raw file until the processed clip is `approved`. Then delete it within 30 days, unless the speaker asks to keep it.
6. A recording also needs review (state `approved`). The reviewer can be the same speaker.
7. Credit text for recordings: "Recorded by a native Telugu speaker, who asked not to be named." Use a different text if the speaker asks to be named.

### D9. Device voice for runtime text

The device voice (`speechSynthesis`) speaks only text that is not in a pack: user input and keyboard practice.

- [ADR-0018](0018-device-voice-for-dictionary-items.md) section 8, row E1: the device voice can also speak a dictionary item with no shipped clip, in both modes.

1. Offer the speak button only if `speechSynthesis.getVoices()` has a voice for Telugu. A Telugu voice has a `lang` value whose first subtag is exactly `te` (case-insensitive): `te`, or `te-` followed by more subtags. Do not match a longer primary subtag such as `tet` (Tetum).
2. Never speak Telugu text with a voice of another language. Android can list a Telugu voice that is not installed and then speak English (spike 0001, "Device voices").
3. After the first press of the speak button on a device, play a short Telugu word. Ask the learner: "Did you hear Telugu?" Offer three answers as a radio group or as three buttons: "Yes", "No" and "I cannot hear audio". Move focus to the question. After the answer, move focus back to the speak button. Store the answer for that voice (`voiceURI`) in the device settings. A control in the settings lets the learner do the check again.
   - "No": hide the speak button and say why.
   - "I cannot hear audio": hide the speak button. Do not ask again until the learner changes the setting.
     - [ADR-0018](0018-device-voice-for-dictionary-items.md) section 8, row E1: this answer does not hide dictionary play controls.
4. Start speech only from a user gesture (iOS needs it).
5. The speak button has an accessible name that includes the text it speaks (the naming rules in D12 rule 5 apply). For runtime user input, the name is "Speak" plus the input text. The ux-designer sets the rest. In a quiz, D12 rule 5 wins: the name does not include the text, because that would give the answer away.
6. Pack items never use the device voice, also when they have no clip. The quality of the device voice is not reviewed.
   - Alpha packs: [ADR-0012](0012-alpha-mode-draft-lessons-and-draft-audio.md) section 10, row A3 changes this rule. Strict mode keeps it.
   - Dictionary items: [ADR-0018](0018-device-voice-for-dictionary-items.md) section 8, row E1 changes this rule, in both modes. Other pack items keep it.
7. The spike did not test device voices on phones. The front-end bead for runtime speech tests one Android phone and one iPhone first.

The ux-designer writes the wording and the layout. This ADR sets only the rules.

### D10. Credits and labels

1. Use the Parler credit line from [NOTICE.md](../../spikes/tts/samples/NOTICE.md) word for word wherever Parler audio ships (H2). It includes the IndicTTS copyright notice.
2. Each content pack with audio carries a credits file with these items:
   - The Parler credit line.
   - The content licence text ([ADR-0007](0007-content-licence-and-source-use.md)).
   - The native-speaker credit: "Seed vocabulary by a native Telugu speaker. Review by native Telugu speakers, who are not named." ([ADR-0007](0007-content-licence-and-source-use.md) section 5).
   - The recording credit (D8 rule 7), if the pack has recordings.
   - The credits list of sources, in its two sections ([ADR-0007](0007-content-licence-and-source-use.md) section 3, bead OtherTongue-vjtr.4).
3. **Pack manifest.** Each audio entry in the `files` list of the manifest ([ADR-0002](0002-offline-storage-and-sync.md)) also carries `synthetic` (true or false) and `generator` (model, commit and preset ID, or `human-recording`). The pipeline ADR sets the exact field format.
4. The app shows the same credits on its About screen. The landing site shows them too. Bead OtherTongue-6l7.23 builds this.
5. The card asks users to consider citing the Indic Parler-TTS paper. Put the citation on the credits page. It is a courtesy, not a licence duty.
6. **Labels in the app.** Mark each clip as "synthetic voice" or "recorded by a native speaker". Show this label and the "unverified" label as visible text. Do not show them with colour alone, and not only as a tooltip or a `title` attribute. legal-privacy checks if any law asks for a label on synthetic audio (follow-up).
   - Alpha packs: [ADR-0012](0012-alpha-mode-draft-lessons-and-draft-audio.md) section 10, row A4 adds the draft banner and the label "Draft audio".
   - [ADR-0018](0018-device-voice-for-dictionary-items.md) section 8, row E2: "Draft audio" also shows in strict packs, on dictionary device-voice controls.
7. When the first audio pack ships, move the credit line into `content/NOTICE.md` ([ADR-0007](0007-content-licence-and-source-use.md) follow-up). Then the spike `NOTICE.md` is not the only copy.
8. **Takedown contact.** The takedown contact and process from [ADR-0007](0007-content-licence-and-source-use.md) risk R8 must exist before the first audio pack ships.

### D11. Gate text check (ADR-0007 risk R6)

[ADR-0007](0007-content-licence-and-source-use.md) asks this ADR to record the gate text. Result of the check on 2026-12-06:

- The model metadata at the pinned commit has no `extra_gated_prompt` and no `extra_gated_fields` (Hugging Face API). The gate mode is `auto` (automatic approval).
- The model page (not signed in) shows only the default Hugging Face gate text: share your Hugging Face information to get access.
- The Hugging Face documentation says that the default gate shares the username and email with the model authors. It adds no terms on use, outputs or commercial use. The authors can remove access at any time.
- **Result:** at the pinned commit, the gate adds no limit on outputs or commercial use. R6 is closed for the pinned commit. If the gate metadata changes, check it again before a new pin.
- The agent did not see the gate form that the human saw when signed in. The human confirmed on 2026-12-06 (Q7) that it showed only the default text.

### D12. Learners who cannot use audio

1. **No task needs sound.** Every exercise that plays a clip has a text-only version, or a skip with no penalty.
2. Script and meaning are always available for an item. Romanization shows by default and is always available in one action, except in a listening exercise or a quiz. There, script, romanization and meaning show after the answer, or in the text-only version (rule 1). Audio is never the only way to get them.
3. An item with no clip shows the text "No audio for this word". Do not show an empty or disabled play button with no text.
   - [ADR-0018](0018-device-voice-for-dictionary-items.md) section 8, row E4: a dictionary example shows "No audio for this example".
4. The pack build refuses a listening-only exercise whose item has no clip.
   - Alpha packs: [ADR-0012](0012-alpha-mode-draft-lessons-and-draft-audio.md) section 10, row A5 changes this rule. Strict mode keeps it.
5. Clips play only when the learner presses a button. Do not autoplay. Name the play button as follows:
   - In lessons and the dictionary: the name is visible text. It holds the word in a `lang="te"` span, plus the romanization or the meaning. Example: "Play అమ్మ (amma)".
   - In quizzes: the name is "Play audio" and the item number, for example "Play audio, item 3". The name must not give the answer away.
6. **Slower playback.** Offer a visible toggle with a pressed state (for example "Slow, 0.75×"). Do not use a slider or a gesture. A follow-up bead checks that `playbackRate` with `preservesPitch` keeps the speech clear on target browsers. If it does not, hide the toggle on that browser. A slow preset (for example `te-lalitha-slow-v1`) is not an automatic fallback: it needs a native rating first (D2 rule 3) and doubles the clips.
7. **A clip that does not load or play.** Show the text "Audio is not available on this device". Announce it in a polite live region. Do not move the focus. The learner continues with the text-only version (rule 1).

## Options considered

### Build-time model

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Indic Parler-TTS (chosen, H1)** | Best native rating (median correct 4). Apache-2.0. Voice set by a text description, so more voices are possible. | Slow on CPU (12 s for each clip). Gated download (shares username and email). Training data includes IndicTTS with a custom licence (residual risk RR1). 11 % bad clips in the spike. Not rated on sentences. |
| B. SYSPIN female or male | CC BY 4.0, clear licensor. Fast (under 1 s for each clip). Not gated. | Native rating median correct 1. Most words had wrong sounds. Rejected (H3). |
| C. IndicF5 | Good reported quality. Voice cloning. | Not run (gated). Training data has non-commercial terms. Needs a consented reference voice. |
| D. Meta MMS | Small and fast. | CC BY-NC 4.0 blocks commercial forks (ADR-0007 section 4 item 7). Dropped. |
| E. Human recordings only | Best quality. No model licence risk. | Does not scale. The plan requires full coverage with no recordings. Identifies the anonymous speaker. |

### Container for the Opus audio

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Opus in WebM (chosen)** | Plays on iOS Safari 17.5 and later, Chrome, Firefox and Android (caniuse data). Same size as Ogg. Same encoder settings as the rated clips. | Not yet tested on an iPhone. WebKit had WebM Opus regressions before (WebKit bug 245428, blob URLs in Safari 16). The rated clips were Ogg, so the container changes (the audio stream does not). |
| B. Opus in Ogg (as in the spike) | The rated clips used it. Tested in desktop Chrome. | iOS Safari plays it only from 18.4 (caniuse data). Not tested on an iPhone either. |
| C. AAC-LC in MP4 | Plays on all target browsers, also older iOS. | Needs a higher bitrate for the same speech quality (about 48 kbit/s), so packs are about 50 % larger. Not rated by the speaker. Fallback if the iPhone test fails (D7 rule 4). |
| D. Two formats (Opus and AAC) | Best format on every device. | Double the pack bytes and the hash checks. Approval must cover two files for each clip. |

### Review rule for bad clips

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Per-clip native approval, replacement ladder, block limit (chosen)** | No known-bad clip ships. A bad model shows early. A good model (11 % bad) gives a false alarm in about 17 % of runs of 3 000 clips. Uses the human's amended rule 3. | Every lesson clip needs the speaker's time. About 3 000 clips at the spike pace is many sessions. |
| B. Approve a model once, then ship every screened clip | Least review work. Scales. | The spike showed 2 stress errors that ASR missed. Learners would hear wrong stress in lessons. Violates pedagogy principle 7. |
| C. Spike rule 3 as written (one bad clip blocks the model) | Strict. | No model passes. No synthetic audio at all. The human relaxed this rule. |

## Consequences

- **Good:**
  - Every clip records how it was made. A bad clip is fixed alone. A model change does not void approved clips.
  - No known-bad clip ships. Learners hear only approved audio in lessons.
  - The licence path is short: Apache-2.0 model, CC BY-SA 4.0 audio, one credit line.
  - The format is tested before the first review batch, so a format change does not waste review work.
  - Learners who cannot hear audio can do every task.
- **Bad:**
  - The native speaker must rate every lesson clip. This is the main cost. Batch tools (side-by-side candidates in ladder step 2) must keep each session short.
  - Generation is slow on CPU. A full rebuild is not possible for each release, so the pipeline needs a cache (bead OtherTongue-i3w.1).
  - The project depends on one model from one group. If RR1 or RR2 happens, all Parler clips must be made again with another model, and then reviewed again.
  - The gate ties the build to a Hugging Face account. The current account is personal, not a project account.
  - Every listening exercise needs a text-only version or a skip. This adds design and build work.
- **Follow-up:**
  - Bead OtherTongue-i3w.1: the pipeline ADR must follow D1, D3, D4, D7 and D10 rule 3. It must pin the description tokenizer, keep model files and approved clip bytes with backups, and, subject to Q6, use a Hugging Face service account token for CI, not a personal token.
  - Bead OtherTongue-i3w.7: add an optional `ttsText` field and an audio record that holds the D3 inputs, the state and the reviewer ID.
  - Bead OtherTongue-6l7.23: credits (D10).
  - New bead: iPhone, Android and desktop playback test of WebM Opus from Cache Storage (D7 rule 3). It must pass before the first production review batch.
  - New bead: blind native rating of about 20 lesson-length lines (D6 rule 2), before the first production review batch.
  - New bead: runtime device voice check (D9), with ux-designer options.
  - New bead: text-only versions and no-audio states for exercises (D12), with ux-designer options and accessibility review.
  - New bead: slow playback check (D12 rule 6).
  - New bead (legal-privacy): check if a law asks for a label on synthetic audio (D10 rule 6).
  - New bead (human): recording consent wording, raw-file retention and licence terms for recordings (D8, Q8, Q9, plan Gate G4).
  - ADR-0007 risk R8 (takedown contact) must be done before the first audio pack (D10 rule 8).
  - When ADR-0006 is accepted, add a note "Superseded in part by ADR-0006" to ADR-0007 (risk R7 and the IndicTTS row of section 6). This is a separate PR.

## Residual risks

The human chose not to email IIT Madras (H5). These risks stay open.

| # | Risk | Likelihood | Effect | Mitigation now | Trigger to act |
|---|---|---|---|---|---|
| RR1 | The IndicTTS licence (IIT Madras) is read to ask for more than the copyright notice for generated audio, or to limit commercial use of it. | Low. The licence research (bead OtherTongue-iq3.19) found no non-commercial clause. The licence allows free distribution of derivative works with a notice. | Medium. Remove or remake the Parler clips. Forks that sell the app are affected. | The credit line includes the full notice (D10). Each clip records its model (D3), so all Parler clips can be found and remade. | A message from IIT Madras, AI4Bharat or the TTS Consortium. Stop shipping new Parler audio. Answer within 7 days (takedown process, ADR-0007 R8). |
| RR2 | Licences differ between copies (Hugging Face says Apache-2.0, AIKosh says MIT). A later card change claims different terms. | Low | Low. The Apache-2.0 grant at the pinned commit is irrevocable (section 2). | Use only the pinned Hugging Face copy (D1). Record the licence metadata at the pin (D1, checked 2026-12-06). | A card change or a notice from AI4Bharat. |
| RR3 | AI4Bharat removes gate access. | Low | Medium. No new clips until a kept copy is restored. | Keep the files of the pinned commits (D1 rule 3). | Download fails with HTTP 401 or 403. |
| RR4 | Copyright in machine-made audio is weak in the US, so the CC BY-SA label has less effect there. | Medium | Low. ADR-0007 section 6 accepts this. | None needed. | A change in the law. |

## Questions and decisions

The project owner answered all these questions on 2026-12-06 and accepted the ADR.

| # | Question | Recommendation | Human decision |
|---|---|---|---|
| Q1 | Are the per-clip bars right? `approved`: "correct sounds" 4 or higher and "natural" 3 or higher. The ADR does not know how many clips these bars reject. The 11 % spike figure counts only "correct sounds" 2 or lower. Please count how many of the 27 Parler spike clips meet both bars. The raw ratings stay with you, outside git. Until then, the rejection rate is **unknown**. The bars also drive the repeat-pair rule (D4 rule 4): a pair whose copies fall on both sides of a bar disagrees. That rule has not been tried on real sessions. The "natural" bar (3) is at the Parler median, so a 1-point wobble often crosses it. If each pair disagrees with probability p, a batch is discarded (2 or more of 3 pairs) with probability 3p²(1−p) + p³: about 22 % at p = 0.3 and 35 % at p = 0.4. Please check in the raw ratings if any of the 3 spike pairs crossed a bar. Option: count a crossing as disagreement only when the scores differ by 1 point or more and the "correct sounds" bar is crossed. | Yes. They match spike rule 2 and the Parler median for "natural". If many clips fail only the "natural" bar, lower it to 2 for dictionary words. | Agree (2026-12-06). The bars stand as recommended. |
| Q2 | Can a `screened` clip (signal and ASR checks pass, no native rating) ship on a dictionary item that already shows the "unverified" label? Lessons always need `approved` clips. | Yes, with the label covering the audio too. This keeps the dictionary covered while review catches up. Choose "no" if wrong stress in the dictionary is not acceptable. | Yes (2026-12-06). A `screened` clip can ship on an item that shows the "unverified" label. [ADR-0017](0017-render-audio-on-a-local-machine.md) section 5: in v1 no `screened` clip ships (human scope answer, 2026-12-12). |
| Q3 | Are the limits right? Model limit (D6 rule 1), with false alarms for a model with 11 % bad clips over 3 000 clips: (a) sliding window, 10 of 50, a trip is a 30-minute look: false alarm in almost every run (93 % by clip 1 000); finds a 30 % model in one window 96 %. (b) Sliding window, 13 of 50: false alarm in about 53 % of runs; finds a 30 % model in one window 78 %. (c) Blocks of 50 with 13 or more bad, plus a total above 15 % after 200 clips: false alarm in about 17 % of runs; finds a 15 % model in about 96 % of runs. Ship limits: 0 % bad clips shipped; at most 5 % of the items in a pack with no audio. The spike gave 11 % bad clips on words and short phrases only. The rate for lesson-length sentences is not measured (D6 rule 2). | (c), and a trip is a 30-minute look, not an automatic pause. Keep the ship limits. Review all limits after the sentence batch and after the first 200 reviewed clips. | Agree (2026-12-06). The limits stand as recommended. |
| Q4 | What is the minimum iOS version? WebM Opus needs iOS 17.5. Ogg Opus needs iOS 18.4. | iOS 17.5. Every iPhone that runs iOS 17 can also run iOS 18. If you choose iOS 16 or earlier, the format must be AAC (option C). Cost: packs about 50 % larger, a format the speaker has not rated, and a new rating batch. | iOS 17.5 (2026-12-06). |
| Q5 | Accept the loudness step (D7), which the native speaker has not heard yet? | Yes, with the before-and-after check in D7 rule 5. | Agree (2026-12-06). The loudness step stands, with the before-and-after check in D7 rule 5. |
| Q6 | The Hugging Face gate uses your personal account. Make a project account for the build later? | Yes, before CI generates clips. A CI token must not be a personal token. A project account also helps if another maintainer runs the build. | Yes (2026-12-06). The project changes to a project account and token before the build uses it in CI. |
| Q7 | When you accepted the gate (2026-12-05), did the form show only the default text (share your username and email), with no extra terms? | Confirm, so that D11 is complete. | Confirmed (2026-12-06). The Hugging Face access form for the Parler model (accepted on 2026-12-05) showed only the default text. It had no extra terms. |
| Q8 | How long does the project keep raw recording files? | Until the processed clip is `approved`, then delete within 30 days, unless the speaker asks to keep them. | Agree (2026-12-06). Raw recordings are kept until the processed clip is `approved`, then deleted within 30 days, unless the speaker asks to keep them. |
| Q9 | Final wording of the recording consent (D8 rule 2). | Use the list in D8 rule 2. legal-privacy reviews the wording before the first recording. | Agree (2026-12-06). Use the list in D8 rule 2. legal-privacy reviews the wording before the first recording. |

## Sources checked

| Source | Status |
|---|---|
| [Spike 0001](../spikes/0001-tts.md), `spikes/tts/samples/metrics.json`, `asr.json`, `screening.md`, `generate.py`, `requirements.txt` | Read 2026-12-06 |
| [Hugging Face API, model metadata at commit 660bc53](https://huggingface.co/api/models/ai4bharat/indic-parler-tts/revision/660bc53c64ae83150613264111708a0465211237) | Fetched 2026-12-06. `license: apache-2.0`, `gated: auto`, no `extra_gated_*` fields. `main` points to the same commit. |
| Indic Parler-TTS `config.json` at commit 660bc53 (local Hugging Face cache of the build machine) | Read 2026-12-06. `text_encoder._name_or_path` is `google/flan-t5-large`. |
| [Hugging Face API, google/flan-t5-large](https://huggingface.co/api/models/google/flan-t5-large) | Fetched 2026-12-06. `main` is commit `0613663d0d48ea86ba8cb3d7a44f0f65dc596a2a` (last change 2023-07-17), `license: apache-2.0`, not gated. |
| [Indic Parler-TTS model page](https://huggingface.co/ai4bharat/indic-parler-tts) | Fetched 2026-12-06 (not signed in). Default gate text only. Licence statement Apache 2.0. Telugu speakers Prakash, Lalitha, Kiran. Citation request. The full README file needs a sign-in; the agent did not read it. |
| [Hugging Face docs: gated models](https://huggingface.co/docs/hub/models-gated) | Fetched 2026-12-06. Default gate shares username and email. Authors can remove access at any time. |
| [caniuse: Opus](https://caniuse.com/opus) and its [data file](https://github.com/Fyrd/caniuse/blob/main/features-json/opus.json) | Fetched 2026-12-06. iOS Safari: CAF only up to 17.3; WebM from 17.4 (with a known regression) and 17.5; full support from 18.4. Not verified on a device. |
| [WebKit bug 245428](https://bugs.webkit.org/show_bug.cgi?id=245428) | Search summary only. |
| [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0), section 2 | Read for ADR-0007 on 2026-12-05. |

## Revisit when

- The block limit in D6 is reached for the default preset and the look finds a pattern.
- The sentence batch (D6 rule 2) fails.
- The iPhone playback test fails (D7 rule 3).
- RR1, RR2 or RR3 happens.
- An open Telugu model with a clean licence rates better than Parler in a blind native test.
- Device Telugu voices pass the native check on most target phones. Then the role of the device voice can grow.
- The native speaker cannot keep up with per-clip review. Then reconsider option B of the review rule, with a sample-based check.
