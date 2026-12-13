"""The steps in the render container (ADR-0017 section 1). `npm run tts` starts them.

    render.py download   # needs a network and the token file; fills /models
    render.py render     # no network; reads /out/plan.json and writes to /out
"""

from __future__ import annotations

import hashlib
import json
import os
import platform
import re
import subprocess
import sys
from pathlib import Path

import core

PROFILES = Path(__file__).resolve().parent / "profiles"
MODELS = Path("/models")
OUT = Path("/out")
TOKEN_FILE = Path("/run/secrets/hf_token")


def load_profile(language: str) -> dict:
    if not re.fullmatch(r"[a-z]{2,3}", language):
        raise SystemExit("invalid language ID")
    return json.loads((PROFILES / f"{language}.json").read_text(encoding="utf-8"))


def sources(profile: dict) -> dict:
    """Folder name under /models: the repository and commit from the recipe, and the file pins."""
    model = profile["recipe"]["model"]
    return {"parler": (model, profile["models"]["parler"]),
            "desc": (model["text_encoder"], profile["models"]["desc"])}


def matches(path: Path, pin: dict) -> bool:
    """SHA-256. A small gated file with no recorded SHA-256 has its git blob SHA-1."""
    if not path.is_file() or path.stat().st_size != pin["size"]:
        return False
    if "sha256" in pin:
        return core.sha256_file(path) == pin["sha256"]
    blob = f"blob {pin['size']}\0".encode() + path.read_bytes()
    return hashlib.sha1(blob).hexdigest() == pin["git_sha1"]


def verify(profile: dict) -> None:
    """Every file that a loader can read has its pin. A file with no pin is refused too."""
    bad = []
    for name, (_, pins) in sources(profile).items():
        folder = MODELS / name
        bad += [f"{name}/{f}" for f, pin in pins["files"].items() if not matches(folder / f, pin)]
        for path in folder.rglob("*"):
            relative = path.relative_to(folder)
            # huggingface_hub keeps its download records in .cache. No loader reads them.
            if path.is_file() and relative.parts[0] != ".cache" and relative.as_posix() not in pins["files"]:
                bad.append(f"{name}/{relative.as_posix()} (no pin)")
    if bad:
        raise SystemExit(f"model files are missing, changed or unknown: {', '.join(bad)}")


def read_token() -> str:
    try:
        token = TOKEN_FILE.read_text(encoding="utf-8").strip()
    except OSError as e:
        raise SystemExit(f"cannot read the token file: {type(e).__name__}") from None
    if not token:
        raise SystemExit("the token file is empty")
    return token


def fetch(model: dict, pins: dict, folder: Path) -> None:
    from huggingface_hub import hf_hub_download

    for filename, pin in pins["files"].items():
        path = folder / filename
        if matches(path, pin):
            continue
        print(f"download {model['repo']}@{model['revision'][:8]} {filename} ({pin['size'] / 1e6:.0f} MB)")
        token = read_token() if pins["gated"] else False  # Only a gated repository gets the token.
        try:
            hf_hub_download(model["repo"], filename, revision=model["revision"], local_dir=folder,
                            token=token, force_download=path.exists())
        except Exception as e:  # The message can hold request details, so print the type only.
            status = getattr(getattr(e, "response", None), "status_code", None)
            raise SystemExit(f"download failed: {type(e).__name__} (HTTP {status}). For 401 or 403, "
                             "check the token and accept the model gate.") from None
        if not matches(path, pin):
            path.unlink()
            raise SystemExit(f"{filename} does not match its pin; deleted")


def download() -> None:
    profiles = [load_profile(p.stem) for p in sorted(PROFILES.glob("*.json"))]
    try:
        for profile in profiles:
            for name, (model, pins) in sources(profile).items():
                fetch(model, pins, MODELS / name)
    finally:  # ADR-0017 section 1, rule 3: also after a failed download.
        tokens = [str(p) for p in MODELS.rglob("*") if p.name in ("token", "stored_tokens")]
        if tokens:
            raise SystemExit(f"delete these files, they can hold the token: {', '.join(tokens)}")
    for profile in profiles:
        verify(profile)
    print("model files match their pins")


# ---------------------------------------------------------------- render
# trim and loudness come from spikes/tts (generate.py and bench/bench.py).


def trim(wav, sr: int):
    """trim-40db-100ms-v1: 10 ms frames more than 40 dB below the loudest are silence. Keep 100 ms."""
    import numpy as np

    frame = max(1, sr // 100)
    n = len(wav) // frame
    if n == 0:
        return wav
    rms = np.sqrt(np.mean(wav[: n * frame].reshape(n, frame) ** 2, axis=1))
    loud = np.where(rms > max(1e-5, float(rms.max()) / 100))[0]
    if not len(loud):
        return wav
    pad = sr // 10
    return wav[max(0, loud[0] * frame - pad): min(len(wav), (loud[-1] + 1) * frame + pad)]


def loudness(wav, sr: int):
    """lufs16-tp1.5-short3-v1 (ADR-0006 D7): one linear gain, -16 LUFS, true peak -1.5 dBTP at most.

    Under 0.4 s of voiced audio, the true peak is -3 dBTP.
    """
    import numpy as np
    import pyloudnorm
    from scipy.signal import resample_poly

    peak = float(np.max(np.abs(resample_poly(wav, 4, 1)))) if len(wav) else 0.0
    if peak == 0.0:
        raise ValueError("the clip is silent")
    frame = max(1, sr // 50)
    n = len(wav) // frame
    rms = np.sqrt(np.mean(wav[: n * frame].reshape(n, frame) ** 2, axis=1))
    voiced_s = int(np.sum(rms > max(1e-4, 0.05 * float(rms.max(initial=0))))) * frame / sr
    if voiced_s < 0.4:
        gain = 10 ** (-3 / 20) / peak
    else:
        lufs = pyloudnorm.Meter(sr).integrated_loudness(wav.astype(np.float64))
        gain = min(10 ** ((-16 - lufs) / 20), 10 ** (-1.5 / 20) / peak)
    return (wav * gain).astype("float32")


def load_synth():
    """A function that gives the raw waveform and the sample rate of one recipe."""
    import torch
    from parler_tts import ParlerTTSForConditionalGeneration
    from transformers import AutoTokenizer

    local = {"local_files_only": True, "trust_remote_code": False}
    model = ParlerTTSForConditionalGeneration.from_pretrained(
        str(MODELS / "parler"), use_safetensors=True, **local).eval()
    tokenizer = AutoTokenizer.from_pretrained(str(MODELS / "parler"), **local)
    voice_tokenizer = AutoTokenizer.from_pretrained(str(MODELS / "desc"), **local)

    def synth(recipe: dict):
        voice = voice_tokenizer(recipe["voice"]["description"], return_tensors="pt")
        prompt = tokenizer(core.model_text(recipe), return_tensors="pt")
        torch.manual_seed(recipe["seed"])
        with torch.no_grad():
            out = model.generate(
                input_ids=voice.input_ids,
                attention_mask=voice.attention_mask,
                prompt_input_ids=prompt.input_ids,
                prompt_attention_mask=prompt.attention_mask,
                **core.generate_args(recipe["generation"]),
            )
        return out.cpu().numpy().reshape(-1), model.config.sampling_rate

    return synth


def clip_maker(synth, ffmpeg: str, encoding_args: list[str]):
    import soundfile as sf

    def make_clip(recipe: dict, stem: Path):
        raw, sr = synth(recipe)
        wav = loudness(trim(raw, sr), sr)
        master = stem.with_suffix(".flac")
        sf.write(master, wav, sr, subtype="PCM_16", format="FLAC")
        subprocess.run([ffmpeg, "-y", "-loglevel", "error", "-i", str(master), *encoding_args,
                        str(stem.with_suffix(".webm"))], check=True)
        return sr, round(len(wav) * 1000 / sr)

    return make_clip


def render() -> None:
    import imageio_ffmpeg

    plan = json.loads((OUT / "plan.json").read_text(encoding="utf-8"))
    profile = load_profile(plan["language_id"])
    items = core.check_plan(plan, profile, os.environ["TOOL_COMMIT"])
    verify(profile)
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    version = subprocess.run([ffmpeg, "-version"], capture_output=True, text=True, check=True).stdout
    rendered = {
        "date": os.environ["RENDER_DATE"],
        "tool_commit": os.environ["TOOL_COMMIT"],
        "image_digest": os.environ["IMAGE_DIGEST"],
        "toolchain": {"ffmpeg": version.split()[2], "arch": platform.machine()},
    }
    encoding = profile["encoding"]
    make_clip = clip_maker(load_synth(), ffmpeg, encoding["args"])
    failed = core.render_all(items, plan["language_id"], OUT, make_clip, encoding["profile"], rendered)
    if failed:
        raise SystemExit(f"{len(failed)} of {len(items)} keys failed")
    print(f"done: {len(items)} keys")


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    command = sys.argv[1] if len(sys.argv) == 2 else ""
    if command == "download":
        download()
    elif command == "render":
        render()
    else:
        raise SystemExit("usage: render.py download|render")


if __name__ == "__main__":
    main()
