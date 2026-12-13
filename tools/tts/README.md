# Audio render container

How to render: [docs/building.md, "Audio render"](../../docs/building.md#audio-render). Rules: [ADR-0017](../../docs/adr/0017-render-audio-on-a-local-machine.md) section 1 and [ADR-0009](../../docs/adr/0009-generated-audio-build-storage-and-pinning.md).

| File | Content |
|---|---|
| `profiles/<language>.json` | The fixed recipe fields, presets, seed range, encoding profile and model file pins. Read by the key tool, the plan and the container. |
| `core.py` | Plan check, entries, stores draft and SHA-256 list. Standard library only. |
| `render.py` | Model download, model file check, render, trim, loudness and encoding. |

Do not publish the image: the ffmpeg binary in it is under the GPL.

## Model file pins

Each file has its size. All files but four have their SHA-256. Four files of the gated model (`preprocessor_config.json`, `special_tokens_map.json`, `tokenizer.json`, `tokenizer_config.json`) have the git blob SHA-1 of the pinned commit instead. Nobody has recorded their SHA-256 yet, which [ADR-0009](../../docs/adr/0009-generated-audio-build-storage-and-pinning.md) section 3 rule 2 and section 7.6 rule 4 ask for. After the first download, record it in the profile.

## Change a version

The versions are the pins of ADR-0006 D1. Do not change them without a new native rating. After a change to `requirements.in`, make `requirements.lock` again in this folder:

```bash
uv pip compile requirements.in -o requirements.lock --generate-hashes --python-version 3.11 \
  --python-platform x86_64-manylinux_2_28 --extra-index-url https://download.pytorch.org/whl/cpu \
  --index-strategy unsafe-best-match --emit-index-url --allow-unsafe
```

If a version is also in `nodeps.lock`, the `Dockerfile` or `recipe.runtime` of a profile, change it there too. A unit test compares them.

A change to a recipe field gives new keys for new requests ([ADR-0009](../../docs/adr/0009-generated-audio-build-storage-and-pinning.md) section 4, rule 4).
