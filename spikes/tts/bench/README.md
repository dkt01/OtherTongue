# Spike: TTS benchmark as a Portainer stack (OtherTongue-6l7.167)

This folder measures how long Indic Parler-TTS and the ASR screening take on a CPU-only `linux/amd64` host with Docker and Portainer. It is throwaway code. No CI job builds or publishes the image.

The model pins come from [ADR-0006](../../../docs/adr/0006-tts-model-credits-and-clip-replacement.md) D1. The screening rule comes from [spike 0001](../../../docs/spikes/0001-tts.md). The master and rendition files follow [ADR-0009](../../../docs/adr/0009-generated-audio-build-storage-and-pinning.md) section 2.

| File | Purpose |
|---|---|
| `compose.yaml` | The stack that you paste into Portainer. |
| `Dockerfile` | CPU image: pinned base image and hash-locked packages. The build context is `spikes/tts/`. |
| `bench.py` | The `download` and `run` steps. It reuses `../generate.py`. |
| `recipes.json` | The 30 fixed recipes. The license of its Telugu text is not the license of the code (see below). |
| `pins.json` | Model repositories, commits and file hashes. |
| `requirements.in` | The package versions that `requirements.lock` is made from. |
| `requirements.lock`, `nodeps.lock` | Python packages with hashes. |

## What the stack does

1. `download` fetches the model files into the volume `ot-tts-bench-models`, checks them and converts the ASR weights to safetensors. It is the only service with a network. A later run checks the files and fetches only a missing or damaged file.
2. `render` starts when `download` succeeds. It has no network. It renders the recipes, then screens them, and prints the results in its log.

Both services run as user 10001 with a read-only root filesystem, no capabilities, `no-new-privileges` and no published port.

The recipes are 10 words, 10 examples and 10 lesson-length lines. The words and 5 of the examples are entries of `ITEMS` in [`generate.py`](../generate.py), the source of [`clips.js`](../clips.js). `clips.js` has no lesson-length line. So the other 5 examples and all lines use the text of example records in `content/te/examples/`. A lesson-length line is 1 record or 2 records in sequence. No native speaker checked this text. It is for timing only.

The text that `recipes.json` copies from `content/te/examples/` is licensed under CC BY-SA 4.0, not BSD-3-Clause (see [`content/NOTICE.md`](../../../content/NOTICE.md)).

## Before you start

- A `linux/amd64` host with Docker and Portainer (standalone Docker, not Swarm).
- `git` installed on the Docker host, for the steps in [Run it in Portainer](#run-it-in-portainer). The default build context is a Git URL, and the Docker engine needs the `git` of the host to fetch it. If the host has no `git`, see [Without git on the host](#without-git-on-the-host).
- This folder on branch `main`. The default build context uses `main`. Before the folder is there, paste `compose.yaml` from your checkout and set `BENCH_CONTEXT` to a commit that has the folder.
- Free disk: about 20 GB. The image is about 3.3 GB and the build cache is larger than the image. The model volume needs about 10 GB during the first download and about 6.8 GB after it.
- Free RAM: at least 8 GB. This figure is not measured with the real models (see [Checked on a PC](#checked-on-a-pc)). Each service has a limit of 12 GB (`BENCH_MEM_LIMIT`) and no swap.
- The Hugging Face account that accepted the gate of [Indic Parler-TTS](https://huggingface.co/ai4bharat/indic-parler-tts). Read [the gate note](../README.md#indic-parler-tts-gated) first.

## Run it in Portainer

1. On Hugging Face, make a **fine-grained** access token. Give it only read access to public gated repositories.
2. On the host, put the token in a file that only user 10001 can read. Run these commands. They do not put the token in your shell history. The second command waits for input:
   1. Paste the token.
   2. Press Enter.
   3. Press Ctrl-D.

   ```bash
   sudo install -d -m 755 /opt/ot-tts-bench
   sudo sh -c 'umask 077; cat > /opt/ot-tts-bench/hf_token'
   sudo chown 10001 /opt/ot-tts-bench/hf_token
   sudo chmod 400 /opt/ot-tts-bench/hf_token
   ```

   Keep the file until you remove the stack, because each deploy mounts it.

3. In Portainer, start a new stack:
   1. Open **Stacks**, then **Add stack**.
   2. Enter the name `ot-tts-bench`.
   3. Select **Web editor**.
   4. Paste the content of [`compose.yaml`](compose.yaml).
4. Under **Environment variables**, set what you need:

   | Variable | Default | Meaning |
   |---|---|---|
   | `BENCH_CPUS` | `4` | CPU limit, for example `2` or `4`. Docker refuses a value above the number of CPUs of the host. PyTorch uses this number of threads (rounded up). |
   | `BENCH_MODE` | `benchmark` | `benchmark` or `determinism`. |
   | `BENCH_SET` | `all` | `all`, or a comma list of `words`, `examples`, `lines` and recipe ids (for example `w01,l01`). In `determinism` mode, `all` gives 5 fixed recipes (`w01`, `w05`, `e01`, `e06`, `l01`). A smaller set gives its first 5 recipes, in the order of `recipes.json`. |
   | `BENCH_MEM_LIMIT` | `12g` | Memory limit of each service. The service cannot use swap. |
   | `BENCH_HF_TOKEN_FILE` | `/opt/ot-tts-bench/hf_token` | Path of the token file on the host. |
   | `BENCH_IMAGE` | `ot-tts-bench:local` | Image name. |
   | `BENCH_CONTEXT` | this repository, branch `main`, folder `spikes/tts` | Build context. For a run that you want to repeat or compare, put a full commit hash in place of `main`. |

5. Press **Deploy the stack**. The first deploy builds the image and downloads about 6.8 GB of model files. It can take a long time.

   If Portainer reports an error or a timeout during the build:
   1. Build the image on the host with the command below.
   2. Deploy the stack again. Compose then uses the local image.

   ```bash
   docker build -t ot-tts-bench:local -f bench/Dockerfile "https://github.com/dkt01/OtherTongue.git#main:spikes/tts"
   ```

6. Open **Containers**, then the `render` container of the stack, then **Logs**. Raise the number of lines that the page shows. Wait for a line that starts with `done`. Copy the log or press **Download logs**. If `download` failed, read its log.
7. Run `benchmark` with `BENCH_CPUS` 2 and 4, and `determinism` once. For each new run:
   1. Save the log of the last run. An update can make a new container, and then the old log is gone.
   2. To change values, change the variables and press **Update the stack**.
   3. To run again with the same values, start the `render` container.

   Compose does not build again while an image with the name in `BENCH_IMAGE` exists. After you change `BENCH_CONTEXT`, or to get newer code from `main`, delete the stack, remove the image and add the stack again. The volume stays, so nothing is downloaded again. The log line `code sha256` shows which code ran. Two images with different code print different values.
8. When you are done, remove everything:
   1. **Stacks**: delete `ot-tts-bench`.
   2. **Volumes**: remove `ot-tts-bench-models`.
   3. **Images**: remove `ot-tts-bench:local`, and `python:3.11-slim-bookworm` if nothing else uses it.
   4. On the host: `sudo rm -r /opt/ot-tts-bench`.
   5. On Hugging Face: revoke the token.
   6. Optional: `docker builder prune` removes the build cache. It removes all unused build cache of the host, not only the cache of this image.

## Without git on the host

Both ways below need no `git` on the Docker host. Do steps 1 and 2 of [Run it in Portainer](#run-it-in-portainer) first. **Neither way was tried in Portainer.**

### Portainer clones the repository

Portainer has its own Git client. The build then uses the files of its clone.

1. In Portainer, open **Stacks**, then **Add stack**.
2. Enter the name `ot-tts-bench`.
3. Select **Repository**.
4. Enter these values. The repository is public, so leave authentication off.

   | Field | Value |
   |---|---|
   | Repository URL | `https://github.com/dkt01/OtherTongue` |
   | Repository reference | `refs/heads/main` |
   | Compose path | `spikes/tts/bench/compose.yaml` |

5. Add the environment variable `BENCH_CONTEXT` with the value `..`. A relative context starts at the folder of `compose.yaml`, so `..` is `spikes/tts`.
6. Continue with steps 4 to 8 of [Run it in Portainer](#run-it-in-portainer). To get newer code, delete the stack, remove the image and add the stack again, as in step 7.

### Build on another computer

The other computer needs Docker and a checkout of this repository.

1. In the root of the checkout, build the image and save it to a file:

   ```bash
   docker build --platform linux/amd64 -t ot-tts-bench:local -f spikes/tts/bench/Dockerfile spikes/tts
   docker save -o ot-tts-bench.tar ot-tts-bench:local
   ```

2. Copy `ot-tts-bench.tar` to the host.
3. On the host, load the image:

   ```bash
   docker load -i ot-tts-bench.tar
   ```

4. Continue with steps 3 to 8 of [Run it in Portainer](#run-it-in-portainer). Compose uses the loaded image and does not fetch the build context.

## Read the results

- `benchmark` prints one line for each clip when it renders and one line when it screens. Then it prints a table with render time, screening time, peak RAM and output size for each clip.
- The summary gives mean and maximum seconds for each group, the totals, an estimate for 3000 clips, and the image, model and disk sizes. The times do not include model load. "Render time" includes trim, loudness and both encodings.
- The disk figure does not include the build cache. The line "model volume at its peak" gives the size during the first download.
- Peak RAM is the peak resident memory of the Python process during that step. If the log has a warning about the peak RAM counter, each value is the highest value since the process started.
- The verdicts (`keep`, `borderline`, `removed`) use the spike rule with a fixed 0.19 s for each akshara. They do not include the encoded-file check of ADR-0006 D7. They say nothing about pronunciation.
- `determinism` renders 5 recipes twice and prints the SHA-256 of each master (FLAC) and rendition (Opus in WebM). Compare the `run1` lines of two deploys or two computers. Use the same `BENCH_CPUS`, because the thread count can change the bytes.
- A clip that fails prints a `FAILED` line and the run goes on. The summary leaves it out. The last line is then `done with N failed clip(s)` and the container exits with code 1.
- A container that stops with exit code 137 ran out of memory. Raise `BENCH_MEM_LIMIT`, or free memory on the host.

## Compare with a PC

Run the same code on a PC with Docker, from the root of a checkout. `BENCH_CONTEXT=..` builds from your checkout.

1. Make a second fine-grained token, as in step 1 of [Run it in Portainer](#run-it-in-portainer). Do not mount the token file of `hf auth login`, and do not change its owner.
2. Put the token in its own file. The second command waits for input: paste the token, then press Enter and Ctrl-D.

   ```bash
   install -d -m 700 "$HOME/ot-tts-bench"
   (umask 077; cat > "$HOME/ot-tts-bench/hf_token")
   ```

3. On Linux, give the file to user 10001:

   ```bash
   sudo chown 10001 "$HOME/ot-tts-bench/hf_token"
   sudo chmod 400 "$HOME/ot-tts-bench/hf_token"
   ```

4. Run the stack:

   ```bash
   BENCH_CONTEXT=.. BENCH_MODE=determinism BENCH_CPUS=4 BENCH_HF_TOKEN_FILE="$HOME/ot-tts-bench/hf_token" \
     docker compose -f spikes/tts/bench/compose.yaml up --build
   ```

5. Remove the containers and the volume, then the token file. Revoke the token on Hugging Face.

   ```bash
   docker compose -f spikes/tts/bench/compose.yaml down --volumes
   rm -rf "$HOME/ot-tts-bench"
   ```

## Checked on a PC

Checked on 2026-12-12 with Docker Desktop on a PC with too little free disk for the model weights. **No run used the real Parler or ASR weights.** So there are no timing or memory figures for them here. The CPU figures of the spike are in [`../README.md`](../README.md#indic-parler-tts-gated).

| Check | Result |
|---|---|
| Image build, read-only root, no capabilities, user 10001 | Passed. The image is 3.3 GB. |
| Download of the small pinned files, also the gated ones, then a second download | Passed. The second run fetched nothing. |
| ASR conversion, with a random model in the Flax format | Passed. The converted model gave the same output as the source. |
| Memory of the conversion | A 277 MB model added about 2.1 times its size to the peak. For the 3.1 GB model this gives about 6.5 GB (an estimate). |
| `benchmark` and `determinism` with no network, with a tone in place of the Parler model and a random ASR model | Passed. |
| Parler model object from the pinned config, on the `meta` device (no weights) | Passed. |
| Parler weights: load, render, time and memory | **Not checked.** |
| Real ASR weights: conversion and screening | **Not checked.** |
| Paths of `BENCH_CONTEXT=..` with `docker compose config` | Passed. It resolves to `spikes/tts`, also when run from another folder. |
| Compose with a local image and a Git URL that cannot be reached | Passed. It made the containers and did not fetch the URL. |
| Portainer: paste or Repository stack, build from the Git URL or from the clone, deploy | **Not checked.** |
| `docker save` and `docker load` on a second computer | **Not checked.** |

After the review fixes, the image was not built again. The download, verify, failed-clip and recipe selection code of `bench.py` ran on the PC with stand-ins for the models and for the Hugging Face download.

## Change the versions

The versions are the pins of ADR-0006 D1. Do not change them without a new native rating. After a change to `requirements.in`, make `requirements.lock` again. Run this command in this folder:

```bash
uv pip compile requirements.in -o requirements.lock --generate-hashes --python-version 3.11 \
  --python-platform x86_64-manylinux_2_28 --extra-index-url https://download.pytorch.org/whl/cpu \
  --index-strategy unsafe-best-match --emit-index-url --allow-unsafe
```

`torch` 2.5.1 has CVE-2025-32434 (ADR-0009 section 7.6, rule 7). The stack loads only hash-checked safetensors files, and the step that runs the models has no network.
