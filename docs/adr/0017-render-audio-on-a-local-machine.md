# ADR-0017: Render Telugu audio on a local machine and store it in GitHub releases

- **Status:** Proposed
- **Date:** 2026-12-12
- **Deciders:** Project owner (human approver); architect-backend
- **Bead:** OtherTongue-6l7.169. The human decides at gate bead OtherTongue-6l7.170.
- **Decision record:** in the `--design` field of the bead. The `pm` accepted the decision record (not this ADR) on 2026-12-12, after the skeptic answer and the human's scope answer.
- **Spec:** none. This ADR is short. The beads in "Follow-up" change the code and the docs.
- **Relation to other ADRs:** This ADR amends rules in [ADR-0009](0009-generated-audio-build-storage-and-pinning.md), [ADR-0006](0006-tts-model-credits-and-clip-replacement.md) and [ADR-0012](0012-alpha-mode-draft-lessons-and-draft-audio.md). Section 9 lists each rule. Each amended rule gets a one-line pointer. The rule text does not change.

## Context

[ADR-0009](0009-generated-audio-build-storage-and-pinning.md) (accepted 2026-12-06) renders audio in a GitHub Actions render workflow (its section 7). It stores the files as assets of immutable GitHub releases, one release for each chunk of 50 keys (its section 5). It attests each file (its section 7.8), so that a `screened` clip can ship in the dictionary before native review (ADR-0006 Q2). Nothing of this is built yet (beads OtherTongue-6l7.41, OtherTongue-6l7.44).

On 2026-12-09 the human asked: "explore whether it would be better to generate the TTS audio samples on the deployment instead of in CI."

These are the forces:

1. **All options are CPU only.** No project machine has a GPU. The spike measured a mean of 12 s for each Parler clip on 4 CPU threads, and about 22 s for the ASR screening ([spike README](../../spikes/tts/README.md); ADR-0009 context 2). So one clip takes about 34 s, and 3 000 clips (words, examples and lesson lines) take about 28 hours of CPU. Speed does not favor any option.
2. **The deployment host (CPU only) has too little free memory today.** Bead OtherTongue-6l7.168 checked the host on 2026-12-12 and did not run the benchmark. The render stack needs at least 8 GB of free memory and uses no swap ([bench README](../../spikes/tts/bench/README.md)). The host does not have this now. The human plans a memory upgrade.
3. **Bytes are not repeatable across machines** (ADR-0009 context 3). An approval binds the exact bytes that the speaker heard (ADR-0009 D3). So the project keeps the bytes. It never renders an approved clip again.
4. **Sizes.** The render image is about 3.3 GB. The model files are about 6.8 GB after the download, and about 10 GB during it. Audio output for 3 000 clips is about 14 MiB of Opus and about 250 MB of FLAC masters (ADR-0009 context 11).
5. **One person runs everything.** The priorities are security, correctness, data integrity, simple operation, performance, then scale.

Human decisions that this ADR applies. Do not change them here.

| # | Decision | Source |
|---|---|---|
| H1 | Plan on audio that a local machine renders. Render on the deployment host is a later option, after the memory upgrade. | Human, 2026-12-12: "For now, I'd like to plan on audio being generated on a local machine and uploaded to the [deployment host]" |
| H2 | v1 ships only audio that the native speaker approved. The attestations and the render workflow drop. | Human, 2026-12-12, scope answer 1: "yes" |
| H3 | The main store stays immutable GitHub releases. The deployment host keeps the second copy. This replaces the storage part of H1. | Human, 2026-12-12, scope answer 2: "second copy" |
| H4 | O4 (local render) for v1. O3 (render on the deployment host) later. | Human, 2026-12-12, scope answer 3: "yes" |
| H5 | The device voice is "acceptable" for lessons that are not yet approved and for the dictionary. | Human, 2026-12-10 (bead OtherTongue-6l7.177). This ADR does not use it. Bead OtherTongue-a2gs decides the dictionary. |

## Decision

A person renders audio on a local machine with the `tools/tts` container. The human uploads the files to an immutable GitHub release, and a PR adds the entries. The deployment host pulls a second copy. Only `approved` clips ship.

| # | Decision | Section |
|---|---|---|
| D1 | The `tools/tts` container renders on a local machine, from one named commit of `main`, with no network after the download. | 1 |
| D2 | Entries record the tool commit and the image digest in `rendered`. `stores/` files have no bundle fields. | 2 |
| D3 | One release for each import, at most 900 assets. Only the human uploads and publishes. The PR comes after the publication. | 3 |
| D4 | CI checks each new `stores/` file against the release, also by the GitHub asset digest. No provenance rule. | 4 |
| D5 | Only `approved` clips ship, in lessons and in the dictionary, in both pack modes. | 5 |
| D6 | The host mirror runs after each merged import or restore PR. The human restores by hand. The model copy stays on the local machine. | 6 |

## 1. Local render

1. **Tool.** The person runs the `tools/tts` container (bead OtherTongue-6l7.171) on a local machine. The image, the code, the profile and the lock file come from one named commit of `main` (the **tool commit**). The person builds the image from a clean checkout of that commit. The person does not build it from a working branch.
2. **Data.** The tool reads the content of the branch that requests the audio. It mounts that checkout read-only, as data. It reads only JSON under `content/`. ADR-0009 section 7.2, rules 3 to 6 apply to it: no symbolic links, the `language_id` check, NFC, the length limit and the allowed characters.
3. **Download step.** Only this step has network access. It downloads and hash-checks the pinned model and tokenizer files (ADR-0009 section 7.6, rules 1, 4 and 5). It gets the Hugging Face token as a read-only file mount. The token comes from the project account of bead OtherTongue-kcg. The human keeps it in a password manager. No other step and no output folder gets the token.
4. **Render and screen steps.** These steps run with no network, as a non-root user, on a read-only root file system, with no added capabilities. They load safetensors only, with `local_files_only=True` and `trust_remote_code=False`. They mount the model folder read-only and write only to the output folder. They never mount the home folder, git credentials or the GitHub CLI configuration.
5. **ASR conversion.** The tool converts the ASR weights to safetensors on the local machine, once, with the checks of ADR-0009 section 7.6, rule 6, steps 1 and 2. No conversion workflow and no `model-asr-*` release exist. The profile on `main` records the SHA-256 of the result.
6. **Which keys.** The tool renders only keys that the branch requests (holders and `requests.json`) and that have no entry on `main` or on the branch. It rebuilds each recipe with the key tool of the tool commit. It never renders a key again (ADR-0009 section 6, rule 10).
7. **Modes.** `render`, `screen-only` and `add-rendition`, as in ADR-0009 section 7.5. For the last two modes, the tool gets each master from a live `stores/` file or from the host copy, and checks its SHA-256 first.
8. **Output.** The output folder holds the masters, the renditions, the new or changed entries, a draft `stores/` file and a SHA-256 list. The time budget of ADR-0009 section 7.5 does not apply. One import holds at most 450 keys (section 3).

## 2. Entry and stores file changes

No product entry exists yet, so these changes need no migration.

1. **`rendered`.** The fields are `date`, `tool_commit`, `image_digest` and `toolchain`, in this order. `tool_commit` is the 40-character tool commit. `image_digest` is the digest of the image that rendered the clip. `workflow_commit` and `run_id` drop.
2. **Machine part.** The tool writes the machine part (ADR-0009 section 3, rule 5). Nobody attests it. It is the renderer's claim. ADR-0009 section 6, rule 1 (immutable machine part) and rule 4.8.13 (status from screening) stay as consistency checks.
3. **`stores/` files.** Each asset has `name`, `sha256` and `bytes`. The bundle fields `subject_sha256s` and `predicate_type` drop. Bundles do not exist.
4. The audio validator bead changes `packages/content-tools/src/audio/shape.ts` to match. The pinned gitleaks hook must pass on a sample entry with `image_digest`.

## 3. Import and upload

An **import** is one render run and its release. Steps:

1. The person renders (section 1). The import tool (bead OtherTongue-6l7.174) checks the output folder with the checks of ADR-0009 section 7.4, step 1: the SHA-256 list, the sizes, the magic bytes, each key against its rebuilt recipe, the entry schema, empty `reviews`, the status against the screening verdict, and no master SHA-256 that an entry already has.
2. The import tool prints the tag and the commands. The tag is `audio-<language_id>-<YYYYMMDD>-<n>` (ADR-0009 section 5, rule 1), with the next free `<n>`. The release target is the tool commit. The release is not "latest". Its notes say "Audio store. Data only. See ADR-0017."
3. **Only the human uploads.** The human creates a draft release and uploads the files, with the human's own GitHub credentials. Agents prepare the folder and the commands. They never upload, publish or delete a release.
4. **Compare before publication.** The import tool reads each asset of the draft through the REST API. For each asset, `digest` must equal `sha256:` plus the SHA-256 of the list, and `size` must equal the file size. The names must equal the list, with no missing or extra asset. If a check fails, the human deletes the draft and starts again. A draft is not immutable.
5. The human publishes the release. The import tool checks that the release has `immutable: true`.
6. A PR adds the entries and the `stores/` file. CI runs rule 4.8.8 (section 4). The human merges it.
7. The human runs the host mirror (section 6). The person keeps the local output folder until the PR merges and the mirror holds every file.

Rules:

- At most 900 assets in one release (450 keys, each with one master and one rendition). GitHub allows 1 000. The margin covers an add-rendition import.
- **Tags.** Immutable releases lock the tag. Nobody can move or delete it while the release exists. So this ADR adds no tag ruleset for `audio-*`.
- **No clean-up job.** No job deletes an audio release. A release whose PR never merges stays as an orphan. The human can delete it by hand if no `stores/` file names it.
- **No bot drafts.** ADR-0009 section 5, rule 3 (a clean-up job for bot drafts) does not apply. The human deletes an abandoned draft by hand.
- **CI noise.** [ADR-0014](0014-publish-only-from-a-github-release.md) section 1, rule 4: a release that a person publishes starts the release run. The run skips every publish job, because the tag does not start with `v`. It still runs the build and test jobs once for each import.

## 4. CI checks

1. **Rule 4.8.8, new text.** For each new or changed live `stores/` file: the release with that tag exists, is not a draft, and has `immutable: true`. Its assets equal the `assets` list of the `stores/` file by name. For each asset, `size` equals `bytes`, and `digest` equals `sha256:` plus `sha256`. A `null` digest is an error. Each `name` starts with its `sha256`. The rule for a `stores/` file that changes from live to replaced stays.
2. **Rule 4.8.9 (provenance) drops.** No rule checks attestations.
3. **Network.** Rule 4.8.8 needs one REST call for each new or changed `stores/` file. It downloads no asset.
4. **Weekly check.** The weekly CI check of ADR-0009 section 11.5 stays. It also uses the asset digest, so it needs no download.
5. **Pack build.** The pack build runs every validator rule that needs no base (ADR-0009 section 4.9). It ships a rendition only if an `approve` record names its SHA-256 (ADR-0009 section 6, rule 13). It downloads the file from a live `stores/` file and stops on a wrong size or SHA-256 (ADR-0009 section 10.4). ADR-0009 section 10.3 (provenance check) drops.

## 5. Trust and what ships

1. **Only `approved` clips ship.** This holds in lessons and in the dictionary, in alpha packs and in strict packs. ADR-0009 Q8 option B is final for v1.
2. **Trust rests on three items.** An approval binds the master SHA-256 and the rendition SHA-256 (ADR-0009 D3 and section 6, rule 6). The speaker hears bytes that the review bundle (bead OtherTongue-6l7.45) or the review portal (bead OtherTongue-fx8t.31) reads from a store and checks by SHA-256 before use. The human merges every PR.
3. **Screening sorts.** The screening result only orders and filters review work (ADR-0009 section 8). A hand edit of `screening` or of an unreviewed status passes CI. It cannot make a clip ship.
4. **What a bad upload can do.** A wrong file in a release cannot ship. The pack build ships only the bytes that an `approve` record names, and the speaker heard those bytes.
5. **A return** of `screened` clips or of attestations needs a new ADR.

## 6. Second copy, restore and model files

1. **Host mirror.** The mirror of ADR-0009 section 11.3 runs on the deployment host. The human runs it after each merged import PR and each merged restore PR. It has no timer. It pulls every asset of every live `stores/` file on `main` and checks each SHA-256. It holds no GitHub credential. It never deletes a file of an approved entry. Its folder goes into the off-host copy (ADR-0005 section 5).
2. **Review reads the host copy.** The review portal reads clips from the mirror folder, read-only (bead OtherTongue-fx8t.31). So review of an import starts after its PR merges and the mirror runs.
3. **Restore.** If a release is lost, the human makes a new release with a new tag from the host copy, with the steps of section 3. A PR adds a `stores/` file for the new tag and sets `replaced_by` in the old `stores/` file. The entries do not change, so approvals stay valid. No restore workflow exists.
4. **Model files.** The model, tokenizer and converted ASR files (ADR-0006 D1, rule 3; ADR-0009 section 11.4) stay on the local machine only, in the model folder of the container. They are never published. The deployment host keeps no copy. Risk R3 covers a loss.

## 7. Rejected keys and re-renders

1. **A rejected key never renders again.** A `reject` or `withdraw` record is final, and it bars the recipe (ADR-0009 rules 4.2, 4.8.6 and section 6, rule 8, step 5).
2. **The way back.** The ladder of ADR-0006 D5 gives a new key: a new seed, another preset or a `tts_text` (ADR-0009 rule 4.5). `--record` prints the `--request --replace <old id>` command. The next import renders the new key.
3. **The old files stay.** The rejected master and rendition stay in their release, public, for as long as the release exists (section 3).

## 8. Number of releases

The count is the number of imports. It is at least the number of keys divided by 450, rounded up.

**Assumption.** 3 000 first renders go in 7 full imports. The share of clips that need a new render is not known (ADR-0006 Q1). The spike gave 11 % bad clips on words. Assume that 30 % of keys need new renders, with 2 candidates on average: about 1 800 more keys. These come in one small import after each weekly review batch. Assume 25 review weeks up to G3. Then the count is about 7 + 25 = 32, so about 30 releases. ADR-0009 needed one release for each 50 keys: about 60 for the first renders and about 36 more for the re-renders.

## 9. Changes to accepted rules

| # | Accepted rule | Change |
|---|---|---|
| C1 | ADR-0009 context 8; Decision items 5, 6 and 8; D7 | No unreviewed audio ships. A local machine renders (section 1). No attestations. The mirror runs after each import (section 6). |
| C2 | ADR-0009 section 3, rules 1, 3, 4, 5 and 7 | The tool and a PR write the files. `rendered` and `stores/` change (section 2). |
| C3 | ADR-0009 rules 4.8.8, 4.8.9, 4.8.13 and 4.9 | Rule 4.8.8 adds the digest and the immutable flag. Rule 4.8.9 drops. Rule 4.8.13 is a consistency check only (sections 2 and 4). |
| C4 | ADR-0009 section 5, rules 1, 3, 7 and 8 | One release for each import, at most 900 assets. No bot drafts, no `model-asr-*` release, no clean-up job (section 3). |
| C5 | ADR-0009 section 6, table row `screened`, and rules 1 and 10 | `screened` does not ship in v1. The local tool does the work of the publish job and of screen-only runs. It skips existing keys (sections 1, 2 and 5). |
| C6 | ADR-0009 section 7 | Superseded as a workflow. The local container and the import tool keep the checks that this ADR cites: 7.2.3 to 7.2.6, 7.4 step 1, the modes of 7.5, 7.6.1, 7.6.4, 7.6.5 and 7.6.7. Rule 7.6.6: convert locally. Rule 7.7.3 (required check) stays. Rule 7.7.4 is replaced (sections 1 and 3). |
| C7 | ADR-0009 section 9 | No `audio-render` environment, no GitHub secret, no restore workflow, no clean-up jobs, no tag ruleset. The token stays in the human's password manager (section 1). |
| C8 | ADR-0009 sections 10.3, 11.3 to 11.6, 13.3 and 13.4 | No provenance step. Mirror after each import, model files on the local machine, manual restore. Build order follows "Follow-up" (sections 4 and 6). |
| C9 | ADR-0009 options "Where the render workflow runs"; Q4, Q6 and Q8; R1, R3, R4 and R5 | Option D is chosen. Q4 and Q6 do not apply. Q8 option B is final for v1. Risks: see "Residual risks". |
| C10 | ADR-0006 D4, row `screened`, and Q2 | A `screened` clip does not ship in v1 (section 5). |
| C11 | ADR-0012 section 2, rule 6 | `screened` clips do not ship in the dictionary in v1 (section 5). `agent-checked` items still ship with the "unverified" label. |

ADR-0006 D9 rule 6 and ADR-0012 section 6, rules 2 and 12 do not change. A dictionary item with no approved clip has no clip, in both modes. It shows "No audio for this word" (ADR-0006 D12, rule 3). Bead OtherTongue-a2gs decides if the device voice can speak it.

## Options considered

O1 keeps ADR-0009 (CI runner). O2 renders at each deploy. O3 is a separate render job on the deployment host, with a persistent store. O4 is a local render with an import (chosen). O5 is a hybrid of O4: (a) an off-host bucket as the store, (b) O4 with local attestations, (c) an import workflow that checks and publishes a draft.

| Criterion | O1 CI runner | O2 at each deploy | O3 host job | O4 local (chosen) | O5 hybrids |
|---|---|---|---|---|---|
| Compute | About 34 s for each clip, 4 CPUs; about 28 h for 3 000; 6 h job limit, so about 450 words for each run | 28 h at each deploy, on the host | 28 h on the host; shares 4 CPUs with the app; does not fit the free memory today (bead 6l7.168) | About 28 h on a local machine; no effect on the app | As O4 |
| Size and model files | Image built each run; models (6.8 GB) downloaded each run; no cache allowed (ADR-0009 7.6.3); private copy on the host | Image 3.3 GB and models 6.8 GB on the host | Same as O2, in a host volume | Image 3.3 GB and models 6.8 GB (10 GB peak) on the local machine; model copy there only | As O4; O5a adds a bucket |
| Caching | Entries on `main` and the branch; skips existing keys | None: renders all keys again | Content-addressed host store; survives a redeploy, not a host loss without the off-host copy | Entries and releases; skips existing keys; the local folder is temporary | As O4 |
| Determinism and review | Bytes kept in releases; review reads them | Fails: new bytes at each deploy void every approval | Bytes kept in the host store | Bytes kept in releases; review reads the host copy and checks SHA-256; no `screened` clip in lessons (AH6 of ADR-0012) | As O4 |
| Pack integrity | Pack build downloads by `stores/`, checks size and SHA-256, verifies attestations | No stable SHA-256 for the signed manifest | CI cannot reach the host, so the release workflow (ADR-0014) cannot build packs | Pack build downloads by `stores/`, checks size and SHA-256; signed manifest (ADR-0002) unchanged | O5a: CI needs bucket secrets |
| Offline PWA | Clips inside the pack (`audio/<sha256>.<ext>`); service worker does not precache packs (`scripts/check-precache.mjs`) | Same, if the bytes were stable | Same | Same as O1 | Same |
| Licence and credit | Credit line ships (ADR-0006 D10); token in a GitHub environment | Token on the host | Token on an always-on host | Credit line ships; project token in the human's password manager (bead kcg) | As O4 |
| Security | PR data in a job with a token (ADR-0009 7.2); three jobs split privileges; torch CVE-2025-32434 on a clean runner | Renders at each deploy on the app host | Model code on the app host; needs a GitHub upload credential on the host | No network in render; no token, no GitHub credential in the container; human uploads | O5a: two more secrets |
| Provenance | Attestations | None | None | None: only approved clips ship (H2) | O5b: proves only "the human uploaded it" |
| Failure on deploy | Deploy never renders | Deploy waits on and fails with rendering | Deploy never renders | Deploy never renders; a clip that is not approved falls back (ADR-0006 D9, ADR-0012) | As O4 |
| Rollback and backup | Releases, host mirror, weekly check | Rollback renders again; no backup of approved bytes | Host is the only store unless the off-host copy holds it | Releases are the main store; host mirror and off-host copy; rollback deploys older packs with their clips | O5a: bucket and host |
| Releases (to G3) | About 96 (section 8) | None | None, or as O4 for a second copy | About 30 (section 8) | As O4 |
| Operation for one person | Approve each run, approve the CI run on the job's commit | Nothing, but approvals break | Maintain a render service on the host | About 20 to 30 minutes for each import: render, upload, compare, publish, PR, mirror (estimate) | O5c: one more workflow and environment |

## For the human at gate OtherTongue-6l7.170

The scope answers are scope input. The human confirms these items at the gate:

1. **Approvals before G3.** Only approved clips count as audio. ADR-0006 D6 rule 4 allows at most 5 % of the audio holders of a strict pack with no audio. So the speaker approves about 95 % of them before G3: up to about 2 850 of 3 000. With the assumption of section 8, the speaker hears about 4 800 renders, plus the repeat pairs. Or the human ships G3 with the gap (D6 rule 4 already gives the human this choice).
2. **Public and permanent.** Each release is public and immutable. Every render of an import stays public, also a render that the speaker never heard or rejected (section 7, rule 3). v1 deletes no audio release that a `stores/` file names.
3. **Rejected keys.** A rejected key never renders again. A new key comes from the ladder (section 7).
4. **Release count.** About 30 releases up to G3, on the assumption of section 8.
5. **Dictionary device voice.** Not in this ADR. Bead OtherTongue-a2gs decides it. Until then, a dictionary item with no approved clip has no clip.

## Consequences

- **Good:**
  - No render workflow, no attestations, no `audio-render` environment, no restore workflow and no clean-up jobs to build.
  - The token never leaves the human's machine. The deployment host holds no GitHub credential.
  - Rendering never touches the app host.
  - About a third of the releases of ADR-0009.
  - An approval still binds exact bytes. The pack build still checks every file.
- **Bad:**
  - The dictionary has less audio until the speaker catches up. G3 needs about 95 % approved clips, or a gap.
  - A person runs each import: machine time on a local machine and about 20 to 30 minutes of human time.
  - Unapproved and rejected renders stay public in releases.
  - The model files have one copy only (risk R3).
  - The machine part of an entry is not proven. A hand-written entry passes CI. It cannot ship without an approval.
- **Follow-up** (the `pm` changes these beads after the gate):
  - OtherTongue-6l7.171: the local container of section 1, with the three modes and the new `rendered` fields.
  - OtherTongue-6l7.174: the import tool (section 3), rule 4.8.8 (section 4), the change of `shape.ts` (section 2), and the import steps in `docs/operations.md`.
  - OtherTongue-6l7.173: the host mirror folder and script (section 6). Caddy does not serve clips.
  - OtherTongue-6l7.41: turn on immutable releases and the required check only. No environment and no secret.
  - OtherTongue-6l7.50: drop the provenance step from the pack build.
  - OtherTongue-fx8t.31: the portal reads the mirror folder.
  - OtherTongue-6l7.44 (O1) and OtherTongue-6l7.172 (O3): the `pm` closes them or keeps them for a later ADR.
  - OtherTongue-6l7.168: run after the memory upgrade, as input for a later O3 ADR.
  - OtherTongue-a2gs: device voice for dictionary items.

## Residual risks

| # | Risk | Mitigation |
|---|---|---|
| R1 | `torch` 2.5.1 has CVE-2025-32434. A library can call `torch.load` on a downloaded file, on the local machine. | Hash-checked files from pinned commits. Safetensors only. The render container has no network, no token, no GitHub credential and no home folder. Its output is checked by SHA-256 and magic bytes, and only approved bytes ship. |
| R2 | A person with write access deletes an audio release. | Host mirror, off-host copy, weekly check, manual restore (section 6). |
| R3 | The local machine is lost, and the Parler gate is closed (ADR-0006 RR3). | No new clips until a new model path exists. Approved clips are in the releases and the host copy, so they are not affected. |
| R4 | An agent on the local machine uses the human's GitHub login to upload. GitHub cannot tell the two apart. "Agents never upload" is a process rule. | A wrong file cannot ship (section 5, rule 4). The human merges every PR. |
| R5 | A person renders again and again until a clip passes screening. | Screening only sorts. Only approved clips ship. |
| R6 | GitHub stops the asset digest or immutable releases. | Rule 4.8.8 fails, and the weekly check fails. The store is replaceable through `stores/` files (ADR-0009 section 12). |

## Revisit when

- The deployment host gets the memory upgrade, and bead OtherTongue-6l7.168 shows that a host render does not slow the app (O3).
- The speaker cannot keep up, and the dictionary needs `screened` clips or the device voice (bead OtherTongue-a2gs).
- A model gives the same bytes on every machine.
- More than one person imports audio.

## Sources

| Source | Status |
|---|---|
| [GitHub Docs: Immutable releases](https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases): assets are protected from change and deletion; the tag cannot be deleted while the release exists; after a release is deleted, the tag cannot be reused; publish from a draft; title and notes stay editable | checked by opening the page, 2026-12-12 |
| [GitHub Docs: Managing releases](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository): with immutable releases you cannot add, replace or delete assets after publication, and you cannot move or delete the tag while the release exists | checked by opening the page, 2026-12-12 |
| [GitHub Docs: About releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases): up to 1 000 assets in one release; each file under 2 GiB; no total size or bandwidth limit; people with write access manage releases | checked by opening the page, 2026-12-12 |
| [GitHub REST API: Release assets](https://docs.github.com/en/rest/releases/assets): the asset object has `digest` (string or null), `size` and `state` | checked by opening the page, 2026-12-12 |
| [GitHub changelog, 2025-06-03: Releases now expose digests for release assets](https://github.blog/changelog/2025-06-03-releases-now-expose-digests-for-release-assets/): SHA-256, computed at upload, in the REST API, GraphQL and `gh` | checked by opening the page, 2026-12-12 |
| GitHub REST API, latest release of a public repository: `digest` has the form `sha256:<64 hex>`; the release object has `immutable: true` | checked with the API, 2026-12-12 |
| [Spike README](../../spikes/tts/README.md) and [bench README](../../spikes/tts/bench/README.md): CPU times, image and model sizes, memory need | read 2026-12-12 |
| Bead OtherTongue-6l7.168: host check, benchmark not run | read 2026-12-12 |
