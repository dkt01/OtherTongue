# ADR-0006: Text-to-speech model, credits and clip replacement

- **Status:** Proposed
- **Date:** 2026-12-06
- **Deciders:** Project owner (human approver); architect-backend
- **Bead:** OtherTongue-i3w.5

## Context

Synthetic speech is the main audio path ([plan](../plan.md) section 1). A build step makes one audio clip for each word, example and lesson line. The clips ship in content packs and play offline ([ADR-0002](0002-offline-storage-and-sync.md)). The device voice speaks only text that the app cannot know in advance.

[Spike 0001](../spikes/0001-tts.md) (bead OtherTongue-iq3.7) tested the open Telugu models. The native speaker rated 76 clips blind on 2026-12-05. The results:

- **Indic Parler-TTS** (voice "Lalitha"): median "correct sounds" 4, median "natural" 3. 24 of 27 clips were good. 2 clips had stress on the wrong syllable (03 అక్క, 11 కళ్ళు). Screening removed 1 clip (20 వంద: the model said more than the word).
- **SYSPIN** female and male: median "correct sounds" 1. Most words had wrong sounds.
- **No model passed rule 3** of the spike (no clip with a score of 2 or lower). The human relaxed rule 3: a model can pass with a few bad clips. Each bad clip must be regenerated or replaced before it ships. This ADR must set the maximum share of bad clips.
- **ASR screening ranked the models in the speaker's order.** It missed both stress errors (CER 0 on clips that the speaker rated 2). ASR cannot replace the native review of a clip.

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

### Scope

This ADR decides the model, the voice, the inputs that define a clip, the review and replacement rules, the audio format, the credits and the device voice rules.

Bead OtherTongue-i3w.1 writes a separate ADR (number 0008 or later) for the pipeline mechanics: the cache key format, where clips are stored, the committed manifest, CI secrets for the gated model, and backups. That ADR must follow the rules here.

## Decision

Use **Indic Parler-TTS at the pinned commit**, voice preset `te-lalitha-v1`, encoded as **Opus in a WebM container**. A native speaker approves each clip before it ships in a lesson. A bad clip goes through a fixed replacement ladder. A model that gives more than 15 % bad clips in a review batch is reviewed again.

### D1. Model and pin

| Item | Value |
|---|---|
| Model | [ai4bharat/indic-parler-tts](https://huggingface.co/ai4bharat/indic-parler-tts) |
| Commit | `660bc53c64ae83150613264111708a0465211237` |
| Library | `parler-tts` at commit `d108732cd57788ec86bc857d99a6cabd66663d68` |
| Runtime | Python 3.11, `torch==2.5.1` (CPU build), `transformers==4.46.1` (as in `spikes/tts/requirements.txt`) |
| Licence at the pin | Apache-2.0. The model metadata at this commit says `license: apache-2.0` (Hugging Face API, checked 2026-12-06). |

Rules:

1. Download the model only from Hugging Face, at the pinned commit. Do not use other copies. For example, the AIKosh listing says MIT, not Apache-2.0. A different copy can have different files and different terms.
2. Record the SHA-256 of each model file after the first download. The generator checks the hashes before each run. If a hash is different, the generator stops.
3. Keep the downloaded files of the pinned commit. AI4Bharat can withdraw gate access at any time. Apache-2.0 section 2 grants a perpetual and irrevocable licence, so the kept copy stays usable. The pipeline ADR (bead OtherTongue-i3w.1) chooses where the copy is kept and how it is backed up.
4. A change to the pin, the library or the runtime versions needs a PR that gives a new native rating (see D6, "New voice or new pin"). A change does not touch approved clips. Their bytes are kept (D3).

### D2. Voice presets

A **voice preset** is a named, frozen pair of speaker name and description text.

| Preset | Speaker | Description text | Status |
|---|---|---|---|
| `te-lalitha-v1` | Lalitha | "Lalitha speaks at a moderate pace with a clear, natural voice. The recording is of very high quality, with very clear audio and no background noise." | Rated by the native speaker, 2026-12-05. Default for all items. |

Rules:

1. Never edit a preset. A changed text is a new preset with a new ID (for example `te-lalitha-slow-v1`).
2. A new preset is allowed for single clips at once (replacement ladder, D5 step 3).
3. A new preset becomes a default for a class of items (for example all bare words, or the second voice in dialogues) only after a native rating (D6, "New voice or new pin").
4. The card lists Prakash as a second recommended Telugu speaker. The native speaker has not rated Prakash. Dialogues with two voices need a rated second preset first.
5. Do not present a preset as a real person. Do not use the speaker names in the app UI ([NOTICE.md](../../spikes/tts/samples/NOTICE.md)).

### D3. What defines a clip

These inputs define a synthetic clip. The pipeline records all of them for each clip. A change to one input gives a new clip.

1. Synthesis text (NFC). By default it is the display text of the item, with a full stop added to a bare word (spike observation 3).
2. Voice preset ID (D2).
3. Seed. The default is `0`.
4. Model repository and commit; library commit; runtime versions (D1).
5. Generation settings (the library defaults at the pin, unless the pipeline ADR records others).
6. Post-processing settings: silence trim and loudness rule (D7).
7. Encoder settings (D7).

A **human recording** is defined by its source file hash, the recording consent record ID (D8) and the post-processing and encoder settings.

**Approval attaches to the bytes.** The native speaker approves one encoded file, identified by its SHA-256. The pipeline never makes an approved clip again without a new review. A rerun on another machine can give different bytes, so the build reuses the stored approved file. It does not regenerate it.

### D4. Clip states and review

Each clip has one state:

| State | Meaning | Can ship? |
|---|---|---|
| `generated` | Made by the model. No check yet. | No |
| `screen-failed` | Automatic screening removed it (two signals agree, as in the spike rule). | No |
| `screened` | Signal checks pass. ASR screening found no two-signal failure. | Only on a dictionary item that ships as `agent-checked` with the "unverified" badge (Q2). Never in a lesson. |
| `approved` | The native speaker rated it. "Correct sounds" is 4 or higher, and "natural" is 3 or higher. | Yes |
| `rejected` | The native speaker rated "correct sounds" 3 or lower, or "natural" 2 or lower, or marked a wrong sound. | No |

Rules:

1. **No ASR-only acceptance.** ASR screening can remove a clip. It can sort clips for review. It cannot approve a clip. The spike showed that ASR misses stress errors.
2. The screening rule and thresholds start as in the spike: remove a clip only if CER is above 0.5 **and** a signal check fails or the length ratio is outside 0.5–2.0. The ASR model is pinned like the TTS model. It is used at build time only and never ships.
3. The bars for `approved` follow spike rule 2 (median correct sounds 4 or higher) for each clip. The bar for "natural" is 3, because the Parler median was 3. Q1 asks the human to confirm the bars.
4. The reviewer is `ns-1` or another native speaker with an opaque ID ([ADR-0007](0007-content-licence-and-source-use.md) section 5). The clip record stores the opaque ID only.
5. Lesson audio ships only in state `approved`. This follows [pedagogy](../pedagogy.md) principle 7: a native speaker checks all lesson audio.
6. If the written text is wrong, fix the content first. Then make the clip again. Do not rate a clip against wrong text.

### D5. Replacement ladder for a bad clip

A clip in state `screen-failed` or `rejected` goes up this ladder. Stop at the first step that gives an `approved` clip. Record each attempt and its result.

| Step | Action | Limit | Notes |
|---|---|---|---|
| 1 | Check the text. If it is wrong, fix the content item. | — | Not an audio fix. |
| 2 | **New seed.** Same text, same preset. | Seeds 1 to 4 (4 tries) | Cheap. The reviewer hears the candidates side by side and picks one. |
| 3 | **Different preset.** For example a slower pace for short words (spike note: చెయ్యి "too fast"), or a different rated speaker. | 2 presets | A preset used here for single clips needs no batch rating. Record the preset text. |
| 4 | **Synthesis-text hint.** Change only the text sent to the model, for example punctuation or a space. The display text does not change. | 2 hints | Needs a `ttsText` field in the content schema (bead OtherTongue-i3w.7). The hint must keep the same Telugu letters. A validator checks this. |
| 5 | **Human recording** by a native speaker (D8). | — | Replaces the synthetic clip for this item. |
| 6 | **No audio.** The item ships without a clip. The UI shows no play button for it. | — | The item is listed in the pack report. The device voice does not speak pack items (D9 rule 5). |

### D6. Maximum share of bad clips

The amended spike rule 3 asks for this limit.

1. **Batch limit.** In each review batch of at least 20 clips, count the **bad clips** before the ladder. A bad clip is `screen-failed`, or has "correct sounds" 2 or lower. This is the spike definition. (A clip with "correct sounds" 3 is `rejected` and does not ship, but it does not count here.) If the share of bad clips is **above 15 %** for one preset, stop generating with that preset. Then review the preset or the model (new preset, new pin or a new ADR). The spike value was 3 of 27 (11 %).
2. **Ship limit.** A known-bad clip never ships. The share of bad clips in a shipped pack is 0 %. Each bad clip is fixed by the ladder or goes to step 6.
3. **No-audio limit.** At most 5 % of the items with audio in a pack can ship with no audio (ladder step 6). Lesson dialogue lines must all have audio. Above the limit, the pack does not ship until recordings fill the gap.
4. The pack build prints these counts: clips for each state, ladder steps used, items with no audio. The counts go into the Review Packet of the content PR.

**New voice or new pin.** A new default preset, a new speaker, or a new model pin needs a native rating first. Use the spike method: a blind set of at least 20 clips, with 3 repeat pairs. It passes if the median "correct sounds" is 4 or higher and the share of bad clips (rule 1) is at most 15 %.

### D7. Post-processing and encoding

| Step | Setting | Source |
|---|---|---|
| Silence trim | Frames of 10 ms that are more than 40 dB below the loudest frame count as silence. Keep 100 ms at each end. | Spike (`synth` in `generate.py`) |
| Loudness | Normalize to −18 LUFS integrated, with a true peak of −1.5 dBTP or lower. Use a two-pass (measure, then apply a fixed gain). | New. Not tested in the spike (see rule 3). |
| Codec | Opus, mono, 48 kHz, 32 kbit/s, `-application voip` | Spike (the speaker rated this encoding) |
| Container | WebM (`.webm`, `audio/webm; codecs=opus`) | New (see "Options considered") |
| Metadata | Remove all metadata (`-map_metadata -1`). | Spike. A recording must not carry device or person data. |

Rules:

1. Use the same steps for synthetic clips and human recordings.
2. **Device test before the first audio pack ships.** On one iPhone with the installed PWA: install a pack, go offline, close and open the app, and play 5 clips from Cache Storage through the service worker with the range-request plugin. Also test one Android phone and desktop Chrome and Firefox. Record the result in this ADR or in the pipeline ADR.
3. **If the iPhone test fails,** switch the single format to AAC-LC in MP4 (`.m4a`, 48 kbit/s mono). Do not ship two formats: that doubles pack size and the review work. A format change makes new bytes, so every approved clip needs a short re-check (Q4).
4. The pipeline bead tests the loudness step on the spike clips. The native speaker hears 5 clips before and after. If the speaker hears a loss, drop the loudness step and keep the spike chain.

Size: the spike clips used 3.2–4.7 KB each. 3 000 word clips need about 14 MiB, as in ADR-0002. Lesson lines are longer.

### D8. Human recordings

1. A human recording is optional. Nothing depends on recordings ([plan](../plan.md) section 1).
2. **Consent.** Before the first recording, get written consent from the speaker. The consent covers: the licence (CC BY-SA 4.0, as for other content), the credit text, and the risk that a person who knows the speaker can recognize the voice. Keep the consent private, outside git and beads (as in bead OtherTongue-wuc). The licence terms for recordings are a Gate G4 question in the plan. This ADR does not settle them.
3. **Anonymity.** `ns-1` asked not to be named. A recording can still identify `ns-1` to people who know the voice. The speaker decides if this is acceptable. If not, use only ladder steps 2–4 and 6.
4. Recordings go through D7. Store the source file outside the public repository until the speaker gives consent.
5. A recording also needs review (state `approved`). The reviewer can be the same speaker.
6. Credit text for recordings: "Recorded by a native Telugu speaker, who asked not to be named." Use a different text if the speaker asks to be named.

### D9. Device voice for runtime text

The device voice (`speechSynthesis`) speaks only text that is not in a pack: user input and keyboard practice.

1. Offer the speak button only if `speechSynthesis.getVoices()` has a voice whose `lang` starts with `te`.
2. Never speak Telugu text with a voice of another language. Android can list a Telugu voice that is not installed and then speak English (spike 0001, "Device voices").
3. At the first use on a device, play a short Telugu word and ask the learner: "Did you hear Telugu?" Store the answer for that voice (`voiceURI`) in the device settings. If the answer is no, hide the speak button and say why.
4. Start speech only from a user gesture (iOS needs it).
5. Pack items never use the device voice, also when they have no clip. The quality of the device voice is not reviewed.
6. The spike did not test device voices on phones. The front-end bead for runtime speech tests one Android phone and one iPhone first.

The ux-designer writes the wording and the layout. This ADR sets only the rules.

### D10. Credits

1. Use the Parler credit line from [NOTICE.md](../../spikes/tts/samples/NOTICE.md) word for word wherever Parler audio ships (H2). It includes the IndicTTS copyright notice.
2. Each content pack with audio carries a credits file with: the Parler credit line, the content licence text ([ADR-0007](0007-content-licence-and-source-use.md)), and the recording credit if the pack has recordings.
3. The app shows the same credits on its About screen. The landing site shows them too. Bead OtherTongue-6l7.23 builds this.
4. The card asks users to consider citing the Indic Parler-TTS paper. Put the citation on the credits page. It is a courtesy, not a licence duty.
5. Mark each clip in the app as "synthetic voice" or "recorded by a native speaker". This tells the learner what they hear. legal-privacy checks if any law asks for a label on synthetic audio (follow-up).
6. When the first audio pack ships, move the credit line into `content/NOTICE.md` ([ADR-0007](0007-content-licence-and-source-use.md) follow-up). Then the spike `NOTICE.md` is not the only copy.

### D11. Gate text check (ADR-0007 risk R6)

[ADR-0007](0007-content-licence-and-source-use.md) asks this ADR to record the gate text. Result of the check on 2026-12-06:

- The model metadata at the pinned commit has no `extra_gated_prompt` and no `extra_gated_fields` (Hugging Face API). The gate mode is `auto` (automatic approval).
- The model page shows only the default Hugging Face gate text: share your Hugging Face information to get access.
- The Hugging Face documentation says that the default gate shares the username and email with the model authors. It adds no terms on use, outputs or commercial use. The authors can remove access at any time.
- **Result:** the gate adds no limit on outputs or commercial use. R6 is closed for the pinned commit. If the gate metadata changes, check it again before a new pin.

## Options considered

### Build-time model

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Indic Parler-TTS (chosen, H1)** | Best native rating (median correct 4). Apache-2.0. Voice set by a text description, so more voices are possible. | Slow on CPU (12 s for each clip). Gated download (shares username and email). Training data includes IndicTTS with a custom licence (residual risk RR1). 11 % bad clips in the spike. |
| B. SYSPIN female or male | CC BY 4.0, clear licensor. Fast (under 1 s for each clip). Not gated. | Native rating median correct 1. Most words had wrong sounds. Rejected (H3). |
| C. IndicF5 | Good reported quality. Voice cloning. | Not run (gated). Training data has non-commercial terms. Needs a consented reference voice. |
| D. Meta MMS | Small and fast. | CC BY-NC 4.0 blocks commercial forks (ADR-0007 section 4 item 7). Dropped. |
| E. Human recordings only | Best quality. No model licence risk. | Does not scale. The plan requires full coverage with no recordings. Identifies the anonymous speaker. |

### Container for the Opus audio

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Opus in WebM (chosen)** | Plays on iOS Safari 17.5 and later, Chrome, Firefox and Android (caniuse data). Same size as Ogg. Same encoder settings as the rated clips. | Not yet tested on an iPhone. WebKit had WebM Opus regressions before (WebKit bug 245428, blob URLs in Safari 16). The rated clips were Ogg, so the container changes (the audio stream does not). |
| B. Opus in Ogg (as in the spike) | The rated clips used it. Tested in desktop Chrome. | iOS Safari plays it only from 18.4 (caniuse data). Not tested on an iPhone either. |
| C. AAC-LC in MP4 | Plays on all target browsers, also older iOS. | Needs a higher bitrate for the same speech quality (about 48 kbit/s), so packs are about 50 % larger. Not rated by the speaker. Fallback if the iPhone test fails (D7 rule 3). |
| D. Two formats (Opus and AAC) | Best format on every device. | Double the pack bytes and the hash checks. Approval must cover two files for each clip. |

### Review rule for bad clips

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Per-clip native approval, replacement ladder, 15 % batch limit (chosen)** | No known-bad clip ships. A bad model shows early. Uses the human's amended rule 3. | Every lesson clip needs the speaker's time. About 3 000 clips at the spike pace is many sessions. |
| B. Approve a model once, then ship every screened clip | Least review work. Scales. | The spike showed 2 stress errors that ASR missed. Learners would hear wrong stress in lessons. Violates pedagogy principle 7. |
| C. Spike rule 3 as written (one bad clip blocks the model) | Strict. | No model passes. No synthetic audio at all. The human relaxed this rule. |

## Consequences

- **Good:**
  - Every clip records how it was made. A bad clip is fixed alone. A model change does not void approved clips.
  - No known-bad clip ships. Learners hear only approved audio in lessons.
  - The licence path is short: Apache-2.0 model, CC BY-SA 4.0 audio, one credit line.
  - The format choice has a tested fallback path before any pack ships.
- **Bad:**
  - The native speaker must rate every lesson clip. This is the main cost. Batch tools (side-by-side candidates in ladder step 2) must keep each session short.
  - Generation is slow on CPU. A full rebuild is not possible for each release, so the pipeline needs a cache (bead OtherTongue-i3w.1).
  - The project depends on one model from one group. If RR1 or RR2 happens, all Parler clips must be made again with another model, and then reviewed again.
  - The gate ties the build to a Hugging Face account. The current account is personal, not a project account.
- **Follow-up:**
  - Bead OtherTongue-i3w.1: the pipeline ADR must follow D1, D3, D4 and D7. It must keep model files and approved clip bytes with backups.
  - Bead OtherTongue-i3w.7: add an optional `ttsText` field and an audio record that holds the D3 inputs, the state and the reviewer ID.
  - Bead OtherTongue-6l7.23: credits (D10).
  - New bead: iPhone, Android and desktop playback test of WebM Opus from Cache Storage (D7 rule 2). It must pass before the first audio pack ships.
  - New bead: runtime device voice check (D9), with ux-designer options.
  - New bead (legal-privacy): check if a law asks for a label on synthetic audio (D10 rule 5).
  - New bead (human): recording consent form and licence terms for recordings (D8, plan Gate G4).

## Residual risks

The human chose not to email IIT Madras (H5). These risks stay open.

| # | Risk | Likelihood | Effect | Mitigation now | Trigger to act |
|---|---|---|---|---|---|
| RR1 | The IndicTTS licence (IIT Madras) is read to ask for more than the copyright notice for generated audio, or to limit commercial use of it. | Low. The licence research (bead OtherTongue-iq3.19) found no non-commercial clause. The licence allows free distribution of derivative works with a notice. | Medium. Remove or remake the Parler clips. Forks that sell the app are affected. | The credit line includes the full notice (D10). Each clip records its model (D3), so all Parler clips can be found and remade. | A message from IIT Madras, AI4Bharat or the TTS Consortium. Stop shipping new Parler audio. Answer within 7 days (takedown process, ADR-0007 R8). |
| RR2 | Licences differ between copies (Hugging Face says Apache-2.0, AIKosh says MIT). A later card change claims different terms. | Low | Low. The Apache-2.0 grant at the pinned commit is irrevocable (section 2). | Use only the pinned Hugging Face copy (D1). Record the licence metadata at the pin (D1, checked 2026-12-06). | A card change or a notice from AI4Bharat. |
| RR3 | AI4Bharat removes gate access. | Low | Medium. No new clips until a kept copy is restored. | Keep the files of the pinned commit (D1 rule 3). | Download fails with HTTP 401 or 403. |
| RR4 | Copyright in machine-made audio is weak in the US, so the CC BY-SA label has less effect there. | Medium | Low. ADR-0007 section 6 accepts this. | None needed. | A change in the law. |

## Questions for the human

| # | Question | Recommendation |
|---|---|---|
| Q1 | Are the per-clip bars right? `approved`: "correct sounds" 4 or higher and "natural" 3 or higher. | Yes. They match spike rule 2 and the Parler median for "natural". |
| Q2 | Can a `screened` clip (signal and ASR checks pass, no native rating) ship on a dictionary item that already shows the "unverified" badge? Lessons always need `approved` clips. | Yes, with the badge covering the audio too. This keeps the dictionary covered while review catches up. Choose "no" if wrong stress in the dictionary is not acceptable. |
| Q3 | Are the limits right: 15 % bad clips per preset in a batch, 0 % bad clips shipped, at most 5 % of items with no audio in a pack? | Yes. The spike gave 11 %. Lower the batch limit after the first 200 reviewed clips if the real share is lower. |
| Q4 | What is the minimum iOS version? WebM Opus needs iOS 17.5. Ogg Opus needs iOS 18.4. | iOS 17.5. Every iPhone that runs iOS 17 can also run iOS 18. If you choose iOS 16 or earlier, the format must be AAC (option C). |
| Q5 | Accept the loudness step (D7), which the native speaker has not heard yet? | Yes, with the before-and-after check in D7 rule 4. |
| Q6 | The Hugging Face gate uses your personal account. Make a project account for the build later? | Optional. The download is a build step only. A project account helps if another maintainer runs the build. |

## Revisit when

- The batch limit in D6 is exceeded for the default preset.
- The iPhone playback test fails (D7 rule 2).
- RR1, RR2 or RR3 happens.
- An open Telugu model with a clean licence rates better than Parler in a blind native test.
- Device Telugu voices pass the native check on most target phones. Then the role of the device voice can grow.
- The native speaker cannot keep up with per-clip review. Then reconsider option B of the review rule, with a sample-based check.

## Sources checked

| Source | Status |
|---|---|
| [Spike 0001](../spikes/0001-tts.md), `spikes/tts/samples/metrics.json`, `screening.md`, `generate.py`, `requirements.txt` | Read 2026-12-06 |
| [Hugging Face API, model metadata at commit 660bc53](https://huggingface.co/api/models/ai4bharat/indic-parler-tts/revision/660bc53c64ae83150613264111708a0465211237) | Fetched 2026-12-06. `license: apache-2.0`, `gated: auto`, no `extra_gated_*` fields. `main` points to the same commit. |
| [Indic Parler-TTS model page](https://huggingface.co/ai4bharat/indic-parler-tts) | Fetched 2026-12-06 (not signed in). Default gate text only. Licence statement Apache 2.0. Telugu speakers Prakash, Lalitha, Kiran. Citation request. The full README file needs a sign-in; the agent did not read it. |
| [Hugging Face docs: gated models](https://huggingface.co/docs/hub/models-gated) | Fetched 2026-12-06. Default gate shares username and email. Authors can remove access at any time. |
| [caniuse: Opus](https://caniuse.com/opus) and its [data file](https://github.com/Fyrd/caniuse/blob/main/features-json/opus.json) | Fetched 2026-12-06. iOS Safari: CAF only up to 17.3; WebM from 17.4 (with a known regression) and 17.5; full support from 18.4. Not verified on a device. |
| [WebKit bug 245428](https://bugs.webkit.org/show_bug.cgi?id=245428) | Search summary only. |
| [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0), section 2 | Read for ADR-0007 on 2026-12-05. |
