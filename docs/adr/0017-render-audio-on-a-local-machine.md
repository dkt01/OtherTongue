# ADR-0017: Render Telugu audio on a local machine and store it in GitHub releases

- **Status:** Accepted (2026-12-12). The human approved this ADR in chat at gate bead OtherTongue-6l7.170 ("Accept ADR-0017").
- **Date:** 2026-12-12
- **Deciders:** Project owner (human approver); architect-backend
- **Bead:** OtherTongue-6l7.169. The human decides at gate bead OtherTongue-6l7.170.
- **Decision record:** in the `--design` field of the bead. The `pm` accepted the decision record (not this ADR) on 2026-12-12, after the skeptic answer and the human's scope answer.
- **Spec:** none. This ADR is short. The beads in "Follow-up" change the code and the docs.
- **Relation to other ADRs:** This ADR amends rules in [ADR-0009](0009-generated-audio-build-storage-and-pinning.md), [ADR-0006](0006-tts-model-credits-and-clip-replacement.md) and [ADR-0012](0012-alpha-mode-draft-lessons-and-draft-audio.md). Section 9 lists each rule. Each amended rule gets a one-line pointer. The rule text does not change.
- **Amendment:** [Amendment 1](#amendment-1-agents-render-audio-and-make-the-draft-pre-release) (proposed 2026-12-31, bead OtherTongue-6l7.276): in an audio render bead, an agent renders and makes the draft pre-release. Only the human publishes. The amendment is proposed until the human merges its PR.

## Context

[ADR-0009](0009-generated-audio-build-storage-and-pinning.md) (accepted 2026-12-06) renders audio in a GitHub Actions render workflow (its section 7). It stores the files as assets of immutable GitHub releases, one release for each chunk of 50 keys (its section 5). It attests each file (its section 7.8), so that a `screened` clip can ship in the dictionary before native review (ADR-0006 Q2). Nothing of this is built yet (beads OtherTongue-6l7.41, OtherTongue-6l7.44).

On 2026-12-09 the human asked: "explore whether it would be better to generate the TTS audio samples on the deployment instead of in CI."

These are the forces:

1. **CPU time.** This ADR plans on CPU rendering for every option. The spike measured a mean of 12 s for each Parler clip on 4 CPU threads ([spike README](../../spikes/tts/README.md)). The ASR screening takes about 22 s for each clip (ADR-0009 context 2). So one clip takes about 34 s, and 3 000 clips (words, examples and lesson lines) take about 28 hours of CPU. Speed does not favor any option.
2. **The render has not run on the deployment host.** Bead OtherTongue-6l7.168 did not run the benchmark there.
3. **Bytes are not repeatable across machines** (ADR-0009 context 3). An approval binds the exact bytes that the speaker heard (ADR-0009 D3). So the project keeps the bytes. It never renders an approved clip again.
4. **Sizes.** The render stack needs at least 8 GB of free memory and uses no swap ([bench README](../../spikes/tts/bench/README.md)). The render image is about 3.3 GB. The model files are about 6.8 GB after the download, and about 10 GB during it. Audio output for 3 000 clips is about 14 MiB of Opus and about 250 MB of FLAC masters (ADR-0009 context 11).
5. **One person runs everything.** The priorities are security, correctness, data integrity, simple operation, performance, then scale.

Human decisions that this ADR applies. Do not change them here.

| # | Decision | Source |
|---|---|---|
| H1 | Plan on audio that a local machine renders. Render on the deployment host is a later option. | Human, 2026-12-12: "For now, I'd like to plan on audio being generated on a local machine and uploaded to the [deployment host]" |
| H2 | v1 ships only audio that the native speaker approved. The attestations and the render workflow drop. | Human, 2026-12-12, scope answer 1: "yes" |
| H3 | The main store stays immutable GitHub releases. The deployment host keeps the second copy. This replaces the storage part of H1. | Human, 2026-12-12, scope answer 2: "second copy" |
| H4 | O4 (local render) for v1. O3 (render on the deployment host) later. | Human, 2026-12-12, scope answer 3: "yes" |
| H5 | The device voice is "acceptable" for lessons that are not yet approved and for the dictionary. | Human, 2026-12-10 (bead OtherTongue-6l7.177). This ADR does not use it. Bead OtherTongue-a2gs decides the dictionary. |

## Decision

A person renders audio on a local machine with the `tools/tts` container. The human uploads the files to an immutable GitHub release, and a PR adds the entries. The deployment host pulls a second copy. Only `approved` clips ship.

[Amendment 1](#amendment-1-agents-render-audio-and-make-the-draft-pre-release) changes D1 and D3: in an audio render bead, an agent can confirm the plan and upload to a draft.

| # | Decision | Section |
|---|---|---|
| D1 | The `tools/tts` container renders on a local machine, from one named commit of `main`, with no network after the download. The human confirms the plan of texts first. | 1 |
| D2 | Entries record the tool commit and the image digest in `rendered`. `stores/` files have no bundle fields. One strict check reads the file format. | 2 |
| D3 | One release for each import, at most 900 assets. Only the human uploads, publishes and takes a release down. The PR comes after the publication. | 3 |
| D4 | CI checks each new `stores/` file against the release, also by the GitHub asset digest, and checks the format of each asset. No provenance rule. | 4 |
| D5 | Only `approved` clips ship, in lessons and in the dictionary, in both pack modes. | 5 |
| D6 | The host mirror runs after each merged import or restore PR. The human restores by hand. A takedown lists SHA-256 values, and the entries stay. The model copy stays on the local machine. | 6 |

## 1. Local render

1. **Tool.** The person runs the `tools/tts` container (bead OtherTongue-6l7.171) on a local machine. The image, the code, the profile and the lock file come from one named commit of `main` (the **tool commit**). The person builds the image from a clean checkout of that commit. The person does not build it from a working branch.
   - [Amendment 1](#amendment-1-agents-render-audio-and-make-the-draft-pre-release), rule 1: in an audio render bead, an agent can do the steps of "the person".
2. **Data.** The tool reads the requested content from one PR. ADR-0009 section 7.2, rule 1 applies. The head is a branch of this repository (no fork), the base is `main`, and the head is not `main`. The tool checks out the named head SHA. It mounts that checkout read-only, as data. It reads only JSON under `content/`. ADR-0009 section 7.2, rules 3 to 6 apply to it: no symbolic links, the `language_id` check, NFC, the length limit and the allowed characters.
3. **Download step.** Only this step has network access. The human runs it. It downloads and hash-checks the pinned model and tokenizer files (ADR-0009 section 7.6, rules 1, 4 and 5). The token comes from the project account of bead OtherTongue-kcg. The human keeps it in a password manager. For the step, the human writes it to one file outside the checkout and outside the model folder, readable by the human only. The container gets this file as a read-only mount. The human deletes the file after the step. The step never runs `huggingface-cli login`. After the step, the tool checks that the model folder holds no file named `token`. No other step and no output folder gets the token. ADR-0009 section 9, rows "Secret", "Account", "Logs" and "Rotation" stay.
   - [Amendment 1](#amendment-1-agents-render-audio-and-make-the-draft-pre-release), rule 2: in an audio render bead, an agent can run this step with the saved read-only login.
4. **Render and screen steps.** These steps run with no network, as a non-root user, on a read-only root file system, with no added capabilities. They load safetensors only, with `local_files_only=True` and `trust_remote_code=False`. They mount the model folder read-only and write only to the output folder. They never mount the home folder, git credentials or the GitHub CLI configuration.
5. **ASR conversion.** The tool converts the ASR weights to safetensors on the local machine, once. It uses the checks of ADR-0009 section 7.6, rule 6, steps 1 and 2. No conversion workflow and no `model-asr-*` release exist. The profile on `main` records the SHA-256 of the result.
6. **Which keys.** The tool renders only keys that the branch requests (holders and `requests.json`) and that have no entry on `main` or on the branch. It rebuilds each recipe with the key tool of the tool commit. It never renders a key again (ADR-0009 section 6, rule 10).
7. **Plan.** Before the render, the tool prints the plan, as the `plan` job of ADR-0009 section 7.3 does. The plan gives the number of keys first. Then it gives each text, `tts_text`, seed, preset ID and key. It stops above 450 keys. The human reads each text and confirms the plan. The tool writes the plan into the output folder. It renders only the keys of the plan.
   - [Amendment 1](#amendment-1-agents-render-audio-and-make-the-draft-pre-release), rule 3: in an audio render bead, the agent reads each text and confirms with `--confirm <number of keys>`.
8. **Modes.** `render`, `screen-only` and `add-rendition`, as in ADR-0009 section 7.5, with no attestation step. The entry check of ADR-0009 section 7.5, rule 2 keeps its first two items. For the last two modes, the tool gets each master from a live `stores/` file or from the host copy, and checks its SHA-256 first. A screen-only import makes no release. Its PR changes only `screening` and `status`.
9. **Output.** The output folder holds the masters, the renditions, the new or changed entries, a draft `stores/` file, the plan and a SHA-256 list. The time budget of ADR-0009 section 7.5 does not apply. One import holds at most 450 keys (section 3).

## 2. Entry and stores file changes

No product entry exists yet, so these changes need no migration.

1. **`rendered`.** The fields are `date`, `tool_commit`, `image_digest` and `toolchain`, in this order. `tool_commit` is the 40-character tool commit. `image_digest` is the digest of the image that rendered the clip. `workflow_commit` and `run_id` drop.
   - Bead OtherTongue-6l7.174: this repository uses SHA-256 git objects, so `tool_commit` can also have 64 characters.
2. **Machine part.** The tool writes the machine part (ADR-0009 section 3, rule 5). Nobody attests it. It is the renderer's claim. So the `synthetic` and `generator` fields of the pack manifest (ADR-0009 section 10, rule 6) and the Parler credit line also rest on this claim. ADR-0009 section 6, rule 1 (immutable machine part) and rule 4.8.13 (status from screening) stay as consistency checks.
3. **`stores/` files.** Each asset has `name`, `sha256` and `bytes`. The bundle fields `subject_sha256s` and `predicate_type` drop. Bundles do not exist. Each `name` matches `^[a-f0-9]{64}\.(flac|webm)$`, and its first 64 characters equal `sha256`. The validator, the import tool, the pack build and the host mirror check the name before they use it in a path. A new encoding profile adds its extension in its own PR.
4. The audio validator bead changes `packages/content-tools/src/audio/shape.ts` to match. The pinned gitleaks hook must pass on a sample entry with `image_digest`.
5. **Format check.** One strict check function reads a FLAC master or a WebM rendition. It never changes the bytes. It accepts a file only if all of these are true:
   - The file parses to its last byte. No bytes follow the last element.
   - No element or block is malformed or of an unknown type.
   - The file has one audio stream with the codec of its profile.
   - The file has no attachment, no picture and no metadata field that its profile does not list.

   The profile is `post.master` for a master and `profile` for a rendition, for example `webm-opus-32k-v1`. The list of a profile ID never changes. A new list needs a new profile ID. So a file that passed once always passes. Bead OtherTongue-6l7.174 builds the function and chooses its parser. The import tool runs it before the upload (section 3, step 1). The content CI job runs it on each asset of each new live `stores/` file (section 4, rule 3). The pack build runs it on each shipped rendition (section 4, rule 5).

## 3. Import and upload

An **import** is one render run and its release. Steps:

1. The person renders (section 1). The import tool (bead OtherTongue-6l7.174) checks the output folder with the checks of ADR-0009 section 7.4, step 1. These are the SHA-256 list, the sizes, the magic bytes and each key against its rebuilt recipe. They also check the entry schema, empty `reviews` and the status against the screening verdict. No new master SHA-256 is already in an entry. The import tool also checks that each key is in the plan (section 1, rule 7), and runs the format check (section 2, rule 5).
2. The import tool checks that the tool commit is on `main` on GitHub. Then it prints the tag and the commands. The tag is `audio-<language_id>-<YYYYMMDD>-<n>` (ADR-0009 section 5, rule 1), with the next free `<n>`. The release target is the tool commit. The release is not "latest". Its notes say "Audio store. Data only. See ADR-0017."
   - [Amendment 1](#amendment-1-agents-render-audio-and-make-the-draft-pre-release), rule 4: the release is also a pre-release.
3. **Only the human uploads.** The human creates a draft release and uploads the files, with the human's own GitHub credentials. The human runs steps 3 to 5 in a terminal outside an agent session. Agents prepare the folder and the commands. They never upload, publish or delete a release.
   - [Amendment 1](#amendment-1-agents-render-audio-and-make-the-draft-pre-release), rules 4 and 8: in an audio render bead, an agent makes the draft and uploads to it. Only the human publishes.
4. **Compare before publication.** The import tool reads the draft through the REST API. Its `target_commitish` must equal the tool commit. The asset names must equal the list, with no missing or extra asset. For each asset, `size` must equal the file size, and `digest` must equal `sha256:` plus the SHA-256 of the list. GitHub Docs do not say that a draft asset has a `digest`. If a `digest` is `null`, the import tool downloads that asset with the human's credentials and computes its SHA-256. If a check fails, the human deletes the draft and starts again. A draft is not immutable.
   - [Amendment 1](#amendment-1-agents-render-audio-and-make-the-draft-pre-release), rules 5 and 6: `compare` also checks the pre-release flag and runs in an agent session. An agent can delete its own draft.
5. The human publishes the release. The import tool checks that the release has `immutable: true` and that the tag points at the tool commit. It checks that the tool commit is still on `main`.
   - [Amendment 1](#amendment-1-agents-render-audio-and-make-the-draft-pre-release), rules 5, 7 and 8: the agent stops before this step. After it, an agent can run the `published` check.
6. A PR adds the entries and the `stores/` file. CI runs rule 4.8.8 and the format check (section 4). The human merges it.
7. The human runs the host mirror (section 6). The person keeps the local output folder until the PR merges and the mirror holds every file.

Rules:

- At most 900 assets in one release (450 keys, each with one master and one rendition). GitHub allows 1 000. The margin covers an add-rendition import.
- **Tags.** Immutable releases lock the tag. Nobody can move or delete it while the release exists. So this ADR adds no tag ruleset for `audio-*`.
- **No clean-up job.** No job deletes an audio release. A release whose PR never merges stays as an orphan. The human can delete it by hand if no `stores/` file names it.
- **No bot drafts.** ADR-0009 section 5, rule 3 (a clean-up job for bot drafts) does not apply. The human deletes an abandoned draft by hand.
  - [Amendment 1](#amendment-1-agents-render-audio-and-make-the-draft-pre-release), rule 6: an agent can delete its own draft.
- **Takedown.** Only the human takes down a release that a `stores/` file names (section 6, rule 5).
- **CI noise.** [ADR-0014](0014-publish-only-from-a-github-release.md) section 1, rules 1 and 2: a release that a person publishes starts the release run. Section 1, rule 4 and section 2, rule 2: the run skips every publish job, because the tag does not start with `v`. The run still runs the build and test jobs once for each import.

## 4. CI checks

1. **Rule 4.8.8, new text.** For each new or changed live `stores/` file: the release with that tag exists, is not a draft, and has `immutable: true`. Its assets equal the `assets` list of the `stores/` file by name. For each asset, `size` equals `bytes`, and `digest` equals `sha256:` plus `sha256`. A `null` digest is an error. Each `name` has the form of section 2, rule 3. The rule for a `stores/` file that changes from live to replaced stays, with the takedown exception (section 6, rule 5).
2. **Rule 4.8.9 (provenance) drops.** No rule checks attestations.
3. **Network and format check.** Rule 4.8.8 needs one REST call for each new or changed `stores/` file. For each new live `stores/` file, the content CI job also downloads each asset and runs the format check (section 2, rule 5). These are public downloads, not REST calls. A failed download is an error.
4. **Weekly check.** The weekly CI check of ADR-0009 section 11.5 stays. It also uses the asset digest, so it needs no download. It skips taken-down files (section 6, rule 5). Bead OtherTongue-6l7.174 builds it.
5. **Pack build.** The pack build runs every validator rule that needs no base (ADR-0009 section 4.9). It ships a rendition of an `approved` entry only if an `approve` record names its SHA-256 (ADR-0009 section 6, rule 13). It downloads the file from a live `stores/` file and stops on a wrong size or SHA-256 (ADR-0009 section 10.4). It runs the format check on the file and stops on a failure. ADR-0009 section 10.3 (provenance check) drops.

## 5. Trust and what ships

1. **Only `approved` clips ship.** This holds in lessons and in the dictionary, in alpha packs and in strict packs. ADR-0009 Q8 option B is final for v1. ADR-0012 section 6, rule 2 and section 5, rule 5 do not change: in a lesson of an alpha pack, an item with no shipped clip can use the device voice with the label "Draft audio".
   - [ADR-0018](0018-device-voice-for-dictionary-items.md) section 8, row E7: only `approved` clips ship (no change). The device voice can speak a dictionary item with no clip, in both modes.
2. **Trust rests on three items.**
   - An approval binds the master SHA-256 and the rendition SHA-256 (ADR-0009 D3 and section 6, rule 6).
   - The speaker hears bytes that the review bundle (bead OtherTongue-6l7.45) or the review portal (bead OtherTongue-fx8t.31) reads from a store. The bundle or the portal checks the SHA-256 before use.
     - [ADR-0019](0019-blind-audio-review-in-the-portal.md) section 3, rule 2: the portal checks the SHA-256 at load and at every play.
   - The human merges every PR.
3. **Screening sorts.** The screening result only orders and filters review work (ADR-0009 section 8). A hand edit of `screening` or of an unreviewed status passes CI. It cannot make a clip ship.
4. **What a bad upload can do.** A file whose bytes differ from the approved bytes cannot ship. The pack build ships only the bytes that an `approve` record names, and the speaker heard those bytes. An approved file can still hold data that the speaker cannot hear, for example tags, attachments or trailing bytes. The format check (section 2, rule 5) stops such a file.
5. **A return** of `screened` clips or of attestations needs a new ADR.

## 6. Second copy, restore, model files and takedown

1. **Host mirror.** The mirror of ADR-0009 section 11.3 runs on the deployment host. It runs as its own non-root user, with write access to the mirror folder only. The human runs it after each merged import PR and each merged restore PR. It has no timer. It pulls every asset of every live `stores/` file on `main` and checks each SHA-256. It checks each name (section 2, rule 3) before it uses it in a path. It holds no GitHub credential. It never deletes a file of an approved entry. Its folder goes into the off-host copy (ADR-0005 section 5).
2. **Review reads the host copy.** The review portal reads clips from the mirror folder, read-only (bead OtherTongue-fx8t.31). So review of an import starts after its PR merges and the mirror runs.
   - [ADR-0019](0019-blind-audio-review-in-the-portal.md) section 3 gives the clip route and its checks.
3. **Restore.** If a release is lost, the human makes a new release with a new tag from the host copy. The human uses steps 2 to 7 of section 3. Step 1 does not apply, because the keys already have entries. In its place, the import tool checks each file against the name, size and SHA-256 in the old `stores/` file, and runs the format check. A PR adds a `stores/` file for the new tag and sets `replaced_by` in the old `stores/` file. The entries do not change, so approvals stay valid. No restore workflow exists.
   - [Amendment 1](#amendment-1-agents-render-audio-and-make-the-draft-pre-release), rule 9: the human still uploads and publishes. The new release is also a pre-release.
4. **Model files.** The model, tokenizer and converted ASR files (ADR-0006 D1, rule 3; ADR-0009 section 11.4) stay on the local machine only, in the model folder of the container. They are never published. The deployment host keeps no copy. So v1 keeps one copy and no backup of these files (C12). Risk R3 covers a loss.
5. **Takedown.** Only the human takes down audio, and only for abusive or unlawful content. Bead OtherTongue-6l7.174 builds the list, its CI checks and the steps in `docs/operations.md`. Beads OtherTongue-6l7.173 and OtherTongue-6l7.50 add the list to the mirror and the pack build.
   - **The list.** `content/audio/<language_id>/takedowns.json` holds `language_id` and `takedowns`, a sorted list of SHA-256 values. It has the canonical form of ADR-0009 section 3, rule 3. It holds no reason. CI compares it with the base, and a value is never removed.
   - **No file is deleted from git.** The entry and the old `stores/` file stay. So ADR-0009 section 6, rule 14 holds, also for an entry that a review record or a batch row names. `replaced_by` alone cannot drop a file, because its target must hold every SHA-256 of the old file. The list says which values are exempt.
   - **A listed SHA-256 counts as absent from every store.** ADR-0009 section 3, rule 7 skips it. The `replaced_by` check of rule 4.8.8 and the weekly check skip it too. A live `stores/` file whose assets are all listed needs no release. A new live `stores/` file must not list it. The import tool and the host mirror refuse it.
   - **It never ships.** If one file of an entry is listed, all files of that entry are listed. No holder holds its key, no request matches its recipe, and no new batch row names it. These checks need no base, so the pack build runs them too (ADR-0009 section 4.9). The pack build also stops on a listed file. ADR-0009 section 6, rules 13 and 14 do not change.
   - **Cost.** For an `approved` entry, rule 4.8.10 then allows no holder in its text group. So the PR deletes those holders. The text gets audio again only by the supersede steps of ADR-0009 rule 4.6. The human abandons an open batch that names a listed file (ADR-0009 section 3, rule 10).
   - **Steps, in this order.** Do steps 1 to 3 for each release that a `stores/` file names and that holds a listed file. Delete an orphan release that holds one at once (section 3).
     1. Publish the other assets of the release in a new release, with the restore steps (rule 3). If all assets are listed, skip this step.
     2. Merge one PR. It adds the values to the list and removes the keys from holders and `requests.json`. It adds the new `stores/` file and sets `replaced_by` in the old one. If step 1 was skipped, the old `stores/` file stays live.
     3. Delete the old release.
     4. Delete the listed files from the mirror folder. Delete them from the off-host copy where the backup tool allows it.
   - **Weekly check.** In this order, it passes after each step. Before step 2 the old release exists. After step 2 the old `stores/` file is replaced, or all its assets are listed.
   - **Urgent removal.** The human can do step 3 first, at once. Then the weekly check and each pack build that needs a file of that release fail until the PR of step 2 merges. This is accepted, because the removal comes first and the human knows the cause. CI of other PRs does not fail, because rule 4.8.8 checks only new or changed `stores/` files.
   - **Git history.** A takedown does not remove text from the git history. For personal data, the human follows the GitHub Docs page "Removing sensitive data from a repository": `git-filter-repo`, then GitHub Support.

## 7. Rejected keys and re-renders

1. **A rejected key never renders again.** A `reject` or `withdraw` record is final. It bars the recipe (ADR-0009 rules 4.2 and 4.8.6, and section 6, rule 8, step 5).
2. **The way back.** The ladder of ADR-0006 D5 gives a new key: a new seed, another preset or a `tts_text` (ADR-0009 rule 4.5). `--record` prints the `--request --replace <old id>` command. The next import renders the new key.
3. **The old files stay.** The rejected master and rendition stay in their release, public, for as long as the release exists (section 3).

## 8. Number of releases

The count is the number of imports. It is at least the number of keys divided by 450, rounded up.

**Assumption.** 3 000 first renders go in 7 imports: 6 full imports of 450 keys and one of 300 keys. The share of clips that need a new render is not known (ADR-0006 Q1). The spike gave 11 % bad clips on words. Assume that 30 % of keys need new renders, with 2 candidates on average: about 1 800 more keys. These come in one small import after each weekly review batch. Assume 25 review weeks up to G3. Then the count is about 7 + 25 = 32 releases. ADR-0009 needed one release for each 50 keys: about 60 for the first renders and about 36 more for the re-renders.

## 9. Changes to accepted rules

| # | Accepted rule | Change |
|---|---|---|
| C1 | ADR-0009 context 8; Decision items 5, 6 and 8; D7 | No unreviewed audio ships. A local machine renders (section 1). No attestations. The mirror runs after each import (section 6). |
| C2 | ADR-0009 section 3, rules 1, 3, 4, 5, 7 and 8 | The tool and a PR write the files. `rendered` and `stores/` change (section 2). Rule 8 stays, with no attestation. |
| C3 | ADR-0009 rules 4.8.8, 4.8.9, 4.8.13, 4.8.14 and 4.9 | Rule 4.8.8 adds the digest, the immutable flag and the asset name form. The format check runs in CI. Rule 4.8.9 drops, and its warning phase too. Rules 4.8.13 and 4.8.14 stay (sections 2 and 4). |
| C4 | ADR-0009 section 5, rules 1, 3, 4, 7 and 8 | One release for each import, at most 900 assets. No bot drafts, no bundles, no `model-asr-*` release, no clean-up job. A takedown by the human only (section 6, rule 5). |
| C5 | ADR-0009 section 6, table row `screened`, and rules 1 and 10 | `screened` does not ship in v1. The local tool does the work of the publish job and of screen-only runs. It skips existing keys (sections 1, 2 and 5). |
| C6 | ADR-0009 section 7 | Superseded as a workflow. The local container and the import tool keep the checks that this ADR cites: 7.2.1, 7.2.3 to 7.2.6, the plan of 7.3, 7.4 step 1, the modes of 7.5 with no attestation step, 7.6.1, 7.6.4, 7.6.5 and 7.6.7. Rule 7.6.6: convert locally. Rule 7.7.3 (required check) stays. Rule 7.7.4 is replaced (sections 1 and 3). |
| C7 | ADR-0009 section 9 | No `audio-render` environment, no GitHub secret, no restore workflow, no clean-up jobs, no tag ruleset. The rows "Secret", "Account", "Logs" and "Rotation" stay. The token stays in the human's password manager (section 1). [Amendment 1](#amendment-1-agents-render-audio-and-make-the-draft-pre-release), rule 2: an agent can use the saved login. |
| C8 | ADR-0009 sections 10.1, 10.3, 11.3 to 11.6, 13.3 and 13.4 | No provenance step. The format check in the pack build. Mirror after each import, model files on the local machine, manual restore. Build order follows "Follow-up" (sections 4 and 6). |
| C9 | ADR-0009 options "Where the render workflow runs" and "How unreviewed audio is trusted"; Q4, Q6 and Q8; R1, R3, R4 and R5 | Option D and option B are chosen. Q4 and Q6 do not apply. Q8 option B is final for v1. Risks: see "Residual risks". |
| C10 | ADR-0006 D4, row `screened`, and Q2 | A `screened` clip does not ship in v1 (section 5). |
| C11 | ADR-0012 section 2, rule 6 | `screened` clips do not ship in the dictionary in v1 (section 5). `agent-checked` items still ship with the "unverified" label. |
| C12 | ADR-0006 D1, rule 3 | The kept model copy is on the local machine only, with no backup (section 6, rule 4; risk R3). |
| C13 | ADR-0009 section 3, rules 1 and 7; rule 4.8.8; sections 10.4, 11.3 and 11.5 | A takedown list. A listed SHA-256 counts as absent from every store, and it never ships (section 6, rule 5). |

ADR-0006 D9 rule 6 and ADR-0012 section 6, rules 2 and 12 do not change. A dictionary item with no approved clip has no clip, in both modes. It shows "No audio for this word" (ADR-0006 D12, rule 3). Bead OtherTongue-a2gs decides if the device voice can speak it.

- [ADR-0018](0018-device-voice-for-dictionary-items.md) section 8, row E7: the device voice can speak such an item, with "Draft audio", in both modes. ADR-0018 amends those rules for dictionary items. Each amended rule has a pointer row in ADR-0018 section 8.

## Amendment 1: agents render audio and make the draft pre-release

**Status:** proposed 2026-12-31 (bead OtherTongue-6l7.276), until the human merges its PR. The decision record is in the `--design` field of the bead. The human answered its scope question on 2026-12-31.

The human, 2026-12-31: "have a PM agent update the other audio rendering beads so agents are also able to render audio and make draft pre-releases to upload to.  I should only need to review audio if a check rejects a rendered clip.  This is a special case since most beads should not be making releases"

An **audio render bead** is a bead whose text asks for a local render of clips and their import. Where a rule below differs from sections 1 to 9, the rule below applies. [building.md](../building.md#audio-import) gives the commands.

1. **Scope.** In an audio render bead, an agent can do the download, the render, the draft pre-release, the upload and the checks. In all other beads, an agent makes no release. This permission does not change the permission settings of the agent program. If that program blocks a step, the agent stops and asks the human.
2. **Download.** The agent can use the saved read-only Hugging Face login of the human (human, 2026-12-30: "Agent, all lesson audio"). It writes the token to a token file that obeys section 1, rule 3. It deletes the token file after the step, also after a failure. It never prints the token. It does not change or delete the saved login.
3. **Plan confirmation.** The agent runs `plan`, reads each text and compares it with the requests of the bead. If it finds a text or a number that it does not expect, it stops and asks the human. It also stops and asks if a text is abusive or unlawful. A vulgar text that the bead requests is not a reason to stop. Then it runs the mode with `--confirm <number of keys>`, for the same `--sha`. The tool builds the plan again and stops before the render if the number differs. With no `--confirm`, the tool asks in the terminal. The option applies to `render`, `screen-only` and `add-rendition`. `plan` lists the keys of `render` only. For the other two modes, the agent first runs the mode with `--confirm 0`. The tool prints the list, then exits with an error. This is expected. `--confirm` proves the number only, not that the agent read the texts.
4. **Draft pre-release.** The import tool prints the create command with `--draft`, `--prerelease` and `--latest=false`. The agent uploads only an output folder that passed `check`. The pre-release flag stays on after the publication. It starts no app release, because the tag does not start with `v` ([ADR-0014](0014-publish-only-from-a-github-release.md) section 1, rule 4). Releases from before this amendment do not change.
5. **Checks.** `compare` and `published` only read, so they run in an agent session. `compare` also fails if the draft is not a pre-release. The CI rules (section 4) do not check this flag.
6. **Own draft only.** If `compare` fails, the agent can delete the draft and make it again (human, 2026-12-31: "Yes, it may delete the draft it created"). It must have made that draft in the same bead. Just before the delete, it checks that the release is still a draft. After it asks the human to publish, it does not change or delete the draft. One exception: if the human refuses to publish, the agent can delete it.
7. **Rejected clip.** "A check rejects a clip" means the screening verdict `removed` (status `screen-failed`, ADR-0009 section 8, rule 3). Only then does the human listen.
   - The agent uploads the draft first, and `compare` must pass. Then, in one message, it names each rejected clip and its file. In the same message, it asks the human to listen to them. It also asks the human to publish or refuse.
   - The agent reports `borderline` clips. The human does not have to listen to them (human, 2026-12-31: "That's correct").
   - What the human hears changes no status. It is not a native speaker approval. Section 5 does not change.
   - A `screen-only` import has no draft. The agent asks the human to listen before the human merges the PR.
8. **Stop before publish.** With or without a rejected clip, the agent stops after `compare` and asks the human to publish. Only the human publishes. No tool command publishes, uploads or deletes a release. The tool prints the agent steps, then a stop, then the publish step of the human.
9. **What stays with the human.** The human deletes a published release, restores, takes down and runs the mirror (section 6). For a restore, the human also makes the draft and uploads the files. The human merges every PR.

**Options not chosen**

| Option | Why not |
|---|---|
| A simulated terminal for the plan confirmation | No code change, but it goes around a check that asks for a person. The steps differ on each system. |
| Read the confirmation from piped input | About the same code. With empty input, the command can end with no render and no clear error. |
| A separate GitHub login for agents that cannot publish | GitHub has one write permission for drafts and for publication. So the login would not stop a publish. |
| The agent also publishes | The human did not grant it. A published release is public, and its files cannot change. |

**Risks.** R4 stays: agents use the GitHub login of the human. So "agents never publish" is a process rule, not a technical block. A wrong file still cannot ship (section 5, rule 4). R7 changes: the agent reads each text before the render, not the human. The human can read the texts before the publication.

## Options considered

O1 keeps ADR-0009 (CI runner). O2 renders at each deploy. O3 is a separate render job on the deployment host, with a persistent store. O4 is a local render with an import (chosen). O5 is a hybrid of O4: (a) an off-host bucket as the store, (b) O4 with local attestations, (c) an import workflow that checks and publishes a draft.

| Criterion | O1 CI runner | O2 at each deploy | O3 host job | O4 local (chosen) | O5 hybrids |
|---|---|---|---|---|---|
| Compute | About 34 s for each clip, 4 CPUs; about 28 h for 3 000; about 450 word clips for each run (4.5 h budget, ADR-0009 7.5.1) | 28 h at each deploy, on the host | 28 h on the host; shares the CPU with the app; benchmark not run there (bead 6l7.168) | About 28 h on a local machine; no effect on the app | As O4 |
| Size and model files | Image built each run; models (6.8 GB) downloaded each run; no cache allowed (ADR-0009 7.6.3); private copy on the host | Image 3.3 GB and models 6.8 GB on the host | Same as O2, in a host volume | Image 3.3 GB and models 6.8 GB (10 GB peak) on the local machine; model copy there only | As O4; O5a adds a bucket |
| Caching | Entries on `main` and the branch; skips existing keys | None: renders all keys again | Content-addressed host store; survives a redeploy, not a host loss without the off-host copy | Entries and releases; skips existing keys; the local folder is temporary | As O4 |
| Determinism and review | Bytes kept in releases; review reads them | Fails: new bytes at each deploy void every approval | Bytes kept in the host store | Bytes kept in releases; review reads the host copy and checks SHA-256; no `screened` clip in lessons (AH6 of ADR-0012) | As O4 |
| Pack integrity | Pack build downloads by `stores/`, checks size and SHA-256, verifies attestations | No stable SHA-256 for the signed manifest | CI cannot reach the host, so the release workflow (ADR-0014) cannot build packs | Pack build downloads by `stores/`, checks size, SHA-256 and format; signed manifest (ADR-0002) unchanged | O5a: CI needs bucket secrets |
| Offline PWA | Clips inside the pack (`audio/<sha256>.<ext>`); service worker does not precache packs (`scripts/check-precache.mjs`) | Same, if the bytes were stable | Same | Same as O1 | Same |
| Licence and credit | Credit line ships (ADR-0006 D10); token in a GitHub environment | Token on the host | Token on an always-on host | Credit line ships; project token in the human's password manager (bead kcg) | As O4 |
| Security | PR data in a job with a token (ADR-0009 7.2); three jobs split privileges; torch CVE-2025-32434 on a clean runner | Renders at each deploy on the app host | Model code on the app host; needs a GitHub upload credential on the host | No network in render; no token, no GitHub credential in the container; human confirms the plan and uploads | O5a: two more secrets |
| Provenance | Attestations | None | None | None: only approved clips ship (H2) | O5b: proves only "the human uploaded it" |
| Failure on deploy | Deploy never renders | Deploy waits on and fails with rendering | Deploy never renders | Deploy never renders. An item with no approved clip has no clip: in an alpha lesson the device voice with "Draft audio" (ADR-0012 section 6), else "No audio for this word" (ADR-0006 D12) | As O4 |
| Rollback and backup | Releases, host mirror, weekly check | Rollback renders again; no backup of approved bytes | Host is the only store unless the off-host copy holds it | Releases are the main store; host mirror and off-host copy; rollback deploys older packs with their clips | O5a: bucket and host |
| Releases (to G3) | About 96 (section 8) | None | None, or as O4 for a second copy | About 32 (section 8) | As O4 |
| Operation for one person | Approve each run, approve the CI run on the job's commit | Nothing, but approvals break | Maintain a render service on the host | About 20 to 30 minutes for each import: start the render, upload, compare, publish, PR, mirror. Plus the plan: about 3 s to read each text, so about 25 minutes for 450 keys (estimates) | O5c: one more workflow and environment |

## For the human at gate OtherTongue-6l7.170

The scope answers are scope input. The human confirms these items at the gate.

**Answered 2026-12-12.** The human accepted this ADR. For item 1, the human decides at G3. For item 5, the human wants the device voice soon (bead OtherTongue-a2gs, which still needs its own ADR).

- [ADR-0018](0018-device-voice-for-dictionary-items.md) is the ADR of bead OtherTongue-a2gs (section 8, row E7).

The items:

1. **Approvals before G3.** Only approved clips count as audio. ADR-0006 D6 rule 4 allows at most 5 % of the audio holders of a strict pack with no audio. Every lesson dialogue line must have audio. So the speaker approves every dialogue line and about 95 % of the other holders before G3: up to about 2 850 of 3 000. With the assumption of section 8, the speaker hears about 4 800 renders, plus the repeat pairs. The human can ship G3 with a gap in the 5 % part only (D6 rule 4 already gives this choice). A dialogue line with no approved clip is rewritten.
   - [ADR-0018](0018-device-voice-for-dictionary-items.md) section 8, row E7: the 5 % limit applies to lesson items only. So before G3 the speaker approves every dialogue line and about 95 % of the other lesson items, not about 2 850 of 3 000 holders. Dictionary items that no lesson uses have no limit in v1.
2. **Public and permanent.** Each release is public and immutable. Every render of an import stays public. This includes a render that the speaker never heard or rejected (section 7, rule 3). v1 deletes no audio release that a `stores/` file names, except a takedown by the human (section 6, rule 5).
3. **Rejected keys.** A rejected key never renders again. A new key comes from the ladder (section 7).
4. **Release count.** About 32 releases up to G3, on the assumption of section 8.
5. **Dictionary device voice.** Not in this ADR. Bead OtherTongue-a2gs decides it. Until then, a dictionary item with no approved clip has no clip.
   - [ADR-0018](0018-device-voice-for-dictionary-items.md) section 8, row E7: the device voice can speak such an item, with "Draft audio", in both modes.

## Consequences

- **Good:**
  - No render workflow, no attestations, no `audio-render` environment, no restore workflow and no clean-up jobs to build.
  - The token never leaves the human's machine. The deployment host holds no GitHub credential.
  - Rendering never touches the app host.
  - About a third of the releases of ADR-0009.
  - An approval still binds exact bytes. The pack build still checks every file, also its format.
- **Bad:**
  - The dictionary has less audio until the speaker catches up. G3 needs about 95 % approved clips, or a gap.
    - [ADR-0018](0018-device-voice-for-dictionary-items.md) section 8, row E7: the device voice fills dictionary gaps, and the 95 % figure applies to lesson items only.
  - A person runs each import: machine time on a local machine and about 20 to 30 minutes of human time. Reading the plan adds about 3 s for each text.
  - Unapproved and rejected renders stay public in releases.
  - The model files have one copy only (risk R3).
  - The machine part of an entry is not proven. A hand-written entry passes CI. It cannot ship without an approval.
  - The `synthetic` and `generator` labels and the Parler credit line rest on the renderer's claim. The speaker checks the sound, not the model.
- **Follow-up** (the `pm` changes these beads after the gate):
  - OtherTongue-6l7.171: the local container of section 1, with the plan, the three modes and the new `rendered` fields.
  - OtherTongue-6l7.174: the import tool (section 3) and the format check function (section 2, rule 5). Rule 4.8.8, the CI format check and the weekly check (section 4). The change of `shape.ts` (section 2). The takedown list and its CI checks (section 6, rule 5). The import and takedown steps in `docs/operations.md`.
  - OtherTongue-6l7.173: the host mirror folder and script (section 6), with the non-root user, the name check and the takedown list. Caddy does not serve clips.
  - OtherTongue-6l7.41: turn on immutable releases and the required check only. No environment and no secret.
  - OtherTongue-6l7.50: drop the provenance step from the pack build, call the format check, and stop on a listed file.
  - OtherTongue-fx8t.31: the portal reads the mirror folder.
  - OtherTongue-6l7.44 (O1) and OtherTongue-6l7.172 (O3): the `pm` closes them or keeps them for a later ADR.
  - OtherTongue-6l7.168: the benchmark on the deployment host, as input for a later O3 ADR.
  - OtherTongue-a2gs: device voice for dictionary items.

## Residual risks

| # | Risk | Mitigation |
|---|---|---|
| R1 | `torch` 2.5.1 has CVE-2025-32434. A library can call `torch.load` on a downloaded file, on the local machine. | Hash-checked files from pinned commits. Safetensors only. The render container has no network, no token, no GitHub credential and no home folder. Its output is checked by SHA-256, magic bytes and format, and only approved bytes ship. |
| R2 | A person with write access deletes an audio release. | Host mirror, off-host copy, weekly check, manual restore (section 6). |
| R3 | The local machine is lost, and the Parler gate is closed (ADR-0006 RR3). | No new clips until a new model path exists. Approved clips are in the releases and the host copy, so they are not affected. |
| R4 | An agent on the local machine uses the human's GitHub login to upload. GitHub cannot tell the two apart. "Agents never upload" is a process rule. | The human runs the upload outside an agent session. A wrong file cannot ship (section 5, rule 4). The human merges every PR. [Amendment 1](#amendment-1-agents-render-audio-and-make-the-draft-pre-release), "Risks": the rule is now "agents never publish". |
| R5 | A person renders again and again until a clip passes screening. | Screening only sorts. Only approved clips ship. |
| R6 | GitHub stops the asset digest or immutable releases. | Rule 4.8.8 fails, and the weekly check fails. The store is replaceable through `stores/` files (ADR-0009 section 12). |
| R7 | A requested text is abusive, and its render becomes a permanent public asset. | Only a PR of this repository gives texts. The human reads each text in the plan (section 1, rule 7). The human merges every PR. Takedown (section 6, rule 5). [Amendment 1](#amendment-1-agents-render-audio-and-make-the-draft-pre-release), "Risks": in an audio render bead, the agent reads each text. |

## Revisit when

- A benchmark on the deployment host (bead OtherTongue-6l7.168) shows that a host render fits and does not slow the app (O3).
- The speaker cannot keep up, and the dictionary needs `screened` clips or the device voice (bead OtherTongue-a2gs).
- A model gives the same bytes on every machine.
- More than one person imports audio.

## Sources

| Source | Status |
|---|---|
| [GitHub Docs: Immutable releases](https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases): assets are protected from change and deletion; the tag cannot be deleted while the release exists; after a release is deleted, the tag cannot be reused; publish from a draft; title and notes stay editable | checked by opening the page, 2026-12-12 |
| [GitHub Docs: Managing releases](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository): with immutable releases you cannot add, replace or delete assets after publication, and you cannot move or delete the tag while the release exists | checked by opening the page, 2026-12-12 |
| [GitHub Docs: About releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases): up to 1 000 assets in one release; each file under 2 GiB; no total size or bandwidth limit; people with write access manage releases | checked by opening the page, 2026-12-12 |
| [GitHub REST API: Release assets](https://docs.github.com/en/rest/releases/assets): the asset object has `digest` (string or null), `size` and `state`. The page does not say when `digest` is `null`, and says nothing about drafts | checked by opening the page, 2026-12-12 |
| [GitHub changelog, 2025-06-03: Releases now expose digests for release assets](https://github.blog/changelog/2025-06-03-releases-now-expose-digests-for-release-assets/): SHA-256, generated at upload time, in the REST API, GraphQL and `gh`. It says nothing about drafts | checked by opening the page, 2026-12-12 |
| [GitHub Docs: Removing sensitive data from a repository](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository): rewrite the history with `git-filter-repo`, then contact GitHub Support for data that cannot be made harmless | checked by opening the page, 2026-12-12 |
| GitHub REST API, latest release of a public repository: `digest` has the form `sha256:<64 hex>`; the release object has `immutable: true` | checked with the API, 2026-12-12 |
| [Spike README](../../spikes/tts/README.md) and [bench README](../../spikes/tts/bench/README.md): Parler CPU time, image and model sizes, memory need | read 2026-12-12 |
| Bead OtherTongue-6l7.168: benchmark not run on the deployment host | read 2026-12-12 |
