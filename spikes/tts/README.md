# Spike: Telugu TTS samples (OtherTongue-iq3.7, Part 2)

This folder makes Telugu audio samples with open TTS models. It also has a blind rating page for the native speaker. The results are in [docs/spikes/0001-tts.md](../../docs/spikes/0001-tts.md).

The clips in `samples/` are evidence for the TTS decision. They stay in git. Product audio does not go into git: [ADR-0009](../../docs/adr/0009-generated-audio-build-storage-and-pinning.md) (proposed) gives how it is made and stored.

| File | Purpose |
|---|---|
| `generate.py` | Makes the samples, the page data, the single-file bundle and the score. |
| `samples/<model>/<nn>.opus` | One clip for each test item (Opus, 32 kbit/s, mono). `<nn>` is the item id in `generate.py`. |
| `samples/NOTICE.md` | Licence of the clips. The repository licence does not cover them. |
| `samples/metrics.json` | Speed, size, model commits and signal checks for each model and clip. |
| `rate.html` | Blind rating page, ranking question and device voice check. |
| `clips.js` | Generated. Repo copy of the clip list (all models, without the clips that screening removed). Not blind. |
| `rate-key.js` | Generated. The key for `clips.js`. The page loads it only when you press **Reveal**. |
| [`bench/`](bench/README.md) | Times rendering and screening on a CPU-only host, as a Portainer stack (bead OtherTongue-6l7.167). |

## Set up (Windows, CPU only)

Note: you need this venv only for `synth`. The `page`, `bundle` and `score` commands use only the Python standard library. Any Python 3.10 or later works for them.

Note: Python 3.14 does not work with the TTS packages. Use `uv` to make a Python 3.11 venv outside the repo. The model files go to the Hugging Face cache, also outside the repo (about 0.7 GB for SYSPIN, 3.8 GB for Parler and 3.1 GB for the screening ASR model).

```bash
uv venv --python 3.11 "$TEMP/tts-venv"
PY="$TEMP/tts-venv/Scripts/python.exe"
uv pip install --python "$PY" --index-url https://download.pytorch.org/whl/cpu --extra-index-url https://pypi.org/simple --index-strategy unsafe-best-match torch==2.5.1 torchaudio==2.5.1
uv pip install --python "$PY" -r spikes/tts/requirements.txt
export HF_HOME="$TEMP/hf-cache"   # optional: keep downloads in one place
```

`imageio-ffmpeg` supplies an `ffmpeg` binary for the Opus encoding. You do not need a system `ffmpeg`.

## Make the samples

Run from `spikes/tts/`:

```bash
"$PY" -I generate.py synth --models syspin-f,syspin-m,parler
"$PY" -I generate.py asr
python -I generate.py report --removed-dir "$HOME/Documents/OtherTongue-review/tts-<date>/removed"
python -I generate.py page
```

- Each run gives the same audio (fixed seeds).
- `synth` trims leading and trailing silence with one rule for every model (frames 40 dB below the loudest frame; 100 ms kept at each end). `metrics.json` has the length before and after.
- `generate.py` pins the Hugging Face commit of each model (`revision`). The committed samples were made before the pins existed, with unpinned `main`. `metrics.json` records the commit that `main` pointed to at that time.
- Meta MMS was dropped on 2026-12-05. It is not in `generate.py` or in the bundle. `.gitignore` still blocks `samples/mms/`.

### Automatic screening

`asr` transcribes each clip with an open Telugu speech recognizer (`vasista22/whisper-telugu-medium`, Apache-2.0, evaluation only; download 3.1 GB). `report` writes `samples/screening.md` and can copy the removed clips to a folder for the human to listen to.

- A clip is removed only if two signals agree: high character error rate (CER) of the transcript, and a failed signal check or a duration outlier.
- A clip with only one signal stays in the set. `screening.md` lists it as borderline.
- `page` and `bundle` leave out the removed clips. The key lists them, and `score` counts each one as a failure (see the decision rule in the spike doc).
- The thresholds are constants in `generate.py` (`CER_HIGH`, `DUR_RATIO_LOW`, `DUR_RATIO_HIGH`). If you change them, run `report`, `page` and `bundle` again. You do not need to run `asr` again.

### Indic Parler-TTS (gated)

The model page needs a Hugging Face login. You must accept the gate conditions. They share at least your username and email with AI4Bharat. This is a decision for the human (bead OtherTongue-3nu).

1. Read the full gate conditions on https://huggingface.co/ai4bharat/indic-parler-tts before you accept them.
2. Use the Hugging Face account that runs the build. The human used a personal account on 2026-12-05. A project account is an open question for the human (see [ADR-0006](../../docs/adr/0006-tts-model-credits-and-clip-replacement.md), Q6).
3. Accept the conditions.
4. Log in: `"$TEMP/tts-venv/Scripts/hf.exe" auth login`. Or set `HF_TOKEN` for one shell.
5. Run `"$PY" -I generate.py synth --models parler`. The download is 3.8 GB. Measured: 6–39 s per clip (mean 12 s) on 4 CPU threads, about 5 minutes for 27 clips.
6. Run `python -I generate.py page` again.

`PARLER_SPEAKER` changes the voice (default `Lalitha`; the card also recommends `Prakash`). `PARLER_REPO` changes the model (no pinned commit then). The code path was smoke-tested with `parler-tts/parler-tts-tiny-v1` only.

## Send the page to the native speaker

Note: send the bundle only after the human decides bead OtherTongue-3nu (Parler gate). Then the speaker rates all candidates in one session.

1. Make the bundle. Use a durable folder outside the repo. Do not use `$TEMP`: a cleanup can delete it, and the key is the only copy.

   ```bash
   python -I generate.py bundle --out "$HOME/Documents/OtherTongue-review/tts-<date>"
   ```

   The command prints the bundle ID (for example `TTS-20261205-ABCD`). It refuses to run if the folder already has a `rate-key.json`.

2. Open `rate-bundle.html` on 1 iPhone and 1 Android phone. Play 2 clips. Press **Save results (JSON)**. If a step fails, do not send the bundle.
3. Send `rate-bundle.html` to the speaker. It works offline and holds all the audio. Ask the speaker to send back the **JSON** file. The CSV file is only for people to read; `score` does not read it.
4. Keep `rate-key.json`. Send it to the speaker only after you receive the results, if the speaker wants to see the voices.
5. Score the JSON results:

   ```bash
   python -I generate.py score --results tts-ratings-<id>-<date>.json --key "$HOME/Documents/OtherTongue-review/tts-<date>/rate-key.json"
   ```

   The command stops if the bundle IDs of the two files are different. It prints the figures for rules 1–3 and 6, and a proposed choice by rule 4 (see the decision rule in the spike doc). It marks a model INCOMPLETE if clips have no score, and it reports duplicate ranking places. You apply the wrong-word exception and check the proposal.

### Bundle contents

- Every clip of each model (Parler, SYSPIN female, SYSPIN male) that screening did not remove.
- 3 repeated clips with new codes, at least 15 clips after the first copy, to check if the scores are consistent. Repeats come only from clips that stay in the set.
- A ranking question: each voice says the same 2 phrases, with a label such as "Voice 2".

### Phones on the same Wi-Fi (optional)

Serve **only the bundle folder**. Do not serve `spikes/tts/`: its page is not blind (the audio paths contain the model names) and `rate-key.js` is in it.

1. Move `rate-key.json` to another durable folder. The server must not offer it.
2. In the bundle folder, run `python -m http.server 8000 --bind 0.0.0.0`.
3. Open `http://<PC address>:8000/rate-bundle.html` on the phone.
4. Stop the server after the test.

## The speaker's results

The results file holds the speaker's opinions and notes. Treat it as personal data.

- Keep results files out of git by default.
- Commit a results file only if the speaker agrees. Remove the speaker's name first.
