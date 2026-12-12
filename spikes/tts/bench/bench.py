"""Spike OtherTongue-6l7.167: time TTS rendering and screening on a CPU-only host.

    python -B bench.py download   # needs a network; fills the model folder
    python -B bench.py run        # no network; BENCH_MODE=benchmark|determinism

See README.md in this folder. Throwaway code. It reuses ../generate.py.
"""

from __future__ import annotations

import ctypes
import gc
import hashlib
import json
import math
import os
import platform
import shutil
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE if (HERE / "generate.py").exists() else HERE.parent))
import generate  # noqa: E402

MODELS = Path(os.environ.get("BENCH_MODELS", "/models"))
OUT = Path(os.environ.get("BENCH_OUT", "/tmp/bench"))
TOKEN_FILE = Path(os.environ.get("HF_TOKEN_FILE", "/run/secrets/hf_token"))
PINS = json.loads((HERE / "pins.json").read_text(encoding="utf-8"))
RECIPES = json.loads((HERE / "recipes.json").read_text(encoding="utf-8"))

FLAX = "flax_model.msgpack"
SAFE = "model.safetensors"
CONVERTED = MODELS / "asr" / "converted.json"
# Median seconds per akshara of the spike clips (ADR-0009 section 8, rule 7).
SEC_PER_AKSHARA = 0.19
DETERMINISM_IDS = ["w01", "w05", "e01", "e06", "l01"]


def say(line: str = "") -> None:
    print(line, flush=True)


# ---------------------------------------------------------------- model files


def file_hash(path: Path, pin: dict) -> bool:
    """True if the file has the pinned content (SHA-256, or the git blob SHA-1 of a small file)."""
    if path.stat().st_size != pin["size"]:
        return False
    if "sha256" in pin:
        h, want = hashlib.sha256(), pin["sha256"]
    else:
        h, want = hashlib.sha1(), pin["git_sha1"]
        h.update(f"blob {pin['size']}\0".encode())
    with path.open("rb") as f:
        while chunk := f.read(1 << 20):
            h.update(chunk)
    return h.hexdigest() == want


def sha256_of(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        while chunk := f.read(1 << 20):
            h.update(chunk)
    return h.hexdigest()


def converted_ok() -> bool:
    """True if the ASR safetensors file was made from the pinned flax weights."""
    if not CONVERTED.exists() or not (MODELS / "asr" / SAFE).exists():
        return False
    record = json.loads(CONVERTED.read_text(encoding="utf-8"))
    return record.get("source_sha256") == PINS["asr"]["files"][FLAX]["sha256"]


def read_token() -> str:
    try:
        token = TOKEN_FILE.read_text(encoding="utf-8").strip()
    except OSError as e:
        raise SystemExit(f"cannot read the token file {TOKEN_FILE}: {type(e).__name__}. "
                         "Check that user 10001 can read it (README, step 2).") from None
    if not token:
        raise SystemExit(f"the token file {TOKEN_FILE} is empty")
    return token


def cmd_download() -> None:
    """Get the pinned files that are missing. Files that are present are not fetched again."""
    fetched = 0
    for name, model in PINS.items():
        folder = MODELS / name
        for filename, pin in model["files"].items():
            if filename == FLAX and converted_ok():
                continue
            path = folder / filename
            if path.exists() and path.stat().st_size == pin["size"]:
                continue
            from huggingface_hub import hf_hub_download

            say(f"download {model['repo']}@{model['revision'][:8]} {filename} ({pin['size'] / 1e6:.0f} MB)")
            # Only the gated repository gets the token.
            token = read_token() if model["gated"] else False
            try:
                hf_hub_download(model["repo"], filename, revision=model["revision"], local_dir=folder,
                                token=token, force_download=path.exists())
            except Exception as e:  # The message can hold request details, so print the type only.
                status = getattr(getattr(e, "response", None), "status_code", None)
                raise SystemExit(f"download failed: {type(e).__name__} (HTTP {status}). For 401 or 403, "
                                 "check the token and accept the model gate (README, step 1).") from None
            if not file_hash(path, pin):
                path.unlink()
                raise SystemExit(f"{name}/{filename} does not match its pin; deleted")
            fetched += 1
    say(f"download: {fetched} file(s) fetched")
    if not converted_ok():
        convert_asr()


def convert_asr() -> None:
    """ASR weights: flax msgpack (not pickle) to safetensors (ADR-0009 section 7.6)."""
    folder = MODELS / "asr"
    source = folder / FLAX
    if not file_hash(source, PINS["asr"]["files"][FLAX]):
        raise SystemExit(f"asr/{FLAX} does not match its pin. Remove the model volume and deploy again.")
    say("convert the ASR weights to safetensors")
    os.environ["JAX_PLATFORMS"] = "cpu"
    from transformers import WhisperForConditionalGeneration

    # The log says that proj_out.weight is newly initialized. It is tied to the
    # decoder embedding, so it is not used and not saved.
    model = WhisperForConditionalGeneration.from_pretrained(folder, from_flax=True, local_files_only=True)
    # save_pretrained also writes config files. Write to a side folder and keep only
    # the weights, so the pinned config files stay as downloaded.
    side = folder / "convert"
    shutil.rmtree(side, ignore_errors=True)
    model.save_pretrained(side, safe_serialization=True)
    os.replace(side / SAFE, folder / SAFE)
    shutil.rmtree(side)
    record = {"source_sha256": PINS["asr"]["files"][FLAX]["sha256"], "sha256": sha256_of(folder / SAFE)}
    CONVERTED.write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
    source.unlink()  # 3 GB. The pinned source is not needed again.
    say(f"asr/{SAFE} sha256 {record['sha256']}")


def verify_models() -> None:
    """Check every model file before a run (ADR-0006 D1 rule 2)."""
    if not converted_ok():
        raise SystemExit("the model files are not complete: run the download step first")
    record = json.loads(CONVERTED.read_text(encoding="utf-8"))
    bad = []
    for name, model in PINS.items():
        for filename, pin in model["files"].items():
            if name == "asr" and filename == FLAX:  # Replaced by the safetensors file.
                continue
            path = MODELS / name / filename
            if not (path.exists() and file_hash(path, pin)):
                bad.append(f"{name}/{filename}")
    if sha256_of(MODELS / "asr" / SAFE) != record["sha256"]:
        bad.append(f"asr/{SAFE}")
    if bad:
        raise SystemExit(f"model files do not match their pins: {', '.join(bad)}. "
                         "Remove the model volume and deploy again.")


# ---------------------------------------------------------------- measurements


def reset_peak() -> bool:
    try:
        Path("/proc/self/clear_refs").write_text("5")
        return True
    except OSError:
        return False


def peak_mb() -> float:
    """Peak resident memory of this process since reset_peak() (VmHWM)."""
    try:
        for line in Path("/proc/self/status").read_text().splitlines():
            if line.startswith("VmHWM:"):
                return int(line.split()[1]) / 1024
    except OSError:
        pass
    return float("nan")


def tree_bytes(root: Path, one_device: bool = False) -> int:
    total = 0
    device = root.stat().st_dev
    for folder, dirs, files in os.walk(root):
        if one_device:  # Leaves out /proc, /sys, /dev and the mounted folders.
            dirs[:] = [d for d in dirs if os.lstat(os.path.join(folder, d)).st_dev == device]
        for f in files:
            try:
                st = os.lstat(os.path.join(folder, f))
            except OSError:
                continue
            total += st.st_size
    return total


# ---------------------------------------------------------------- recipes


def select(spec: str) -> list[dict]:
    """BENCH_SET: 'all', or a comma list of group names and recipe ids."""
    by_item = {i["id"]: i["te"] for i in generate.ITEMS}
    every = [{"id": r["id"], "group": g, "te": r.get("te") or by_item[r["item"]]}
             for g, rows in RECIPES.items() for r in rows]
    wanted = {w.strip() for w in spec.split(",") if w.strip()} or {"all"}
    unknown = wanted - {"all"} - set(RECIPES) - {r["id"] for r in every}
    if unknown:
        raise SystemExit(f"BENCH_SET has unknown names: {', '.join(sorted(unknown))}")
    return [r for r in every if "all" in wanted or r["group"] in wanted or r["id"] in wanted]


# ---------------------------------------------------------------- render


def loudness_gain(wav, sr: int) -> float:
    """One linear gain: -16 LUFS, true peak -1.5 dBTP at most (ADR-0006 D7)."""
    import numpy as np
    import pyloudnorm
    from scipy.signal import resample_poly

    true_peak = float(np.max(np.abs(resample_poly(wav, 4, 1)))) if len(wav) else 0.0
    if true_peak == 0.0:
        return 1.0
    voiced_s = generate.observe(wav, sr)["voiced_fraction"] * len(wav) / sr
    if voiced_s < 0.4:  # Too short for an integrated measurement.
        return 10 ** (-3 / 20) / true_peak
    lufs = pyloudnorm.Meter(sr).integrated_loudness(wav.astype(np.float64))
    return min(10 ** ((-16 - lufs) / 20), 10 ** (-1.5 / 20) / true_peak)


def make_files(wav, sr: int, stem: Path) -> tuple[Path, Path]:
    """Master (FLAC 16-bit mono) and rendition (Opus in WebM) of ADR-0009 section 2."""
    import soundfile as sf

    master, rendition = stem.with_suffix(".flac"), stem.with_suffix(".webm")
    sf.write(master, wav, sr, subtype="PCM_16", format="FLAC")
    subprocess.run(
        [generate.ffmpeg_exe(), "-y", "-loglevel", "error", "-i", str(master),
         "-ac", "1", "-ar", "48000", "-c:a", "libopus", "-b:a", "32k", "-application", "voip",
         "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact", str(rendition)],
        check=True,
    )
    return master, rendition


def render(synth, recipe: dict, stem: Path) -> dict:
    reset_peak()
    start = time.perf_counter()
    raw, sr = synth(generate.model_text(recipe["te"]))
    wav = generate.trim(raw, sr)
    before, after = generate.observe(raw, sr), generate.observe(wav, sr)
    master, rendition = make_files((wav * loudness_gain(wav, sr)).astype("float32"), sr, stem)
    seconds = time.perf_counter() - start
    return {
        "render_s": seconds, "render_peak_mb": peak_mb(),
        "audio_s": after["duration_s"], "flags": set(after["flags"]) | set(before.get("flags", [])),
        "master": master, "rendition": rendition,
        "bytes": rendition.stat().st_size, "master_bytes": master.stat().st_size,
        "master_sha": sha256_of(master), "rendition_sha": sha256_of(rendition),
    }


def load_tts():
    start = time.perf_counter()
    synth = generate.load_parler(
        str(MODELS / "parler"), None, desc_repo=str(MODELS / "desc"),
        local_files_only=True, use_safetensors=True, trust_remote_code=False,
    )
    synth("అమ్మ.")  # Warm-up call. Not timed per clip.
    say(f"TTS model loaded and warmed up in {time.perf_counter() - start:.1f} s")
    return synth


# ---------------------------------------------------------------- screening


def screen(recipes: list[dict], results: dict) -> None:
    """The spike screening rule, with the ASR model loaded from safetensors."""
    import torch
    from transformers import WhisperForConditionalGeneration, WhisperProcessor

    start = time.perf_counter()
    folder = MODELS / "asr"
    proc = WhisperProcessor.from_pretrained(folder, local_files_only=True)
    model = WhisperForConditionalGeneration.from_pretrained(
        folder, local_files_only=True, use_safetensors=True, trust_remote_code=False).eval()
    model.generation_config.suppress_tokens = None  # Old fine-tune config: [] breaks generate().
    prompt = proc.get_decoder_prompt_ids(language="te", task="transcribe")
    say(f"ASR model loaded in {time.perf_counter() - start:.1f} s")
    for n, recipe in enumerate(recipes, 1):
        r = results[recipe["id"]]
        reset_peak()
        start = time.perf_counter()
        features = proc(generate.decode_16k(r["rendition"]), sampling_rate=16000,
                        return_tensors="pt").input_features
        with torch.no_grad():
            ids = model.generate(features, forced_decoder_ids=prompt, max_new_tokens=224, num_beams=1)
        text = proc.batch_decode(ids, skip_special_tokens=True)[0].strip()
        cer = generate.cer(recipe["te"], text)
        speech = max(r["audio_s"] - 2 * generate.TRIM_PAD_S, 0.0)
        ratio = speech / (len(generate.aksharas(recipe["te"])) * SEC_PER_AKSHARA)
        bad_signal = bool(r["flags"] & set(generate.B_FLAGS)) or not (
            generate.DUR_RATIO_LOW <= ratio <= generate.DUR_RATIO_HIGH)
        bad_text = cer > generate.CER_HIGH
        verdict = "removed" if bad_text and bad_signal else ("borderline" if bad_text or bad_signal else "pass")
        r.update(screen_s=time.perf_counter() - start, screen_peak_mb=peak_mb(), cer=cer, verdict=verdict)
        say(f"screen {n:2}/{len(recipes)} {recipe['id']}  screen {r['screen_s']:6.1f} s  "
            f"peak RAM {r['screen_peak_mb']:5.0f} MB  cer {cer:.2f}  {verdict}")


# ---------------------------------------------------------------- modes


def benchmark(recipes: list[dict]) -> None:
    synth = load_tts()
    results = {}
    for n, recipe in enumerate(recipes, 1):
        r = results[recipe["id"]] = render(synth, recipe, OUT / recipe["id"])
        say(f"render {n:2}/{len(recipes)} {recipe['id']}  render {r['render_s']:6.1f} s  "
            f"peak RAM {r['render_peak_mb']:5.0f} MB  audio {r['audio_s']:5.2f} s  size {r['bytes']} B "
            f"(master {r['master_bytes']} B)")
    del synth
    gc.collect()
    try:  # Give the freed memory back, so the screening peak is its own.
        ctypes.CDLL("libc.so.6").malloc_trim(0)
    except (OSError, AttributeError):
        pass
    screen(recipes, results)

    say()
    say("Per clip")
    say("id   | render s | screen s | peak RAM MB | size B | verdict")
    for recipe in recipes:
        r = results[recipe["id"]]
        say(f"{recipe['id']}  | {r['render_s']:8.1f} | {r['screen_s']:8.1f} | "
            f"{max(r['render_peak_mb'], r['screen_peak_mb']):11.0f} | {r['bytes']:6} | {r['verdict']}")

    say()
    say("Summary (seconds per clip; model load and warm-up not included)")
    say("group    | clips | render mean / max | screen mean / max | both mean | 3000 clips")
    groups = [g for g in RECIPES if any(x["group"] == g for x in recipes)] + ["all"]
    for group in groups:
        rows = [results[x["id"]] for x in recipes if group in ("all", x["group"])]
        render_s = [r["render_s"] for r in rows]
        screen_s = [r["screen_s"] for r in rows]
        mean = (sum(render_s) + sum(screen_s)) / len(rows)
        say(f"{group:8} | {len(rows):5} | {sum(render_s) / len(rows):7.1f} / {max(render_s):7.1f} | "
            f"{sum(screen_s) / len(rows):7.1f} / {max(screen_s):7.1f} | {mean:9.1f} | {mean * 3000 / 3600:6.1f} h")
    rows = list(results.values())
    say(f"total: render {sum(r['render_s'] for r in rows):.0f} s, screen {sum(r['screen_s'] for r in rows):.0f} s")
    say(f"peak RAM: render {max(r['render_peak_mb'] for r in rows):.0f} MB, "
        f"screen {max(r['screen_peak_mb'] for r in rows):.0f} MB")

    say()
    model_bytes = tree_bytes(MODELS)
    out_bytes = sum(r["bytes"] + r["master_bytes"] for r in rows)
    image_bytes = tree_bytes(Path("/"), one_device=True)
    say(f"image size (files in the container root, uncompressed): {image_bytes / 1e9:.2f} GB")
    say(f"model files (volume): {model_bytes / 1e9:.2f} GB")
    say(f"audio made by this run: {out_bytes / 1e6:.2f} MB (masters and renditions)")
    say(f"disk use (image + model files + audio): {(image_bytes + model_bytes + out_bytes) / 1e9:.2f} GB")


def determinism(recipes: list[dict]) -> None:
    synth = load_tts()
    runs = []
    for run in (1, 2):
        rows = {}
        for recipe in recipes:
            stem = OUT / f"run{run}" / recipe["id"]
            stem.parent.mkdir(parents=True, exist_ok=True)
            rows[recipe["id"]] = r = render(synth, recipe, stem)
            say(f"run {run} {recipe['id']}  render {r['render_s']:6.1f} s  "
                f"peak RAM {r['render_peak_mb']:5.0f} MB  size {r['bytes']} B")
        runs.append(rows)
    say()
    matches = 0
    for recipe in recipes:
        a, b = runs[0][recipe["id"]], runs[1][recipe["id"]]
        same = a["master_sha"] == b["master_sha"] and a["rendition_sha"] == b["rendition_sha"]
        matches += same
        for kind in ("master", "rendition"):
            verdict = "MATCH" if a[f"{kind}_sha"] == b[f"{kind}_sha"] else "DIFFER"
            say(f"{recipe['id']} {kind:9} {verdict}  run1 {a[f'{kind}_sha']}")
            if verdict == "DIFFER":
                say(f"{recipe['id']} {kind:9} {'':6}  run2 {b[f'{kind}_sha']}")
    say(f"determinism: {matches} of {len(recipes)} recipes gave the same master and rendition bytes twice")


def cmd_run() -> None:
    mode = os.environ.get("BENCH_MODE") or "benchmark"
    if mode not in ("benchmark", "determinism"):
        raise SystemExit("BENCH_MODE must be benchmark or determinism")
    spec = os.environ.get("BENCH_SET") or "all"
    recipes = select(spec)
    if mode == "determinism":
        recipes = [r for r in recipes if r["id"] in DETERMINISM_IDS] if spec == "all" else recipes[:5]
    try:
        cpus = float(os.environ.get("BENCH_CPUS") or 4)
    except ValueError:
        raise SystemExit("BENCH_CPUS must be a number") from None
    threads = max(1, math.ceil(cpus))
    # Set before numpy and torch load. Without this, the maths libraries start one
    # thread for each CPU of the host and fight over the CPU limit.
    for name in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS", "NUMBA_NUM_THREADS"):
        os.environ[name] = str(threads)

    import torch

    torch.set_num_threads(threads)
    ffmpeg = subprocess.run([generate.ffmpeg_exe(), "-version"], capture_output=True, text=True,
                            check=True).stdout.split()[2]
    say(f"mode {mode}, {len(recipes)} recipes, CPU limit {cpus:g}, torch threads {threads}")
    say(f"{platform.machine()}, Python {platform.python_version()}, torch {torch.__version__}, ffmpeg {ffmpeg}")
    start = time.perf_counter()
    verify_models()
    say(f"model files match their pins ({time.perf_counter() - start:.0f} s)")
    OUT.mkdir(parents=True, exist_ok=True)
    (benchmark if mode == "benchmark" else determinism)(recipes)
    say("done")


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    command = sys.argv[1] if len(sys.argv) == 2 else ""
    if command == "download":
        cmd_download()
    elif command == "run":
        cmd_run()
    else:
        raise SystemExit("usage: bench.py download|run")


if __name__ == "__main__":
    main()
