# Licence notice for the audio samples

The repository licence (BSD-3-Clause) does **not** cover the files in this folder. Each folder has the licence of the model that made it.

## `syspin-f/` and `syspin-m/`: CC-BY-4.0

| Folder | Source model | Commit |
|---|---|---|
| `syspin-f/` | [SYSPIN/tts_vits_coquiai_TeluguFemale](https://huggingface.co/SYSPIN/tts_vits_coquiai_TeluguFemale) | `dbbb16a36333750ef37229044c2ec5e7675aa0c0` |
| `syspin-m/` | [SYSPIN/tts_vits_coquiai_TeluguMale](https://huggingface.co/SYSPIN/tts_vits_coquiai_TeluguMale) | `7ec0a2bfa40c635a5961a069646913564032cc4f` |

- **Licence:** [Creative Commons Attribution 4.0 International (CC-BY-4.0)](https://creativecommons.org/licenses/by/4.0/), as tagged on the model pages.
- **Credit:** "Telugu audio generated with the SYSPIN Telugu text-to-speech models (VITS, female and male voices) by the SYSPIN project, SPIRE Lab, Indian Institute of Science (IISc), Bengaluru (https://huggingface.co/SYSPIN), licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). The models are trained on SYSPIN data (SPIRE Lab, IISc, with Bhashini AI Solutions; supported by GIZ FAIR Forward and the Digital India Bhashini Division). Other Tongue generated the audio from its own text and encoded it to Opus. No endorsement by IISc is implied. Provided without warranty." 
- **Changes:** Other Tongue made these clips with the models. The text is Other Tongue's test set (see `ITEMS` in `../generate.py`). A full stop was added to bare words. Leading and trailing silence was trimmed (100 ms kept at each end). The audio was encoded to Ogg Opus, 32 kbit/s, mono, 48 kHz. No other edits.

The licence research (bead OtherTongue-iq3.19) found the licensor and the training data. SYSPIN audio is not used in the app (decision 2026-12-05); these clips are evaluation samples only.

## `parler/`: Apache-2.0

- **Source model:** [ai4bharat/indic-parler-tts](https://huggingface.co/ai4bharat/indic-parler-tts), commit `660bc53c64ae83150613264111708a0465211237`. Voice: speaker "Lalitha".
- **Licence:** [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0), as given on the model card. Access is gated; the project owner accepted the gate conditions with a personal Hugging Face account (bead OtherTongue-3nu).
- **Changes:** same as for SYSPIN (Other Tongue test text, full stop on bare words, silence trimmed, Ogg Opus 32 kbit/s).
- **Credit (approved by the human, 2026-12-05; use this line wherever Parler audio ships):** "Telugu audio generated with Indic Parler-TTS by AI4Bharat, IIT Madras (https://huggingface.co/ai4bharat/indic-parler-tts), licensed under Apache-2.0, based on Parler-TTS by Hugging Face. Training data includes GLOBE (CC0), Rasa, IndicVoices and IndicVoices-R (AI4Bharat, CC BY 4.0), SYSPIN/LIMMITS (SPIRE Lab, IISc, CC BY 4.0) and the Indic TTS database: COPYRIGHT 2016 TTS Consortium, TDIL, MeitY, represented by Hema A Murthy & S Umesh, Department of Computer Science and Engineering and Electrical Engineering, IIT Madras. Other Tongue generated the audio from its own text. No endorsement is implied. Provided without warranty."
- **Do not** add DRM or extra terms to the audio, and do not present the voices as the real speakers behind them (Lalitha, Prakash).

## Meta MMS: dropped

Earlier bundles had a few clips from [facebook/mms-tts-tel](https://huggingface.co/facebook/mms-tts-tel) (CC-BY-NC-4.0, non-commercial) as a reference voice. MMS was dropped on 2026-12-05. Its clips are not in this folder, not in git and not in the bundle. Commit `66eabbe` in the history of PR #14 still has them (see `docs/spikes/0001-tts.md`).

## `metrics.json`, `asr.json` and `screening.md`

Measurements and transcripts made by Other Tongue. Same licence as the repository.
