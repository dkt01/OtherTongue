# Spike: Telugu TTS samples (OtherTongue-iq3.7, Part 2)

This folder makes Telugu audio samples with open TTS models. It also has a blind rating page for the native speaker. The results are in [docs/spikes/0001-tts.md](../../docs/spikes/0001-tts.md).

| File | Purpose |
|---|---|
| `generate.py` | Makes the samples, the page data, the single-file bundle and the score. |
| `samples/<model>/<nn>.opus` | One clip for each test item (Opus, 32 kbit/s, mono). `<nn>` is the item id in `generate.py`. |
| `samples/NOTICE.md` | Licence of the clips. The repository licence does not cover them. |
| `samples/metrics.json` | Speed, size, model commits and signal checks for each model and clip. |
| `rate.html` | Blind rating page, ranking question and device voice check. |
| `clips.js` | Generated. Repo copy of the clip list (SYSPIN only, because MMS clips are not in git). |
| `rate-key.js` | Generated. The key for `clips.js`. The page loads it only when you press **Reveal**. |

## Set up (Windows, CPU only)

Note: you need this venv only for `synth`. The `page`, `bundle` and `score` commands use only the Python standard library. Any Python 3.10 or later works for them.

Note: Python 3.14 does not work with the TTS packages. Use `uv` to make a Python 3.11 venv outside the repo. The model files go to the Hugging Face cache, also outside the repo (about 0.8 GB for SYSPIN and MMS, plus 3.8 GB for Parler).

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
"$PY" -I generate.py synth --models syspin-f,syspin-m,mms
python -I generate.py page
```

- Each run gives the same audio (fixed seeds).
- `generate.py` pins the Hugging Face commit of each model (`revision`). The committed samples were made before the pins existed, with unpinned `main`. `metrics.json` records the commit that `main` pointed to at that time.
- The MMS clips stay on your disk only. `.gitignore` keeps them out of git (CC-BY-NC, see `samples/NOTICE.md`).

### Indic Parler-TTS (gated)

The model page needs a Hugging Face login. You must accept the gate conditions. They share at least your username and email with AI4Bharat. This is a decision for the human (bead OtherTongue-3nu).

1. Read the full gate conditions on https://huggingface.co/ai4bharat/indic-parler-tts before you accept them.
2. Use a Hugging Face account that the project owns, not a personal account.
3. Accept the conditions.
4. Log in: `"$TEMP/tts-venv/Scripts/hf.exe" auth login`. Or set `HF_TOKEN` for one shell.
5. Run `"$PY" -I generate.py synth --models parler`. The download is 3.8 GB. Estimated time: 10–40 s per clip, so about 5–20 minutes for 27 clips (not measured).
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

- Every clip of each shippable model (SYSPIN, and Parler if it ran).
- 5 MMS clips only, as a reference voice (anchors).
- 5 repeated clips with new codes, to check if the scores are consistent.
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
