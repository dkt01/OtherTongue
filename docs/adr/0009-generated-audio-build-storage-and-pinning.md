# ADR-0009: Generated audio: build, storage and pinning

- **Status:** Proposed
- **Date:** 2026-12-06
- **Deciders:** Project owner (human approver); architect-backend
- **Bead:** OtherTongue-i3w.1

## Context

Other Tongue ships Telugu audio for each word, example and lesson line. The audio comes from a text-to-speech (TTS) model, not from human recordings ([plan](../plan.md) section 1, row "TTS"). The human chose Indic Parler-TTS as the build-time model on 2026-12-05 ([spike 0001](../spikes/0001-tts.md), "Decision"). [ADR-0006](0006-tts-model-credits-and-clip-replacement.md) (bead OtherTongue-i3w.5, written in parallel) records the model, the voice, the encoding profile, the credit line and how a reviewer replaces a bad clip. This ADR records how the audio files are made, where they are stored, how the project pins them, and how a native-speaker approval stays attached to them.

These are the forces:

1. **Audio files are not source code.** The human said on 2026-12-05 that audio samples look like build artifacts and must not live in the repository. The spike audio (about 200 KB in `spikes/tts/samples/`) stays as evidence for the TTS decision.
2. **Generation is slow.** Parler took a mean of 12 s for each clip (maximum 39 s) on 4 CPU threads. The ASR screening model took about 22 s for each clip (1 787 s for 81 clips). One render of all content for each build is not possible. A render of 1 000 clips takes about 9 hours.
3. **Generation is not exactly repeatable.** The spike sets a fixed seed, so the same machine gives the same audio. A different CPU, PyTorch version or `ffmpeg` version can give different bytes. So the project cannot rebuild an approved clip from its inputs. The bytes themselves must be kept.
4. **Native review is the scarce resource.** The native speaker reviews about once a week ([plan](../plan.md) header). The ASR screening missed stress errors that the speaker heard (spike 0001, Parler 03 అక్క and 11 కళ్ళు). An approval is valid only for the exact bytes that the speaker heard. A silent regeneration would throw away that approval without anyone noticing.
5. **Content packs need hashes.** [ADR-0002](0002-offline-storage-and-sync.md) lists each audio file in the signed pack manifest with its `byteLength` and `sha256`. The app checks each file before it uses it.
6. **The model is gated.** The Parler download needs a Hugging Face login that accepted the gate conditions. CI needs a token for it. ADR-0006 D11 read the gate: it shares the username and email, and adds no limit on outputs or commercial use. AI4Bharat can remove access at any time (ADR-0006 RR3).
7. **TTS must not depend on recordings.** Every item must have a TTS path. A human recording is an optional replacement for one item. Nothing needs one.
8. **Operation is simple, on one NAS.** One person runs the system ([ADR-0005](0005-hosting-deployment-and-tls.md)). The priorities are security, correctness, data integrity, simple operation, performance, then scale.
9. **Size is small.** [ADR-0002](0002-offline-storage-and-sync.md) estimates about 14 MiB of Opus audio for 3 000 clips. Lossless masters (see "Masters and renditions") add about 250 MB.

## Decision

Make audio in a separate **render job** that renders only new **audio keys**. An audio key is a hash of everything that goes into one clip. Store the audio files outside git, as assets of **immutable GitHub releases**, named by their SHA-256. Commit a **manifest** in `content/audio/` that maps each key to the file hashes, the screening result and the approval. A native approval attaches to the SHA-256 of the exact files. The render job never renders a key that the manifest already has. The pack build reads the manifest and fetches the files by hash. A NAS mirror keeps a second copy.

### Sources of each decision

"Proposed" means that this ADR proposes it. The human accepts or changes it with this ADR.

| # | Decision | Source |
|---|---|---|
| D1 | Audio files do not go into git (except the spike evidence) | Human, 2026-12-05 (bead description) |
| D2 | Content-addressed cache keyed by a hash of the text, model, model revision, voice and parameters; a separate job renders only new keys; a committed manifest with key, file hash and approval status; packs fetch by manifest | Human, 2026-12-05 (bead description, as options to decide); Proposed (details) |
| D3 | Approval attaches to exact audio bytes. Approved clips are never regenerated silently. | Human, 2026-12-05 (bead description) |
| D4 | Automatic screening (ASR round trip and signal checks) runs in the render job. A clip is removed only if two signals agree. ASR alone never accepts a clip. | [Spike 0001](../spikes/0001-tts.md), "Automatic screening"; ADR-0006 |
| D5 | Indic Parler-TTS is the model; the credit line ships with its audio | Human, 2026-12-05 ([spike 0001](../spikes/0001-tts.md), "Decision"; [ADR-0007](0007-content-licence-and-source-use.md) decision 4) |
| D6 | A reviewer can regenerate or replace one clip (new seed, other speaker description, or a human recording) | Human, 2026-12-05 ([spike 0001](../spikes/0001-tts.md), "Decision"); ADR-0006 gives the rules. This ADR gives the data path. |
| D7 | Storage in immutable GitHub releases, lossless masters, the manifest layout, the render workflow and its secrets, the NAS mirror (sections below) | Proposed |

### Scope

| Topic | Where |
|---|---|
| Model, voice, speaker description, encoding profiles, credit line, device voice fallback, maximum share of low clips, the replacement options a reviewer can choose | [ADR-0006](0006-tts-model-credits-and-clip-replacement.md) |
| Where `audio[]` sits in a content item, and which text fields have audio | Content schema ADR (bead OtherTongue-i3w.7). `audio[]` holds keys from this manifest. |
| Pack manifest, signature, audio cache on the device | [ADR-0002](0002-offline-storage-and-sync.md) |
| Licence of the audio | [ADR-0007](0007-content-licence-and-source-use.md) |
| Audio key, manifest, render job, screening step, storage, approval binding, secrets for the gated model, backup | This ADR |

This ADR adds no API endpoint and no database table. Audio reaches the app only inside content packs. If a later feature stores audio data in PostgreSQL, its tables get a `language_id` column.

### 1. Audio key

An audio key names one recipe: the inputs that make one clip.

1. **Recipe.** A JSON object with these fields. Every field is required. Only `ttsText` can be `null`.

   | Field | Content |
   |---|---|
   | `keyVersion` | `1`. A change to the key rules increments it. |
   | `languageId` | Language of the text, for example `te`. |
   | `kind` | `tts`. `recording` is reserved (section 6, rule 7). |
   | `text` | The exact display text of the content field, in NFC. The validator compares it with the content (section 4). |
   | `ttsText` | The synthesis-text hint of ADR-0006 D5 step 4, in NFC, or `null` if the item has none. |
   | `textPrep` | Name and version of the preparation rule, for example `te-final-stop-v1` (the spike adds a full stop to a bare word). It applies to `ttsText` if set, otherwise to `text`. |
   | `engine` | `parler-tts` |
   | `model` | `repo` and the full 40-character `revision` commit. A branch name is not allowed. |
   | `runtime` | The pinned library commit and runtime versions of ADR-0006 D1 (`parler-tts` commit, Python, `torch`, `transformers`). The render job stops if the installed versions are different. |
   | `voice` | The preset ID of ADR-0006 D2 (for example `te-lalitha-v1`), with its `speaker` and full `description` text. The validator checks that the text equals the preset. |
   | `seed` | Integer seed. The default is `0` (ADR-0006 D3). |
   | `generation` | Every argument that the renderer passes to the model's generate call, with its value. The renderer does not rely on library defaults. |
   | `post` | Names and versions of the steps after synthesis: the trim rule (the spike rule is `trim-40db-100ms-v1`), the loudness rule of ADR-0006 D7, and the master format (`flac-16-v1`). |

2. **Key.** The key is the lowercase hex SHA-256 of the recipe in RFC 8785 (JSON Canonicalization Scheme) form. It has 64 characters and matches `^[a-f0-9]{64}$`.
3. **Inputs and the key.** ADR-0006 D3 lists the inputs that define a clip. All of them are in the recipe, except the encoder settings. The encoder settings belong to the rendition (section 2), because the same master can have more than one encoding over time. The CPU type and the `ffmpeg` build are not pinned. The manifest records them as provenance (`rendered.toolchain`).
4. **Test vectors.** `content/audio/key-vectors.json` holds recipes with their expected keys. Every tool that computes a key (the key tool, the validator, the render job) must pass these vectors in CI.
5. **Same text, same audio.** Two items with the same text and the same recipe share one key and one clip. This is correct: the same text sounds the same.

### 2. Masters and renditions

1. **Master.** The render job writes the trimmed waveform as FLAC, 16-bit, mono, at the model's sample rate. The master is the clip of record. **An approval attaches to the master's SHA-256** (section 6).
2. **Rendition.** A file that the app plays, made from the master with the encoding profile of ADR-0006 D7: Opus in WebM, mono, 48 kHz, 32 kbit/s, `-application voip`, no metadata (proposed profile name `webm-opus-32k-v1`). The pack manifest of ADR-0002 lists the rendition with its SHA-256. ADR-0006 allows one format at a time.
3. **Why keep masters.** ADR-0006 D7 rule 3 switches the format to AAC if the iPhone test fails. With masters, the job makes the new renditions from the stored masters. It does not run the model again, so the speech stays the same. The speaker then does the short re-check that ADR-0006 asks for. Without masters, every clip would need a new render, new screening and a full review, and the bytes of the approved speech would be lost.
4. **Profile change.** A new or changed encoding profile needs an ADR-0006 change that the human approves. The render job then adds a rendition to each entry. It never removes a rendition that an approval names (section 6).

### 3. Manifest

1. **Location.** `content/audio/<languageId>/entries/<first 2 characters of the key>/<key>.json`. One file for each entry. The validator checks the key against `^[a-f0-9]{64}$` before it uses it in a path.
2. **One file for each entry** means that two branches that add or change different entries never conflict in git. The files are small (about 1.5 KB). 3 000 clips give about 4.5 MB of text.
3. **Format.** JSON, UTF-8, LF line endings, 2-space indent, keys in a fixed order. The validator rejects any other form, so diffs stay clean.
4. **Entry fields.** Example (the hash values are shortened here for reading; real values have 64 characters):

   ```json
   {
     "key": "3f9c…",
     "recipe": {
       "keyVersion": 1,
       "languageId": "te",
       "kind": "tts",
       "text": "అమ్మ",
       "ttsText": null,
       "textPrep": "te-final-stop-v1",
       "engine": "parler-tts",
       "model": { "repo": "ai4bharat/indic-parler-tts", "revision": "660bc53c64ae83150613264111708a0465211237" },
       "runtime": { "parler-tts": "d108732cd57788ec86bc857d99a6cabd66663d68", "python": "3.11", "torch": "2.5.1", "transformers": "4.46.1" },
       "voice": { "preset": "te-lalitha-v1", "speaker": "Lalitha", "description": "Lalitha speaks at a moderate pace with a clear, natural voice. …" },
       "seed": 0,
       "generation": { "<argument>": "<value>" },
       "post": { "trim": "trim-40db-100ms-v1", "loudness": "<ADR-0006 D7 rule name>", "master": "flac-16-v1" }
     },
     "master": { "sha256": "a41b…", "bytes": 52114, "durationMs": 960, "sampleRate": 44100, "store": "gh-release:audio-te-20261220-1" },
     "renditions": [
       { "profile": "webm-opus-32k-v1", "sha256": "77d0…", "bytes": 3120, "store": "gh-release:audio-te-20261220-1" }
     ],
     "rendered": {
       "date": "2026-12-20",
       "renderer": "<commit of main that ran the job>",
       "toolchain": { "ffmpeg": "x.y", "arch": "x86_64" }
     },
     "screening": {
       "profile": "screen-v1",
       "asr": { "repo": "vasista22/whisper-telugu-medium", "revision": "bc8626d162a43fd3c9febcc34c27e5780815014e" },
       "transcript": "అమ్మ",
       "cer": 0.0,
       "flags": [],
       "verdict": "pass"
     },
     "status": "approved",
     "approval": {
       "reviewer": "ns-1",
       "batch": "content/review/2026-12-27-audio-batch-1.md",
       "item": "AU-001",
       "date": "2026-12-27",
       "masterSha256": "a41b…",
       "renditionSha256s": ["77d0…"]
     }
   }
   ```

5. **`store`.** The location of a file: a backend prefix and a name. Now the only backend is `gh-release:<tag>` (section 5). A move to another backend copies the files and rewrites this field. The SHA-256 does not change.
6. **`reviewer`** is a role ID such as `ns-1`, never a name ([ADR-0007](0007-content-licence-and-source-use.md) section 5).
7. **Default recipe.** `content/audio/<languageId>/recipe.json` holds the recipe fields for new clips (all fields except `text`). ADR-0006 sets its values.
8. **Overrides.** `content/audio/<languageId>/overrides.json` maps an exact NFC text to changed recipe fields, for example a new seed or another speaker description. A reviewer uses it to regenerate one clip (D6).

### 4. From content to audio

1. **Key tool.** A small tool (no model, no network) reads the content, the default recipe and the overrides. For each text field that needs audio and has no valid key, it computes the key and writes it into `audio[]`. Agents and the human run it before they push.
2. **Sticky keys.** The key tool never changes a key in `audio[]` while the manifest entry for that key has the same text as the content field. A change to the default recipe (for example a new model revision) applies to new and changed text only. To move old content to a new recipe, a person makes an explicit PR. This stops a mass regeneration that would discard approvals.
3. **Changed text.** If the text of a field changes, its old key no longer matches. The key tool gives it a new key. The new key needs a render, screening and a new approval.
4. **Regenerate one clip.** ADR-0006 D5 gives the replacement ladder. For a new seed or another preset, the reviewer adds an override for the text. For a synthesis-text hint, the reviewer sets `ttsText` in the content item. Then the reviewer runs the key tool with `--regenerate <item id>`. The item gets a new key. The old entry stays. For ladder step 2 (seeds 1 to 4), the key tool writes one key for each seed into `content/audio/<languageId>/requests.json`. The render job renders them, and the speaker hears the candidates side by side. Then `audio[]` gets the chosen key, and the request list loses the others.
5. **Validator rules** (in the content-schema CI job of bead OtherTongue-i3w.7):
   1. Every key in `audio[]` has a manifest entry.
   2. The entry's `recipe.text` equals the content field text, byte for byte, and its `languageId` equals the item's language.
   3. The key equals the hash of the entry's recipe.
   4. Every text is NFC.
   5. The status rules in section 6 hold, compared with the base branch.
   6. No file with the extension `.opus`, `.ogg`, `.flac`, `.wav`, `.mp3` or `.m4a` exists outside `spikes/`. (D1)
6. **Main is complete.** Rule 5.1 means that a PR with new text cannot merge until the render job has rendered its keys. So `main` never refers to a missing clip.

### 5. Storage: immutable GitHub releases

1. **Releases.** Each run of the render job creates one GitHub release for each language, with the tag `audio-<languageId>-<YYYYMMDD>-<n>`. The job creates the release as a draft, uploads all files, and then publishes it. The release is not marked "latest". Its notes say "Audio store. Data only. See ADR-0009."
2. **Immutable.** The repository setting "immutable releases" must be on. After publication, nobody can add, change or delete the files of the release, and its tag cannot move. (GitHub made this feature generally available on 2025-10-28.) A person with admin rights can still delete a whole release. The mirror and the check job (section 8) cover that risk.
3. **File names.** `<sha256>.flac` for masters and `<sha256>.<ext>` for renditions (for example `.opus`). The name is the hash, so a file checks itself.
4. **Limits.** GitHub allows up to 1 000 assets in one release. Each file must be smaller than 2 GiB. GitHub sets no total size or bandwidth limit for releases. The job puts at most 900 files in one release. If a run has more, it makes the next release (`-<n+1>`).
5. **Public.** Release assets of a public repository are public. This is correct: the text is public on its branch, and the audio is CC BY-SA 4.0 content ([ADR-0007](0007-content-licence-and-source-use.md)). Forks can download the files with no account.
6. **Clean-up.** A run for a PR that never merges leaves a release that nothing refers to. A monthly clean-up job lists the audio releases. It deletes a release only if all of these are true: no entry on `main` names it, no open PR names it, and it is older than 30 days. It never deletes a release that holds an approved file.

### 6. Status and approval rules

Each entry has one status. The first five are the clip states of ADR-0006 D4. ADR-0006 decides their meaning, the approval bars and which states ship. This ADR adds `superseded`, because an approved clip must be replaceable without deleting its record.

| Status | Meaning (summary of ADR-0006 D4) | Ships in a pack |
|---|---|---|
| `generated` | Rendered, not screened yet (for example, the screening step failed to run). | No |
| `screen-failed` | Screening removed it (two signals agree). | No |
| `screened` | Screening found no two-signal failure. The entry keeps the verdict `pass` or `borderline`. | ADR-0006 D4 and its Q2 (dictionary only, never in a lesson) |
| `approved` | The native speaker approved the exact master and rendition. | Yes |
| `rejected` | The native speaker rejected it. | No |
| `superseded` | Was approved. A person replaced it with another entry for the same text. | No |

Rules (the validator checks them against the base branch):

1. **Immutable fields.** After an entry exists, its `key`, `recipe`, `master`, `rendered` and `screening` never change. The job adds `renditions`; it never removes or changes one. One exception: the job can add `screening` to a `generated` entry.
2. **Allowed changes of status.** `generated` → `screened` or `screen-failed`. `screened` → `approved` or `rejected`. `screen-failed` → `approved` or `rejected` (the speaker can overrule the screening). `approved` → `superseded`, with `supersededBy` set to the key of the new entry. `rejected` and `superseded` are final.
3. **Approval binds bytes.** `approval.masterSha256` must equal `master.sha256`. Each value in `approval.renditionSha256s` must equal the SHA-256 of a rendition in the entry. These are the renditions that the reviewer heard. A re-check after a format change (section 2) adds a value.
4. **Approval needs a record.** `approval.batch` names a committed review file, and `approval.item` names an item in it with the speaker's answer. An agent copies the answer. It never sets `approved` without a recorded answer ([factory.md](../factory.md) hard rule 7).
5. **No silent regeneration.** The render job skips every key that has an entry, whatever its status. An approved clip changes only through a new key, a new entry, a new approval and the `superseded` mark on the old entry. A person must make each of these steps in a PR.
6. **What ships.** The pack build ships a rendition of an `approved` entry only if its SHA-256 is in `approval.renditionSha256s`. Other states ship only as ADR-0006 D4 allows.
7. **Recordings.** `kind: recording` is reserved for a human recording that replaces one clip (ADR-0006 D5 step 5 and D8). Its recipe holds the source file's SHA-256 and the consent record ID in place of the model fields, plus the same `post` steps. Do not add recordings until the speaker gives the consent of ADR-0006 D8 and the human decides the licence terms for recordings ([plan](../plan.md) section 6, Gate G4). No item needs a recording: if all clips for a text fail, the item ships with no clip (ADR-0006 D5 step 6).
8. **Entries are kept.** An entry that was ever `approved` is never deleted. An entry that was never approved can be deleted when no content refers to it.

### 7. Render job

1. **Trigger.** `workflow_dispatch` on `main`, with one input: the PR number. The human (or an agent with the human's permission) starts it after the key tool has added keys to a PR.
2. **Code from `main` only.** The workflow and the render scripts run from `main`. The job checks out the PR branch into a separate folder as **data only**. It never runs code, scripts or workflow files from the PR branch. So a change on a PR branch cannot read the secrets. The job refuses a PR from a fork and refuses `main` as the target.
3. **Steps.**
   1. Read the PR branch. Collect the keys in `audio[]` and in `requests.json` that have no manifest entry.
   2. Download the model and the ASR model at their pinned revisions.
   3. For each new key: synthesize, trim, write the master, make the renditions, run the signal checks and the ASR round trip, and set the verdict and the status (`screened` or `screen-failed`). If screening cannot run, the status is `generated`.
   4. Create the draft release, upload the files, check the upload against the local SHA-256, and publish the release.
   5. Write the manifest entries. Push one commit to the PR branch.
4. **Batches.** At most 300 new keys in one run (an estimate of about 3 hours on a 4-CPU runner, below the 6-hour limit). The job pushes its commit after each 50 keys, so a stopped run loses little work. Run the job again for the rest.
5. **Runner.** A GitHub-hosted runner (`ubuntu-latest`: 4 CPUs, 16 GB RAM, 14 GB SSD for public repositories, no cost). The models need about 7 GB of disk. Do not use a self-hosted runner on the NAS: GitHub warns against self-hosted runners for public repositories.
6. **CI after the push.** A push with `GITHUB_TOKEN` does not start new workflow runs. So the PR's CI does not run on the job's commit by itself. The agent or the human starts it (for example with the next commit or a re-run). Open question Q4 gives an option with a GitHub App.
7. **Local runs.** A person can run the same scripts on a PC for tests. A local run never uploads files and never writes manifest entries that can merge. Only the render job publishes audio. This gives one source of provenance.

### 8. Screening step

1. **Signals.** The job uses the spike rule ([spike 0001](../spikes/0001-tts.md), "Automatic screening"). Signal A: character error rate (CER) of the ASR transcript above 0.5. Signal B: a signal check fails (`very-short`, `low-peak`, `near-silent`, `long-trailing-silence`), or the speech length is outside 0.5 to 2.0 times the predicted length.
2. **Verdict.** A and B: `removed` (status `screen-failed`). A or B only: `borderline` (status `screened`). Neither: `pass` (status `screened`).
3. **ASR model.** `vasista22/whisper-telugu-medium` at commit `bc8626d162a43fd3c9febcc34c27e5780815014e` (Apache-2.0, not gated). It is used in the build only. It never ships.
4. **ASR never approves.** A `pass` verdict does not make a clip `approved`. The spike showed that ASR misses stress errors.
5. **Profile.** The thresholds and the CER method have a name and version (`screen-v1`). The entry records the profile. A new profile applies to new entries only.
6. **Recalibrate.** The spike computed the predicted length (0.19 s for each akshara) from three models. After the first 200 reviewed Parler clips, compute it again from Parler clips only and compare the verdicts with the speaker's scores. Make a new profile if the result changes. Add a check for speech that is too fast on short words (speaker note on spike item 10 చెయ్యి).
7. **Review order.** The audio review batch lists `borderline` and `screen-failed` clips first, so the speaker hears the doubtful clips while fresh.

### 9. Secrets for the gated model

| Item | Rule |
|---|---|
| Secret | `HF_TOKEN`: a fine-grained Hugging Face token with read access to gated public repositories only. No write access. |
| Account | A Hugging Face account that the project owns, and that accepted the Parler gate. The spike used the owner's personal account. Open question Q2. |
| Where | A GitHub Actions environment `audio-render`. Its deployment branch rule allows `main` only. It has a required reviewer (the human). The secret exists only in this environment. |
| Who sees it | Only the render job. Pull request workflows never get it. No workflow uses `pull_request_target`. |
| Job permissions | `contents: write` (release and push to the PR branch). No other permission. |
| Logs | The job never prints the token. It does not run `set -x`. It does not upload the Hugging Face cache as an artifact. |
| Model files | The job downloads the model from Hugging Face at the pinned commit in each run, and checks the SHA-256 of each file against the list that ADR-0006 D1 rule 2 records. It does not put the model files in the Actions cache: PR workflows can read that cache, and a public copy would go around the gate. |
| Rotation | Rotate the token once a year, and at once if a log or a person may have exposed it. Revoke it on the Hugging Face account. |
| Signing key | The pack signing key stays in its own protected environment ([ADR-0002](0002-offline-storage-and-sync.md) Q2). The render job does not sign packs. |

### 10. Pack build

1. For each item in a pack, the build reads the keys in `audio[]` and the manifest entries.
2. It picks the rendition for the pack's encoding profile. It skips entries whose status does not ship (section 6).
3. It downloads each file by its `store` and checks the size and the SHA-256. If a check fails, the build stops.
4. It writes the file into the pack as `audio/<sha256>.<ext>` and lists it in the pack manifest `files` ([ADR-0002](0002-offline-storage-and-sync.md)). The same hash in two items gives one file.
5. If the pack has Parler audio, its credits file has the Parler credit line ([ADR-0007](0007-content-licence-and-source-use.md) decision 4).

### 11. Backup and checks

Approved clips are the costly part: each one holds the speaker's time, and the project cannot make the same bytes again.

1. **Manifest.** It is in git. Every clone is a copy.
2. **Store.** Immutable releases on GitHub.
3. **NAS mirror.** A script runs once each day from the NAS task scheduler, like the database backup ([ADR-0005](0005-hosting-deployment-and-tls.md) section 5). It reads the manifests on `main`, downloads each missing file into a NAS folder, and checks each SHA-256. It never deletes a file that an approved entry names. The folder goes into the off-NAS second copy of ADR-0005 (Q5). The files are public, so encryption is not necessary. The mirror can share the encrypted backup path.
4. **Check job.** A weekly CI job on `main` checks that every file that the manifests name exists in its store with the correct size and SHA-256. If one is missing or wrong, the job fails and GitHub notifies the owner.
5. **Restore.** If a release is lost, a restore script uploads the files from the NAS mirror into a new immutable release and rewrites the `store` fields in one PR. The SHA-256 values do not change, so approvals stay valid.
6. **Loss of GitHub.** The NAS mirror and any clone hold everything. A new backend needs a new `store` prefix and a copy of the files.
7. **Model files.** ADR-0006 D1 rule 3 says to keep the files of the pinned commit. Keep them in a private NAS folder that is not shared on the network, next to the audio mirror, checked against the same SHA-256 list. They go into the off-NAS second copy. Never publish them. If AI4Bharat removes access (ADR-0006 RR3), the render job stops. A follow-up decision then gives the job a private path to the kept copy. Approved clips are not affected.

### 12. Migration

1. **Forward.** No product audio exists yet. The first render job run creates the first releases and entries. The spike files in `spikes/tts/samples/` stay where they are. They are not entries.
2. **Back.** To stop using releases, copy the files to the new store with the restore script, rewrite `store` in one PR, and turn off the old store after the check job passes. No step deletes data before the copy is checked.
3. **Key version.** A new `keyVersion` applies to new entries only. Old entries keep their keys.

## Options considered

### Where the audio files live

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Immutable GitHub release assets, named by SHA-256 (chosen)** | No cost; no total size or bandwidth limit. CI reaches it with `GITHUB_TOKEN`; no new account or secret. Immutable after publication. Forks download with no account. Not in the git history, so clones stay small. | Up to 1 000 files in one release, so many releases over time. Releases page fills with data releases. An admin can still delete a whole release. Depends on GitHub; the NAS mirror is the fallback. |
| B. Git LFS on GitHub | Files follow commits. Familiar `git` workflow. | Free plan: 10 GiB storage and 10 GiB bandwidth each month, then metered billing. Each clone and each CI checkout with LFS counts against the owner's bandwidth: with masters (about 250 MB) that is about 40 full downloads a month. Forks use the parent's bandwidth. LFS objects are not immutable. |
| C. Object storage on the NAS (a folder or MinIO, served by Caddy) | Under the owner's control. No third party. | CI cannot reach the NAS without a new inbound path and a new secret. The pack build and the signing key are in CI ([ADR-0002](0002-offline-storage-and-sync.md) Q2), so packs could not build there. The NAS becomes the only copy unless a second copy exists. More to run. |
| D. Hugging Face dataset repository | Made for ML files. Free for public datasets. Versioned. | A second vendor and a write token. The project has no Hugging Face account of its own yet. Not immutable. |
| E. Cloud bucket (for example Backblaze B2 or Cloudflare R2) | Cheap. Object lock is possible. | A new account, billing and two secrets (write for CI, read for forks or a public bucket). More for one person to run. |
| F. Plain files in git | Simplest. | The human rejected it (D1). The history grows with each regeneration and never shrinks. |

### How approval attaches

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. Approval binds the master SHA-256 and the heard rendition SHA-256 (chosen)** | Exact. A format change keeps the approved speech: only a short re-check is needed. | Masters add about 250 MB to the store for 3 000 clips. |
| B. Approval binds the audio key | Simple. | The key names a recipe, not bytes. A re-render on another machine can give other bytes under the same key. This breaks D3. |
| C. Approval binds the rendition only, no masters | Smaller store. | A format change needs a new render, new screening and a full new review of every clip. The approved speech is lost. |

### Manifest layout

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. One JSON file for each entry (chosen)** | No git conflicts between branches. Clean diffs. | Thousands of small files. |
| B. One JSON file for each language | One file to read. | Every render PR and every review PR changes the same file. Conflicts in parallel PRs. |
| C. JSON Lines, sorted by key | One file; one line for each entry. | Git reports a conflict when two branches change near lines. Lines are long and hard to review. |

### Where the render job runs

| Option | Advantages | Disadvantages |
|---|---|---|
| **A. GitHub-hosted runner, code from `main`, data from the PR branch (chosen)** | No cost. Clean machine. Secrets stay with reviewed code. | 6-hour limit, so batches. Pushes with `GITHUB_TOKEN` do not start CI. |
| B. Self-hosted runner on the NAS | Faster machine possible. Model stays cached. | GitHub warns against self-hosted runners on public repositories. A PR could run code on the NAS. |
| C. Human runs it on a PC and uploads | No CI work. | Human time for each batch. A personal machine holds the upload credentials. Provenance depends on the person. |

## Consequences

- **Good:**
  - The repository holds no product audio. Clones stay small.
  - An approved clip cannot change without a visible PR, a new entry and a new approval.
  - A new PyTorch, model library or encoder version does not trigger a mass render.
  - A format change (for example the AAC fallback of ADR-0006 D7 rule 3) reuses the approved masters.
  - The pack build checks every file by hash. A changed store cannot change the audio that users hear.
  - Forks can build packs from the public releases with no account.
  - Gated-model secrets are reachable only from reviewed code on `main`.
- **Bad:**
  - The project depends on GitHub for the store. The NAS mirror and the check job reduce this risk.
  - The Releases page fills with data releases (about one each week while content grows).
  - A PR with new text waits for a render run. A large batch takes several runs.
  - CI does not start by itself after the render job pushes.
  - The project cannot recreate an approved clip from its recipe. Loss of both the store and the mirror loses approvals.
  - The human approves each render run (environment reviewer).
- **Follow-up** (create beads when the human accepts this ADR):
  - Key tool, RFC 8785 key function and `content/audio/key-vectors.json`.
  - Validator rules in section 4 (with bead OtherTongue-i3w.7).
  - Render job workflow and scripts in `tools/tts/` (production version of `spikes/tts/generate.py`), with the screening step.
  - Human: turn on immutable releases; create the `audio-render` environment and `HF_TOKEN` (Q2).
  - Audio review bundle for the speaker. It shows each clip's SHA-256 and writes it into the results, so an approval names the bytes heard.
  - NAS mirror script and the weekly check job. Add both to `docs/operations.md` (bead OtherTongue-tqm.1).
  - Monthly clean-up job for unused releases.
  - Recalibrate the screening profile after 200 reviewed Parler clips.
  - Update the "TTS" row in [docs/plan.md](../plan.md) section 1: audio is rendered by a separate job and cached, not made in each build.

## Questions for the human

| # | Question | Recommendation |
|---|---|---|
| Q1 | Where do the audio files live? | A: immutable GitHub release assets, with the NAS mirror as the second copy. |
| Q2 | Which Hugging Face account gives the CI token? ADR-0006 Q6 asks if a project account is wanted at all. | For CI, yes: make a project-owned Hugging Face account, accept the Parler gate there, and use a fine-grained read token from it. A token from the personal account in CI would tie a personal account to the project's automation. |
| Q3 | Keep the private copy of the model files (ADR-0006 D1 rule 3) on the NAS, as section 11 says? | Yes. Keep it private and in the off-NAS copy. Never publish it. |
| Q4 | How does the render job push to the PR branch? | Start with `GITHUB_TOKEN` and start CI by hand. Move to a GitHub App token with `contents: write` on this repository only, if the manual step costs too much time. |
| Q5 | Keep lossless masters? | Yes. They cost about 250 MB for 3 000 clips. A format change (ADR-0006 D7 rule 3) then needs only a short re-check of the same speech, not a new render and a full review. |
| Q6 | Require your approval for each render run (environment reviewer)? | Yes. It is one click for each run. It matches the signing environment in ADR-0002 Q2. |

## Revisit when

- GitHub changes the release limits, removes immutable releases, or charges for release storage or bandwidth.
- The store holds more than 50 000 files, or the Releases page clutter causes problems.
- A render run of the weekly batch does not fit in the 6-hour job limit.
- The project moves to a model that renders the same bytes on every machine. Then approval could bind the key.
- The human allows contributed recordings (Gate G4).
- The project hosts its own object storage for other reasons.

## Sources checked

| Source | Status |
|---|---|
| [GitHub Docs: About releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases) (1 000 assets, under 2 GiB each, no total size or bandwidth limit) | read through a search summary, 2026-12-06 |
| [GitHub changelog: Immutable releases are now generally available](https://github.blog/changelog/2025-10-28-immutable-releases-are-now-generally-available/) and [GitHub Docs: Immutable releases](https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases) | read through a search summary, 2026-12-06 |
| [GitHub Docs: Git LFS billing](https://docs.github.com/en/billing/concepts/product-billing/git-lfs) (10 GiB storage and bandwidth on the free plan, metered after) | read through a search summary, 2026-12-06. Check the price page before relying on it. |
| [GitHub Docs: GitHub-hosted runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) (4 CPUs, 16 GB RAM, 14 GB SSD for public repositories; 6-hour job limit) | read through a search summary, 2026-12-06 |
| [Spike 0001](../spikes/0001-tts.md), [spikes/tts/samples/screening.md](../../spikes/tts/samples/screening.md), `spikes/tts/generate.py` | read 2026-12-06 |
