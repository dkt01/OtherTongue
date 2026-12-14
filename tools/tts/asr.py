"""The ASR model: conversion to safetensors, its check and transcription (ADR-0017 section 1, rule 5).

torch, flax and transformers load inside the functions, so that the unit tests run without them.
"""

from __future__ import annotations

import json
import os
import shutil
from pathlib import Path

SOURCE_RATE = 16000


def to_safetensors(folder: Path) -> None:
    """Flax msgpack (not pickle) to `model.safetensors` (ADR-0009 section 7.6, rule 6, step 1)."""
    os.environ["JAX_PLATFORMS"] = "cpu"
    from transformers import WhisperForConditionalGeneration

    # The log says that proj_out.weight is newly initialized. It is tied to the decoder embedding,
    # so it is not used and not saved.
    model = WhisperForConditionalGeneration.from_pretrained(folder, from_flax=True, local_files_only=True,
                                                            trust_remote_code=False)
    # save_pretrained also writes config files. Keep only the weights, so that the pinned config
    # files stay as downloaded.
    side = folder / "convert"
    try:
        model.save_pretrained(side, safe_serialization=True)
        os.replace(side / "model.safetensors", folder / "model.safetensors")
    finally:
        shutil.rmtree(side, ignore_errors=True)


def load(folder: Path):
    """A function that gives the transcript of 16 kHz mono samples."""
    import torch
    from transformers import WhisperForConditionalGeneration, WhisperProcessor

    local = {"local_files_only": True, "trust_remote_code": False}
    processor = WhisperProcessor.from_pretrained(folder, **local)
    model = WhisperForConditionalGeneration.from_pretrained(folder, use_safetensors=True, **local).eval()
    model.generation_config.suppress_tokens = None  # Old fine-tune config: [] breaks generate().
    prompt = processor.get_decoder_prompt_ids(language="te", task="transcribe")

    def transcribe(samples, max_new_tokens: int = 224) -> str:
        features = processor(samples, sampling_rate=SOURCE_RATE, return_tensors="pt").input_features
        with torch.no_grad():
            ids = model.generate(features, forced_decoder_ids=prompt, max_new_tokens=max_new_tokens,
                                 num_beams=1)
        return processor.batch_decode(ids, skip_special_tokens=True)[0].strip()

    return transcribe


def check_spike(samples: Path, transcribe_file, log=print) -> None:
    """The transcripts of the spike clips must equal the ones in `asr.json` (rule 6, step 2)."""
    clips = json.loads((samples / "asr.json").read_text(encoding="utf-8"))["clips"]
    expected = [(f"{model}/{name}.opus", clip["transcript"])
                for model, rows in clips.items() for name, clip in rows.items()]
    if not expected:
        raise SystemExit("asr.json lists no clips")
    for n, (file, want) in enumerate(expected, 1):
        got = transcribe_file(samples / file)
        if got != want:
            raise SystemExit(f"the converted ASR model differs from the spike on {file}: {got!r}, not {want!r}")
        log(f"{n}/{len(expected)} {file} equal")
