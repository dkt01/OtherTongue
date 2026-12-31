# ADR-0009: Generated audio: build, storage and pinning

- **Status:** Accepted (2026-12-06). The human approved this ADR in chat and agreed with the recommendation for Q1 to Q11.
- **Date:** 2026-12-06
- **Deciders:** Project owner (human approver); architect-backend
- **Bead:** OtherTongue-i3w.1
- **Amendment:** [ADR-0017](0017-render-audio-on-a-local-machine.md) (accepted 2026-12-12) moves the render to a local machine, ships only `approved` audio and drops the attestations. Its section 9 lists each rule. [ADR-0017 Amendment 1](0017-render-audio-on-a-local-machine.md#amendment-1-agents-render-audio-and-make-the-draft-pre-release) (proposed 2026-12-31): in an audio render bead, an agent renders and makes the draft pre-release.

## Context

Other Tongue ships Telugu audio for each word, example and lesson line. A text-to-speech (TTS) model makes the audio. Human recordings are not necessary ([plan](../plan.md) section 1, row "TTS"). The human chose Indic Parler-TTS as the build-time model on 2026-12-05 ([spike 0001](../spikes/0001-tts.md), "Decision").

[ADR-0006](0006-tts-model-credits-and-clip-replacement.md) (bead OtherTongue-i3w.5, PR #38) records the TTS rules. These rules are the model, the voice presets, the clip states, the encoding, the credit line and the replacement ladder for a bad clip. [ADR-0008](0008-content-schema.md) (bead OtherTongue-i3w.7, PR #39) records the content files. This ADR records how the audio files are made and where they are stored. It also records how the project pins them. It also records how a native-speaker approval stays attached to them. Merge PR #38 and PR #39 before this PR, because this ADR links to them.

These are the forces:

1. **Audio files are not source code.** On 2026-12-05 the human said that audio samples look like build artifacts. They must not be in the repository. The spike audio stays as evidence for the TTS decision: 81 Opus files in `spikes/tts/samples/`, 293 626 bytes in total (about 294 KB).
2. **Generation is slow.** Parler took a mean of 12 s for each clip on 4 CPU threads. The maximum was 39 s. The ASR screening model took about 22 s for each clip (1 787 s for 81 clips). So one clip takes about 34 s, and 1 000 clips take about 9.5 hours on that machine. A full render for each build is not possible.
3. **Generation is not exactly repeatable.** On the same machine, the same seed gives the same audio. A different CPU, PyTorch version or `ffmpeg` version can give different bytes. So the project cannot make an approved clip again from its inputs. The project must keep the bytes.
4. **Native review is the scarce resource.** The native speaker reviews about once a week ([plan](../plan.md) header). The ASR screening missed stress errors that the speaker heard (spike 0001, Parler items 03 అక్క and 11 కళ్ళు). An approval is valid only for the exact bytes that the speaker heard. A silent regeneration throws away that approval, and nobody sees it.
5. **Content packs need hashes.** [ADR-0002](0002-offline-storage-and-sync.md) lists each audio file in the signed pack manifest with its `byteLength` and `sha256`. The app checks each file before it uses it.
6. **The model is gated.** The Parler download needs a Hugging Face login that accepted the gate. CI needs a token for it. ADR-0006 D11 records the gate terms. The gate shares at least the username and email with AI4Bharat. It adds no limit on outputs or commercial use. AI4Bharat can remove access at any time (ADR-0006 RR3).
7. **The job that holds secrets reads data from a pull request.** A PR branch is not trusted. It must not choose the code, the model or the settings that run next to a token.
8. **Unreviewed audio can ship.** ADR-0006 lets a screened clip ship in the dictionary before native review. So the project must prove that such a clip came from the render workflow, not from a hand-made upload.
   - [ADR-0017](0017-render-audio-on-a-local-machine.md) section 5: in v1 no unreviewed audio ships, so this proof is not needed.
9. **TTS must not depend on recordings.** Every item has a TTS path. A human recording can replace one clip. No item needs one.
10. **Operation is simple, on one NAS.** One person runs the system ([ADR-0005](0005-hosting-deployment-and-tls.md)). The priorities are security, correctness, data integrity, simple operation, performance, then scale.
11. **Size is small.** [ADR-0002](0002-offline-storage-and-sync.md) estimates about 14 MiB of Opus audio for 3 000 clips. Lossless masters (section 2) add about 250 MB.

## Decision

A separate **render workflow** makes the audio. It renders only new **audio keys**. An audio key is the hash of everything that goes into one clip.

1. The audio files stay outside git. They are assets of **immutable GitHub releases**. Each file name is its SHA-256.
2. A **manifest** in `content/audio/` is committed. It maps each key to the file hashes, the screening result and the review records.
3. A native approval attaches to the SHA-256 of the exact files that the speaker heard.
4. The workflow never renders a key that already has an entry.
5. The workflow runs only code and settings from `main`. A PR can choose only these recipe inputs: `text`, `tts_text`, `language_id`, `seed`, and a preset ID from a list on `main`.
6. The workflow attests the provenance of each file it publishes, and of the machine-made part of each entry. CI and the pack build check both.
7. The pack build gets each file through the manifest and checks its hash.
8. A NAS mirror keeps a second copy.

[ADR-0017](0017-render-audio-on-a-local-machine.md) section 9, C1 amends items 5, 6 and 8: a person renders on a local machine from a commit of `main`, nothing is attested, and the mirror runs after each import.

### Sources of each decision

The human accepted this ADR on 2026-12-06 with the recommendations below.

| # | Decision | Source |
|---|---|---|
| D1 | Audio files do not go into git (except the spike evidence) | Human, 2026-12-05 (bead description) |
| D2 | Content-addressed cache keyed by a hash of the text, model, model revision, voice and parameters; a separate job renders only new keys; a committed manifest with key, file hash and approval status; packs get files by manifest | Human, 2026-12-05 (bead description, as options to decide); Proposed (details) |
| D3 | Approval attaches to exact audio bytes. Approved clips are never regenerated silently. | Human, 2026-12-05 (bead description); ADR-0006 D3 |
| D4 | Automatic screening (ASR round trip and signal checks) runs in the render workflow. A clip is removed if two signals agree, or if the encoded-file check of ADR-0006 D7 fails. ASR alone never accepts a clip. | [Spike 0001](../spikes/0001-tts.md), "Automatic screening"; ADR-0006 D4 |
| D5 | Indic Parler-TTS is the model. The credit line ships with its audio. | Human, 2026-12-05 ([spike 0001](../spikes/0001-tts.md), "Decision"; [ADR-0007](0007-content-licence-and-source-use.md) decision 4) |
| D6 | A reviewer can regenerate or replace one clip (new seed, other preset, or a human recording) | Human, 2026-12-05 ([spike 0001](../spikes/0001-tts.md), "Decision"); ADR-0006 D5 gives the ladder. This ADR gives the data path. |
| D7 | Storage in immutable GitHub releases, lossless masters, the manifest layout, the three-job workflow, attestations, secrets, the NAS mirror (sections below). [ADR-0017](0017-render-audio-on-a-local-machine.md): no workflow and no attestations; local render and a human upload. [ADR-0017 Amendment 1](0017-render-audio-on-a-local-machine.md#amendment-1-agents-render-audio-and-make-the-draft-pre-release): an agent can upload to a draft in an audio render bead. | Proposed |

### Scope

| Topic | Where |
|---|---|
| Model, voice presets, clip states and which states ship, encoding profile, credit line, device voice fallback, share of bad clips, replacement ladder | [ADR-0006](0006-tts-model-credits-and-clip-replacement.md) |
| Content files, the `audio` and `tts_text` fields, the change rule for verified content | [ADR-0008](0008-content-schema.md) |
| Pack manifest, signature, audio cache on the device | [ADR-0002](0002-offline-storage-and-sync.md) |
| Licence of the audio | [ADR-0007](0007-content-licence-and-source-use.md) |
| Audio key, manifest, render workflow, screening step, storage, approval binding, provenance, secrets for the gated model, backup | This ADR |

This ADR adds no API endpoint and no database table. Audio gets to the app only inside content packs. If a later feature stores audio data in PostgreSQL, its tables must have a `language_id` column.

### Changes needed in other ADRs (dependencies)

This ADR needs these changes. The owners of those ADRs make them. Until they do, the parts of this ADR that need them cannot be built.

| # | ADR | Needed change | Section here |
|---|---|---|---|
| X1 | ADR-0008 | Add `audio/` to the list of folders under `content/` that the content validator skips. The audio validator of this ADR checks `content/audio/`. | 3 |
| X2 | ADR-0008 | Assumption: on each **audio holder** (a lexeme, each item in `forms[]`, an example), `audio` stays an ordered list of audio keys with at most one item (`maxItems: 1`). The key is for the holder's own `script`, so the element names no field. A recording later replaces the key. | 4 |
| X3 | ADR-0008 | Add the optional field `tts_text` next to `script` on each audio holder (lexeme, each form, example). It is the synthesis-text hint of ADR-0006 D5 step 4. It maps to `tts_text` in the recipe. | 1, 4 |
| X4 | ADR-0008 | In the change rule of ADR-0008 (section "Change rule"), a change to `audio` or `tts_text` only is not a content change. It needs no new `revision` and does not lower `native-verified`. The audio review records cover audio. | 4 |
| X5 | ADR-0006 | Split `screened` (D4): verdict `pass` only. Add `screen-borderline` for a clip with one signal only. It does not ship without native review. | 6, 8 |
| X6 | ADR-0006 | Add `superseded` and `withdrawn` to the clip states (D4). Neither ships. Add `withdrawn` to the states that enter the D5 ladder. | 6 |
| X7 | ADR-0006 | Allow `screen-failed` → `approved` if the speaker overrules the screening, or keep it final (Q7). | 6 |
| X8 | ADR-0006 | Record the residual risk of `torch` 2.5.1 (CVE-2025-32434). Move the runtime pin to `torch` 2.6 or later if the Parler commit allows it. | 7.6 |
| X9 | ADR-0006 | State that an approval binds the master SHA-256 and the SHA-256 of the rendition that the speaker heard. The re-check after a format change (D7) is a new approval that names the new rendition. | 2, 6 |
| X10 | ADR-0006 | Rename `ttsText` to `tts_text` in D5 step 4 and in the follow-up lines, to match ADR-0008. | 1 |
| X11 | ADR-0008 | Audio review rows follow batch file rules 1 to 5 and 7. Section 3, rule 10 of this ADR replaces the valid-answer list of rule 4 for audio rows. An audio row binds to a clip by its master SHA-256 and rendition SHA-256 cells. It has no "Audio key" column, and its record has no `asked_revision`. Audio row IDs (`A<n>-<nnn>`) never match a text question ID, so an audio row is never evidence for text. ADR-0009 sets which answer cells a valid audio row fills (section 3, rule 10). Remove the sentence about camelCase field names. Cite this ADR by name ("ADR-0009 section 4, Validator rules"), not by number only. Set `maxItems: 1` on `audio`. Use the same list of allowed `tts_text` characters in every section that names it. ADR-0008 batch file rule 4 treats `-` as no answer. In an audio row, `-` in all four answer cells is the mark of a skipped clip, and `-` in a score cell or the wrong sound cell of a `reject` or `withdraw` row is allowed (section 3, rule 10, X13). This is no conflict, because an audio row is never evidence. | 3, 4 |
| X12 | ADR-0006 | Change D4 rule 4 (consistency check) in these ways. (a) A `withdraw` or `reject` answer always gives a record, also in a noisy batch, and also when the other row of a repeat pair says `approve`. A speaker's "no" is never lost. (b) The verdict is a separate answer cell, written by the human from the speaker's `approve` or `not approve`. The approval bars decide only if an `approve` or `pick` verdict stands. An `approve` or `pick` row whose scores miss a bar, or whose wrong sound is `yes`, counts as the negative verdict of its row (`reject`, or `withdraw` for an approved clip). A `reject` or `withdraw` verdict stands whatever the scores are, and the scores can be `-` (section 3, rule 10). (c) A batch has n pairs, and it is noisy if 3 times the number of disagreeing pairs is at least 2 times n (for n = 3, two pairs). A batch of `approve / withdraw` rows only needs no pair. (d) A pair with an `approve` row and a `withdraw` row disagrees. (e) A pair with a skipped row disagrees. (f) Score differences count only toward noise, and a `-` score never counts. The verdicts alone decide if a pair gives a record. (g) The bars, the pair floor and the noise threshold are written in the header of each audio batch when it is made, and the batch is judged by its own header. A later change of these values changes no old batch. | 3, 6 |
| X13 | ADR-0008 | Keep, as in PR #39 rule 7: (a) batch file rule 1 lets an audio batch file have the three header lines `**Bars:**`, `**Pair floor:**` and `**Noise:**` after `**Batch:**` and `**Reviewer:**`, and freezes them (section 3, rule 10 gives their form and values). (b) Batch file rule 7 accepts `-` in the two score cells and the wrong sound cell of a `reject` or `withdraw` row, and the row is still answered. The verdict cell is never `-`. A row whose four answer cells are all `-` is skipped. (c) Batch file rule 5 has the repair of a duplicate for an audio file (it also changes the `Repeat of` cells) and the open-row conflict repair. Cite the audio rules as "rules 1 to 5 and 7" wherever ADR-0008 names them. | 3, 4 |

### 1. Audio key

An audio key names one recipe: the inputs that make one clip.

1. **Two kinds of field.** A recipe has fields that the PR chooses and fields that `main` fixes.

   | Field | Chosen by | Content |
   |---|---|---|
   | `key_version` | `main` | `1`. A change to the key rules increments it. |
   | `language_id` | PR (checked) | Language of the text. It must match `^[a-z]{2,3}$` and have a profile on `main`. |
   | `kind` | `main` | `tts`. `recording` is reserved (section 6, rule 9). |
   | `text` | PR | The exact `script` text of the audio holder, in NFC. |
   | `tts_text` | PR | The holder's synthesis-text hint (X3), in NFC, or `null`. ADR-0006 requires `tts_text` to use the same Telugu letters as `text`. It must not equal `text`. |
   | `text_prep` | `main` | The preparation rule, for example `te-final-stop-v1` (the spike adds a full stop to a bare word). It applies to `tts_text` if set, otherwise to `text`. |
   | `engine` | `main` | `parler-tts` |
   | `model` | `main` | The TTS model `repo` and its full 40-character `revision`. Also `text_encoder`: the description tokenizer `repo` and `revision` of ADR-0006 D1 (`google/flan-t5-large` at `0613663d0d48ea86ba8cb3d7a44f0f65dc596a2a`). |
   | `runtime` | `main` | The pinned library commit and runtime versions of ADR-0006 D1. |
   | `voice` | PR picks a preset ID; `main` gives its text | The preset ID of ADR-0006 D2 (for example `te-lalitha-v1`), with its `speaker` and full `description`. |
   | `seed` | PR | An integer from 0 to 99. The default is `0` (ADR-0006 D3). |
   | `generation` | `main` | Every argument that the renderer gives to the model's generate call, with its value. The renderer does not use library defaults. |
   | `post` | `main` | The trim rule, the loudness rule of ADR-0006 D7, and the master format (`flac-16-v1`). The spike trim rule is named here `trim-40db-100ms-v1`. |

   - [ADR-0008](0008-content-schema.md#amendment-1-lesson-records-additive-bead-othertongue-6l748) Amendment 1, row "6, rule 3": an `akshara` clip is the exception to the rule that `tts_text` uses the same Telugu letters as `text`. The clip text follows [ADR-0010](0010-lesson-and-quiz-format.md) section 4. The human confirmed the exception on 2026-12-09 (bead OtherTongue-641).

2. **The profile on `main`.** `tools/tts/profiles/<language_id>.json` holds every field that `main` fixes. It also holds these items: the allowed presets, the seed range, the screening profile, the encoding profile, and the SHA-256 of every model and tokenizer file. It is code (BSD-3-Clause), and a normal PR changes it. The workflow reads it only from `main`.
3. **Key.** The key is the lowercase hex SHA-256 of the recipe in RFC 8785 (JSON Canonicalization Scheme) form. It has 64 characters and matches `^[a-f0-9]{64}$`. In JSON files the field that holds a key is named `id` (in an entry) or `expected_id` (in the test vectors), never `key` or `token`. Reason: the repository secret scan (gitleaks 8.30.1, the pinned pre-commit hook) reports `"key": "<64 hex>"` and `"audio_key": "<64 hex>"` as `generic-api-key`. Sample files with `id`, `superseded_by`, `audio`, `master_sha256`, `rendition_sha256`, `sha256`, `subject_sha256s`, `expected_id` and a `<hash>.sigstore.json` name passed the same hook (checked 2026-12-06).
4. **No fractions.** Every number in a recipe is an integer. A value with a fraction (for example a temperature) is a decimal string, such as `"1.0"`. This keeps RFC 8785 number forms out of the key.
5. **Inputs and the key.** ADR-0006 D3 lists the inputs that define a clip. The recipe holds all of them, except the encoder settings. The encoder settings belong to the rendition (section 2), because one master can have more than one encoding over time. The CPU type and the `ffmpeg` build are not pinned. The manifest records them as provenance.
6. **Test vectors.** `content/audio/key-vectors.json` holds recipes with their expected keys (field `expected_id`). It includes Telugu text with conjuncts, ZWNJ, a `tts_text` and a `text_encoder`. Every tool that computes a key must pass these vectors in CI.
7. **Same text, same audio.** Two items with the same text and recipe share one key and one clip. A learner then hears the same text the same way in every place, and the speaker reviews it once.
8. **Project text only.** Only the `script` field of an audio holder gets audio. No audio is made from a romanization, a gloss, a source record or a quote ([ADR-0007](0007-content-licence-and-source-use.md) section 2).

### 2. Masters and renditions

1. **Master.** The workflow writes the trimmed and loudness-corrected waveform as FLAC, 16-bit, mono, at the model's sample rate. The master is the clip of record. An approval names the master's SHA-256 (section 6).
2. **Rendition.** A rendition is the file that the app plays. The workflow makes it from the master with the encoding profile of ADR-0006 D7: Opus in WebM, mono, 48 kHz, 32 kbit/s, `-application voip`, no metadata (profile name `webm-opus-32k-v1`). The pack manifest of ADR-0002 lists the rendition with its SHA-256. ADR-0006 allows one format at a time.
3. **Why keep masters.** ADR-0006 D7 changes the format to AAC if the iPhone test fails. Then the workflow makes the new renditions from the stored masters. It does not run the model again, so the speech stays the same. The speaker then does the short re-check of ADR-0006 (X9). Without masters, every clip needs a new render, new screening and a full review. The approved speech is lost.
4. **Profile change.** A new encoding profile needs an ADR-0006 change that the human approves. The workflow then adds a rendition to each entry through the chunk transaction (7.4). It never removes a rendition that a review record names.

### 3. Manifest

1. **Location.** `content/audio/key-vectors.json` is shared by all languages. All other files are under `content/audio/<language_id>/`. This needs X1.

   | Path | Content | Written by |
   |---|---|---|
   | `entries/<first 2 characters of the key>/<key>.json` | One entry for each key | Publish job (new entries, screening, renditions); a PR (`status`, `superseded_by` and review records only) |
   | `stores/<release tag>.json` | The assets of one release, and `replaced_by` (a release tag or `null`) | Publish job; restore workflow |
   | `requests.json` | Recipe inputs (`text`, `tts_text`, `seed`, preset ID) to render that no content field uses yet (ladder candidates) | Key tool (`--candidates` adds, `--drop-requests`, `--record` and `--replace` remove) |
   | `overrides.json` | For an exact NFC text: a seed and a preset ID only | A person |

   - [ADR-0017](0017-render-audio-on-a-local-machine.md) sections 1 and 3: the local `tools/tts` container writes the entries and the `stores/` file, and a PR adds them. No publish job and no restore workflow exist. Section 6, rule 5 adds `takedowns.json`, a list of taken-down SHA-256 values.

2. **One file for each entry.** Two branches that add or change different entries never conflict in git. An entry is about 2 KB. 3 000 clips give about 6 MB of text.
3. **Format.** The canonical form of each JSON file is exact: the output of `JSON.stringify(value, null, 2)`, then one LF. In Python, `json.dumps(value, ensure_ascii=False, indent=2) + "\n"` gives the same bytes, because all strings are NFC and all numbers are integers. UTF-8, no byte order mark. The key tool, the publish job and the restore workflow write only this form. The audio validator checks it byte for byte. `content/audio/` goes into `.prettierignore`, because Prettier does not give one unique form for JSON. The validator checks each `id` against `^[a-f0-9]{64}$` and each release tag against `^audio-[a-z]{2,3}-[0-9]{8}-[0-9]{1,3}$` before it uses them in a path. Each file has this fixed key order. Lists of strings and the lists named below are sorted by Unicode code point. `reviews` and `renditions` keep the order in which items were added. An object with no fixed keys (`generation`, `runtime`) has its keys sorted by code point.
   - Entry: the order of the example in rule 4, also inside `recipe`.
   - `stores/<tag>.json`: `tag`, `language_id`, `replaced_by`, `assets`. Each asset: `name`, `sha256`, `bytes`; a bundle also has `subject_sha256s` (sorted) and `predicate_type`. `assets` is sorted by `name`.
   - `requests.json`: `language_id`, `requests`. Each request: `text`, `tts_text`, `seed`, `preset`. Sorted by `text`, then `seed` (as a number), then `preset`.
   - `overrides.json`: `language_id`, `overrides`. Each override: `text`, `seed`, `preset`. Sorted by `text`, at most one for each text.
   - `key-vectors.json`: `vectors`. Each vector: `name`, `recipe` (in the entry recipe order), `expected_id`. Sorted by `name`.
   - [ADR-0017](0017-render-audio-on-a-local-machine.md) section 2, rule 3: a `stores/` asset has no `subject_sha256s` and no `predicate_type`. The local tool writes the canonical form.
4. **Entry.** Example (hash values are shortened for reading; real values have 64 characters):

   ```json
   {
     "id": "3f9c…",
     "recipe": {
       "key_version": 1,
       "language_id": "te",
       "kind": "tts",
       "text": "అమ్మ",
       "tts_text": null,
       "text_prep": "te-final-stop-v1",
       "engine": "parler-tts",
       "model": {
         "repo": "ai4bharat/indic-parler-tts",
         "revision": "660bc53c64ae83150613264111708a0465211237",
         "text_encoder": {
           "repo": "google/flan-t5-large",
           "revision": "0613663d0d48ea86ba8cb3d7a44f0f65dc596a2a"
         }
       },
       "runtime": {
         "parler-tts": "d108732cd57788ec86bc857d99a6cabd66663d68",
         "python": "3.11",
         "torch": "2.5.1",
         "transformers": "4.46.1"
       },
       "voice": {
         "preset": "te-lalitha-v1",
         "speaker": "Lalitha",
         "description": "Lalitha speaks at a moderate pace …"
       },
       "seed": 0,
       "generation": {
         "<argument>": "<value>"
       },
       "post": {
         "trim": "trim-40db-100ms-v1",
         "loudness": "<ADR-0006 D7 rule name>",
         "master": "flac-16-v1"
       }
     },
     "master": {
       "sha256": "a41b…",
       "bytes": 52114,
       "duration_ms": 960,
       "sample_rate": 44100
     },
     "renditions": [
       {
         "profile": "webm-opus-32k-v1",
         "sha256": "77d0…",
         "bytes": 3120
       }
     ],
     "rendered": {
       "date": "2026-12-20",
       "workflow_commit": "<commit of main>",
       "run_id": "<workflow run ID>",
       "toolchain": {
         "ffmpeg": "x.y",
         "arch": "x86_64"
       }
     },
     "screening": {
       "profile": "screen-v1",
       "asr": {
         "repo": "vasista22/whisper-telugu-medium",
         "revision": "bc8626d162a43fd3c9febcc34c27e5780815014e"
       },
       "transcript": "అమ్మ",
       "cer": "0.00",
       "flags": [],
       "verdict": "pass"
     },
     "status": "approved",
     "superseded_by": null,
     "reviews": [
       {
         "verdict": "approve",
         "reviewer": "ns-1",
         "batch": "2026-12-27-audio-batch-1",
         "item": "A1-001",
         "date": "2026-12-27",
         "scores": {
           "correct_sounds": 5,
           "natural": 4
         },
         "wrong_sound": false,
         "master_sha256": "a41b…",
         "rendition_sha256": "77d0…"
       }
     ]
   }
   ```

   - [ADR-0017](0017-render-audio-on-a-local-machine.md) section 2, rule 1: `rendered` holds `date`, `tool_commit`, `image_digest` and `toolchain`. `workflow_commit` and `run_id` drop.

5. **Machine part and review part.** The fields `id`, `recipe`, `master`, `renditions`, `rendered` and `screening` are the **machine part**. Only the publish job writes them. The fields `status`, `superseded_by` and `reviews` are the **review part**. A PR changes them under the rules of section 6. The publish job attests the machine part (section 7.8).
   - [ADR-0017](0017-render-audio-on-a-local-machine.md) section 2, rule 2: the local tool writes the machine part, and nobody attests it.
6. **Locations are not in the entry.** An entry holds only hashes. The `stores/` files say which release holds each file. A restore or a move to another backend changes only `stores/` files. The entries do not change, so the immutable-field rule in section 6 holds.
7. **Live stores files.** A `stores/` file lists every asset of its release in `assets` (rule 3): masters, renditions and Sigstore bundles (section 7.8). A `stores/` file with `replaced_by: null` is live. Every SHA-256 that an entry uses is in at least one live `stores/` file. A SHA-256 can be in more than one live `stores/` file, and a `stores/` file can list a SHA-256 that no entry uses (for example, after the same key was rendered in two PRs, section 6, rule 12). The weekly check job and the pack build accept any live location. The NAS mirror downloads every asset of every live `stores/` file. This keeps the mirror simple, and the extra files are small.
   - [ADR-0017](0017-render-audio-on-a-local-machine.md) section 2, rule 3: a release holds masters and renditions only. No Sigstore bundles exist. Section 6, rule 5: this rule skips a taken-down SHA-256.
8. **One master, one entry.** A master SHA-256 is in at most one entry. The validator rejects a second entry with the same master SHA-256. So a hand-written entry cannot point at the attested files of another key.
   - [ADR-0017](0017-render-audio-on-a-local-machine.md) section 2, rule 2: nothing is attested. This rule stays: it still stops two entries with one master.
9. **`reviewer`** is a role ID from `content/reviewers.json` ([ADR-0008](0008-content-schema.md), section "Reviewer role IDs"), never a name ([ADR-0007](0007-content-licence-and-source-use.md) section 5).
10. **Audio batch files.** `batch` is the name of a batch file in `content/review/`, without `.md` (the ADR-0008 evidence form). ADR-0008 batch file rules 1 to 5 and 7 apply to audio batches (X11). This rule adds what is particular to audio:
    - **Header lines.** Before the first table, the file has these lines, once each, in this order: `**Batch:** A<n>`, `**Reviewer:** <role ID>`, `**Bars:** correct=<c> natural=<m>`, `**Pair floor:** <f>` and `**Noise:** <p>/<q>`. For example: `**Bars:** correct=4 natural=3`, `**Pair floor:** 3`, `**Noise:** 2/3`. They hold the values of ADR-0006 D4 that were in force when the batch was made: the approval bars, the number of repeat pairs, and the noise threshold (section 6, rule 8). `<c>` and `<m>` are integers from 1 to 5. `<f>` is an integer from 1 to 99. `<p>` and `<q>` are integers from 1 to 99 with `<p>` at most `<q>`. Wrong sound must always be `no` for an approval, so it is not a header value. The header lines are part of the frozen file (ADR-0008 batch file rule 1, X13). The validator checks them in these ways:
      - In every batch: each line is present once, in this order, and has the form above.
      - In a batch that is new on the head: each value equals the value of ADR-0006 D4 that the validator holds now (bars 4 and 3, pair floor 3, noise 2/3). This check needs the base (rule 4.8.20).
      - In a batch on the base: the lines do not change (rule 4.8.20). The only exception is the `**Batch:**` line in the repair below.
      - Every rule in this ADR that needs a bar, the pair floor or the noise threshold reads it from the header of the batch that holds the row. No rule reads a constant. So a later change of ADR-0006 D4 changes no old batch and no record that came from it. A record that met the bars of its batch stays valid.
      - A person who finds a wrong header value after the merge cannot edit the file. The batch is still judged by its own header, so it never turns CI red. If a wrong value caused a wrong record, a new row corrects it (section 6, rule 8, step 5).
    - Row IDs are `A<n>-<nnn>` (for example `A1-001`). Audio batches have their own numbers, so audio row IDs never match a text question ID.
    - The table has these headers, in this order: `Row`, `Master SHA-256`, `Rendition SHA-256`, `Repeat of`, `Choices`, `Your score: correct sounds`, `Your score: natural`, `Your answer: wrong sound`, `Your verdict`. The agent fills the first five cells when it makes the batch. The speaker's answers fill the four answer cells. An answer cell is a cell whose header contains the whole word your (ADR-0008 batch file rule 3). No other column header contains that word. The human copies them into the file (ADR-0008 question H12).
    - **Rows.** One row names one master and one rendition of its entry. A second rendition of the same master waits for the next batch. A master has one row in a batch, or two rows if they are a repeat pair. `Repeat of` holds the row ID of the other row of a repeat pair, or is empty. Both rows of a pair have the same master SHA-256, rendition SHA-256 and `Choices`. The agent adds a row only for an entry that is `screened`, `screen-borderline` or `approved` (or `screen-failed`, if the human allows it, Q7). It never adds a row for a `rejected`, `superseded` or `withdrawn` entry.
    - **Choices.** `Choices` is one of three exact values.
      - `approve / withdraw`: the entry is `approved`. A batch has no row for an `approved` entry together with a row for another master of the same text group (rule 4.8.20 checks this when the row is new). So a withdraw row and a row for a replacement candidate are never in one batch. A batch that has only these rows needs no repeat pair (rule 4.8.19).
      - `pick / reject`: the entry is not `approved`, and the batch has rows for two or more masters of one text group. These rows are a **set**. The speaker hears the set together. A master in a set has no repeat pair.
      - `approve / reject`: all other rows.
    - **Normalization.** The validator trims a cell, makes it lower case and removes one trailing `.` (ADR-0008 batch file rule 4). It uses the result. A record stores this result, not the raw text.
    - **Row states.** Each row is in one of four states. Any other mix of cells is an error, and it fails the PR that has it. So it never reaches `main`.
      - *Open*: all four answer cells are empty.
      - *Skipped*: all four answer cells are `-`. The master is free to be asked again.
      - *Answered*: the verdict is one of the row's `Choices`. For `approve` and `pick`, both scores are integers from 1 to 5 and wrong sound is `yes` or `no`. For `reject` and `withdraw`, each score is an integer from 1 to 5 or `-`, and wrong sound is `yes`, `no` or `-`. A speaker who says "not approve" can give no score. The human then writes `-`. A `-` score never counts toward noise (section 6, rule 8).
    - **Standing verdict and valid answer.** The bars here are the bars in the header of the batch. A bar is met if "correct sounds" is at least `<c>`, "natural" is at least `<m>`, and wrong sound is `no`. The **negative verdict** of a row is the second value of its `Choices` (`reject` for `approve / reject` and `pick / reject`, `withdraw` for `approve / withdraw`). The **standing verdict** of an answered row is:
      - `reject` or `withdraw`: that verdict, whatever the scores are. Reason: a "no" is the safe direction, so no score can void it.
      - `approve` or `pick` with both bars met: `approve`.
      - `approve` or `pick` with a bar missed, or with wrong sound `yes`: the negative verdict of the row. The speaker's own scores say no, so the answer gives a record and the "no" is not lost. The record stores the scores of the row (a `withdraw` record stores none). Cost: a wrong score or a wrong mapping by the human gives a final `reject` or `withdraw` (section 6, rule 8, step 5). The human checks the cells against the listening list before the PR. `--record` prints each row that turned negative (rule 4.2). The PR body lists every turned row (a bar miss that became a `reject` or `withdraw`) with its position number from the listening list and its scores, so the human who merges can check it.
      - A set with two or more rows whose standing verdict is `approve` (picks that meet the bars): those rows have no valid answer. The speaker approved more than one, and that is no "no". The rows of the set whose standing verdict is `reject` keep it.
      A row has a **valid answer** if it is answered and the last point does not void it. A skipped row has no valid answer. A row with no valid answer gives no record. This is not an error. The row stays in its batch, and a new row asks again. Reason: ADR-0008 batch file rule 5 freezes the row, so the validator must not fail on it. Section 6, rule 8 says which rows with a valid answer give a record.
    - **All answers in one PR.** A batch has only open rows, or no open row. The PR that fills the answers fills every row of the batch. The speaker gives an answer or `-` for every clip.
      - [ADR-0019](0019-blind-audio-review-in-the-portal.md) section 6: for a portal set, the apply tool writes every row after `review set close`.
      - **Abandon a batch.** To drop an open batch, one PR writes `-` in all four answer cells of every row. No row then gives a record, and every master is free for a later batch. This is also the repair of an open-row conflict (ADR-0008 batch file rule 5): rule 4.8.19 fails after two PRs merged open rows for one master or text group, and the abandon of one of the two files turns it green.
      - **Partial session.** A skipped row makes its pair disagree (section 6, rule 8). So a speaker who stops early can make the batch noisy. Then no row with the standing verdict `approve` gives a record, and those clips wait for a later batch. The rows with the standing verdict `reject` or `withdraw` still give records. Before the batch file merges, the human can split the rows into two files. A pair, a set, and all rows of one text group stay in one file (rule 4.8.19), and each file meets its own pair floor. After the file merges it is frozen (rule 4.8.20). The human then abandons it (above) and makes new batch files.
    - **Record.** A review record equals its row, except `date`. `batch` is the file, `item` is `Row`, `reviewer` is the `**Reviewer:**` line, and `master_sha256` and `rendition_sha256` are the normalized cells. `verdict` is the standing verdict of the row, so a `pick` is stored as `approve`, and an `approve` or `pick` that missed a bar is stored as the negative verdict of its row. For `approve` and `reject`, `scores` and `wrong_sound` (`yes` is `true`) are the cells too. A `-` cell of a `reject` row is stored as `null`. A `withdraw` record stores no scores and no `wrong_sound`. `date` is the day of the listening session, in the form `YYYY-MM-DD`. The human gives it to `--record --date`. No batch row holds a date, so the validator checks only that it is a real calendar date in this form. It compares it with nothing, and it is not evidence. Section 6, rule 8 says which rows give a record.
      - [ADR-0019](0019-blind-audio-review-in-the-portal.md) section 6, rule 6: for a portal set, `date` is the date of `review set close`.
    - An audio row has no item ID cell and binds no `revision`. It is never evidence for text.
    - **Repair of a duplicate and of an open-row conflict.** ADR-0008 batch file rule 5 governs both repairs. It sets which file is repaired (the later file), the limits on the new value, and a row ID that is twice in one file (text files only, so it cannot happen in an audio file). For an audio file the repair of a duplicate changes the `**Batch:**` line, the `Row` cells and the `Repeat of` cells of that one file, and nothing else. The header lines `**Reviewer:**`, `**Bars:**`, `**Pair floor:**` and `**Noise:**` stay frozen. The open-row conflict (two files with an open row for one master or text group) is repaired by the abandon of one file (above). Rule 4.8.20 gives the checks.
    - **What the speaker sees.** The speaker does not see the batch file. The speaker gets a listening list made from it. The list has the clips in random order. Each clip has an opaque position number (not a row ID, a SHA-256 or a `Repeat of` cell) and the questions for the two scores and the wrong sound. The speaker's choices are always `approve` and `not approve`. The clips of a set are together under one note: "approve at most one". The human keeps the map from position number to row, and does not give it to the speaker. The human then writes the cells. `approve` becomes the first value of the row's `Choices`. `not approve` becomes the second value (`reject` or `withdraw`). The map is not in git, because the speaker must not see the pairs (ADR-0006 D4). The human writes `-` in all four cells for a clip that the speaker did not answer. If the speaker says "not approve" and gives no scores, the human writes the negative verdict and `-` in the score and wrong sound cells.
    - [ADR-0019](0019-blind-audio-review-in-the-portal.md) sections 2 and 3: the review portal can show the clips in place of the listening list. The human then keeps no map.
11. **Trust boundary of batch files.** A person with write access could commit a made-up batch file. This is the same trust boundary as for text reviews in ADR-0008. The validator cannot close it. The remaining trust rests on the human merge of every PR.

### 4. From content to audio

1. **Audio holders.** An audio holder is a lexeme, an item in `forms[]`, or an example. Each holder has `script`, optional `tts_text` (X3) and `audio` (X2). `audio` holds at most one key. The key is for the `script` of the same holder. A **text group** is the set of audio holders of one language whose `script` values are equal after the removal of ZWNJ (U+200C) and ZWJ (U+200D).
2. **Key tool.** A small tool (no model, no network) computes keys from the content, the profile on `main` and the overrides. It has these modes:
   - `--request <item id>…`: first run `--sync`. Refuse a text group whose holders have different `tts_text` values. Then, for each audio holder of the item with an empty `audio`, write a key to every holder of its text group that has an empty `audio`. If the group has an `approved` entry, the key is that entry's `id`. Else, if another holder of the group has a key, the tool uses that key. Else it computes the key. If an entry with that key has the status `rejected`, `withdrawn` or `superseded`, the tool refuses and prints the key. Then the reviewer changes the seed, the preset or the `tts_text` (rule 4.5). When it uses an existing key, it copies that entry's `tts_text` to the holders.
   - `--candidates <item id> <seeds>`: for every text group of the item, whatever `audio` holds, add one request for each seed to `requests.json`. Seeds are a range (`1-4`) or a list (`1,3`). The request takes the group's `text` and `tts_text`, and the preset from the override or the profile default. The tool does not add a request that matches the recipe of an entry with the status `rejected`, `withdrawn` or `superseded`. It prints that request.
   - `--drop-requests <text>`: remove every request for that text from `requests.json`.
   - `--record <batch> --date <YYYY-MM-DD>`: write one review record for each row of the batch that gives a record (section 6, rule 8). A pair gives one record, from one row. It writes each record as section 3, rule 10 says, and it takes the bars from the header of the batch. It sets the `status` of the entry by section 6, rule 4. It refuses a record that breaks section 6, rules 4 to 6. For a `withdraw` record it runs `--sync`. For an `approve` record it prints each holder move that rule 4.8.10 then needs (the `--replace` command of rule 4.6, or `--request`). For a `reject` record it prints the `--request --replace <old id>` command for the rejected entry, with the list of holders that the command moves. For an `approve` or `pick` row that missed a bar, it writes the negative record (section 3, rule 10) and prints the row, so that the human can check the cells. It writes nothing for a row that gives no record. For a `reject` or `withdraw` record it also removes from `requests.json` every request that matches the closed recipe (equal `text`, `tts_text`, `seed` and `preset`, rule 4.8.6) and prints each one, so the PR is not red for rule 4.8.6.
   - [ADR-0019](0019-blind-audio-review-in-the-portal.md) section 5: in a portal group with an approved clip, the other rows are `-`, so `--record` gets no `reject` row for them.
   - `--request --replace <old id>`: only for an old entry that is not `approved`. Compute a new key for the same text from the current overrides, `tts_text` and profile. Move every holder that holds the old key to the new key. Use it for a ladder step of ADR-0006 D5, or for a move of old content to a new profile. The tool refuses an `approved` old entry. It refuses a new key that matches an entry with the status `rejected`, `withdrawn` or `superseded`.
   - `--replace <old id> --with <candidate id>`: move the holders of an old entry to a candidate. The candidate must be `approved`, with the same `language_id` and text group. The tool moves every holder to the candidate and copies the candidate's `tts_text` to them. If the old entry is `approved`, the tool also marks it `superseded` with `superseded_by` set to the candidate, and removes from `requests.json` every request that matches the old recipe (rule 4.8.6). If the old entry was never approved, the tool leaves its status as it is. Rule 4.8.10 needs this move after an approval.
   - `--sync`: remove each key whose entry no longer matches its holder, and each key whose entry is `withdrawn`. An entry matches if its `text` equals the holder's `script` and its `tts_text` equals the holder's `tts_text`.
3. **Text merges without audio.** A PR can add or change text with no audio. `--sync` removes stale keys in the same PR. Exception: a new holder that joins a text group that has a key needs `--request` in the same PR (rule 4.8.16). Audio comes in the same PR or in a later PR, when someone runs `--request` and the render workflow. So the render workflow never blocks a text change.
4. **Sticky keys.** Without `--replace`, the key tool never changes a key while the entry matches its holder. A change to the profile on `main` (for example a new model commit) applies only to new requests. This stops a mass regeneration that discards approvals. Validator rule 4.8.10 enforces this for approved clips.
5. **Regenerate a clip that is not approved.** ADR-0006 D5 gives the ladder. For a new seed or another preset, the reviewer adds an override for the text. For a synthesis-text hint, the reviewer sets `tts_text` on every holder of the text group (rule 4.8.16). Then the reviewer runs `--request --replace`. The holders get a new key. The old entry stays. For ladder step 2 (seeds 1 to 4), `--candidates <item id> 1-4` adds the recipe inputs for each seed to `requests.json`. The speaker hears the candidates side by side, as a set (section 3, rule 10): at most one is picked. Every candidate that is not picked has a `reject` row, and it gets a `reject` record, also if its scores meet the bars (section 3, rule 10, Q10). A `pick` whose scores miss the bars also gives a `reject` record. A set row is in no repeat pair, so the batch that holds a set also needs the pair floor of repeat pairs of other masters (rule 4.8.19). At floor 3 that is six more clips with `approve / reject` rows, and early on there may be none. The ladder then waits for fillers. Cost of a `reject`: the recipe of that candidate is barred for good. The way back is another seed, preset or `tts_text`. The PR that adds the records runs `--replace` or `--request` for the picked key. `--record` removes the requests of the rejected candidates (rule 4.2), because rule 4.8.6 refuses a request that matches a `rejected` entry. If the set has two or more `pick` rows that meet the bars, those rows give no record, and the `reject` rows still do. The picked masters wait for a later batch.
   - [ADR-0019](0019-blind-audio-review-in-the-portal.md) section 5: in a portal group with an approved clip, a clip that is not picked gets no `reject` record. Approve none rejects each one.
6. **Replace an approved clip.** Rule 4.8.10 allows only one approved entry for each text group. So do these steps in this order. Render the candidate through `requests.json`, and merge. The speaker reviews it in the next audio batch. Then, in one PR, run `--record` for the candidate's `approve` record and run `--replace <old id> --with <candidate id>`. Rule 4.8.17 checks the result. This pairing is the only way. A screened entry that gets an `approve` record while another entry of its text group is `approved` gives two approved entries, and rule 4.8.10 fails until `--replace --with` is in the same PR. No batch rule checks this earlier, because a batch holds the candidate and not the old entry (section 3, rule 10, `approve / withdraw`).
7. **Withdraw an approved clip.** One PR runs `--record` for the `withdraw` record. `--record` sets the status `withdrawn` and runs `--sync`. `--sync` clears `audio` on every holder of that key, and `--record` removes the requests that match the recipe (rule 4.2, rule 4.8.6). The text group is then free for the next ladder step. A `withdraw` is final and it bars the recipe of the clip (section 6, rule 8, step 5). The way back is a new candidate by the ladder (rule 4.5): another seed, preset or `tts_text`, then a new review. An entry that is the `superseded_by` target of an older entry can also be withdrawn or superseded. The older entry keeps its `superseded_by` (section 6, rule 3).
8. **Validator rules.** The audio validator runs in the content CI job (bead OtherTongue-i3w.13). It compares the head with the base that ADR-0008 gives for each event (section "The validator", rule 4).
   1. Every key in `audio` on the head has an entry. The entry's files are assets of a live `stores/` file.
   2. The entry's `recipe.text` equals the `script` of the same holder, byte for byte. Its `tts_text` equals the `tts_text` of the same holder. Its `language_id` equals the item's `language`.
   3. The key equals the hash of the entry's recipe.
   4. Every string in a `content/audio/` file is NFC, also the ASR transcript. Every number in these files is an integer. Each file is in the canonical form (section 3, rule 3).
   5. The status and review rules in section 6 hold.
   6. No content refers to an entry with status `superseded` or `withdrawn`. No `requests.json` item matches the recipe of an entry with status `rejected`, `superseded` or `withdrawn` (equal `text`, `tts_text`, `seed` and `preset`). A holder that holds the key of a `rejected` entry on the head also held it on the base. So a `rejected` recipe is never asked for again. Only a new seed, preset or `tts_text` gives a new key.
   7. No file with one of these extensions exists outside `spikes/`: `.opus`, `.ogg`, `.oga`, `.flac`, `.wav`, `.mp3`, `.m4a`, `.mp4`, `.aac`, `.webm` (D1).
   8. **Stores files.** For each new or changed **live** `stores/` file: its release exists, is published and immutable, and the names and sizes of its assets equal the `assets` list of that `stores/` file (section 3, rule 7). For a `stores/` file that changes from live to replaced: `replaced_by` names a live `stores/` file whose `assets` hold every SHA-256 of the old file. The validator does not look for the lost release.
      - [ADR-0017](0017-render-audio-on-a-local-machine.md) section 4, rules 1 and 3: the release also has `immutable: true`, each asset `digest` equals `sha256:` plus its SHA-256, and each asset name has a strict form. CI also runs the format check on each asset of a new live `stores/` file. Section 6, rule 5: the `replaced_by` check skips a taken-down SHA-256, and a new live `stores/` file lists none.
   9. **Provenance.** For each new or changed entry: the file attestations and an entry statement verify (section 7.8, rule 4). A failure is an error.
      - [ADR-0017](0017-render-audio-on-a-local-machine.md) section 4, rule 2: this rule drops.
   10. **Approved audio is bound to its text.** For each text group, at most one entry is `approved`. (The validator compares `recipe.text` after the removal of ZWNJ and ZWJ.) If such an entry exists on the head, every holder of the group holds that entry's key. An empty `audio`, another key, a changed `tts_text`, or a deleted and re-added holder all fail this rule. Only the `superseded` or `withdrawn` mark on that entry frees the text. This rule does not depend on holder identity, so two PRs in a row cannot go around it.
   11. **New entries.** An entry that is not on the base has a status of `generated`, `screen-failed`, `screen-borderline` or `screened`, and empty `reviews`. Review records always come in a later PR.
   12. **One master, one entry** (section 3, rule 8).
   13. **Status of an unreviewed entry.** An entry with no review record has the status that its screening verdict gives: `null` gives `generated`, `removed` gives `screen-failed`, `borderline` gives `screen-borderline`, and `pass` gives `screened`. `screening` is attested (section 7.8), so a hand edit of either field fails.
       - [ADR-0017](0017-render-audio-on-a-local-machine.md) section 2, rule 2: nothing is attested, so this rule is a consistency check only. A hand edit of both fields passes.
   14. **Allowed kinds.** `kind` is `tts`. The validator rejects every other value, `recording` too (section 6, rule 9), before it runs rule 4.8.9.
       - [ADR-0017](0017-render-audio-on-a-local-machine.md) section 4, rule 2: rule 4.8.9 drops. This rule stays.
   15. **Review records match the batch.** Each review record equals its batch row (section 3, rule 10). Its `date` is only checked for form (a real calendar date, `YYYY-MM-DD`). Each pair of `batch` and `item` is used by at most one record in the whole manifest.
   16. **One text, one key.** All holders of a text group have the same `script`, the same `tts_text` and the same `audio`. Reason: `tts_text` is on each holder, so without this rule two holders of one text could hold two keys, and rule 4.8.10 could never be met.
   17. **Supersede target.** `superseded_by` names an entry on the head with the same `language_id`, the same text group and at least one `approve` record (its status is `approved`, `superseded` or `withdrawn`). Reason: without this rule, a replace could free the text with a clip that no speaker heard. The target can change status later, so this rule does not ask for `approved`. Section 6, rule 3 asks for `approved` in the PR that sets the mark.
   18. **Every record is from a row, and every row that gives a record has one.** For each audio batch on the head, section 6, rule 8 says which row gives the record of each pair, set row or single row. Each such row has exactly one record that equals it, with the standing verdict of the row (section 3, rule 10). The other row of a pair gives no record. A record that is not from such a row is an error. A row with no valid answer, a skipped row, an open row, and the other row of a pair give no record, and this is not an error. The validator takes the bars, the pair floor and the noise threshold from the header of each batch. Reason: a speaker's `reject` or `withdraw` is then never left out, and a row that ADR-0008 batch file rule 5 has frozen can never fail the validator for good. So the PR that fills the answers also adds the records (`--record`). A form error in an answer cell (section 3, rule 10, "Row states") fails only the PR that has it, because the PR cannot merge.
   19. **Batch files.** These checks need no base.
       - Each batch has the header lines of section 3, rule 10 (the form of each line) and the table headers of that rule. Each audio row has the `Choices` value of that rule's three values.
       - Each row names the master SHA-256 of an entry on the head, and a rendition SHA-256 that is a rendition of that entry. So an entry named by a row is never deleted (rule 6.14).
       - A batch has at least as many repeat pairs as its `**Pair floor:**` line says, unless every row has the `Choices` value `approve / withdraw`. Such a batch can have any number of pairs, also none. Cost of the floor: a batch with one `approve / reject` row needs the floor of pairs (at 3, six more clips), and early on the project may have no valid filler. The human then waits, or adds more rows. The `Repeat of` cells of a pair point at each other. A row is in at most one pair. The rows of a pair have the same master SHA-256, rendition SHA-256 and `Choices`. A row of a set (`pick / reject`) is in no pair.
       - A batch has only open rows, or no open row (all answers are in one PR). Every answer cell has the form of its row state.
       - Each master SHA-256 is in at most one open row (a pair counts as one row). For each text group of the entries (the same `language_id` and the same `recipe.text` after the removal of ZWNJ and ZWJ), all open rows of the head are in one batch. So a master or a group has no second open question while a first one waits. A row that is not open frees its master.
   20. **Batch changes.** These checks need the base.
       - A batch file on the base is not deleted and gets no new row. In each row of the base, the first five cells do not change, and an answer cell that is not empty does not change (ADR-0008 batch file rule 5). The header lines (section 3, rule 10) do not change either. The only exception is the repair of a duplicate in the next point.
      - **Repair of a duplicate.** ADR-0008 batch file rule 5 governs which file is repaired (the later file), the limits on the new value, and a row ID that is twice in one file (text files only). In an audio file the PR can change the `**Batch:**` line, the `Row` cells and the `Repeat of` cells (section 3, rule 10), and nothing else. Each row keeps its place. Each new row ID has the prefix `<new batch value>-`. Each `Repeat of` cell is empty as before, or names the new ID of the row that it named before. No review record on the base or the head, and no evidence record, has a `batch` equal to the file name. The three audio header lines, `**Reviewer:**`, the `Master SHA-256`, `Rendition SHA-256` and `Choices` cells and every answer cell are equal to the base. The validator finds these changes by comparing the file with the base, row by row. The report lists each changed ID.
      - **Open-row conflict.** The repair is a PR that writes `-` in all four answer cells of every row of one file (section 3, rule 10, "Abandon a batch"). The check is the normal check of an answer fill. The report lists the file.
       - For each batch that is new on the head: each value of the `**Bars:**`, `**Pair floor:**` and `**Noise:**` lines equals the value that the validator holds from ADR-0006 D4. A PR that changes these values in ADR-0006 changes them in the validator in the same PR.
       - For each row that is new on the head: the entry has a status that allows a row (section 3, rule 10), and `Choices` is the value that this status and the batch give. If the entry is `approved`, no other master of its text group has a row in the batch. The answer cells are empty.
9. **Network and cost.**
   - Rule 4.8.8 needs the GitHub API: one call for each new or changed `stores/` file. That is far below the limit of 1 000 calls each hour for `GITHUB_TOKEN`.
   - Rule 4.8.9 verifies Sigstore bundles offline (section 7.8). It downloads the trusted root once for each run, and the files and bundles of each new or changed entry. These are public release asset downloads, not REST API calls. A failed download is an error.
   - Without a base, the validator skips the rules that need one: 4.8.8, 4.8.9, 4.8.11, 4.8.20, the base part of 4.8.6, and section 6 rules 1 to 3 and 14. It prints a notice. The pre-commit hook runs this way, with no network. All other rules need no base and no network. Rule 4.8.19 already catches the deletion of an entry that a batch row names, with no base.
   - CI runs every rule. Until the first publish job has run, rules 4.8.8 and 4.8.9 print a warning, not an error (section 13). The pack build runs every rule that needs no base on the whole manifest, and rule 4.8.9 on every shipped entry (section 10).
   - [ADR-0017](0017-render-audio-on-a-local-machine.md) section 4, rules 2 and 3: rule 4.8.9 drops, and its warning phase too. Rule 4.8.8 reads the asset digests. The content CI job downloads the assets of each new live `stores/` file for the format check only.
10. **No silent change of verified items.** A change to `audio` alone does not change `revision` or the verification state of the item (X4). The review records of section 6 are the evidence for audio.

### 5. Storage: immutable GitHub releases

1. **Releases.** The publish job makes one release for each chunk of at most 50 keys (section 7.4). The tag is `audio-<language_id>-<YYYYMMDD>-<n>`, where `<n>` is the next free number on that day. If the tag is taken when the job publishes the release, the job tries again with `<n>` + 1 (7.4, step 7). There is no global concurrency group, because GitHub cancels a waiting run in a group when a newer one arrives. A chunk has at most 100 files (masters and renditions). GitHub allows up to 1 000 assets in one release. The release is not marked "latest". Its notes say "Audio store. Data only. See ADR-0009."
   - [ADR-0017](0017-render-audio-on-a-local-machine.md) section 3: one release for each import, at most 900 assets. Only the human uploads and publishes.
   - [ADR-0017 Amendment 1](0017-render-audio-on-a-local-machine.md#amendment-1-agents-render-audio-and-make-the-draft-pre-release), rules 4 and 8: in an audio render bead, an agent uploads to a draft pre-release. Only the human publishes.
2. **Immutable.** The repository setting "immutable releases" must be on. After publication, nobody can add, change or delete the files of a release, and its tag cannot move. A person with write access can still delete a whole release. If you delete an immutable release, its tag can be deleted but not reused. The NAS mirror and the check job (section 11) cover that risk.
   - [ADR-0014](0014-publish-only-from-a-github-release.md) section 9: immutable releases also cover the `v*` app releases. Those releases have no assets.
3. **Drafts.** The publish job uploads files to a draft and checks them. Then it publishes. A clean-up job deletes audio drafts that are older than 24 hours and that `github-actions[bot]` made. It never deletes a draft that a person made (for example, a restore draft, section 11).
   - [ADR-0017](0017-render-audio-on-a-local-machine.md) section 3: the human makes every draft and compares the asset digests before publication. No clean-up job exists.
   - [ADR-0017 Amendment 1](0017-render-audio-on-a-local-machine.md#amendment-1-agents-render-audio-and-make-the-draft-pre-release), rules 4 to 6: in an audio render bead, an agent makes the draft, compares it and can delete its own draft.
4. **File names.** `<sha256>.flac` for masters, `<sha256>.<ext>` for renditions (for example `.webm`) and `<sha256>.sigstore.json` for bundles. The name is the hash of the file, so a file checks itself.
   - [ADR-0017](0017-render-audio-on-a-local-machine.md) section 2, rule 3: no bundles. Each name matches `^[a-f0-9]{64}\.(flac|webm)$` before any use in a path.
5. **Limits.** Each file must be smaller than 2 GiB. GitHub sets no total size and no bandwidth limit for releases.
6. **Public.** Release assets of a public repository are public. The text is already public on the PR branch, and the audio is CC BY-SA 4.0 content ([ADR-0007](0007-content-licence-and-source-use.md)). So public files disclose nothing new. Forks can get the files with no account.
7. **Other releases.** The converted ASR model uses the tag `model-asr-te-<n>`. It cannot match the audio tag pattern, so no audio job touches it.
   - [ADR-0017](0017-render-audio-on-a-local-machine.md) section 1, rule 5: the ASR weights are converted on the local machine. No `model-asr-*` release exists.
   - [ADR-0014](0014-publish-only-from-a-github-release.md) section 2: the app release tags `vX.Y.Z` and `vX.Y.Z-alpha.N` cannot match the audio or model tags, and these tags cannot match the app release pattern.
8. **Clean-up of unused releases.** A monthly clean-up job looks only at releases whose tag matches `^audio-[a-z]{2,3}-[0-9]{8}-[0-9]{1,3}$`. It deletes a release only if all of these are true:
   - No `stores/` file on `main` names it.
   - No open PR names it.
   - It is older than 30 days.
   - It holds no file of an approved entry.

   An orphan release that holds a file of an approved entry is never deleted. This is accepted: it is a second copy of approved bytes, and it costs nothing.

   - [ADR-0017](0017-render-audio-on-a-local-machine.md) section 3: no clean-up job in v1. The human can delete an orphan release by hand if no `stores/` file names it.

### 6. Status and review rules

Each entry has one status. ADR-0006 D4 gives the meaning, the approval bars and which states ship. This table adds `screen-borderline`, `superseded` and `withdrawn` (X5, X6).

| Status | Meaning | Ships in a pack |
|---|---|---|
| `generated` | Rendered. Not screened yet (for example, the screening step failed). `screening` is `null`. | No |
| `screen-failed` | Screening removed it: two signals agree, or the encoded-file check failed (section 8). | No |
| `screen-borderline` | One signal only. Review it first. | Only after native review (then it is `approved`) |
| `screened` | Screening verdict `pass`: no signal. | Dictionary only, never in a lesson (ADR-0006 D4 and Q2). Subject to Q8. [ADR-0017](0017-render-audio-on-a-local-machine.md) section 5: no, in v1. |
| `approved` | The native speaker approved the exact master and rendition. | Yes |
| `rejected` | The native speaker rejected it. | No |
| `superseded` | Was approved. A person replaced it with another entry for the same text. | No |
| `withdrawn` | Was approved. The speaker took the approval back (for example, the speaker hears an error later). | No |

Rules 1 to 3 and 14 compare with the base branch. The other rules need no base, so the pack build checks them too (4.9).

1. **Immutable machine part.** After an entry exists, its `id`, `recipe`, `master` and `rendered` do not change. `screening` changes only from `null` to a result, in a screen-only run (7.5). The publish job can add a rendition. It never removes or changes one.
   - [ADR-0017](0017-render-audio-on-a-local-machine.md) section 9, C5: the local tool does this work, and a PR adds the result. This rule stays as a check against the base.
2. **Review records are append-only.** A PR can add a record to `reviews`. It cannot change or delete an existing record.
3. **Allowed changes of status.**
   - `generated` → `screened`, `screen-borderline` or `screen-failed` (screen-only run).
   - `screened` or `screen-borderline` → `approved` or `rejected` (a new review record).
   - `screen-failed` → `rejected` or `approved`, only if the human allows a row for a `screen-failed` entry (Q7, X7). A `rejected` status needs a row, so without Q7 no row names such an entry. Until then, the clip goes up the ladder of ADR-0006 D5.
   - `approved` → `superseded`, with `superseded_by` set to the `id` of an entry for the same text group that is `approved` on the head. `superseded_by` never changes after that.
   - `approved` → `withdrawn` (a new review record with verdict `withdraw`).
   - `rejected`, `superseded` and `withdrawn` are final. They get no new record, because no batch row can name such an entry (section 3, rule 10).
4. **Status follows the records.** If `superseded_by` is set, the status is `superseded`, whatever the records say. `superseded_by` is set only on a `superseded` entry. Else, with no record, the status is the one that the screening verdict gives (rule 4.8.13). The first record is `approve` or `reject`. A first `reject` gives `rejected`, and no record follows it. After an `approve`, only `approve` records (for example the re-check of a new rendition) and one last `withdraw` can follow. A `withdraw` gives `withdrawn`. Otherwise the status is `approved`. An `approve` record needs the screening verdict `pass` or `borderline` (or `removed`, if the human allows it, Q7).
5. **Record fields.**
   - `approve` and `reject` records have `scores` (two integers, and in a `reject` record each can be `null`) and `wrong_sound` (true or false, and in a `reject` record also `null`). A `pick` row gives an `approve` record.
   - An `approve` record meets the approval bars that the header of its batch holds, and has `wrong_sound: false`. (Section 3, rule 10 makes a row that breaks this a negative row, so it gives a `reject` or `withdraw` record, not an `approve`.)
   - A `reject` record can have any scores, any `wrong_sound`, or `-` for both (stored as `null`). The bars are not checked.
   - A `withdraw` record has a recorded answer, but no `scores` and no `wrong_sound`.
   - If the re-check of a new rendition fails, the speaker answers `withdraw`, or the scores miss a bar and the row gives a `withdraw` record. The clip then goes up the ladder of ADR-0006 D5. This withdraws the whole entry and bars its recipe, though only the rendition failed (Q11).
6. **Approval binds bytes.** In an `approve` record, `master_sha256` equals `master.sha256`. `rendition_sha256` equals the SHA-256 of a rendition in the entry: the rendition that the speaker heard. One record names one rendition. A re-check after a format change adds a new `approve` record for the new rendition (X9).
7. **Approval needs an answer.** Each record names a committed batch file and an item in it with the speaker's answer (section 3, rule 10). The human commits the speaker's answers (ADR-0008 question H12), and the records in the same PR (`--record`, rule 4.8.18). The record copies the cells. Nobody writes a record without a committed answer ([factory.md](../factory.md) hard rule 7).
8. **Consistent batch and rows that give a record.** ADR-0006 D4 rule 4 defines a noisy batch (X12). The bars, the pair floor and the noise threshold come from the header of the batch (section 3, rule 10), never from a constant. The standing verdict of each row comes from section 3, rule 10. The validator computes everything below from the batch file and the entries.
   1. **Pairs.** A batch has at least as many repeat pairs as its pair floor, unless all its rows are `approve / withdraw` rows (rule 4.8.19). A pair **disagrees** if one of these is true:
      - one of its rows is skipped.
      - both rows are answered and the two standing verdicts differ (an `approve` row and a `withdraw` row differ, and so do an `approve` row and a `reject` row). An `approve` row that missed a bar stands as `reject` or `withdraw`, so it differs from an `approve` row that met them.
      - both rows are answered, and a score that is an integer in both rows differs by more than 1 point (a `-` score never counts).
   2. **Noisy batch.** A batch with n pairs and d disagreeing pairs, and the threshold `<p>/<q>` in its header, is noisy if `<q>` times d is at least `<p>` times n. A batch with n = 0 is never noisy. With the ADR-0006 D4 value 2/3, three times d is at least two times n. For n = 3 two pairs make a noisy batch, as ADR-0006 D4 says. For n = 4 it is three pairs, for n = 5 four pairs, for n = 6 four pairs. A score difference counts only toward the noise. It never changes the verdict of a pair.
   3. **Which rows give a record.** Only a row with a valid answer (section 3, rule 10) can give a record.
      - A row whose standing verdict is `reject` or `withdraw` gives its record whether the batch is noisy or not, and whatever the other row of its pair says. The one exception is the second negative row of a pair, which gives none (next point). A speaker's "no" is never lost. This includes an `approve` or `pick` row that missed a bar.
      - A row whose standing verdict is `approve` gives its record only if the batch is not noisy, and, in a pair, only as the next point says.
      - A pair gives one record, from one row. If one or both of its rows have the standing verdict `reject` or `withdraw`, the record is the one of that row (of the row with the lower row ID, if both have it). Else, if both rows have the standing verdict `approve` and the batch is not noisy, the record is the `approve` record of the row with the lower row ID. Else the pair gives no record. The other row of a pair never gives a record.
   4. **No record.** A row that gives no record leaves its entry as it is. A row with no valid answer frees its master to be asked again in a later batch. This is the full list of the cases in which an answer gives no record, and in none of them is the lost answer a "no" (Q9):
      - a skipped row (the speaker gave no answer).
      - the rows of a set that has two or more `pick` rows that meet the bars (the speaker approved more than one).
      - a row with the standing verdict `approve` in a noisy batch.
      - a pair that has one row with the standing verdict `approve` and one skipped row.
      In each case the clip stays as it was, and a later batch asks again.
   5. **Cost of a record that stands, and the way back.** A `reject` or `withdraw` record is final, and it bars the recipe (rules 4.2 and 4.8.6). So one "not approve" on one row of a pair, one low score or one `yes` for wrong sound on an `approve` row, a high-scoring candidate that was not picked (Q10), or a tired ear on a repeat of an approved clip or on a format re-check (Q11) is enough. A `withdrawn` clip loses its approval and the speaker's time, and its text group has no clip until a new one is approved. The recipe itself can never be approved again. The way back is a new candidate by the ladder (rule 4.5): another seed, preset or `tts_text`, a render, and a review in a later batch. For a `reject`, `--record` prints the command `--request --replace <old id>` (rule 4.2), so the way back starts in the same PR. A wrong record from a transcription error has the same way back. A wrong `approve` gets a `withdraw` row in a later batch. A wrong `reject` or `withdraw` gets a new candidate. No file is edited after the merge. This cost is accepted, because the other choice is a lost "no" that lets an unreviewed clip ship.
      - [ADR-0019](0019-blind-audio-review-in-the-portal.md) section 5: a portal group with an approved clip bars no other candidate.
   6. **Amendments.** An amendment to section 3, rule 10 or to this rule must keep every old batch valid with the same records, because rule 4.8.18 judges every old batch again on each head.
9. **Recordings.** `kind: recording` is reserved for a human recording that replaces one clip (ADR-0006 D5 step 5 and D8). Its recipe holds the source file SHA-256 and the consent record ID in place of the model fields, plus the same `post` steps. The validator rejects recordings now (rule 4.8.14). When they are allowed, a recording ships only as `approved` (ADR-0006 D8), and no screening state applies to it. The follow-up decision also sets how a recording gets provenance. Do not allow recordings until two things are true. First, the speaker gave the consent of ADR-0006 D8. Second, the human decided the licence terms for recordings ([plan](../plan.md) section 6, Gate G4). No item needs a recording. If all clips for a text fail, the item ships with no clip (ADR-0006 D5 step 6).
10. **No silent regeneration.** The workflow skips every key that has an entry on `main` or on the PR branch, whatever its status. An approved clip changes only through a new entry, its own approval, and the `superseded` mark on the old entry (rules 4.8.10 and 4.8.17). A person makes each step in a PR, and the human merge is the last check.
    - [ADR-0017](0017-render-audio-on-a-local-machine.md) section 1, rule 6: the local tool skips these keys.
11. **Supersede and withdraw move every reference.** The PR that marks an entry `superseded` or `withdrawn` also moves or clears every `audio` key that is the old key, and removes every request that matches the old recipe (4.5 to 4.7, rule 4.8.6).
12. **Same key in two PRs.** Two open PRs can render the same key. Then both PRs add an entry file at the same path, and git shows a conflict. When the second PR rebases, it keeps the entry from `main` and drops its own entry. It keeps its own `stores/` file. It keeps its review records only if their hashes equal the hashes of the entry from `main`. Otherwise the speaker reviews the clip from `main` again.
13. **What ships.** The pack build ships a rendition of an `approved` entry only if an `approve` record names its SHA-256. Other states ship only as the table says.
14. **Entries are kept.** An entry is never deleted if it has a review record, or if its master SHA-256 is in a row of any audio batch (rule 4.8.19). So an entry that was ever approved or rejected stays, and so does its `reject`. Rule 4.8.19 already fails the deletion of an entry that a row names, with no base. This rule adds the compare with the base, so a pack build that has no base is not the only check. An entry that no row names and that has no record can be deleted when no content and no `requests.json` use it.

### 7. Render workflow

[ADR-0017](0017-render-audio-on-a-local-machine.md) section 9, C6 supersedes this section as a workflow. The local `tools/tts` container and the import tool keep rules 7.2.1, 7.2.3 to 7.2.6, the plan of 7.3, 7.4 step 1, the modes of 7.5 with no attestation step, 7.6.1, 7.6.4, 7.6.5 and 7.6.7. Rule 7.6.6: the conversion runs on the local machine. Rule 7.7.3 stays. Rule 7.7.4 is replaced.

#### 7.1 Trigger and inputs

1. `workflow_dispatch` on `main`. The workflow file and all scripts come from `main`.
2. Inputs: `pr` (an integer), `head_sha` (40 hexadecimal characters) and `mode` (`render`, `screen-only` or `add-rendition`). The workflow checks the formats first.
3. A `concurrency` group for each PR (`audio-render-<pr>`). GitHub keeps at most one waiting run in a group. A newer waiting run cancels an older waiting run. The older run can have another mode or an older `head_sha`, so dispatch a cancelled run again if its work is still needed.
4. The workflow file sets `permissions: {}` at the top level. Each job sets only the permissions in section 9.
5. **Do not push to the PR branch while a render run is active.** The run pushes its own commits. A push from another source stops the run (7.4, step 2).

#### 7.2 Safe checkout of the PR data

1. Read the PR through the API. Stop if the head repository is not this repository (no forks). Stop if the base is not `main`. Stop if the head is `main`. Stop if the PR head is not `head_sha`.
2. Check out the PR by `head_sha` into a separate data folder, with `persist-credentials: false`.
3. Read only JSON under `content/`. Never run code, scripts or workflow files from the PR.
4. Reject any symbolic link (git mode 120000) in the data folder. Resolve each path, and reject a path that is outside the data folder. The `publish` job has no data folder. For that job this rule is the tree check of 7.4, step 8 (modes 120000 and 160000, and path parts that are not trees).
5. Check each `language_id` against `^[a-z]{2,3}$` and the profiles on `main`.
6. Refuse a text or `tts_text` that is not NFC, or that is longer than 300 code points after NFC. Refuse a character that ADR-0008 does not allow in that field (section "Telugu text rules"). For a lexeme or form `script`: U+0C00 to U+0C7F and the space. For an example `script` and a `phrase` lexeme `script`: the same, and `.`, `,`, `?` and `!`. For every `tts_text`: U+0C00 to U+0C7F, the space, `.`, `,`, `?`, `!` and `-`. ZWNJ and ZWJ pass only where ADR-0008 allows them. The profile can narrow these lists. It can never widen them.
7. Give PR values to shell steps only through `env:`. Never put a `${{ }}` expression with PR data inside a `run:` script.

#### 7.3 Three jobs

No job holds all the privileges.

| Job | Holds | Does |
|---|---|---|
| `plan` | Permission `contents: read`. No secret. No environment. | Does the safe checkout (7.2). Writes the number of requested keys first, then each text, `tts_text`, seed, preset ID and key in a fenced code block in the job summary. It fails if more than 500 keys are requested that have no entry on `main` or on the PR head, or if the summary grows above 900 KiB (the job summary has a 1 MiB limit). It uploads the planned list as an artifact. The human reads the summary before approving the `render` job. |
| `render` | Environment `audio-render`. `HF_TOKEN` only in the `env:` of the download step. Permission `contents: read` only. | Downloads and hash-checks the model files. It does not run `huggingface-cli login` and leaves no token file. Runs the render and screening steps with `HF_HUB_OFFLINE=1` and no token. Collects the requested keys that have no entry on `main` or on the PR branch. Refuses a key that is not in the planned list. Rebuilds each recipe with the key tool from `main`, from the PR's `text`, `tts_text`, `seed`, preset ID and `language_id` only. Skips and reports a key that does not match the rebuilt recipe. Renders, screens, and writes the files and the new entries. Uploads one artifact for each chunk, with a SHA-256 list. Artifacts hold no model files. Their retention is 1 day. |
| `publish` | Permissions `contents: write`, `id-token: write`, `attestations: write`. No secret. | Runs after `render`, also if `render` stopped (`if: always()`). Downloads artifacts of the current run ID only. It has no checkout of PR data. It reads PR data only with `git cat-file` from a bare clone at `head_sha`. It applies the tree check of 7.2 rule 4 (7.4 step 8) and 7.2 rules 5 and 6 to the values that it reads. Checks each chunk (7.4 step 1). Then runs the chunk transaction. It builds its commit in the same bare clone with git plumbing, and keeps to the API budget of 7.4. |

#### 7.4 Chunk transaction (render mode)

Each chunk has at most 50 keys. For each chunk, the publish job does these steps in order:

1. **Check the artifact.**
   - Check every file against the SHA-256 list.
   - Check the file size: a master is 20 MB or less, a rendition is 2 MB or less.
   - Check the magic bytes: `fLaC` for FLAC, `1A 45 DF A3` for WebM.
   - Recompute each key from the PR head and the profile on `main`. Accept only keys that the PR head requests and that have no entry on `main` or on the PR head.
   - Check each entry against the entry schema. Check that `reviews` is empty and that `status` agrees with `screening.verdict`.
   - Check that no master SHA-256 is already in an entry on `main` or on the PR head.
2. **Check the PR head.** The PR head must be the last known head. Before the first chunk, this is `head_sha`. Before each later chunk, it is the commit that this run pushed for the chunk before. If the head moved, stop before the release.
3. Create a draft release with the tag `audio-<language_id>-<YYYYMMDD>-<n>` and an explicit `target_commitish` (the commit of `main` that runs the workflow). To choose `<n>`, count existing tags, releases and drafts.
4. Upload the files.
5. Download each file again and check its size and SHA-256.
6. **Attest.** Make one file attestation whose subjects are every master and rendition of the chunk. Make one entry statement whose subjects are the masters of the chunk (7.8). Take the Sigstore bundles from the file that the `bundle-path` output of the attest action names. The file can hold one or more bundles as JSON Lines. The job splits it by line. It rejects a line that is not a Sigstore bundle (by its `mediaType`). It reads the in-toto statement in each bundle. It keeps a bundle only if its `predicateType` is `https://slsa.dev/provenance/v1` and its subjects equal the set of every master and rendition of this chunk, or if its `predicateType` is the entry statement type of 7.8 and its subjects equal the set of the masters of this chunk. It rejects every other bundle. The `stores/` file gets these two values for each bundle (`subject_sha256s`, `predicate_type`). Upload each bundle to the draft as `<sha256 of the bundle>.sigstore.json`.
7. **Publish.** First check that no tag ref with the draft's tag exists. If one exists, change the draft's `tag_name` to the next free `<n>`. Then publish the release. After publication, check that the tag points at `target_commitish`. If it does not, stop. The attestations bind SHA-256 values, not tags, so a new tag keeps them valid.
8. Build the commit with git plumbing (`git hash-object -w --no-filters --stdin`, `mktree`, `commit-tree`) in a clone with no checkout. With no worktree and `--no-filters`, no `.gitattributes` file from the PR applies. Compare each blob with the bytes the job wrote; on a difference, stop before the push. Read the PR tree with `git cat-file` and `git ls-tree`. Reject it if any of the path parts `content`, `content/audio`, `content/audio/<language_id>` or `content/audio/<language_id>/entries` is not a tree (mode 040000), or if the tree has an entry with mode 120000 or 160000. The commit changes only JSON files under `content/audio/`.
9. Push the commit to the PR branch with `git` as a fast-forward of the last known head. A run never force-pushes.

A run never commits an entry whose files are not in a published release. A run can make several releases.

If the push in step 9 fails because the branch moved, the run stops. The release of that chunk then has no entries on any branch. All chunks after it are not published either. The next run renders all those keys again. The monthly clean-up job deletes the orphan release (section 5, rule 8). Rule 7.1.5 keeps this case rare. A job that the job limit or a cancel stops after step 7 and before step 9 has the same result: the release is published and no branch has its entries. The next run renders the keys again.

If a new key gives a master SHA-256 that an entry already has, step 1 rejects that key and the job summary lists it. Use the next ladder step for that text (ADR-0006 D5).

**API budget.** GitHub allows `GITHUB_TOKEN` 1 000 REST API requests each hour for each repository. It also allows at most 80 content-creating requests each minute and 500 each hour. One chunk uses about 210 requests: 1 draft, about 102 uploads, about 100 downloads of draft files, 2 attestations, 1 publish and a few reads. About 106 of them create content. The commit and the push use `git`, not the REST API. So the publish job follows these rules:

- It starts at most 2 chunks in one hour (about 420 requests). This leaves about 580 requests each hour for CI, which shares the limit (rule 4.8.8). It starts a chunk only if at least 1 hour of the 6-hour job time is left. So one run publishes at most 10 chunks (500 keys) in about 5 hours. The keys of the chunks that it did not start have no entries. The next run renders them again.
- The budget is for the whole repository, not for one run. The job reads `x-ratelimit-remaining` from each response. Before it starts a chunk, it waits until `x-ratelimit-reset` if the value is below 400.
- It waits at least 1 second between two content-creating requests.
- On HTTP 403 or 429 it waits as the response says: the `retry-after` header, or the `x-ratelimit-reset` time if `x-ratelimit-remaining` is `0`. With neither header, it waits 60 seconds and doubles the wait at each retry. After 5 failed retries it stops.
- A run that stops for a rate limit stops before step 7 of the current chunk. The clean-up job deletes the draft (section 5).

#### 7.5 Other modes and the time budget

1. **Time budget.** The `render` job stops starting new keys after 4.5 hours. This leaves time for the last key and the artifact upload under the 6-hour job limit. At the spike speed, one run renders about 450 word clips. Sentences take longer: Parler needed up to 39 s for one clip, and ASR time also grows with length. So a run of sentences renders fewer clips, perhaps about 250. Run the workflow again for the rest. Keys that already have entries are skipped.
2. **Entry check for an existing entry.** Screen-only and add-rendition runs work on entries that exist. Keys are sticky (4.4), so an entry can come from an older profile. So the `render` job does not rebuild the recipe from the current profile. For each entry it checks these items:
   - The `id` is the hash of `entry.recipe` (rule 4.8.3).
   - A holder on the PR head holds the `id`, or a `requests.json` item on the PR head matches the recipe (equal `text`, `tts_text`, `seed` and `preset`).
   - The file attestations and an entry statement verify (7.8, rule 4).
3. **Screen-only mode.** The `render` job reads the `generated` entries on the PR head and does the entry check (rule 2). It gets each master and rendition by hash, checks the SHA-256 values, and runs the screening step. It does not run the TTS model. The `publish` job makes no audio files. Its step 1 checks: each entry exists on the PR head with status `generated` and `screening: null`; only `screening` and `status` change; the new status agrees with the verdict; `reviews` stays byte-identical. Then it attests one entry statement for the entries of the run. It puts the bundle in a small release that holds only bundles, with a `stores/` file (7.4 steps 3 to 7). Then it commits and pushes (steps 8 and 9).
4. **Add-rendition mode.** For a new encoding profile (section 2, rule 4). The `render` job skips an entry that already has a rendition for the current profile. It does the entry check (rule 2) for each other entry. It makes the rendition from the master. It runs the encoded-file check of ADR-0006 D7 rule 2 on it. It does not publish a rendition that fails. It lists that entry in the job summary for the ladder. The `publish` job runs the steps of 7.4. Its step 1 checks: the PR head is the last known head; each entry exists on the PR head and has no rendition for the current profile on `main`; only `renditions` grows; the existing renditions, `reviews` and the rest of the entry stay byte-identical. It attests the new files and one entry statement.

[ADR-0017](0017-render-audio-on-a-local-machine.md) section 1, rule 8: the local tool runs these modes with no attestation step. The entry check of rule 2 keeps its first two items. A screen-only import makes no release.

#### 7.6 Supply chain

1. Install Python packages with `pip install --require-hashes` from a lock file on `main`. The lock file pins the versions of ADR-0006 D1.
2. Pin each GitHub Action to a full commit SHA from the action's own repository.
3. Do not use the Actions cache of any kind in this workflow. PR workflows can read caches. A public copy of the model goes around the gate.
4. Pin and hash every file that the renderer and the screener read. This includes the Parler model files, the five description tokenizer files of ADR-0006 D1 (`google/flan-t5-large`), and the ASR config, tokenizer and preprocessor files. Download each file at its pinned commit. Check its SHA-256 against the profile on `main`. Then load with `local_files_only=True`, `trust_remote_code=False` and `use_safetensors=True`.
5. Load model weights only from safetensors files. Parler has `model.safetensors`. The description tokenizer needs no weights.
6. The ASR model has PyTorch weights only as a pickle file (`pytorch_model.bin`). Do not unpickle it. Convert it once to safetensors in a separate workflow with two jobs:
   1. The `convert` job has `contents: read` and no secret. It downloads only the listed files at commit `bc8626d162a43fd3c9febcc34c27e5780815014e`. It checks the SHA-256 of `flax_model.msgpack` against its Git LFS object ID (`3e1e59fe706bb5796ff15c9f2ebe7c634dd813ca8c33e5ec5adcb78b969f34b3`). Msgpack is not pickle. It installs `flax` and `jax` from a hash-locked file and converts the weights to safetensors.
   2. It checks the SHA-256 of every other downloaded file against the profile on `main`. It checks the result: it transcribes the 81 spike clips. The transcripts must equal the ones in `spikes/tts/samples/asr.json`. A difference stops the work. It uploads the safetensors file and its SHA-256 as an artifact, and writes the SHA-256 into its job summary.
   3. The `publish-model` job (`needs: convert`) has `contents: write`, `id-token: write` and `attestations: write`. It checks the artifact against the SHA-256. It attests the file with `actions/attest-build-provenance`. It publishes the file with its Apache-2.0 licence in an immutable release with the tag `model-asr-te-<n>`.
   4. The conversion workflow runs by `workflow_dispatch` on `main` only. The `publish-model` job also puts the Sigstore bundle in that release. A PR records the SHA-256 in the profile on `main`. Before it loads the file, the `render` job verifies it offline with that bundle: `gh attestation verify <file> --bundle <bundle> --custom-trusted-root <root> --repo <owner>/<repo> --signer-workflow <owner>/<repo>/.github/workflows/asr-convert.yml --source-ref refs/heads/main --deny-self-hosted-runners`.
7. `torch` 2.5.1 (the ADR-0006 D1 pin) has CVE-2025-32434: `torch.load` can run code, also with `weights_only=True`. The rules above avoid `torch.load` on downloaded files. The risk stays if a library calls it internally (X8, residual risk R1).

#### 7.7 Runner, CI and local runs

1. **Runner.** A GitHub-hosted runner (`ubuntu-latest` for public repositories: 4 CPUs, 16 GB RAM, 14 GB SSD, no cost). The models need about 7 GB of disk. Do not use a self-hosted runner on the NAS. GitHub says that self-hosted runners should almost never be used for public repositories.
2. **CI after the push.** This applies only when a workflow pushes to the PR branch with `GITHUB_TOKEN`. GitHub then makes the `pull_request` CI run, but the run waits for approval by a person with write access. So the human (or an agent with write access) approves the CI run on the job's commit. Q4 gives the option of a GitHub App.
3. **Required check.** The audio validator runs in a CI job that is a required check in the `main` ruleset (follow-up). Two PRs can each approve a different entry for one text with no git conflict. Rule 4.8.10 catches this only if the second PR is tested against a `main` that holds the first. So the `main` ruleset must require up-to-date branches. The repository is user-owned, so a merge queue is not available (ADR-0008 question H9). GitHub cannot limit this rule by path. So it applies to every PR, and so to every PR that touches `content/review/` or `content/audio/`. It applies to administrators too, with no bypass. Reason: two open batch PRs, or two PRs for one text group, can each pass alone and turn `main` red after both merge (rule 4.8.19). The repair of section 3, rule 10 is only the way out.
4. **Local runs.** A person can run the same scripts on a PC for tests. A local run never uploads files and never writes entries that can merge. Only the publish job publishes audio. The checks in 7.8 enforce this.

#### 7.8 Provenance

1. **File attestation.** The publish job attests the masters and renditions of each chunk with `actions/attest-build-provenance`, in one attestation with many subjects. The attestation binds each file's SHA-256 to this workflow, this repository, `refs/heads/main` and the run ID (SLSA provenance).
2. **Entry statement.** The publish job also attests one statement for each chunk, with `actions/attest` and the custom predicate type `https://othertongue.net/attestations/audio-entry/v1`. The subjects are the masters of the chunk. The predicate holds `entries` (the machine part of each entry, section 3, rule 5, sorted by `id`), `run_id` and `workflow_commit`. The predicate holds no status. Reason: the status of an unreviewed entry follows from `screening` (rule 4.8.13), and the status of a reviewed entry follows from its records (section 6, rule 4). Screen-only and add-rendition runs attest a new statement, because they change the machine part.
3. **Bundles.** The publish job stores each Sigstore bundle as a release asset named `<sha256 of the bundle>.sigstore.json` (7.4, step 6). The `stores/` file lists each bundle with its `subject_sha256s` and `predicate_type` (section 3, rule 3). So checks run offline and do not use the GitHub API.
4. **Check.** The audio validator (rule 4.8.9), the entry check of 7.5 and the pack build run this check. They use a pinned `gh` version whose download they check by SHA-256. They fetch the trusted root once for each run (`gh attestation trusted-root`) and write it outside the PR checkout. If the root or a bundle cannot be downloaded, the check fails. For each file, they collect every bundle whose `subject_sha256s` holds the file's SHA-256, from all live `stores/` files. Then they verify offline:
   - For each file: `gh attestation verify <file> --bundle <bundle> --custom-trusted-root <root> --repo <owner>/<repo> --signer-workflow <owner>/<repo>/.github/workflows/audio-render.yml --source-ref refs/heads/main --deny-self-hosted-runners --format json`. The run ID in the SLSA provenance of the master equals `rendered.run_id`.
   - For the entry: the same command on the master with its statement bundles and `--predicate-type https://othertongue.net/attestations/audio-entry/v1`. Any verified statement can match; it need not be the newest. One item of its `entries` must equal the entry's machine part.
   - Any failure is an error, apart from the first phase of section 13 (a warning while Q8 option B holds). There is no exception for `approved` entries, because restored files keep their attestations and bundles (rule 6).
5. **Effect.** A hand-made release with a hand-written entry fails rule 4.8.9. A hand edit of `screening` fails rule 4.8.9. A hand edit of the status of an unreviewed entry (for example `screen-failed` to `screened`) fails rule 4.8.13. An entry that points at the attested files of another key fails rules 4.8.9 and 4.8.12. Screen-only and add-rendition runs cannot launder a hand-written entry, because they check it first (7.5, rule 2).
6. **Restored files.** An attestation belongs to the SHA-256, not to the release. A restored file (section 11) keeps its attestation. The restore copies its bundles too.
7. **Until the checks run.** Q8 option B (ship only `approved` audio) stays in force until the file check and the entry check run in a required CI check and in the pack build.

### 8. Screening step

1. **Signals.** The workflow uses the spike rule ([spike 0001](../spikes/0001-tts.md), "Automatic screening"). Signal A: the character error rate (CER) of the ASR transcript is above 0.5. Signal B: a signal check fails (`very-short`, `low-peak`, `near-silent`, `long-trailing-silence`), or the speech length is outside 0.5 to 2.0 times the predicted length.
2. **Encoded-file check.** The workflow also runs the encoded-file check of ADR-0006 D7 rule 2 (true peak, loudness window, loudness floor and the master's true peak for the exception) on each rendition. A failure adds the flag `encode-check-failed`.
3. **Verdict.** `encode-check-failed`, or A and B: `removed` (status `screen-failed`). A or B only: `borderline` (status `screen-borderline`). Neither: `pass` (status `screened`).
4. **ASR model.** `vasista22/whisper-telugu-medium` at commit `bc8626d162a43fd3c9febcc34c27e5780815014e` (Apache-2.0, not gated), loaded from the converted safetensors file (7.6). It is used in the build only. It never ships.
5. **ASR never approves.** A `pass` verdict does not make a clip `approved`. The spike showed that ASR misses stress errors.
6. **Profile.** The thresholds and the CER method have a name and version (`screen-v1`) in the profile on `main`. The entry records the profile. A new profile applies to new entries only.
7. **Recalibrate.** The spike computed the predicted length (0.19 s for each akshara) from three models. After the first 200 reviewed Parler clips, compute it again from Parler clips only. Compare the verdicts with the speaker's scores. Make a new profile if the result changes. Add a check for speech that is too fast on short words (speaker note on spike item 10 చెయ్యి).
8. **Review order.** The audio review batch lists `screen-borderline` clips first, so the speaker hears the doubtful clips while fresh.

### 9. Secrets and permissions

Permissions are set for each job, not for each step.

[ADR-0017](0017-render-audio-on-a-local-machine.md) sections 1, 3 and 6: no `audio-render` environment, no GitHub secret, no restore workflow, no clean-up jobs and no `audio-*` tag ruleset. The Hugging Face token stays in the human's password manager and goes only to the local download step. The rows "Secret", "Account", "Logs" and "Rotation" stay. [ADR-0017 Amendment 1](0017-render-audio-on-a-local-machine.md#amendment-1-agents-render-audio-and-make-the-draft-pre-release), rule 2: in an audio render bead, an agent can use the saved read-only login for that step.

| Item | Rule |
|---|---|
| Secret | `HF_TOKEN`: a fine-grained Hugging Face token with read access to gated public repositories only. No write access. |
| Account | A Hugging Face account that the project owns, and that accepted the Parler gate. The spike used the owner's personal account. See Q2 and residual risk R4. |
| Where | GitHub Actions environment `audio-render`. Its deployment branch rule allows `main` only. It has a required reviewer (the human). The secret exists only in this environment. |
| Who sees it | Only the download step of the `render` job, through its `env:`. Pull request workflows never get it. No workflow uses `pull_request_target`. |
| `plan` permissions | `contents: read`. |
| `render` permissions | `contents: read`. |
| `publish` permissions | `contents: write` (draft release, upload, publish, push to the PR branch), `id-token: write` and `attestations: write` (7.8). No secret. |
| ASR conversion | `workflow_dispatch` on `main`. `convert` job: `contents: read`, no secret. `publish-model` job: `contents: write`, `id-token: write`, `attestations: write`; no secret. |
| `gh` CLI | The content CI job, the `render` job, the `publish-model` job, the pack build and the restore workflow install a pinned `gh` version and check its download against a SHA-256 on `main`. Each job gets the trusted root with `gh attestation trusted-root` when it starts, and writes it outside every checkout. |
| Restore workflow | `workflow_dispatch` on `main`, environment with the human as required reviewer. `contents: write` only (publish the draft, push a `restore/<tag>` branch). No secret. The human opens the PR. The repository setting "Allow GitHub Actions to create and approve pull requests" stays off. |
| Clean-up jobs | `contents: write`. They delete only releases and bot-made drafts with the audio tag pattern (section 5). |
| Tags | Optional: a tag ruleset that lets only GitHub Actions create `audio-*` and `model-asr-*` tags, and lets nobody move or delete them. [ADR-0014](0014-publish-only-from-a-github-release.md) section 7 adds two required rulesets on `v*` tags: only the repository admin creates them, and nobody moves or deletes them. |
| Logs | The jobs never print the token. They do not run `set -x`. They do not upload the Hugging Face cache as an artifact. |
| Rotation | Rotate the token once a year. Rotate it at once if a log or a person could have exposed it. Revoke it on the Hugging Face account. |
| Signing key | The pack signing key stays in its own protected environment ([ADR-0002](0002-offline-storage-and-sync.md) Q2). The render workflow does not sign packs. That environment is `release` ([ADR-0014](0014-publish-only-from-a-github-release.md) section 7). |

### 10. Pack build

1. For each audio holder in a pack, the build reads the key in `audio` and its entry. It first runs every validator rule that needs no base on the whole manifest (4.9). So it rejects a `kind` that is not `tts` (rule 4.8.14) before the provenance step.
   - [ADR-0017](0017-render-audio-on-a-local-machine.md) section 4, rule 5: no provenance step. The build runs the format check on each shipped rendition.
2. It picks the rendition for the pack's encoding profile. It skips entries whose status does not ship (section 6 and Q8). It ships a holder with no clip if no entry ships.
3. It runs the full provenance check of 7.8 on every shipped entry and file. A failure stops the build.
   - [ADR-0017](0017-render-audio-on-a-local-machine.md) section 4, rule 5: this step drops. Only `approved` renditions ship.
4. It finds each file in any live `stores/` file. It downloads the file and checks the size and the SHA-256. If a check fails, the build stops.
   - [ADR-0017](0017-render-audio-on-a-local-machine.md) section 6, rule 5: the build also stops on a taken-down file.
5. It writes the file into the pack as `audio/<sha256>.<ext>`. It lists the file in the pack manifest `files` ([ADR-0002](0002-offline-storage-and-sync.md)). The same hash in two holders gives one file.
6. Each audio entry in `files` also has the two fields of ADR-0006 D10 rule 3:
   - `synthetic`: `true` for `kind: tts`, `false` for `kind: recording`.
   - `generator`: for TTS, the string `<engine>:<model repo>@<model revision>:<preset ID>` (for example `parler-tts:ai4bharat/indic-parler-tts@660bc53c64ae83150613264111708a0465211237:te-lalitha-v1`). For a recording, `human-recording`.
7. It does the ADR-0006 D6 duties. It prints the count of clips in each state, the ladder steps used and the holders with no audio. It stops if the share of holders with no audio is above the ADR-0006 limit.
8. If the pack has Parler audio, its credits file has the Parler credit line ([ADR-0007](0007-content-licence-and-source-use.md) decision 4; ADR-0006 D10).

### 11. Backup and checks

Approved clips are the costly part. Each one holds the speaker's time, and the project cannot make the same bytes again.

1. **Manifest.** It is in git. Every clone is a copy.
2. **Store.** Immutable releases on GitHub.
3. **NAS mirror.** A script runs once each day from the NAS task scheduler, like the database backup ([ADR-0005](0005-hosting-deployment-and-tls.md) section 5).
   - It runs as its own NAS user, with write access only to the mirror folder.
   - It reads the live `stores/` files on `main`. It downloads each missing file.
   - It accepts only an asset that a live `stores/` file lists. It checks each file against its own SHA-256 (also each bundle). It stops a download at 20 MB.
   - It never deletes a file of an approved entry.
   - The mirror folder goes into the off-NAS second copy (ADR-0005 section 5, row "Second copy"). The files are public, so encryption is not necessary.
   - [ADR-0017](0017-render-audio-on-a-local-machine.md) section 6, rules 1 and 2: the human runs the mirror after each merged import or restore PR, with no daily timer. The review portal reads this copy. The mirror runs as a non-root user and checks each asset name before it uses it in a path. Section 6, rule 5: it skips a taken-down file, and the human deletes such a file by hand.
4. **Model files.** ADR-0006 D1 rule 3 says to keep the model and tokenizer files of the pinned commits. Keep these files: the Parler files, the five `google/flan-t5-large` tokenizer files, the ASR files and the converted ASR safetensors file. Keep them in a separate NAS folder that is not shared on the network. Check them against the SHA-256 list in the profile on `main`. They go into the off-NAS copy. Never publish them. If AI4Bharat removes access (ADR-0006 RR3), the render workflow stops. A follow-up decision then gives it a private path to the kept copy. Approved clips are not affected.
   - [ADR-0017](0017-render-audio-on-a-local-machine.md) section 6, rule 4 and C12: these files stay on the local machine only, with no backup. The deployment host keeps no copy.
5. **Check job.** A weekly CI job on `main` checks that every file in the live `stores/` files exists in its release with the correct size and SHA-256. If one is missing or wrong, the job fails and GitHub tells the owner.
   - [ADR-0017](0017-render-audio-on-a-local-machine.md) section 4, rule 4: the job compares the asset digests and downloads no file. Section 6, rule 5: it skips a taken-down file.
6. **Restore.** If a release is lost, do these steps:
   1. The human makes a draft release with a **new** tag in the GitHub web interface. The tag follows the audio tag pattern (section 5). A deleted tag cannot be used again. The human attaches the lost files from the NAS mirror. The NAS gets no GitHub credentials.
   2. The human starts the restore workflow on `main` (section 9) with the draft's tag.
   3. The workflow checks that the tag matches the audio tag pattern, and that no other release or draft holds the tag.
   4. It checks that the draft's assets are the assets of the old `stores/` file, with the same names, sizes and SHA-256 values. The human attaches the bundles from the mirror too. It checks each file attestation with its bundles (7.8).
   5. It publishes the draft as an immutable release.
   6. It pushes a branch `restore/<tag>` with one commit. The commit adds a `stores/` file for the new tag, and sets `replaced_by` to the new tag in the old `stores/` file. Then every SHA-256 of the lost release is again in a live `stores/` file, and the weekly check job passes.
   7. The human opens the PR from that branch. The PR is opened by a person, so its CI runs normally. (A branch with no PR has no `pull_request` run.)

   The entries do not change, so approvals stay valid.

   - [ADR-0017](0017-render-audio-on-a-local-machine.md) section 6, rule 3: no restore workflow. The human publishes the new release with the import steps, and a PR changes the `stores/` files.
7. **Loss of GitHub.** The NAS mirror and any clone hold everything. A new backend needs a new kind of `stores/` file and a copy of the files.

### 12. Migration

1. **Forward.** No product audio exists yet. The first workflow run makes the first releases and entries. The spike files in `spikes/tts/samples/` stay where they are. They are not entries.
2. **Back.** To stop using releases, copy the files to the new store. Then write new `stores/` files in one PR. Turn off the old store only after the check job passes. No step deletes data before the copy is checked.
3. **Key version.** A new `key_version` applies to new entries only. Old entries keep their keys.

### 13. Implementation order

This ADR has many rules. The human decides if the set is too large. Until then, build it in this order, so that each step can merge and be used alone.

1. **First, in bead OtherTongue-i3w.13.** Build every validator rule that needs no render workflow and no network. These are: the canonical form and the NFC and integer checks (4.8.4), the key function with the vectors (4.8.3), the rules for keys and holders (4.8.1 without its `stores/` part, 4.8.2, 4.8.3, 4.8.6, 4.8.7, 4.8.10, 4.8.12, 4.8.14, 4.8.16, 4.8.17), the status rules (4.8.5, 4.8.11, 4.8.13, section 6 rules 1 to 7, 13 and 14), and the batch rules (4.8.15, 4.8.18 to 4.8.20 and section 6, rule 8). Build the key tool modes `--request`, `--request --replace`, `--sync`, `--record` and `--replace`. (`--record` prints the `--request --replace` command for a `reject`, and `--request` needs `--sync`.) All these are errors from the first day.
2. **Later in the same bead or the next one.** The key tool modes `--candidates` and `--drop-requests`, and the audio review bundle for the speaker (see Follow-up).
3. **With the render workflow.** Rules 4.8.8 (stores files) and 4.8.9 (provenance), the weekly check job, and the pack build checks of 7.8. Until the first publish job has run, CI prints a warning for 4.8.8 and 4.8.9 and does not fail. This is safe, because Q8 option B holds in this phase: only `approved` audio ships, and the speaker heard the exact bytes of each such clip. When the publish job has run once, both rules become errors.
4. **Last.** The NAS mirror, the restore workflow, the clean-up jobs and the recalibration of screening.

[ADR-0017](0017-render-audio-on-a-local-machine.md) "Follow-up" replaces steps 3 and 4: the local container, the import tool with rule 4.8.8, the mirror and the weekly check. No warning phase, because rule 4.8.9 drops.

Section 6, rule 8 (pairs and noise) is not a warning at any time. It decides which answers give a record, so a warning would let a wrong record in.

## Options considered

### Where the audio files live

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Immutable GitHub release assets, named by SHA-256 (chosen)** | No cost. No total size or bandwidth limit. CI gets to it with `GITHUB_TOKEN`; no new account or secret. Immutable after publication. Forks get files with no account. Not in the git history, so clones stay small. | Up to 1 000 files in one release, so many releases over time. The Releases page fills with data releases. A person with write access can still delete a whole release. Depends on GitHub; the NAS mirror is the fallback. |
| B. Git LFS on GitHub | Files follow commits. Familiar `git` workflow. | Free plan: 10 GiB storage and 10 GiB bandwidth, then billing. Clones, forks and Actions downloads all count against the owner's bandwidth. With masters (about 250 MB), that is about 40 full downloads each month. LFS objects are not immutable. |
| C. Object storage on the NAS (a folder or MinIO, served by Caddy) | Under the owner's control. No third party. | CI cannot get to the NAS without a new inbound path and a new secret. The pack build and the signing key are in CI ([ADR-0002](0002-offline-storage-and-sync.md) Q2), so packs cannot build there. The NAS is the only copy unless a second copy exists. More to run. |
| D. Hugging Face dataset repository | Made for ML files. Free for public datasets. Versioned. | A second vendor and a write token. The project has no Hugging Face account of its own yet. Not immutable. |
| E. Cloud bucket (for example Backblaze B2 or Cloudflare R2) | Cheap. Object lock is possible. | A new account, billing and two secrets. More for one person to run. |
| F. Plain files in git | Simplest. | The human rejected it (D1). The history grows with each regeneration and never gets smaller. |

### How approval attaches

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Append-only review records that name the master SHA-256 and the heard rendition SHA-256 (chosen)** | Exact. Each answer stays on record. A format change keeps the approved speech: only a short re-check is necessary. | Masters add about 250 MB to the store for 3 000 clips. |
| B. Approval binds the audio key | Simple. | The key names a recipe, not bytes. A render on another machine can give other bytes under the same key. This breaks D3. |
| C. Approval binds the rendition only, no masters | Smaller store. | A format change needs a new render, new screening and a full review of every clip. The approved speech is lost. |

### How unreviewed audio is trusted

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. File attestations and entry statements from the publish job, checked by CI and the pack build (chosen, Q8)** | A hand-made upload or a hand edit of the screening result fails. Works for restored files. No extra secret. | Two more permissions on the publish job. Depends on GitHub attestations and Sigstore. |
| B. Ship only `approved` audio | No new mechanism. | The dictionary has less audio until the speaker catches up. Overrides ADR-0006 Q2. |
| C. Trust the branch protection and review | Nothing to build. | A person with write access can make a release and an entry that pass CI. |

[ADR-0017](0017-render-audio-on-a-local-machine.md) chooses option B for v1 (its section 5).

### Manifest layout

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. One JSON file for each entry, plus one file for each release (chosen)** | No git conflicts between branches. Clean diffs. A store move does not touch entries. | Thousands of small files. |
| B. One JSON file for each language | One file to read. | Every render PR and every review PR changes the same file. Conflicts in parallel PRs. |
| C. JSON Lines, sorted by key | One file; one line for each entry. | Git reports a conflict when two branches change lines next to each other. Lines are long and hard to review. |

### Where the render workflow runs

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. GitHub-hosted runner, three jobs, code and settings from `main`, data from the PR (chosen)** | No cost. Clean machine. The token stays with reviewed code. The job with write access has no token. | 6-hour limit, so batches. The CI run on the job's commit waits for approval. |
| B. One job with all privileges | Simpler workflow. | A fault in the model or the renderer can use the write token. |
| C. Self-hosted runner on the NAS | Faster machine possible. Model stays cached. | GitHub advises against self-hosted runners on public repositories. A PR can run code on the NAS. |
| D. Human runs it on a PC and uploads | No CI work. | Human time for each batch. A personal machine holds the upload credentials. Provenance depends on the person. |

[ADR-0017](0017-render-audio-on-a-local-machine.md) chooses option D for v1, because only `approved` audio ships.

## Consequences

- **Good:**
  - The repository holds no product audio. Clones stay small.
  - An approved clip cannot change without a visible PR, a new entry and a new approval (rules 4.8.10 and 4.8.17). The remaining trust (batch files, the order of steps) rests on the human merge of every PR.
  - A new PyTorch, model library or encoder version does not start a mass render.
  - A format change (for example the AAC fallback of ADR-0006 D7) reuses the approved masters.
  - The pack build checks every file by hash and by provenance. A changed store cannot change the audio that users hear.
  - Forks can build packs from the public releases with no account.
  - A PR cannot choose the code, model or settings that run next to the token.
  - Text changes merge without waiting for audio.
- **Bad:**
  - The project depends on GitHub for the store and the attestations. The NAS mirror and the check job reduce this risk.
  - The Releases page fills with data releases (one for each chunk of 50 keys).
  - A large batch needs several workflow runs.
  - A person must approve the CI run on the job's commit.
  - A `reject` or `withdraw` record is final and bars its recipe, also when it comes from one row of a repeat pair, from an `approve` row with a low score, or from an unpicked candidate with good scores. The way back is a new candidate by the ladder (section 6, rule 8, step 5).
  - A speaker who stops a session early can make a batch noisy, so its `approve` answers are dropped and asked again (section 3, rule 10).
  - The project cannot make an approved clip again from its recipe. If the store and the mirror are both lost, the approvals are lost.
  - The human approves each render run (environment reviewer).
  - A new preset must merge to `main` before a PR can use it.
  - Until X1 to X13 are done, parts of this ADR cannot be built.
- **Follow-up** (create beads when the human accepts this ADR):
  - Key tool, RFC 8785 key function and `content/audio/key-vectors.json`.
  - Audio validator rules in section 4 (bead OtherTongue-i3w.13). X1 to X4, X11 and X13 are ADR-0008 changes, so they go to bead OtherTongue-i3w.7.
  - X5 to X10 and X12 go to bead OtherTongue-i3w.5.
  - Render workflow (three jobs, three modes) and scripts in `tools/tts/` (production version of `spikes/tts/generate.py`), with the screening step, the lock file, the profile and the attestations.
  - One-time conversion of the ASR weights to safetensors.
  - Human: turn on immutable releases. Create the `audio-render` environment and `HF_TOKEN` (Q2). Keep "Allow GitHub Actions to create and approve pull requests" off.
  - Make the audio validator job a required check in the `main` ruleset, with up-to-date branches required for every PR and no bypass for administrators (7.7, rule 3). Add `content/audio/` to `.prettierignore` in the first PR that adds the folder.
  - Audio review bundle for the speaker. It makes the batch file (the header lines, with the values that the validator holds from ADR-0006 D4, and the rows) and the listening list of section 3, rule 10: opaque position numbers, the choices `approve` and `not approve`, sets with the note "approve at most one", and repeat pairs. It writes the private map from position to row for the human. The speaker never sees a SHA-256 or a row ID.
  - NAS mirror script, weekly check job and restore workflow. Add them to `docs/operations.md` (bead OtherTongue-tqm.1).
  - Clean-up jobs for old drafts and unused releases.
  - Recalibrate the screening profile after 200 reviewed Parler clips.
  - Update the "TTS" row in [docs/plan.md](../plan.md) section 1: a separate workflow renders and caches audio; the build does not make it.

## Residual risks

| # | Risk | Mitigation |
|---|---|---|
| R1 | `torch` 2.5.1 has CVE-2025-32434. A library can call `torch.load` on a downloaded file. | Only hash-checked files from pinned commits. Safetensors only. No write token in the job that renders. X8 asks ADR-0006 to move the pin. [ADR-0017](0017-render-audio-on-a-local-machine.md) R1: the risk moves to the local container. |
| R2 | A person with write access deletes an audio release. | NAS mirror, weekly check job, restore workflow. |
| R3 | GitHub changes release limits or prices, or the attestation service. | The store is replaceable through `stores/` files. Q8 option B is the fallback for provenance. See "Revisit when". [ADR-0017](0017-render-audio-on-a-local-machine.md) R6: attestations are not used. |
| R4 | The Hugging Face account that holds the gate is a personal account, shared with the project's automation. If that account is lost or locked, CI cannot download the model. If its token leaks, someone can use it under the owner's account and gate terms. | Q2 (project-owned account). A read-only fine-grained token, only in one step (section 9). Rotation. The kept model copy on the NAS (section 11, rule 4). Approved clips are not affected. [ADR-0017](0017-render-audio-on-a-local-machine.md) section 1, rule 3 and R3: a project account token in the human's password manager, and the model copy on the local machine only. |
| R5 | A person with write access can dispatch the render workflow (render or screen-only mode) again and again until a clip passes screening, and then use the entry of the run that passed. | Each run needs the human's environment approval and shows its plan (7.3). A passed clip is still genuine model output with an honest screening result. Lessons need native approval anyway. [ADR-0017](0017-render-audio-on-a-local-machine.md) R5: screening only sorts, and only approved clips ship. |

## Questions for the human

| # | Question | Recommendation | Human decision (2026-12-06) |
|---|---|---|---|
| Q1 | Where do the audio files live? | A: immutable GitHub release assets, with the NAS mirror as the second copy. | Agreed. |
| Q2 | Which Hugging Face account gives the CI token? ADR-0006 Q6 asks if a project account is wanted at all. | For CI, yes. Make a project-owned Hugging Face account. Accept the Parler gate there. Use a fine-grained read token from it. A token from the personal account in CI ties a personal account to the project's automation. | Agreed. |
| Q3 | Keep the private copy of the model and tokenizer files (ADR-0006 D1 rule 3) on the NAS, as section 11 says? | Yes. Keep it in a separate, private folder and in the off-NAS copy. Never publish it. | Agreed. |
| Q4 | How does the publish job push to the PR branch? | Start with `GITHUB_TOKEN`, and approve the waiting CI run by hand. Move to a GitHub App token with `contents: write` on this repository only, if the manual step costs too much time. | Agreed. [ADR-0017](0017-render-audio-on-a-local-machine.md): does not apply; a person opens the PR. |
| Q5 | Keep lossless masters? | Yes. They cost about 250 MB for 3 000 clips. A format change (ADR-0006 D7) then needs only a short re-check of the same speech, not a new render and a full review. | Agreed. |
| Q6 | Does the human approve each render run (environment reviewer)? Do agents get a separate bot identity? | Yes to both. The approval is one click for each run, as for the signing environment in ADR-0002 Q2. Agents start runs with a separate bot identity, not the human's account. Then GitHub does not let an agent approve its own run. | Agreed. [ADR-0017](0017-render-audio-on-a-local-machine.md): does not apply; no render run exists, and only the human uploads. [ADR-0017 Amendment 1](0017-render-audio-on-a-local-machine.md#amendment-1-agents-render-audio-and-make-the-draft-pre-release): an agent can upload to a draft in an audio render bead. |
| Q7 | Can the speaker overrule the screening and approve a `screen-failed` clip (X7)? | Yes. The spike gave the removed clips to the human for listening, and the speaker is the authority. ADR-0006 D5 currently sends these clips up the ladder instead. | Agreed. |
| Q8 | How does the project trust audio that no native speaker has reviewed? (A) file attestations and entry statements, checked in CI and in the pack build (7.8); (B) ship only `approved` audio. | A, but ship only `approved` audio until both the file check and the entry check run in CI and in the pack build. Then allow `screened` audio in the dictionary as ADR-0006 D4 says. | Agreed. [ADR-0017](0017-render-audio-on-a-local-machine.md) section 5: option B is final for v1. |
| Q9 | Which answers can give no record (section 6, rule 8, step 4)? Is any of them a lost "no"? | In this design none is. A `reject` or `withdraw` gives a record whatever the scores, the noise or the other row of a pair say. An `approve` or `pick` row whose scores miss a bar, or whose wrong sound is `yes`, counts as the negative verdict of its row and gives that record. The cases with no record are all lost approvals or no answer: a skipped row, two or more `pick` rows that meet the bars in one set, a row with the standing verdict `approve` in a noisy batch, and a pair with one such row and one skipped row. The cost goes the other way. One `reject` or `withdraw` on one row of a pair, or one low score on an `approve` row, is final and bars the recipe (step 5). If the human or a reviewer finds any case in which a "no" gives no record, Q8 option B (ship only `approved` audio) stays in force until that case is closed. | Agreed. [ADR-0019](0019-blind-audio-review-in-the-portal.md) section 5, rule 1: a clip that is not picked in a portal group gets no record, and no "no" is lost. |
| Q10 | Should a high-scoring candidate that is not picked in a set be barred for good (a `reject` record)? The speaker may mean "I like it, but not this one" (section 6, rule 8, step 5). | Yes, for v1. The bar costs one recipe, and a new seed gives another candidate. The other choice is a new verdict that leaves the recipe free. That needs a new record kind and more rules, and a candidate that is not picked and not barred can come back in every set. If the human prefers it, change this ADR before the validator is built. | Agreed. [ADR-0019](0019-blind-audio-review-in-the-portal.md) section 5: not for a portal group with an approved clip. |
| Q11 | Should a rendition that fails a format re-check be able to withdraw the whole entry and bar its recipe (section 6, rule 5)? A tired low score then costs an approved clip, though only the new rendition failed. | Yes, for v1. A format change is rare (ADR-0006 D7), and the speaker hears the same speech again. Keep each re-check batch small, and let the speaker rest before it. The other choice is a record that fails only the rendition. It needs a new verdict and a rule on the entry status, so decide it before the first format change. | Agreed. |

## Revisit when

- GitHub changes the release limits, removes immutable releases or attestations, or charges for release storage or bandwidth.
- The store holds more than 50 000 files, or the Releases page clutter causes problems.
- A weekly batch needs more than three workflow runs.
- The project moves to a model that gives the same bytes on every machine. Then approval could bind the key.
- The human allows contributed recordings (Gate G4).
- The project hosts its own object storage for other reasons.

## Sources checked

| Source | Status |
|---|---|
| [GitHub Docs: About releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases): up to 1 000 assets in one release, each file under 2 GiB, no total size or bandwidth limit, people with write access manage releases | checked by opening the page, 2026-12-06 |
| [GitHub Docs: Immutable releases](https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases): assets cannot change or be deleted, tags cannot move; if you delete an immutable release, its tag can be deleted but not reused; publish from a draft | checked by opening the page, 2026-12-06 |
| [GitHub changelog: Immutable releases are now generally available](https://github.blog/changelog/2025-10-28-immutable-releases-are-now-generally-available/): GA on 2025-10-28 | checked by opening the page, 2026-12-06 |
| [GitHub Docs: Git LFS billing](https://docs.github.com/en/billing/concepts/product-billing/git-lfs): 10 GiB storage and 10 GiB bandwidth on GitHub Free; the owner pays for clones, forks and Actions downloads | checked by opening the page, 2026-12-06 |
| [GitHub Docs: GitHub-hosted runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners): 4 CPUs, 16 GB RAM, 14 GB SSD for public repositories | checked by opening the page, 2026-12-06 |
| [GitHub Docs: Actions limits](https://docs.github.com/en/actions/reference/limits): 6 hours for each job | checked by opening the page, 2026-12-06 |
| [GitHub Docs: Secure use reference](https://docs.github.com/en/actions/reference/security/secure-use): self-hosted runners should almost never be used for public repositories; pin actions to full commit SHAs; pass untrusted values through environment variables | checked by opening the page, 2026-12-06 |
| [GitHub Docs: Triggering a workflow](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow): `GITHUB_TOKEN` events do not start runs, except `workflow_dispatch`, `repository_dispatch`, and `pull_request` runs that wait for approval | checked by opening the page, 2026-12-06 |
| [GitHub Docs: Rate limits for the REST API](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api): 1 000 requests each hour for each repository for `GITHUB_TOKEN`; at most 80 content-generating requests each minute and 500 each hour; wait for `retry-after` or `x-ratelimit-reset`, else at least one minute with exponential back-off | checked by opening the page, 2026-12-06 |
| Hugging Face API file lists for `ai4bharat/indic-parler-tts` (commit `660bc53…`: `model.safetensors`) and `vasista22/whisper-telugu-medium` (commit `bc8626d…`: `pytorch_model.bin`, `flax_model.msgpack` with its LFS object ID) | checked through the public API, 2026-12-06 |
| [Spike 0001](../spikes/0001-tts.md), [spikes/tts/samples/screening.md](../../spikes/tts/samples/screening.md), `spikes/tts/generate.py`; ADR-0006 (PR #38) and ADR-0008 (PR #39) drafts | read 2026-12-06 |
