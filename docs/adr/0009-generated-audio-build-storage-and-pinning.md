# ADR-0009: Generated audio: build, storage and pinning

- **Status:** Proposed
- **Date:** 2026-12-06
- **Deciders:** Project owner (human approver); architect-backend
- **Bead:** OtherTongue-i3w.1

## Context

Other Tongue ships Telugu audio for each word, example and lesson line. A text-to-speech (TTS) model makes the audio. Human recordings are not necessary ([plan](../plan.md) section 1, row "TTS"). The human chose Indic Parler-TTS as the build-time model on 2026-12-05 ([spike 0001](../spikes/0001-tts.md), "Decision").

[ADR-0006](0006-tts-model-credits-and-clip-replacement.md) (bead OtherTongue-i3w.5, PR #38) records these items: the model, the voice presets, the clip states, the encoding, the credit line, and the replacement ladder for a bad clip. [ADR-0008](0008-content-schema.md) (bead OtherTongue-i3w.7, PR #39) records the content files. This ADR records how the audio files are made and where they are stored. It also records how the project pins them, and how a native-speaker approval stays attached to them. Merge PR #38 and PR #39 before this PR, because this ADR links to them.

These are the forces:

1. **Audio files are not source code.** On 2026-12-05 the human said that audio samples look like build artifacts. They must not be in the repository. The spike audio (about 290 KB of Opus files in `spikes/tts/samples/`) stays as evidence for the TTS decision.
2. **Generation is slow.** Parler took a mean of 12 s for each clip on 4 CPU threads. The maximum was 39 s. The ASR screening model took about 22 s for each clip (1 787 s for 81 clips). So one clip takes about 34 s, and 1 000 clips take about 9.5 hours on that machine. A full render for each build is not possible.
3. **Generation is not exactly repeatable.** The spike sets a fixed seed. Then the same machine gives the same audio. A different CPU, PyTorch version or `ffmpeg` version can give different bytes. So the project cannot make an approved clip again from its inputs. The project must keep the bytes.
4. **Native review is the scarce resource.** The native speaker reviews about once a week ([plan](../plan.md) header). The ASR screening missed stress errors that the speaker heard (spike 0001, Parler items 03 అక్క and 11 కళ్ళు). An approval is valid only for the exact bytes that the speaker heard. A silent regeneration throws away that approval, and nobody sees it.
5. **Content packs need hashes.** [ADR-0002](0002-offline-storage-and-sync.md) lists each audio file in the signed pack manifest with its `byteLength` and `sha256`. The app checks each file before it uses it.
6. **The model is gated.** The Parler download needs a Hugging Face login that accepted the gate. CI needs a token for it. ADR-0006 D11 read the gate. The gate shares the username and email. It adds no limit on outputs or commercial use. AI4Bharat can remove access at any time (ADR-0006 RR3).
7. **The job that holds secrets reads data from a pull request.** A PR branch is not trusted. It must not choose the code, the model or the settings that run next to a token.
8. **TTS must not depend on recordings.** Every item has a TTS path. A human recording can replace one clip. No item needs one.
9. **Operation is simple, on one NAS.** One person runs the system ([ADR-0005](0005-hosting-deployment-and-tls.md)). The priorities are security, correctness, data integrity, simple operation, performance, then scale.
10. **Size is small.** [ADR-0002](0002-offline-storage-and-sync.md) estimates about 14 MiB of Opus audio for 3 000 clips. Lossless masters (section 2) add about 250 MB.

## Decision

A separate **render workflow** makes the audio. It renders only new **audio keys**. An audio key is the hash of everything that goes into one clip.

1. The audio files stay outside git. They are assets of **immutable GitHub releases**. Each file name is its SHA-256.
2. A **manifest** in `content/audio/` is committed. It maps each key to the file hashes, the screening result and the review records.
3. A native approval attaches to the SHA-256 of the exact files that the speaker heard.
4. The workflow never renders a key that already has an entry.
5. The workflow runs only code and settings from `main`. A PR can choose only the text, the seed and a preset from a list on `main`.
6. The pack build reads the manifest and gets the files by hash.
7. A NAS mirror keeps a second copy.

### Sources of each decision

"Proposed" means that this ADR proposes it. The human accepts or changes it with this ADR.

| # | Decision | Source |
|---|---|---|
| D1 | Audio files do not go into git (except the spike evidence) | Human, 2026-12-05 (bead description) |
| D2 | Content-addressed cache keyed by a hash of the text, model, model revision, voice and parameters; a separate job renders only new keys; a committed manifest with key, file hash and approval status; packs get files by manifest | Human, 2026-12-05 (bead description, as options to decide); Proposed (details) |
| D3 | Approval attaches to exact audio bytes. Approved clips are never regenerated silently. | Human, 2026-12-05 (bead description); ADR-0006 D3 |
| D4 | Automatic screening (ASR round trip and signal checks) runs in the render workflow. A clip is removed only if two signals agree. ASR alone never accepts a clip. | [Spike 0001](../spikes/0001-tts.md), "Automatic screening"; ADR-0006 D4 |
| D5 | Indic Parler-TTS is the model. The credit line ships with its audio. | Human, 2026-12-05 ([spike 0001](../spikes/0001-tts.md), "Decision"; [ADR-0007](0007-content-licence-and-source-use.md) decision 4) |
| D6 | A reviewer can regenerate or replace one clip (new seed, other preset, or a human recording) | Human, 2026-12-05 ([spike 0001](../spikes/0001-tts.md), "Decision"); ADR-0006 D5 gives the ladder. This ADR gives the data path. |
| D7 | Storage in immutable GitHub releases, lossless masters, the manifest layout, the two-job workflow and its secrets, the NAS mirror (sections below) | Proposed |

### Scope

| Topic | Where |
|---|---|
| Model, voice presets, clip states and which states ship, encoding profile, credit line, device voice fallback, share of bad clips, replacement ladder | [ADR-0006](0006-tts-model-credits-and-clip-replacement.md) |
| Content files, the `audio` field of an item, the change rule for verified content | [ADR-0008](0008-content-schema.md) |
| Pack manifest, signature, audio cache on the device | [ADR-0002](0002-offline-storage-and-sync.md) |
| Licence of the audio | [ADR-0007](0007-content-licence-and-source-use.md) |
| Audio key, manifest, render workflow, screening step, storage, approval binding, secrets for the gated model, backup | This ADR |

This ADR adds no API endpoint and no database table. Audio gets to the app only inside content packs. If a later feature stores audio data in PostgreSQL, its tables get a `language_id` column.

### Changes needed in other ADRs (dependencies)

This ADR needs these changes. The owners of those ADRs make them. Until they do, the parts of this ADR that need them cannot be built.

| # | ADR | Needed change | Section here |
|---|---|---|---|
| X1 | ADR-0008 | Add `audio/` to the list of folders under `content/` that the content validator skips. The audio validator of this ADR checks `content/audio/`. | 3 |
| X2 | ADR-0008 | Change `audio` from `string[]` to a list of `{ "field": <path of one text field in the item>, "key": <audio key> }`. One element for each text field that has audio. At most one key for each field. | 4 |
| X3 | ADR-0008 | Add the optional field `tts_text` (the synthesis-text hint of ADR-0006 D5 step 4). It maps to `tts_text` in the recipe. | 1 |
| X4 | ADR-0008 | A change to `audio` only is not a content change in the change rule (section 8). It does not need a new `revision` and does not lower `native-verified`. The audio review records cover audio. | 4 |
| X5 | ADR-0006 | Split `screened` (D4): verdict `pass` only. Add `screen-borderline` for a clip with one signal only. It does not ship without native review. | 6, 8 |
| X6 | ADR-0006 | Add `superseded` and `withdrawn` to the clip states (D4). Neither ships. | 6 |
| X7 | ADR-0006 | Allow `screen-failed` → `approved` if the speaker overrules the screening, or keep it final (Q7). | 6 |
| X8 | ADR-0006 | Record the residual risk of `torch` 2.5.1 (CVE-2025-32434). Move the runtime pin to `torch` 2.6 or later if the Parler commit allows it. | 7.6 |

### 1. Audio key

An audio key names one recipe: the inputs that make one clip.

1. **Two kinds of field.** A recipe has fields that the PR chooses and fields that `main` fixes.

   | Field | Chosen by | Content |
   |---|---|---|
   | `key_version` | `main` | `1`. A change to the key rules increments it. |
   | `language_id` | PR (checked) | Language of the text. It must match `^[a-z]{2,3}$` and have a profile on `main`. |
   | `kind` | `main` | `tts`. `recording` is reserved (section 6, rule 9). |
   | `text` | PR | The exact display text of the content field, in NFC. |
   | `tts_text` | PR | The synthesis-text hint of ADR-0006 D5 step 4, in NFC, or `null`. ADR-0006 requires the same Telugu letters as `text`. |
   | `text_prep` | `main` | The preparation rule, for example `te-final-stop-v1` (the spike adds a full stop to a bare word). It applies to `tts_text` if set, otherwise to `text`. |
   | `engine` | `main` | `parler-tts` |
   | `model` | `main` | `repo` and the full 40-character `revision` commit. |
   | `runtime` | `main` | The pinned library commit and runtime versions of ADR-0006 D1. |
   | `voice` | PR picks a preset ID; `main` gives its text | The preset ID of ADR-0006 D2 (for example `te-lalitha-v1`), with its `speaker` and full `description`. |
   | `seed` | PR | An integer from 0 to 99. The default is `0` (ADR-0006 D3). |
   | `generation` | `main` | Every argument that the renderer gives to the model's generate call, with its value. The renderer does not use library defaults. |
   | `post` | `main` | The trim rule (the spike rule is `trim-40db-100ms-v1`), the loudness rule of ADR-0006 D7, and the master format (`flac-16-v1`). |

2. **The profile on `main`.** `tools/tts/profiles/<language_id>.json` holds every field that `main` fixes. It also holds the list of allowed presets, the seed range, the screening profile and the encoding profile. It is code (BSD-3-Clause), and a normal PR changes it. The workflow reads it only from `main`.
3. **Key.** The key is the lowercase hex SHA-256 of the recipe in RFC 8785 (JSON Canonicalization Scheme) form. It has 64 characters and matches `^[a-f0-9]{64}$`.
4. **No fractions.** Every number in a recipe is an integer. A value with a fraction (for example a temperature) is a decimal string, such as `"1.0"`. This keeps RFC 8785 number forms out of the key.
5. **Inputs and the key.** ADR-0006 D3 lists the inputs that define a clip. All of them are in the recipe, except the encoder settings. The encoder settings belong to the rendition (section 2), because one master can have more than one encoding over time. The CPU type and the `ffmpeg` build are not pinned. The manifest records them as provenance.
6. **Test vectors.** `content/audio/key-vectors.json` holds recipes with their expected keys. It includes Telugu text with conjuncts, ZWNJ and a `tts_text`. Every tool that computes a key must pass these vectors in CI.
7. **Same text, same audio.** Two items with the same text and the same recipe share one key and one clip. This is correct: the same text sounds the same.
8. **Project text only.** Only fields that hold project text get audio. No audio is made from a source record or from a quote ([ADR-0007](0007-content-licence-and-source-use.md) section 2).

### 2. Masters and renditions

1. **Master.** The workflow writes the trimmed and loudness-corrected waveform as FLAC, 16-bit, mono, at the model's sample rate. The master is the clip of record. An approval names the master's SHA-256 (section 6).
2. **Rendition.** A rendition is the file that the app plays. The workflow makes it from the master with the encoding profile of ADR-0006 D7: Opus in WebM, mono, 48 kHz, 32 kbit/s, `-application voip`, no metadata (profile name `webm-opus-32k-v1`). The pack manifest of ADR-0002 lists the rendition with its SHA-256. ADR-0006 allows one format at a time.
3. **Why keep masters.** ADR-0006 D7 rule 3 changes the format to AAC if the iPhone test fails. Then the workflow makes the new renditions from the stored masters. It does not run the model again, so the speech stays the same. The speaker then does the short re-check of ADR-0006. Without masters, every clip needs a new render, new screening and a full review. The approved speech is lost.
4. **Profile change.** A new encoding profile needs an ADR-0006 change that the human approves. The workflow then adds a rendition to each entry. It never removes a rendition that a review record names.

### 3. Manifest

1. **Location.** All files are under `content/audio/<language_id>/`. This needs X1.

   | Path | Content | Written by |
   |---|---|---|
   | `entries/<first 2 characters of the key>/<key>.json` | One entry for each key | Publish job (new entries); a PR (review records only) |
   | `stores/<release tag>.json` | The list of SHA-256 values in one release | Publish job; restore workflow |
   | `requests.json` | Keys to render that no content field uses yet (ladder candidates) | Key tool |
   | `overrides.json` | For an exact NFC text: a seed and a preset ID only | A person |

2. **One file for each entry.** Two branches that add or change different entries never conflict in git. An entry is about 2 KB. 3 000 clips give about 6 MB of text.
3. **Format.** JSON, UTF-8, LF line ends, 2-space indent, keys in a fixed order. The validator rejects other forms, so diffs stay clean. The validator checks the key against `^[a-f0-9]{64}$` and the release tag against `^audio-[a-z]{2,3}-[0-9]{8}-[0-9]{1,3}$` before it uses them in a path.
4. **Entry.** Example (hash values are shortened for reading; real values have 64 characters):

   ```json
   {
     "key": "3f9c…",
     "recipe": {
       "key_version": 1,
       "language_id": "te",
       "kind": "tts",
       "text": "అమ్మ",
       "tts_text": null,
       "text_prep": "te-final-stop-v1",
       "engine": "parler-tts",
       "model": { "repo": "ai4bharat/indic-parler-tts", "revision": "660bc53c64ae83150613264111708a0465211237" },
       "runtime": { "parler-tts": "d108732cd57788ec86bc857d99a6cabd66663d68", "python": "3.11", "torch": "2.5.1", "transformers": "4.46.1" },
       "voice": { "preset": "te-lalitha-v1", "speaker": "Lalitha", "description": "Lalitha speaks at a moderate pace with a clear, natural voice. …" },
       "seed": 0,
       "generation": { "<argument>": "<value>" },
       "post": { "trim": "trim-40db-100ms-v1", "loudness": "<ADR-0006 D7 rule name>", "master": "flac-16-v1" }
     },
     "master": { "sha256": "a41b…", "bytes": 52114, "duration_ms": 960, "sample_rate": 44100 },
     "renditions": [{ "profile": "webm-opus-32k-v1", "sha256": "77d0…", "bytes": 3120 }],
     "rendered": {
       "date": "2026-12-20",
       "workflow_commit": "<commit of main that ran the workflow>",
       "toolchain": { "ffmpeg": "x.y", "arch": "x86_64" }
     },
     "screening": {
       "profile": "screen-v1",
       "asr": { "repo": "vasista22/whisper-telugu-medium", "revision": "bc8626d162a43fd3c9febcc34c27e5780815014e" },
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
         "batch": "2026-12-27-audio-batch-1.md",
         "item": "AU-001",
         "date": "2026-12-27",
         "scores": { "correct_sounds": 5, "natural": 4 },
         "master_sha256": "a41b…",
         "rendition_sha256s": ["77d0…"]
       }
     ]
   }
   ```

5. **Locations are not in the entry.** An entry holds only hashes. The `stores/` files say which release holds each file. A restore or a move to another backend changes only `stores/` files. The entries do not change, so the immutable-field rule in section 6 holds.
6. **`reviewer`** is a role ID from `content/reviewers.json` ([ADR-0008](0008-content-schema.md) section 9), never a name ([ADR-0007](0007-content-licence-and-source-use.md) section 5).
7. **`batch`** uses the ADR-0008 evidence form: a file name in `content/review/`. The file has a row whose first cell is `item` and whose last cell (the answer) is not empty.

### 4. From content to audio

1. **The `audio` field.** Each element names one text field of the item and one key (X2). The key tool, the validator and the pack build use this pair.
2. **Key tool.** A small tool (no model, no network) computes keys from the content, the profile on `main`, and the overrides. It has two modes:
   - `--request <item id>…`: for each text field that needs audio, compute the key. Write it into `audio`. Add ladder candidates to `requests.json`.
   - `--sync`: remove each `audio` element whose entry text no longer equals the field text.
3. **Text merges without audio.** A PR can add or change text with no audio. `--sync` removes stale keys in the same PR. Audio comes in the same PR or in a later PR, when someone runs `--request` and the render workflow. So the render workflow never blocks a text change.
4. **Sticky keys.** The key tool never changes a key in `audio` while the entry text equals the field text. A change to the profile on `main` (for example a new model commit) applies only to new requests. To move old content to a new profile, a person makes an explicit PR. This stops a mass regeneration that discards approvals.
5. **Regenerate one clip.** ADR-0006 D5 gives the ladder. For a new seed or another preset, the reviewer adds an override for the text. For a synthesis-text hint, the reviewer sets `tts_text` in the item (X3). Then the reviewer runs `--request` for the item. The item gets a new key. The old entry stays. For ladder step 2 (seeds 1 to 4), `--request` adds one key for each seed to `requests.json`. The speaker hears the candidates side by side. Then `audio` gets the chosen key, and `requests.json` loses the others.
6. **Validator rules** (the audio validator; it runs in the content CI job of bead OtherTongue-i3w.7):
   1. Every key in `audio` on the head has an entry, and the entry is published (its files are in a `stores/` file).
   2. The entry's `recipe.text` equals the text of the named field, byte for byte. Its `language_id` equals the item's `language`. Its `tts_text` equals the item's `tts_text`.
   3. The key equals the hash of the entry's recipe.
   4. All text is NFC. All numbers in a recipe are integers.
   5. The status and review rules in section 6 hold, compared with the base branch.
   6. No content refers to an entry with status `superseded` or `withdrawn`.
   7. No file with one of these extensions exists outside `spikes/`: `.opus`, `.ogg`, `.oga`, `.flac`, `.wav`, `.mp3`, `.m4a`, `.mp4`, `.aac`, `.webm` (D1).
7. **No silent change of verified items.** A change to `audio` alone does not change `revision` or the verification state of the item (X4). The review records of section 6 are the evidence for audio.

### 5. Storage: immutable GitHub releases

1. **Releases.** The publish job makes one release for each chunk of at most 50 keys (section 7.4). The tag is `audio-<language_id>-<YYYYMMDD>-<n>`. A chunk has at most 100 files (masters and renditions). GitHub allows up to 1 000 assets in one release. The release is not marked "latest". Its notes say "Audio store. Data only. See ADR-0009."
2. **Immutable.** The repository setting "immutable releases" must be on. After publication, nobody can add, change or delete the files of a release, and its tag cannot move. A person with write access can still delete a whole release. The NAS mirror and the check job (section 11) cover that risk.
3. **Drafts are not immutable.** The publish job uploads files to a draft and checks them. Then it publishes. A clean-up job deletes audio drafts that are older than 24 hours.
4. **File names.** `<sha256>.flac` for masters and `<sha256>.<ext>` for renditions (for example `.webm`). The name is the hash, so a file checks itself.
5. **Limits.** Each file must be smaller than 2 GiB. GitHub sets no total size and no bandwidth limit for releases.
6. **Public.** Release assets of a public repository are public. This is correct. The text is public on its branch, and the audio is CC BY-SA 4.0 content ([ADR-0007](0007-content-licence-and-source-use.md)). Forks can get the files with no account.
7. **Clean-up of unused releases.** A run for a PR that never merges leaves releases that nothing uses. A monthly clean-up job deletes a release only if all of these are true:
   - No `stores/` file on `main` names it.
   - No open PR names it.
   - It is older than 30 days.

   The job never deletes a release that holds a file of an approved entry.

### 6. Status and review rules

Each entry has one status. ADR-0006 D4 gives the meaning, the approval bars and which states ship. This table adds `screen-borderline`, `superseded` and `withdrawn` (X5, X6).

| Status | Meaning | Ships in a pack |
|---|---|---|
| `generated` | Rendered. Not screened yet (for example, the screening step failed). | No |
| `screen-failed` | Screening removed it: two signals agree. | No |
| `screen-borderline` | One signal only. Review it first. | Only after native review (then it is `approved`) |
| `screened` | Screening verdict `pass`: no signal. | As ADR-0006 D4 allows (dictionary only, never in a lesson; ADR-0006 Q2) |
| `approved` | The native speaker approved the exact master and rendition. | Yes |
| `rejected` | The native speaker rejected it. | No |
| `superseded` | Was approved. A person replaced it with another entry for the same text. | No |
| `withdrawn` | Was approved. The speaker took the approval back (for example, the speaker hears an error later). | No |

Rules (the validator checks them against the base branch):

1. **Immutable fields.** After an entry exists, its `key`, `recipe`, `master`, `rendered` and `screening` do not change. One exception: the screen-only run (section 7.5) adds `screening` to a `generated` entry. The workflow can add a rendition. It never removes or changes one.
2. **Review records are append-only.** A PR can add a record to `reviews`. It cannot change or delete an existing record.
3. **Allowed changes of status.**
   - `generated` → `screened`, `screen-borderline` or `screen-failed` (screen-only run).
   - `screened` or `screen-borderline` → `approved` or `rejected` (a new review record).
   - `screen-failed` → `rejected`. `screen-failed` → `approved` only if the human allows it (Q7, X7). Until then, the clip goes up the ladder of ADR-0006 D5.
   - `approved` → `superseded`, with `superseded_by` set to the key of the new entry.
   - `approved` → `withdrawn` (a new review record with verdict `withdraw`).
   - `rejected`, `superseded` and `withdrawn` are final.
4. **Status follows the records.** `approved` needs a last review record with verdict `approve`. `rejected` needs `reject`. `withdrawn` needs `withdraw`.
5. **Approval binds bytes.** In an `approve` record, `master_sha256` equals `master.sha256`. Each value in `rendition_sha256s` equals the SHA-256 of a rendition in the entry. These are the renditions that the speaker heard. A re-check after a format change adds a new `approve` record for the new rendition.
6. **Approval needs an answer.** Each record names a committed batch file and an item in it with the speaker's answer. The record copies the scores of ADR-0006 D4. An agent copies the answer. It never writes a record without a recorded answer ([factory.md](../factory.md) hard rule 7).
7. **No silent regeneration.** The workflow skips every key that has an entry, whatever its status. An approved clip changes only through a new key, a new entry, a new approval and the `superseded` mark on the old entry. A person makes each step in a PR.
8. **Supersede moves every reference.** The PR that marks an entry `superseded` also moves every `audio` element that uses the old key to the new key (validator rule 4.6.6).
9. **Recordings.** `kind: recording` is reserved for a human recording that replaces one clip (ADR-0006 D5 step 5 and D8). Its recipe holds the source file SHA-256 and the consent record ID in place of the model fields, plus the same `post` steps. Do not add recordings until two things are true: the speaker gave the consent of ADR-0006 D8, and the human decided the licence terms for recordings ([plan](../plan.md) section 6, Gate G4). No item needs a recording. If all clips for a text fail, the item ships with no clip (ADR-0006 D5 step 6).
10. **What ships.** The pack build ships a rendition of an `approved` entry only if a current `approve` record names its SHA-256. Other states ship only as the table says.
11. **Entries are kept.** An entry that was ever `approved` is never deleted. An entry that was never approved can be deleted when no content and no `requests.json` use it.

### 7. Render workflow

#### 7.1 Trigger and inputs

1. `workflow_dispatch` on `main`. The workflow file and all scripts come from `main`.
2. Inputs: `pr` (an integer) and `head_sha` (40 hexadecimal characters). The workflow checks both formats first.
3. A `concurrency` group for each PR (`audio-render-<pr>`). A second run for the same PR waits.

#### 7.2 Safe checkout of the PR data

1. Read the PR through the API. Stop if the head repository is not this repository (no forks). Stop if the base is not `main`. Stop if the head is `main`. Stop if the PR head is not `head_sha`.
2. Check out the PR by `head_sha` into a separate data folder, with `persist-credentials: false`.
3. Read only JSON under `content/`. Never run code, scripts or workflow files from the PR.
4. Reject any symbolic link (git mode 120000) in the data folder. Resolve each path, and reject a path that is outside the data folder.
5. Check each `language_id` against `^[a-z]{2,3}$` and the profiles on `main`.
6. Give PR values to shell steps only through `env:`. Never put a `${{ }}` expression with PR data inside a `run:` script.

#### 7.3 Two jobs

One job does not hold all the privileges.

| Job | Holds | Does |
|---|---|---|
| `render` | Environment `audio-render` with `HF_TOKEN`. Permission `contents: read` only. | Collects the requested keys that have no entry. Rebuilds each recipe with the key tool from `main`, from the PR's `text`, `tts_text`, `seed`, preset ID and `language_id` only. Skips and reports a key that does not match the rebuilt recipe. Renders, screens, and writes the files and the new entries. Uploads one workflow artifact for each chunk, with a list of SHA-256 values. |
| `publish` | Permission `contents: write`. No `HF_TOKEN`. | Runs after `render`, also if `render` stopped (`if: always()`). For each chunk artifact, it checks every file against the SHA-256 list. It checks each entry against the entry schema and the profile on `main`. Then it runs the chunk transaction (7.4). |

#### 7.4 Chunk transaction

Each chunk has at most 50 keys. For each chunk, the publish job does these steps in order:

1. Create a draft release.
2. Upload the files.
3. Download each file again and check its size and SHA-256.
4. Publish the release.
5. Commit the new entries and the `stores/` file. The commit changes only JSON files under `content/audio/`.
6. Push the commit to the PR branch as a fast-forward of the last known head. If the branch moved, stop. The release stays, and the next run commits the entries. A run never force-pushes.

A run never commits an entry whose files are not in a published release. A run can make several releases.

#### 7.5 Time budget and screen-only runs

1. The `render` job stops starting new keys after 4.5 hours. This leaves time for the last key and the artifact upload under the 6-hour job limit. At the spike speed, one run renders about 450 keys.
2. Run the workflow again for the rest. Keys that already have entries are skipped.
3. A screen-only run reads `generated` entries, gets their masters by hash, and runs the screening step. It does not run the TTS model.

#### 7.6 Supply chain

1. Install Python packages with `pip install --require-hashes` from a lock file on `main`. The lock file pins the versions of ADR-0006 D1.
2. Pin each GitHub Action to a full commit SHA from the action's own repository.
3. Do not use the Actions cache of any kind in this workflow. PR workflows can read caches. A public copy of the model would go around the gate.
4. Download the Parler model from Hugging Face at the pinned commit. Check the SHA-256 of each file against the list on `main` (ADR-0006 D1 rule 2). Then load it with `local_files_only=True` and `trust_remote_code=False`. Load only `model.safetensors`.
5. The ASR model has PyTorch weights only as a pickle file (`pytorch_model.bin`). Do not unpickle it in the workflow. Convert it once to safetensors from its `flax_model.msgpack` file (msgpack, not pickle), in a job with no secrets. Check the result and record its SHA-256 on `main`. Publish it with its Apache-2.0 licence in an immutable release. The `render` job gets that file and checks its hash.
6. `torch` 2.5.1 (the ADR-0006 D1 pin) has CVE-2025-32434: `torch.load` can run code, also with `weights_only=True`. The rules above avoid `torch.load` on downloaded files. The risk stays if a library calls it internally (X8, residual risk).

#### 7.7 Runner, CI and local runs

1. **Runner.** A GitHub-hosted runner (`ubuntu-latest` for public repositories: 4 CPUs, 16 GB RAM, 14 GB SSD, no cost). The models need about 7 GB of disk. Do not use a self-hosted runner on the NAS. GitHub says that self-hosted runners should almost never be used for public repositories.
2. **CI after the push.** A push with `GITHUB_TOKEN` does not start most workflows. For `pull_request` events, GitHub makes the run, but it waits for approval by a person with write access. So the human (or an agent with write access) approves the CI run on the job's commit. Q4 gives the option of a GitHub App.
3. **Local runs.** A person can run the same scripts on a PC for tests. A local run never uploads files and never writes entries that can merge. Only the publish job publishes audio. This gives one source of provenance.

### 8. Screening step

1. **Signals.** The workflow uses the spike rule ([spike 0001](../spikes/0001-tts.md), "Automatic screening"). Signal A: the character error rate (CER) of the ASR transcript is above 0.5. Signal B: a signal check fails (`very-short`, `low-peak`, `near-silent`, `long-trailing-silence`), or the speech length is outside 0.5 to 2.0 times the predicted length.
2. **Verdict.** A and B: `removed` (status `screen-failed`). A or B only: `borderline` (status `screen-borderline`). Neither: `pass` (status `screened`).
3. **ASR model.** `vasista22/whisper-telugu-medium` at commit `bc8626d162a43fd3c9febcc34c27e5780815014e` (Apache-2.0, not gated), loaded from the converted safetensors file (7.6). It is used in the build only. It never ships.
4. **ASR never approves.** A `pass` verdict does not make a clip `approved`. The spike showed that ASR misses stress errors.
5. **Profile.** The thresholds and the CER method have a name and version (`screen-v1`) in the profile on `main`. The entry records the profile. A new profile applies to new entries only.
6. **Recalibrate.** The spike computed the predicted length (0.19 s for each akshara) from three models. After the first 200 reviewed Parler clips, compute it again from Parler clips only. Compare the verdicts with the speaker's scores. Make a new profile if the result changes. Add a check for speech that is too fast on short words (speaker note on spike item 10 చెయ్యి).
7. **Review order.** The audio review batch lists `screen-borderline` clips first, so the speaker hears the doubtful clips while fresh.

### 9. Secrets and permissions

| Item | Rule |
|---|---|
| Secret | `HF_TOKEN`: a fine-grained Hugging Face token with read access to gated public repositories only. No write access. |
| Account | A Hugging Face account that the project owns, and that accepted the Parler gate. The spike used the owner's personal account. See Q2. |
| Where | GitHub Actions environment `audio-render`. Its deployment branch rule allows `main` only. It has a required reviewer (the human). The secret exists only in this environment. |
| Who sees it | Only the `render` job. Pull request workflows never get it. No workflow uses `pull_request_target`. |
| `render` permissions | `contents: read`. |
| `publish` permissions | `contents: write` (draft release, upload, publish, push to the PR branch). No other permission. No secret. |
| Logs | The jobs never print the token. They do not run `set -x`. They do not upload the Hugging Face cache as an artifact. |
| Rotation | Rotate the token once a year. Rotate it at once if a log or a person may have exposed it. Revoke it on the Hugging Face account. |
| Signing key | The pack signing key stays in its own protected environment ([ADR-0002](0002-offline-storage-and-sync.md) Q2). The render workflow does not sign packs. |

### 10. Pack build

1. For each item in a pack, the build reads the `audio` elements and their entries.
2. It picks the rendition for the pack's encoding profile. It skips entries whose status does not ship (section 6). It ships an item with no clip if no entry ships.
3. It finds each file's release in the `stores/` files. It downloads the file and checks the size and the SHA-256. If a check fails, the build stops.
4. It writes the file into the pack as `audio/<sha256>.<ext>`. It lists the file in the pack manifest `files` ([ADR-0002](0002-offline-storage-and-sync.md)). The same hash in two items gives one file.
5. It does the ADR-0006 D6 duties: it prints the count of clips in each state, the ladder steps used and the items with no audio. It stops if the share of items with no audio is above the ADR-0006 limit.
6. If the pack has Parler audio, its credits file has the Parler credit line ([ADR-0007](0007-content-licence-and-source-use.md) decision 4; ADR-0006 D10).

### 11. Backup and checks

Approved clips are the costly part. Each one holds the speaker's time, and the project cannot make the same bytes again.

1. **Manifest.** It is in git. Every clone is a copy.
2. **Store.** Immutable releases on GitHub.
3. **NAS mirror.** A script runs once each day from the NAS task scheduler, like the database backup ([ADR-0005](0005-hosting-deployment-and-tls.md) section 5).
   - It runs as its own NAS user, with write access only to the mirror folder.
   - It reads the `stores/` files on `main`. It downloads each missing file.
   - It checks that each file name is a SHA-256 value from the manifest, and that the file matches it. It refuses a file larger than 20 MB.
   - It never deletes a file of an approved entry.
   - The mirror folder goes into the off-NAS second copy (ADR-0005 section 5, row "Second copy"). The files are public, so encryption is not necessary.
4. **Model files.** ADR-0006 D1 rule 3 says to keep the files of the pinned commit. Keep them in a separate NAS folder that is not shared on the network, checked against the same SHA-256 list. They go into the off-NAS copy. Never publish them. If AI4Bharat removes access (ADR-0006 RR3), the render workflow stops. A follow-up decision then gives it a private path to the kept copy. Approved clips are not affected.
5. **Check job.** A weekly CI job on `main` checks that every file in the `stores/` files exists in its release with the correct size and SHA-256. If one is missing or wrong, the job fails and GitHub tells the owner.
6. **Restore.** The human makes a draft release in the GitHub web interface and attaches the lost files from the NAS mirror. The NAS gets no GitHub credentials. Then the human starts a restore workflow on `main`, behind the same required reviewer, with the draft's tag as input. The workflow checks each file name and SHA-256 against the manifest. It publishes the draft as an immutable release and writes a new `stores/` file in a PR. The entries do not change, so approvals stay valid.
7. **Loss of GitHub.** The NAS mirror and any clone hold everything. A new backend needs a new kind of `stores/` file and a copy of the files.

### 12. Migration

1. **Forward.** No product audio exists yet. The first workflow run makes the first releases and entries. The spike files in `spikes/tts/samples/` stay where they are. They are not entries.
2. **Back.** To stop using releases, copy the files to the new store. Then write new `stores/` files in one PR. Turn off the old store only after the check job passes. No step deletes data before the copy is checked.
3. **Key version.** A new `key_version` applies to new entries only. Old entries keep their keys.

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

### Manifest layout

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. One JSON file for each entry, plus one file for each release (chosen)** | No git conflicts between branches. Clean diffs. A store move does not touch entries. | Thousands of small files. |
| B. One JSON file for each language | One file to read. | Every render PR and every review PR changes the same file. Conflicts in parallel PRs. |
| C. JSON Lines, sorted by key | One file; one line for each entry. | Git reports a conflict when two branches change lines next to each other. Lines are long and hard to review. |

### Where the render workflow runs

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. GitHub-hosted runner, two jobs, code and settings from `main`, data from the PR (chosen)** | No cost. Clean machine. The token stays with reviewed code. The job with write access has no token. | 6-hour limit, so batches. The CI run on the job's commit waits for approval. |
| B. One job with all privileges | Simpler workflow. | A fault in the model or the renderer can use the write token. |
| C. Self-hosted runner on the NAS | Faster machine possible. Model stays cached. | GitHub advises against self-hosted runners on public repositories. A PR can run code on the NAS. |
| D. Human runs it on a PC and uploads | No CI work. | Human time for each batch. A personal machine holds the upload credentials. Provenance depends on the person. |

## Consequences

- **Good:**
  - The repository holds no product audio. Clones stay small.
  - An approved clip cannot change without a visible PR, a new entry and a new approval.
  - A new PyTorch, model library or encoder version does not start a mass render.
  - A format change (for example the AAC fallback of ADR-0006 D7 rule 3) reuses the approved masters.
  - The pack build checks every file by hash. A changed store cannot change the audio that users hear.
  - Forks can build packs from the public releases with no account.
  - A PR cannot choose the code, model or settings that run next to the token.
  - Text changes merge without waiting for audio.
- **Bad:**
  - The project depends on GitHub for the store. The NAS mirror and the check job reduce this risk.
  - The Releases page fills with data releases (one for each chunk of 50 keys).
  - A large batch needs several workflow runs.
  - A person must approve the CI run on the job's commit.
  - The project cannot make an approved clip again from its recipe. If the store and the mirror are both lost, the approvals are lost.
  - The human approves each render run (environment reviewer).
  - A new preset must merge to `main` before a PR can use it.
  - Until X1 to X8 are done, parts of this ADR cannot be built.
- **Follow-up** (create beads when the human accepts this ADR):
  - Key tool, RFC 8785 key function and `content/audio/key-vectors.json`.
  - Audio validator rules in section 4 (with bead OtherTongue-i3w.7). X1 to X4 go to bead OtherTongue-i3w.7.
  - X5 to X8 go to bead OtherTongue-i3w.5.
  - Render workflow (two jobs) and scripts in `tools/tts/` (production version of `spikes/tts/generate.py`), with the screening step, the lock file and the profile.
  - One-time conversion of the ASR weights to safetensors.
  - Human: turn on immutable releases; create the `audio-render` environment and `HF_TOKEN` (Q2).
  - Audio review bundle for the speaker. It shows each clip's SHA-256 and writes it into the results, so a review record names the bytes heard.
  - NAS mirror script, weekly check job and restore workflow. Add them to `docs/operations.md` (bead OtherTongue-tqm.1).
  - Clean-up jobs for old drafts and unused releases.
  - Recalibrate the screening profile after 200 reviewed Parler clips.
  - Update the "TTS" row in [docs/plan.md](../plan.md) section 1: a separate workflow renders and caches audio; the build does not make it.

## Residual risks

| # | Risk | Mitigation |
|---|---|---|
| R1 | `torch` 2.5.1 has CVE-2025-32434. A library can call `torch.load` on a downloaded file. | Only hash-checked files from pinned commits. Safetensors only. No secret in the job that writes. X8 asks ADR-0006 to move the pin. |
| R2 | A person with write access deletes an audio release. | NAS mirror, weekly check job, restore workflow. |
| R3 | GitHub changes release limits or prices. | The store is replaceable through `stores/` files. See "Revisit when". |

## Questions for the human

| # | Question | Recommendation |
|---|---|---|
| Q1 | Where do the audio files live? | A: immutable GitHub release assets, with the NAS mirror as the second copy. |
| Q2 | Which Hugging Face account gives the CI token? ADR-0006 Q6 asks if a project account is wanted at all. | For CI, yes. Make a project-owned Hugging Face account. Accept the Parler gate there. Use a fine-grained read token from it. A token from the personal account in CI ties a personal account to the project's automation. |
| Q3 | Keep the private copy of the model files (ADR-0006 D1 rule 3) on the NAS, as section 11 says? | Yes. Keep it in a separate, private folder and in the off-NAS copy. Never publish it. |
| Q4 | How does the publish job push to the PR branch? | Start with `GITHUB_TOKEN`, and approve the waiting CI run by hand. Move to a GitHub App token with `contents: write` on this repository only, if the manual step costs too much time. |
| Q5 | Keep lossless masters? | Yes. They cost about 250 MB for 3 000 clips. A format change (ADR-0006 D7 rule 3) then needs only a short re-check of the same speech, not a new render and a full review. |
| Q6 | Require your approval for each render run (environment reviewer)? Give agents a separate bot identity? | Yes to both. The approval is one click for each run, as for the signing environment in ADR-0002 Q2. Agents start runs with a separate bot identity, not your account. Then GitHub does not let an agent approve its own run. |
| Q7 | Can the speaker overrule the screening and approve a `screen-failed` clip (X7)? | Yes. The spike copied removed clips to you for listening, and the speaker is the authority. ADR-0006 D5 currently sends these clips up the ladder instead. |

## Revisit when

- GitHub changes the release limits, removes immutable releases, or charges for release storage or bandwidth.
- The store holds more than 50 000 files, or the Releases page clutter causes problems.
- A weekly batch needs more than three workflow runs.
- The project moves to a model that gives the same bytes on every machine. Then approval could bind the key.
- The human allows contributed recordings (Gate G4).
- The project hosts its own object storage for other reasons.

## Sources checked

| Source | Status |
|---|---|
| [GitHub Docs: About releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases): up to 1 000 assets in one release, each file under 2 GiB, no total size or bandwidth limit, people with write access manage releases | checked by opening the page, 2026-12-06 |
| [GitHub Docs: Immutable releases](https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases): assets cannot change or be deleted, tags cannot move, drafts are not immutable, a deleted release frees its tag for deletion but not for reuse | checked by opening the page, 2026-12-06 |
| [GitHub changelog: Immutable releases are now generally available](https://github.blog/changelog/2025-10-28-immutable-releases-are-now-generally-available/): GA on 2025-10-28 | checked by opening the page, 2026-12-06 |
| [GitHub Docs: Git LFS billing](https://docs.github.com/en/billing/concepts/product-billing/git-lfs): 10 GiB storage and 10 GiB bandwidth on GitHub Free; the owner pays for clones, forks and Actions downloads | checked by opening the page, 2026-12-06 |
| [GitHub Docs: GitHub-hosted runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners): 4 CPUs, 16 GB RAM, 14 GB SSD for public repositories | checked by opening the page, 2026-12-06 |
| [GitHub Docs: Actions limits](https://docs.github.com/en/actions/reference/limits): 6 hours for each job | checked by opening the page, 2026-12-06 |
| [GitHub Docs: Secure use reference](https://docs.github.com/en/actions/reference/security/secure-use): self-hosted runners should almost never be used for public repositories; pin actions to full commit SHAs; pass untrusted values through environment variables | checked by opening the page, 2026-12-06 |
| [GitHub Docs: Triggering a workflow](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow): `GITHUB_TOKEN` events do not start runs, except `workflow_dispatch`, `repository_dispatch`, and `pull_request` runs that wait for approval | checked by opening the page, 2026-12-06 |
| Hugging Face API file lists for `ai4bharat/indic-parler-tts` (commit `660bc53…`: `model.safetensors`) and `vasista22/whisper-telugu-medium` (commit `bc8626d…`: `pytorch_model.bin`, `flax_model.msgpack`) | checked through the public API, 2026-12-06 |
| [Spike 0001](../spikes/0001-tts.md), [spikes/tts/samples/screening.md](../../spikes/tts/samples/screening.md), `spikes/tts/generate.py`; ADR-0006 (PR #38) and ADR-0008 (PR #39) drafts | read 2026-12-06 |
