# Licence notice for the audio samples

The repository licence (BSD-3-Clause) does **not** cover the files in this folder. Each folder has the licence of the model that made it.

## `syspin-f/` and `syspin-m/`: CC-BY-4.0

| Folder | Source model | Commit |
|---|---|---|
| `syspin-f/` | [SYSPIN/tts_vits_coquiai_TeluguFemale](https://huggingface.co/SYSPIN/tts_vits_coquiai_TeluguFemale) | `dbbb16a36333750ef37229044c2ec5e7675aa0c0` |
| `syspin-m/` | [SYSPIN/tts_vits_coquiai_TeluguMale](https://huggingface.co/SYSPIN/tts_vits_coquiai_TeluguMale) | `7ec0a2bfa40c635a5961a069646913564032cc4f` |

- **Licence:** [Creative Commons Attribution 4.0 International (CC-BY-4.0)](https://creativecommons.org/licenses/by/4.0/), as tagged on the model pages.
- **Credit:** "Telugu TTS models by SYSPIN (Hugging Face organisation `SYSPIN`)". This line is provisional (see below).
- **Changes:** Other Tongue made these clips with the models. The text is Other Tongue's test set (see `ITEMS` in `../generate.py`). A full stop was added to bare words. The audio was encoded to Ogg Opus, 32 kbit/s, mono, 48 kHz. No other edits.

**Not confirmed:**

1. The licensor credit line. The model cards have a licence tag only; the card text is empty. The exact name to credit (organisation, institute, funder) is not confirmed.
2. The licence of the training data. The cards do not name the dataset or its terms.

The TTS ADR must resolve both items before any SYSPIN audio ships in a content pack. Bead OtherTongue-iq3.19 tracks this work. Unverified lead for the licensor: the SYSPIN project site / IISc Bengaluru.

## `mms/`: not in git

`generate.py synth --models mms` makes clips with [facebook/mms-tts-tel](https://huggingface.co/facebook/mms-tts-tel) (commit `dea6807154acc01918581982dcd40a116882a14d`). That model is CC-BY-NC-4.0 (non-commercial). Its clips are evaluation material for the blind test only. They stay on the local disk and are git-ignored (`../.gitignore`). Do not commit them and do not ship them.

## `metrics.json`

Measurements made by Other Tongue. Same licence as the repository.
