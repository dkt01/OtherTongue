"""Spike OtherTongue-iq3.7, Part 2: make Telugu TTS samples and the blind rating page.

Run with an isolated Python 3.11 venv (see README.md). Commands:

    python -I generate.py synth --models syspin-f,syspin-m,mms
    python -I generate.py page
    python -I generate.py bundle --out <folder outside the repo>

`synth` writes samples/<model>/<nn>.opus and updates samples/metrics.json.
`page` writes clips.js (shuffled, blind codes) and rate-key.js (code -> model).
`bundle` writes one self-contained HTML file (audio inlined) and the key as
JSON, for sending to the native speaker.
"""

from __future__ import annotations

import argparse
import base64
import importlib.util
import json
import os
import secrets
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
SAMPLES = HERE / "samples"
METRICS = SAMPLES / "metrics.json"

# Test set. Spellings follow the corrections that the native-speaker review sheet
# (content/review/2026-12-05-seed-batch.md) proposes. "fix" names the sheet item.
# None of this text is native-verified.
ITEMS = [
    {"id": "01", "te": "అమ్మ", "roman": "amma", "en": "mother"},
    {"id": "02", "te": "నాన్న", "roman": "nanna", "en": "father"},
    {"id": "03", "te": "అక్క", "roman": "akka", "en": "older sister"},
    {"id": "04", "te": "చెల్లి", "roman": "chelli", "en": "younger sister"},
    {"id": "05", "te": "అన్నయ్య", "roman": "annayya", "en": "older brother", "fix": "A9"},
    {"id": "06", "te": "తమ్ముడు", "roman": "thammudu", "en": "younger brother"},
    {"id": "07", "te": "కొడుకు", "roman": "koduku", "en": "son", "fix": "A1"},
    {"id": "08", "te": "కోడలు", "roman": "kodalu", "en": "daughter-in-law", "fix": "A2"},
    {"id": "09", "te": "మనవడు", "roman": "manavadu", "en": "grandson", "fix": "A3"},
    {"id": "10", "te": "చెయ్యి", "roman": "cheyyi", "en": "hand", "fix": "A4"},
    {"id": "11", "te": "కళ్ళు", "roman": "kallu", "en": "eyes"},
    {"id": "12", "te": "ముక్కు", "roman": "mukku", "en": "nose"},
    {"id": "13", "te": "బుగ్గ", "roman": "bugga", "en": "cheek", "fix": "A6"},
    {"id": "14", "te": "చర్మం", "roman": "charmam", "en": "skin", "fix": "A8"},
    {"id": "15", "te": "పళ్ళు", "roman": "pallu", "en": "teeth"},
    {"id": "16", "te": "ఒక్కటి", "roman": "okkati", "en": "one"},
    {"id": "17", "te": "ఏడు", "roman": "edu", "en": "seven", "fix": "A10"},
    {"id": "18", "te": "ఎనిమిది", "roman": "enimidi", "en": "eight"},
    {"id": "19", "te": "ముప్పై", "roman": "muppai", "en": "thirty", "fix": "A5"},
    {"id": "20", "te": "వంద", "roman": "vanda", "en": "hundred"},
    {"id": "21", "te": "పువ్వు", "roman": "puvvu", "en": "flower"},
    {"id": "22", "te": "బంగారం", "roman": "bangaram", "en": "gold"},
    # Phrases. P1 is from the seed list. P2-P5 are test sentences only, not content.
    {"id": "23", "te": "నువ్వు అంటే నాకు చాలా ఇష్టం.", "roman": "nuvvu ante naaku chaala ishtam.",
     "en": "I like you very much."},
    {"id": "24", "te": "మీ పేరు ఏంటి?", "roman": "mee peru enti?", "en": "What is your name?"},
    {"id": "25", "te": "ఎలా ఉన్నారు?", "roman": "ela unnaaru?", "en": "How are you? (polite)"},
    {"id": "26", "te": "నాకు తెలుగు కొంచెం వచ్చు.", "roman": "naaku telugu konchem vachchu.",
     "en": "I know a little Telugu."},
    {"id": "27", "te": "అమ్మా, నాకు ఆకలిగా ఉంది.", "roman": "ammaa, naaku aakaligaa undi.",
     "en": "Mum, I am hungry."},
]

PARLER_DESC = (
    "{speaker} speaks at a moderate pace with a clear, natural voice. "
    "The recording is of very high quality, with very clear audio and no background noise."
)

MODELS = {
    "parler": {
        "repo": "ai4bharat/indic-parler-tts",
        "licence": "Apache-2.0 (gated: HF login, shares username and email with AI4Bharat)",
        "voice": "Lalitha (female, recommended Telugu speaker)",
    },
    "syspin-f": {
        "repo": "SYSPIN/tts_vits_coquiai_TeluguFemale",
        "licence": "CC-BY-4.0",
        "voice": "female (single speaker, 30 h)",
        "file": "te_female_vits_30hrs.pt",
    },
    "syspin-m": {
        "repo": "SYSPIN/tts_vits_coquiai_TeluguMale",
        "licence": "CC-BY-4.0",
        "voice": "male (single speaker, 30 h)",
        "file": "te_male_vits_30hrs.pt",
    },
    "mms": {
        "repo": "facebook/mms-tts-tel",
        "licence": "CC-BY-NC-4.0 (baseline only, never ship)",
        "voice": "single speaker",
    },
}


# ---------------------------------------------------------------- synthesis


def load_parler(repo: str):
    import torch
    from parler_tts import ParlerTTSForConditionalGeneration
    from transformers import AutoTokenizer

    model = ParlerTTSForConditionalGeneration.from_pretrained(repo).to("cpu").eval()
    tok = AutoTokenizer.from_pretrained(repo)
    desc_tok = AutoTokenizer.from_pretrained(model.config.text_encoder._name_or_path)
    speaker = os.environ.get("PARLER_SPEAKER", "Lalitha")
    desc = desc_tok(PARLER_DESC.format(speaker=speaker), return_tensors="pt")

    def synth(text: str):
        prompt = tok(text, return_tensors="pt")
        torch.manual_seed(0)  # Same seed for each clip, so reruns give the same audio.
        with torch.no_grad():
            out = model.generate(
                input_ids=desc.input_ids,
                attention_mask=desc.attention_mask,
                prompt_input_ids=prompt.input_ids,
                prompt_attention_mask=prompt.attention_mask,
            )
        return out.cpu().numpy().squeeze(), model.config.sampling_rate

    return synth


def load_syspin(repo: str, filename: str):
    import torch
    from huggingface_hub import snapshot_download

    snap = Path(snapshot_download(repo))
    # extra.py is the tokenizer code from the model repo (plain Python: re, dataclasses).
    spec = importlib.util.spec_from_file_location(f"syspin_extra_{filename[:6]}", snap / "extra.py")
    extra = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(extra)
    letters = (snap / "chars.txt").read_text(encoding="utf-8").strip("\n")
    config = extra.VitsConfig(
        text_cleaner="multilingual_cleaners",
        characters=extra.CharactersConfig(
            characters_class=extra.VitsCharacters,
            pad="<PAD>", eos="<EOS>", bos="<BOS>", blank="<BLNK>",
            characters=letters,
            punctuations="!¡'(),-.:;¿? ",
            phonemes=None,
        ),
    )
    tokenizer, _ = extra.TTSTokenizer.init_from_config(config)
    net = torch.jit.load(str(snap / filename), map_location="cpu").eval()
    known = set(letters) | set("!¡'(),-.:;¿? ")

    def synth(text: str):
        missing = sorted({c for c in text if c not in known})
        if missing:
            print(f"  warning: characters not in model vocabulary (dropped): {missing}")
        ids = torch.tensor([tokenizer.text_to_ids(text)], dtype=torch.long)
        torch.manual_seed(0)  # VITS samples noise. A fixed seed makes reruns the same.
        with torch.no_grad():
            out = net(ids)
        return out.squeeze().cpu().numpy(), 22050

    return synth


def load_mms(repo: str):
    import torch
    from transformers import AutoTokenizer, VitsModel

    model = VitsModel.from_pretrained(repo).eval()
    tok = AutoTokenizer.from_pretrained(repo)

    def synth(text: str):
        inputs = tok(text, return_tensors="pt")
        torch.manual_seed(0)  # VITS samples noise. A fixed seed makes reruns the same.
        with torch.no_grad():
            out = model(**inputs).waveform
        return out.squeeze().cpu().numpy(), model.config.sampling_rate

    return synth


def loader(name: str):
    m = MODELS[name]
    repo = os.environ.get("PARLER_REPO", m["repo"]) if name == "parler" else m["repo"]
    if name == "parler":
        return load_parler(repo)
    if name.startswith("syspin"):
        return load_syspin(repo, m["file"])
    if name == "mms":
        return load_mms(repo)
    raise SystemExit(f"unknown model {name}")


def ffmpeg_exe() -> str:
    try:
        import imageio_ffmpeg

        return imageio_ffmpeg.get_ffmpeg_exe()
    except ImportError:
        return "ffmpeg"


def to_opus(wav: np.ndarray, sr: int, dest: Path) -> None:
    import soundfile as sf

    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        src = Path(tmp) / "in.wav"
        sf.write(src, wav.astype(np.float32), sr, subtype="PCM_16")
        subprocess.run(
            [ffmpeg_exe(), "-y", "-loglevel", "error", "-i", str(src),
             "-ac", "1", "-ar", "48000", "-c:a", "libopus", "-b:a", "32k",
             "-application", "voip", "-map_metadata", "-1", str(dest)],
            check=True,
        )


def observe(wav: np.ndarray, sr: int) -> dict:
    """Objective signal checks. They do not judge pronunciation."""
    wav = np.asarray(wav, dtype=np.float32)
    dur = len(wav) / sr
    if len(wav) == 0:
        return {"duration_s": 0.0, "flags": ["empty"]}
    peak = float(np.max(np.abs(wav)))
    frame = max(1, int(0.02 * sr))
    n = len(wav) // frame
    rms = np.sqrt(np.mean(wav[: n * frame].reshape(n, frame) ** 2, axis=1)) if n else np.array([0.0])
    thresh = max(1e-4, 0.05 * float(rms.max()))
    voiced = np.where(rms > thresh)[0]
    flags = []
    if peak < 0.01:
        flags.append("near-silent")
    if peak >= 0.999:
        flags.append("clipping")
    lead = trail = dur
    if len(voiced):
        lead = voiced[0] * frame / sr
        trail = (n - 1 - voiced[-1]) * frame / sr
        if trail < 0.02:
            flags.append("possible-cut-off-end")
    if lead > 0.5:
        flags.append("long-leading-silence")
    if trail > 1.0:
        flags.append("long-trailing-silence")
    return {
        "duration_s": round(dur, 2),
        "peak": round(peak, 3),
        "lead_silence_s": round(float(lead), 2),
        "trail_silence_s": round(float(trail), 2),
        "voiced_fraction": round(len(voiced) / max(n, 1), 2),
        "flags": flags,
    }


def model_text(te: str) -> str:
    """Add a full stop to bare words. Without it, SYSPIN gave very short, faint clips."""
    return te if te[-1] in ".?!" else te + "."


def cmd_synth(models: list[str]) -> None:
    import torch

    metrics = json.loads(METRICS.read_text(encoding="utf-8")) if METRICS.exists() else {}
    for name in models:
        print(f"== {name}")
        t0 = time.perf_counter()
        synth = loader(name)
        load_s = time.perf_counter() - t0
        synth("అమ్మ")  # Warm-up call. Not timed.
        clips = {}
        for item in ITEMS:
            t1 = time.perf_counter()
            wav, sr = synth(model_text(item["te"]))
            gen_s = time.perf_counter() - t1
            dest = SAMPLES / name / f"{item['id']}.opus"
            to_opus(wav, sr, dest)
            obs = observe(wav, sr)
            obs.update(gen_s=round(gen_s, 2), sr=sr, bytes=dest.stat().st_size)
            clips[item["id"]] = obs
            print(f"  {item['id']} {gen_s:6.2f}s {obs['duration_s']:5.2f}s audio {obs['flags']}")
        gen = [c["gen_s"] for c in clips.values()]
        audio = [c["duration_s"] for c in clips.values()]
        metrics[name] = {
            **{k: v for k, v in MODELS[name].items() if k != "file"},
            "repo": os.environ.get("PARLER_REPO", MODELS[name]["repo"]) if name == "parler" else MODELS[name]["repo"],
            "torch_threads": torch.get_num_threads(),
            "load_s": round(load_s, 1),
            "gen_s_mean": round(float(np.mean(gen)), 2),
            "gen_s_max": round(float(np.max(gen)), 2),
            "real_time_factor": round(float(np.sum(gen) / max(np.sum(audio), 1e-6)), 2),
            "opus_bytes_total": sum(c["bytes"] for c in clips.values()),
            "clips": clips,
        }
        METRICS.parent.mkdir(parents=True, exist_ok=True)
        METRICS.write_text(json.dumps(metrics, indent=1, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")


# ---------------------------------------------------------------- page


def rated_models() -> list[str]:
    return sorted(p.name for p in SAMPLES.iterdir() if p.is_dir() and any(p.glob("*.opus")))


def build_clips() -> tuple[list[dict], dict]:
    rng = secrets.SystemRandom()
    clips, key, used = [], {}, set()
    alphabet = "ACDEFGHJKMNPQRTUVWXY3479"  # No look-alike characters (0/O, 1/I, 5/S).
    for model in rated_models():
        for item in ITEMS:
            path = SAMPLES / model / f"{item['id']}.opus"
            if not path.exists():
                continue
            code = "".join(rng.choice(alphabet) for _ in range(4))
            while code in used:
                code = "".join(rng.choice(alphabet) for _ in range(4))
            used.add(code)
            clips.append({"code": code, "item": item["id"], "src": path.relative_to(HERE).as_posix()})
            key[code] = {"model": model, "item": item["id"]}
    rng.shuffle(clips)
    return clips, key


def js_items() -> list[dict]:
    return [{k: i[k] for k in ("id", "te", "roman", "en")} for i in ITEMS]


def write_js(path: Path, var: str, value) -> None:
    path.write_text(
        f"// Generated by generate.py. Do not edit.\nwindow.{var} = "
        + json.dumps(value, ensure_ascii=False, indent=0)
        + ";\n",
        encoding="utf-8",
        newline="\n",
    )


def cmd_page() -> None:
    clips, key = build_clips()
    write_js(HERE / "clips.js", "RATE_DATA", {"items": js_items(), "clips": clips})
    write_js(HERE / "rate-key.js", "RATE_KEY", key)
    print(f"{len(clips)} clips from {rated_models()} -> clips.js, rate-key.js")


def cmd_bundle(out: Path) -> None:
    """One HTML file with the audio inlined. The key is a separate JSON file."""
    clips, key = build_clips()
    for c in clips:
        data = (HERE / c["src"]).read_bytes()
        c["src"] = "data:audio/ogg;codecs=opus;base64," + base64.b64encode(data).decode("ascii")
    data_js = "window.RATE_DATA = " + json.dumps({"items": js_items(), "clips": clips}, ensure_ascii=False) + ";"
    html = (HERE / "rate.html").read_text(encoding="utf-8")
    tag = '<script src="clips.js"></script>'
    if tag not in html:
        raise SystemExit("rate.html does not contain the clips.js script tag")
    html = html.replace(tag, f"<script>{data_js}</script>")
    out.mkdir(parents=True, exist_ok=True)
    (out / "rate-bundle.html").write_text(html, encoding="utf-8", newline="\n")
    (out / "rate-key.json").write_text(json.dumps(key, indent=1) + "\n", encoding="utf-8", newline="\n")
    size = (out / "rate-bundle.html").stat().st_size / 1e6
    print(f"{out / 'rate-bundle.html'} ({size:.1f} MB), {out / 'rate-key.json'}")


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")  # -I ignores PYTHONIOENCODING.
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("synth")
    s.add_argument("--models", default="syspin-f,syspin-m,mms", help=f"comma list from {list(MODELS)}")
    sub.add_parser("page")
    b = sub.add_parser("bundle")
    b.add_argument("--out", required=True, type=Path, help="folder outside the repo")
    a = ap.parse_args()
    if a.cmd == "synth":
        cmd_synth([m.strip() for m in a.models.split(",") if m.strip()])
    elif a.cmd == "page":
        cmd_page()
    else:
        if HERE.parent.parent in a.out.resolve().parents or a.out.resolve() == HERE.parent.parent:
            print("note: the bundle duplicates the audio; keep it out of git", file=sys.stderr)
        cmd_bundle(a.out)


if __name__ == "__main__":
    main()
