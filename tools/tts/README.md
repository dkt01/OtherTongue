# Audio render container

How to render: [docs/building.md, "Audio render"](../../docs/building.md#audio-render). Rules: [ADR-0017](../../docs/adr/0017-render-audio-on-a-local-machine.md) section 1 and [ADR-0009](../../docs/adr/0009-generated-audio-build-storage-and-pinning.md).

| File | Content |
|---|---|
| `profiles/<language>.json` | The fixed recipe fields, presets, seed range, screening profile, encoding profile and model file pins. Read by the key tool, the plan and the container. |
| `core.py` | Plan checks, entries, stores draft and SHA-256 list. Standard library only. |
| `screening.py` | The screening rule `screen-v1` and the limits of the encoded-file check. Standard library only. |
| `audio.py` | Trim, loudness, signal checks, encoding and decoding. |
| `asr.py` | ASR conversion to safetensors, its check and transcription. |
| `render.py` | The container steps: download, model file check, `convert`, `render`, `screen-only` and `add-rendition`. |

Do not publish the image: the ffmpeg binary in it is under the GPL.

## Screening

`render` and `screen-only` follow [ADR-0009](../../docs/adr/0009-generated-audio-build-storage-and-pinning.md) section 8, with the CER method and the thresholds of the spike ([spike 0001](../../docs/spikes/0001-tts.md), "Automatic screening"). The rendition is transcribed. In `render`, the signal checks see the model output before and after the trim. `screen-only` has only the master, which is trimmed and loudness-corrected. So `low-peak`, `near-silent` and `long-trailing-silence` seldom fire there.

## Model file pins

Each file has its size. All files but four have their SHA-256. Four files of the gated model (`preprocessor_config.json`, `special_tokens_map.json`, `tokenizer.json`, `tokenizer_config.json`) have the git blob SHA-1 of the pinned commit instead. Nobody has recorded their SHA-256 yet, which [ADR-0009](../../docs/adr/0009-generated-audio-build-storage-and-pinning.md) section 1 rule 2 and section 7.6 rule 4 ask for. After the first download, record it in the profile.

The ASR weights have two values in the profile. `models.asr.files["flax_model.msgpack"]` is the pin of the source. `models.asr.converted_sha256` is the SHA-256 of the converted `model.safetensors`. It is `null` until a person runs `convert` and a PR records the value. Until then, `render` and `screen-only` stop, the source of about 3 GB stays in the model folder, and each run of `convert` converts again. A converted file is trusted only if it has the recorded SHA-256. The source is deleted only then.

## Change a version

The versions are the pins of ADR-0006 D1. Do not change them without a new native rating. After a change to `requirements.in`, make `requirements.lock` again in this folder:

```bash
uv pip compile requirements.in -o requirements.lock --generate-hashes --python-version 3.11 \
  --python-platform x86_64-manylinux_2_28 --extra-index-url https://download.pytorch.org/whl/cpu \
  --index-strategy unsafe-best-match --emit-index-url --allow-unsafe
```

If a version is also in `nodeps.lock`, the `Dockerfile` or `recipe.runtime` of a profile, change it there too. A unit test compares `torch`, `transformers`, `parler-tts` and Python only.

A new ASR model or a new version of `transformers` or `flax` can change the converted file. Then run `convert` again and record the new SHA-256.

A change to a recipe field gives new keys for new requests ([ADR-0009](../../docs/adr/0009-generated-audio-build-storage-and-pinning.md) section 4, rule 4).
