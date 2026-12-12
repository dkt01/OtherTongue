# Spike: TTS benchmark as a Portainer stack (OtherTongue-6l7.167)

This folder measures how long Indic Parler-TTS and the ASR screening take on a CPU-only `linux/amd64` host with Docker and Portainer. It is throwaway code. No CI job builds or publishes the image.

The model pins are those of [ADR-0006](../../../docs/adr/0006-tts-model-credits-and-clip-replacement.md) D1 and the screening rule is that of [spike 0001](../../../docs/spikes/0001-tts.md). The master and rendition files follow [ADR-0009](../../../docs/adr/0009-generated-audio-build-storage-and-pinning.md) section 2.

| File | Purpose |
|---|---|
| `compose.yaml` | The stack that you paste into Portainer. |
| `Dockerfile` | CPU image: pinned base image and hash-locked packages. The build context is `spikes/tts/`. |
| `bench.py` | The `download` and `run` steps. It reuses `../generate.py`. |
| `recipes.json` | The 30 fixed recipes. |
| `pins.json` | Model repositories, commits and file hashes. |
| `requirements.lock`, `nodeps.lock` | Python packages with hashes. |

## What the stack does

1. `download` fetches the model files into the volume `ot-tts-bench-models`, checks them and converts the ASR weights to safetensors. It is the only service with a network. A later run fetches nothing.
2. `render` starts when `download` succeeds. It has no network. It renders the recipes, then screens them, and prints the results in its log.

Both services run as user 10001 with a read-only root filesystem, no capabilities, `no-new-privileges` and no published port.

The recipes are 10 words, 10 examples and 10 lesson-length lines. The words and 5 of the examples are items of [`clips.js`](../clips.js). `clips.js` has no lesson-length line. So the other 5 examples and all lines use the text of example records in `content/te/examples/` (CC BY-SA 4.0, see `content/NOTICE.md`). A lesson-length line is 1 record or 2 records in sequence. No native speaker checked this text. It is for timing only.

## Before you start

- A `linux/amd64` host with Docker and Portainer (standalone Docker, not Swarm).
- About 20 GB of free disk. The image is about 3.3 GB and the build cache is larger than the image. The model volume needs about 10 GB during the first download and about 6.8 GB after it.
- RAM: at least 8 GB free is a safe start (not measured with the real models, see [Checked on a PC](#checked-on-a-pc)). Each service has a limit of 12 GB (`BENCH_MEM_LIMIT`).
- The Hugging Face account that accepted the gate of [Indic Parler-TTS](https://huggingface.co/ai4bharat/indic-parler-tts). Read [the gate note](../README.md#indic-parler-tts-gated) first.

## Run it in Portainer

1. On Hugging Face, make a **fine-grained** access token. Give it only read access to public gated repositories.
2. On the host, put the token in a file that only user 10001 can read. The command does not put the token in your shell history. Run it, paste the token, press Enter, then press Ctrl-D. Keep the file until you remove the stack, because each deploy mounts it:

   ```bash
   sudo install -d -m 755 /opt/ot-tts-bench
   sudo sh -c 'umask 077; cat > /opt/ot-tts-bench/hf_token'
   sudo chown 10001 /opt/ot-tts-bench/hf_token
   sudo chmod 400 /opt/ot-tts-bench/hf_token
   ```

3. In Portainer, open **Stacks**, then **Add stack**. Name it `ot-tts-bench`. Select **Web editor** and paste the content of [`compose.yaml`](compose.yaml).
4. Under **Environment variables**, set what you need:

   | Variable | Default | Meaning |
   |---|---|---|
   | `BENCH_CPUS` | `4` | CPU limit, for example `2` or `4`. Docker refuses a value above the number of CPUs of the host. PyTorch uses this number of threads (rounded up). |
   | `BENCH_MODE` | `benchmark` | `benchmark` or `determinism`. |
   | `BENCH_SET` | `all` | `all`, or a comma list of `words`, `examples`, `lines` and recipe ids (for example `w01,l01`). |
   | `BENCH_MEM_LIMIT` | `12g` | Memory limit of each service. |
   | `BENCH_HF_TOKEN_FILE` | `/opt/ot-tts-bench/hf_token` | Path of the token file on the host. |
   | `BENCH_IMAGE` | `ot-tts-bench:local` | Image name. |
   | `BENCH_CONTEXT` | this repository, branch `main`, folder `spikes/tts` | Build context. To build one commit, put its full hash in place of `main`. |

5. Press **Deploy the stack**. The first deploy builds the image and downloads about 6.9 GB of model files. It can take a long time. If Portainer reports an error or a timeout during the build, build the image on the host, then deploy again. Compose then uses the local image:

   ```bash
   docker build -t ot-tts-bench:local -f bench/Dockerfile "https://github.com/dkt01/OtherTongue.git#main:spikes/tts"
   ```

6. Open **Containers**, then the `render` container of the stack, then **Logs**. Raise the number of lines that the page shows. Wait for the line `done`. Copy the log or press **Download logs**. If `download` failed, read its log.
7. To run again with other values, change the variables and press **Update the stack**. To run again with the same values, start the `render` container. Run `benchmark` with `BENCH_CPUS` 2 and 4, and `determinism` once.
8. When you are done, remove everything:
   1. **Stacks**: delete `ot-tts-bench`.
   2. **Volumes**: remove `ot-tts-bench-models`.
   3. **Images**: remove `ot-tts-bench:local`, and `python:3.11-slim-bookworm` if nothing else uses it.
   4. On the host: `sudo rm -r /opt/ot-tts-bench`.
   5. On Hugging Face: revoke the token.
   6. Optional: `docker builder prune` removes the build cache. It removes all unused build cache of the host, not only the cache of this image.

## Read the results

- `benchmark` prints one line for each clip when it renders and one line when it screens. Then it prints a table with render time, screening time, peak RAM and output size for each clip.
- The summary gives mean and maximum seconds for each group, the totals, an estimate for 3000 clips, and the image, model and disk sizes. The times do not include model load. "Render time" includes trim, loudness and both encodings.
- Peak RAM is the peak resident memory of the Python process during that step.
- The verdicts use the spike rule with a fixed 0.19 s for each akshara. They do not include the encoded-file check of ADR-0006 D7. They say nothing about pronunciation.
- `determinism` renders 5 recipes twice and prints the SHA-256 of each master (FLAC) and rendition (Opus in WebM). Compare the `run1` lines of two deploys or two computers. Use the same `BENCH_CPUS`, because the thread count can change the bytes.
- A container that stops with exit code 137 ran out of memory. Raise `BENCH_MEM_LIMIT`, or free memory on the host.

## Compare with a PC

Run the same image on a PC with Docker, from the repository root. `BENCH_CONTEXT=..` builds from your checkout. Give `BENCH_HF_TOKEN_FILE` the absolute path of a token file (`hf auth login` makes one in `~/.cache/huggingface/token`). On Linux, user 10001 must be able to read the file, as in step 2.

```bash
BENCH_CONTEXT=.. BENCH_MODE=determinism BENCH_CPUS=4 BENCH_HF_TOKEN_FILE="$HOME/.cache/huggingface/token" \
  docker compose -f spikes/tts/bench/compose.yaml up --build
docker compose -f spikes/tts/bench/compose.yaml down --volumes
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
| Portainer: paste, build from the Git URL, deploy | **Not checked.** |

## Change the versions

The versions are the pins of ADR-0006 D1. Do not change them without a new native rating. To make `requirements.lock` again after a change to `requirements.in`, run in this folder:

```bash
uv pip compile requirements.in -o requirements.lock --generate-hashes --python-version 3.11 \
  --python-platform x86_64-manylinux_2_28 --extra-index-url https://download.pytorch.org/whl/cpu \
  --index-strategy unsafe-best-match --emit-index-url --allow-unsafe
```

`torch` 2.5.1 and `transformers` 4.46.1 have published advisories (ADR-0009 section 7.6, rule 7). The stack loads only hash-checked safetensors files, and the step that runs the models has no network.
