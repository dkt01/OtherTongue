"""The steps in the render container (ADR-0017 section 1). `npm run tts` starts them.

    render.py download <language>   # needs a network and the token file; fills /models
    render.py convert <language>    # no network; ASR weights to safetensors, checked on /spike
    render.py render                # no network; reads /out/plan.json and writes to /out
    render.py screen-only           # no network; also reads the files of the entries from /in
    render.py add-rendition         # no network; the same, and needs no models
"""

from __future__ import annotations

import gc
import hashlib
import json
import os
import platform
import re
import shutil
import subprocess
import sys
from pathlib import Path

import asr
import audio
import core
import screening

PROFILES = Path(__file__).resolve().parent / "profiles"
MODELS = Path("/models")
OUT = Path("/out")
INPUT = Path("/in")
SPIKE = Path("/spike")
TOKEN_FILE = Path("/run/secrets/hf_token")
CONVERTED = "model.safetensors"


def load_profile(language: str) -> dict:
    if not re.fullmatch(r"[a-z]{2,3}", language):
        raise SystemExit("invalid language ID")
    return json.loads((PROFILES / f"{language}.json").read_text(encoding="utf-8"))


def sources(profile: dict) -> dict:
    """Folder name under /models: the repository and commit from the recipe, and the file pins."""
    model = profile["recipe"]["model"]
    return {"parler": (model, profile["models"]["parler"]),
            "desc": (model["text_encoder"], profile["models"]["desc"]),
            "asr": (profile["screening"]["asr"], profile["models"]["asr"])}


def matches(path: Path, pin: dict) -> bool:
    """SHA-256. A small gated file with no recorded SHA-256 has its git blob SHA-1."""
    if not path.is_file() or path.stat().st_size != pin["size"]:
        return False
    if "sha256" in pin:
        return core.sha256_file(path) == pin["sha256"]
    blob = f"blob {pin['size']}\0".encode() + path.read_bytes()
    return hashlib.sha1(blob).hexdigest() == pin["git_sha1"]


def verify(profile: dict, names=("parler", "desc", "asr"), converting: bool = False,
           downloaded: bool = False) -> None:
    """Every file that a loader can read has its pin. A file with no pin is refused too.

    A model with a `source` file has converted weights. Before a conversion, the source must match
    its pin. After it, the converted file must match the SHA-256 that the profile records, and
    nothing loads the source. The download step checks the source only if no converted file exists.
    """
    bad = []
    for name in names:
        pins = sources(profile)[name][1]
        source = pins.get("source")
        folder = MODELS / name
        converted = folder / CONVERTED
        need_source = converting or (downloaded and source and not converted.is_file())
        allowed = set(pins["files"])
        bad += [f"{name}/{f}" for f, pin in pins["files"].items()
                if (need_source or f != source) and not matches(folder / f, pin)]
        if source and not need_source:
            allowed.add(CONVERTED)
            if not downloaded:
                want = pins["converted_sha256"]
                if not want:
                    raise SystemExit("the profile records no SHA-256 of the converted ASR weights. Run "
                                     "`npm run tts -- convert`. Then add the SHA-256 that "
                                     "it prints to the profile on main.")
                if not converted.is_file() or core.sha256_file(converted) != want:
                    bad.append(f"{name}/{CONVERTED}")
        for path in folder.rglob("*"):
            relative = path.relative_to(folder)
            # huggingface_hub keeps its download records in .cache. No loader reads them.
            if path.is_file() and relative.parts[0] != ".cache" and relative.as_posix() not in allowed:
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

    converted = folder / CONVERTED
    source = pins.get("source")
    if source and converted.is_file():
        if pins["converted_sha256"] not in (None, core.sha256_file(converted)):
            converted.unlink()  # It is not the recorded file: get the source again.
    for filename, pin in pins["files"].items():
        if filename == source and converted.is_file():
            continue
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
            raise SystemExit(f"{filename} does not match its pin. The file is deleted.")


def download(language: str) -> None:
    profile = load_profile(language)  # One models folder holds the files of one profile.
    try:
        for name, (model, pins) in sources(profile).items():
            fetch(model, pins, MODELS / name)
    finally:  # ADR-0017 section 1, rule 3: also after a failed download.
        tokens = [str(p) for p in MODELS.rglob("*") if p.name in ("token", "stored_tokens")]
        if tokens:
            raise SystemExit(f"delete these files. They can hold the token: {', '.join(tokens)}")
    verify(profile, downloaded=True)
    print("model files match their pins")


def convert(language: str) -> None:
    """The ASR weights to safetensors, checked with the spike clips (ADR-0017 section 1, rule 5)."""
    profile = load_profile(language)
    pins = sources(profile)["asr"][1]
    folder, want = MODELS / "asr", pins["converted_sha256"]
    converted = folder / CONVERTED
    shutil.rmtree(folder / "convert", ignore_errors=True)  # From a stopped run.
    if want and converted.is_file() and core.sha256_file(converted) == want:
        verify(profile, ("asr",))
        print(f"the converted ASR weights are already there: {want}")
        return
    if not want and converted.is_file() and not (folder / pins["source"]).is_file():
        # The source goes only after the converted file passed its check, so keep the file.
        verify(profile, ("asr",), downloaded=True)
        print(f"the converted ASR weights are already there: SHA-256 {core.sha256_file(converted)}")
        print("Add this SHA-256 to models.asr.converted_sha256 of the profile on main.")
        return
    converted.unlink(missing_ok=True)  # Not the recorded file, or one that no check passed.
    verify(profile, ("asr",), converting=True)
    print("convert the ASR weights to safetensors")
    asr.to_safetensors(folder)
    try:
        digest = core.sha256_file(converted)
        if want and digest != want:
            raise SystemExit(f"the SHA-256 of the converted file is {digest}. The profile records {want}.")
        transcribe = asr.load(folder)
        # 64 new tokens, as in the spike run that wrote asr.json.
        asr.check_spike(SPIKE, lambda clip: transcribe(audio.decode(clip, asr.SOURCE_RATE), 64))
    except BaseException:
        converted.unlink(missing_ok=True)  # A file that fails a check does not stay.
        raise
    (folder / pins["source"]).unlink()  # 3 GB. A new download gets it again if it is needed.
    print(f"converted: {converted.stat().st_size} bytes, SHA-256 {digest}")
    if not want:
        print("Add this SHA-256 to models.asr.converted_sha256 of the profile on main.")


# ---------------------------------------------------------------- render and screening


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


def clip_maker(synth, encoding_args: list[str]):
    import soundfile as sf

    def make_clip(recipe: dict, stem: Path):
        raw, sr = synth(recipe)
        trimmed = audio.trim(raw, sr)
        # The signal checks see the waveform before the loudness gain, as in the spike.
        signals = sorted({*audio.signal_flags(raw, sr), *audio.signal_flags(trimmed, sr)})
        wav = audio.loudness(trimmed, sr)
        master = stem.with_suffix(".flac")
        sf.write(master, wav, sr, subtype="PCM_16", format="FLAC")
        audio.encode(master, stem.with_suffix(".webm"), encoding_args)
        return sr, round(len(wav) * 1000 / sr), signals

    return make_clip


def clip_screener(asr_model: dict, transcribe, paths):
    """`paths(entry)` gives the master and the rendition of an entry."""
    def screen(entry: dict, signals):
        master, rendition = paths(entry)
        wav, sr = audio.read_master(master)
        if signals is None:  # An existing entry: only the master is left to check.
            signals = audio.signal_flags(wav, sr)
        return screening.record(
            asr_model, entry["recipe"]["text"], transcribe(audio.decode(rendition, asr.SOURCE_RATE)),
            len(wav) / sr, signals, audio.encoded_ok(master, rendition))

    return screen


def kept(folder: Path, file: dict, suffix: str) -> Path:
    """The file of an entry, by its SHA-256, checked before use (ADR-0017 section 1, rule 8)."""
    path = folder / (file["sha256"] + suffix)
    if not path.is_file() or core.sha256_file(path) != file["sha256"]:
        raise ValueError(f"{path.name} is missing or changed")
    return path


def rendition_of(entry: dict, encoding: str) -> dict:
    return next((r for r in entry["renditions"] if r["profile"] == encoding), entry["renditions"][0])


def read_plan():
    plan = json.loads((OUT / "plan.json").read_text(encoding="utf-8"))
    return plan, load_profile(plan["language_id"])


def release_memory() -> None:
    """Give the memory of the TTS model back before the ASR model loads."""
    import ctypes

    gc.collect()
    ctypes.CDLL("libc.so.6").malloc_trim(0)


def render() -> None:
    plan, profile = read_plan()
    items = core.check_plan(plan, profile, os.environ["TOOL_COMMIT"])
    verify(profile)  # Also the ASR files: fail now, not after hours of rendering.
    version = subprocess.run([audio.ffmpeg_exe(), "-version"], capture_output=True, text=True,
                             check=True).stdout
    rendered = {
        "date": os.environ["RENDER_DATE"],
        "tool_commit": os.environ["TOOL_COMMIT"],
        "image_digest": os.environ["IMAGE_DIGEST"],
        "toolchain": {"ffmpeg": version.split()[2], "arch": platform.machine()},
    }
    encoding = profile["encoding"]
    output = core.Output(OUT, plan["language_id"], os.environ["RENDER_DATE"])
    make_clip = clip_maker(load_synth(), encoding["args"])
    clips, failed = core.render_all(items, output, make_clip, encoding["profile"], rendered)
    del make_clip
    release_memory()

    def paths(entry: dict):
        return (kept(output.files, entry["master"], ".flac"),
                kept(output.files, entry["renditions"][0], ".webm"))

    screen = clip_screener(profile["screening"]["asr"], asr.load(MODELS / "asr"), paths)
    unscreened = core.screen_all(clips, output, screen)
    if failed or unscreened:
        raise SystemExit(f"of {len(items)} keys, {len(failed)} were not rendered and {len(unscreened)} "
                         "were not screened. A key with no screening stays `generated`.")
    print(f"done: {len(items)} keys")


def screen_only() -> None:
    plan, profile = read_plan()
    items = core.check_entries(plan, profile, os.environ["TOOL_COMMIT"], "screen-only")
    verify(profile, ("asr",))
    encoding = profile["encoding"]["profile"]

    def paths(entry: dict):
        return (kept(INPUT, entry["master"], ".flac"),
                kept(INPUT, rendition_of(entry, encoding), ".webm"))

    output = core.Output(OUT, plan["language_id"], os.environ["RENDER_DATE"])
    screen = clip_screener(profile["screening"]["asr"], asr.load(MODELS / "asr"), paths)
    failed = core.screen_all([(key, entry, None) for key, entry in items], output, screen)
    if failed:
        raise SystemExit(f"{len(failed)} of {len(items)} keys were not screened")
    print(f"done: {len(items)} keys")


def add_rendition() -> None:
    plan, profile = read_plan()
    items = core.check_entries(plan, profile, os.environ["TOOL_COMMIT"], "add-rendition")
    encoding = profile["encoding"]

    def make_rendition(entry: dict, stem: Path) -> bool:
        master = kept(INPUT, entry["master"], ".flac")
        rendition = stem.with_suffix(".webm")
        audio.encode(master, rendition, encoding["args"])
        return audio.encoded_ok(master, rendition)

    output = core.Output(OUT, plan["language_id"], os.environ["RENDER_DATE"])
    refused, failed = core.add_renditions(items, output, make_rendition, encoding["profile"])
    if refused:
        print("These keys got no rendition. Use the replacement ladder (ADR-0006 D5):")
        print("\n".join(refused))
    if failed:
        raise SystemExit(f"{len(failed)} of {len(items)} keys failed")
    print(f"done: {len(items) - len(refused)} renditions added")


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    args = sys.argv[1:]
    steps = {"render": render, "screen-only": screen_only, "add-rendition": add_rendition}
    if len(args) == 2 and args[0] in ("download", "convert"):
        {"download": download, "convert": convert}[args[0]](args[1])
    elif len(args) == 1 and args[0] in steps:
        steps[args[0]]()
    else:
        raise SystemExit("usage: render.py download <language> | convert <language> | render | "
                         "screen-only | add-rendition")


if __name__ == "__main__":
    main()
