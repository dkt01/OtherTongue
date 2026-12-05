# Spike: Telugu TTS samples (OtherTongue-iq3.7, Part 2)

This folder makes Telugu audio samples with open TTS models. It also has a blind rating page for the native speaker. The results are in [docs/spikes/0001-tts.md](../../docs/spikes/0001-tts.md).

| File | Purpose |
|---|---|
| `generate.py` | Makes the samples, the page data and the single-file bundle. |
| `samples/<model>/<nn>.opus` | One clip for each test item (Opus, 32 kbit/s, mono). `<nn>` is the item id in `generate.py`. |
| `samples/metrics.json` | Speed, size and signal checks for each model and clip. |
| `rate.html` | Blind rating page and device voice check. |
| `clips.js` | Generated. Shuffled clip list with random codes. |
| `rate-key.js` | Generated. The code-to-model key. The page loads it only when you press **Reveal**. |

## Set up (Windows, CPU only)

Note: Python 3.14 does not work with these packages. Use `uv` to make a Python 3.11 venv outside the repo. The model files go to the Hugging Face cache, also outside the repo.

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
"$PY" -I generate.py page
```

Each run gives the same audio (fixed seeds). `page` makes new random codes each time.

### Indic Parler-TTS (gated)

The model page needs a Hugging Face login. You must accept the terms, and the terms share your username and email with AI4Bharat. This is a decision for the human.

1. Accept the terms on https://huggingface.co/ai4bharat/indic-parler-tts.
2. Log in: `"$TEMP/tts-venv/Scripts/hf.exe" auth login`. Or set `HF_TOKEN` for one shell.
3. Run `"$PY" -I generate.py synth --models parler` (download 3.8 GB; about 15 to 30 minutes on CPU, not measured).
4. Run `"$PY" -I generate.py page` again.

`PARLER_SPEAKER` changes the voice (default `Lalitha`; the card also recommends `Prakash`). `PARLER_REPO` changes the model. The code path was smoke-tested with `parler-tts/parler-tts-tiny-v1` only.

## Send the page to the native speaker

```bash
"$PY" -I generate.py bundle --out "$TEMP/tts-bundle"
```

This makes two files outside the repo:

- `rate-bundle.html`: one file with all audio inside. It works offline. Send this file first.
- `rate-key.json`: the key. Send it only after you receive the results.

Note: in the repo version of `rate.html`, the audio file paths contain the model names. Use the bundle for a blind test.

To test on phones in the same Wi-Fi network, serve this folder: `python -m http.server 8000 --bind 0.0.0.0`. Then open `http://<PC address>:8000/rate.html`. Stop the server after the test.
