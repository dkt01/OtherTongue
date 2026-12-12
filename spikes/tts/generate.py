"""Spike OtherTongue-iq3.7, Part 2: make Telugu TTS samples and the blind rating page.

Commands (synth and asr need the venv in README.md; report, page, bundle and
score need only the Python standard library):

    python -I generate.py synth --models syspin-f,syspin-m,parler
    python -I generate.py asr
    python -I generate.py report --removed-dir <folder outside the repo>
    python -I generate.py page
    python -I generate.py bundle --out <durable folder outside the repo>
    python -I generate.py score --results <results.json> --key <rate-key.json>

`synth` writes trimmed samples/<model>/<nn>.opus and updates samples/metrics.json.
`asr` transcribes every clip (samples/asr.json); `report` writes samples/screening.md.
`synth` and `asr` need the venv. `page` and `bundle` leave out the clips that
screening removed.
`page` writes clips.js (shuffled, blind codes) and rate-key.js (the key).
`bundle` writes one self-contained HTML file (audio inlined) and the key as
JSON, for the native speaker. Both carry the same bundle ID.
`score` applies the decision rule to the speaker's results.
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

# "revision" pins the Hugging Face commit for future runs. The committed samples
# were made before the pins existed (unpinned "main"); see samples/metrics.json.
MODELS = {
    "parler": {
        "repo": "ai4bharat/indic-parler-tts",
        "revision": "660bc53c64ae83150613264111708a0465211237",
        "licence": "Apache-2.0 (gated: HF login, shares username and email with AI4Bharat)",
        "voice": "Lalitha (female, recommended Telugu speaker)",
    },
    "syspin-f": {
        "repo": "SYSPIN/tts_vits_coquiai_TeluguFemale",
        "revision": "dbbb16a36333750ef37229044c2ec5e7675aa0c0",
        "licence": "CC-BY-4.0",
        "voice": "female (single speaker, 30 h)",
        "file": "te_female_vits_30hrs.pt",
    },
    "syspin-m": {
        "repo": "SYSPIN/tts_vits_coquiai_TeluguMale",
        "revision": "7ec0a2bfa40c635a5961a069646913564032cc4f",
        "licence": "CC-BY-4.0",
        "voice": "male (single speaker, 30 h)",
        "file": "te_male_vits_30hrs.pt",
    },
}
# Meta mms-tts-tel (CC-BY-NC-4.0) was a baseline in the first bundles. It was dropped
# on 2026-12-05 to save the speaker's time. Commit 89f55b9 still has its loader.


# ---------------------------------------------------------------- synthesis


def load_parler(repo: str, revision: str | None, desc_repo: str | None = None, **model_args):
    """desc_repo and model_args let bench/ load from local pinned files."""
    import torch
    from parler_tts import ParlerTTSForConditionalGeneration
    from transformers import AutoTokenizer

    model = ParlerTTSForConditionalGeneration.from_pretrained(repo, revision=revision, **model_args).to("cpu").eval()
    tok = AutoTokenizer.from_pretrained(repo, revision=revision)
    desc_tok = AutoTokenizer.from_pretrained(desc_repo or model.config.text_encoder._name_or_path)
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


def load_syspin(repo: str, revision: str, filename: str):
    import torch
    from huggingface_hub import snapshot_download

    snap = Path(snapshot_download(repo, revision=revision))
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


def repo_rev(name: str) -> tuple[str, str | None]:
    m = MODELS[name]
    if name == "parler" and os.environ.get("PARLER_REPO"):
        return os.environ["PARLER_REPO"], None  # Smoke tests with another Parler model.
    return m["repo"], m["revision"]


def loader(name: str):
    repo, rev = repo_rev(name)
    if name == "parler":
        return load_parler(repo, rev)
    if name.startswith("syspin"):
        return load_syspin(repo, rev, MODELS[name]["file"])
    raise SystemExit(f"unknown model {name}")


def ffmpeg_exe() -> str:
    try:
        import imageio_ffmpeg

        return imageio_ffmpeg.get_ffmpeg_exe()
    except ImportError:
        return "ffmpeg"


# ffmpeg output options of an Opus clip (ADR-0009 section 2). bench/ uses them too.
OPUS_ARGS = ["-ac", "1", "-ar", "48000", "-c:a", "libopus", "-b:a", "32k",
             "-application", "voip", "-map_metadata", "-1"]


def to_opus(wav, sr: int, dest: Path) -> None:
    import numpy as np
    import soundfile as sf

    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        src = Path(tmp) / "in.wav"
        sf.write(src, wav.astype(np.float32), sr, subtype="PCM_16")
        subprocess.run(
            [ffmpeg_exe(), "-y", "-loglevel", "error", "-i", str(src), *OPUS_ARGS, str(dest)],
            check=True,
        )


# Added after the first review. The committed metrics.json was made before these
# two checks existed; docs/spikes/0001-tts.md applies them to its recorded values.
LOW_PEAK = 0.1  # The faint SYSPIN clip without a full stop had peak 0.09.
MIN_VOICED_S = 0.3  # Shorter voiced audio can lose sounds in a two-syllable word.


def observe(wav, sr: int) -> dict:
    """Objective signal checks. They do not judge pronunciation."""
    import numpy as np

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
    elif peak < LOW_PEAK:
        flags.append("low-peak")
    if peak >= 0.999:
        flags.append("clipping")
    lead = trail = dur
    if len(voiced):
        lead = voiced[0] * frame / sr
        trail = (n - 1 - voiced[-1]) * frame / sr
        if trail < 0.02:
            flags.append("possible-cut-off-end")
    if len(voiced) * frame / sr < MIN_VOICED_S:
        flags.append("very-short")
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


TRIM_DB = -40.0  # Silence = 10 ms frames more than 40 dB below the loudest frame.
TRIM_PAD_S = 0.1  # Silence kept at each end after trimming.


def trim(wav, sr: int):
    """Remove leading and trailing silence. Same rule for every model; speech is not changed."""
    import numpy as np

    wav = np.asarray(wav, dtype=np.float32)
    frame = max(1, int(0.01 * sr))
    n = len(wav) // frame
    if n == 0:
        return wav
    rms = np.sqrt(np.mean(wav[: n * frame].reshape(n, frame) ** 2, axis=1))
    loud = np.where(rms > max(1e-5, float(rms.max()) * 10 ** (TRIM_DB / 20)))[0]
    if not len(loud):
        return wav
    pad = int(TRIM_PAD_S * sr)
    start = max(0, loud[0] * frame - pad)
    end = min(len(wav), (loud[-1] + 1) * frame + pad)
    return wav[start:end]


def model_text(te: str) -> str:
    """Add a full stop to bare words. Without it, SYSPIN gave very short, faint clips."""
    return te if te[-1] in ".?!" else te + "."


def cmd_synth(models: list[str]) -> None:
    """Make, trim and encode the clips. real_time_factor uses the untrimmed length."""
    import numpy as np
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
            raw, sr = synth(model_text(item["te"]))
            gen_s = time.perf_counter() - t1
            wav = trim(raw, sr)
            dest = SAMPLES / name / f"{item['id']}.opus"
            to_opus(wav, sr, dest)
            before = observe(raw, sr)
            obs = observe(wav, sr)  # Checks on the trimmed clip (the clip that is rated).
            obs.update(
                duration_raw_s=before["duration_s"],
                lead_silence_raw_s=before["lead_silence_s"],
                trail_silence_raw_s=before["trail_silence_s"],
                flags_raw=before["flags"],
                gen_s=round(gen_s, 2), sr=sr, bytes=dest.stat().st_size,
            )
            clips[item["id"]] = obs
            print(f"  {item['id']} {gen_s:6.2f}s {before['duration_s']:5.2f}s -> {obs['duration_s']:5.2f}s "
                  f"audio {obs['flags']} raw {before['flags']}")
        gen = [c["gen_s"] for c in clips.values()]
        audio = [c["duration_raw_s"] for c in clips.values()]
        metrics.pop("mms", None)  # Dropped model (see MODELS).
        metrics[name] = {
            **{k: v for k, v in MODELS[name].items() if k != "file"},
            "repo": repo_rev(name)[0],
            "revision": repo_rev(name)[1],
            "torch_threads": torch.get_num_threads(),
            "load_s": round(load_s, 1),
            "gen_s_mean": round(float(np.mean(gen)), 2),
            "gen_s_max": round(float(np.max(gen)), 2),
            "real_time_factor": round(float(np.sum(gen) / max(np.sum(audio), 1e-6)), 2),
            "opus_bytes_total": sum(c["bytes"] for c in clips.values()),
            "trim": {"threshold_db": TRIM_DB, "pad_s": TRIM_PAD_S},
            "clips": clips,
        }
        METRICS.parent.mkdir(parents=True, exist_ok=True)
        METRICS.write_text(json.dumps(metrics, indent=1, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")


# ---------------------------------------------------------------- screening
#
# Automatic screening before the native-speaker review (see samples/screening.md).
# A clip is removed only if two signals agree:
#   A: high character error rate (CER) of an ASR round trip, on aksharas.
#   B: a signal check fails, or the speech length is an outlier for the word length.
# One signal only: the clip stays in the review set and is listed as "borderline".
# The thresholds are the same for every model.

ASR = {
    "repo": "vasista22/whisper-telugu-medium",
    "revision": "bc8626d162a43fd3c9febcc34c27e5780815014e",
    "licence": "Apache-2.0 (model card). Evaluation only; never shipped.",
}
ASR_JSON = SAMPLES / "asr.json"
SCREENING_MD = SAMPLES / "screening.md"
CER_HIGH = 0.5  # Signal A. Set from the calibration in samples/screening.md.
DUR_RATIO_LOW, DUR_RATIO_HIGH = 0.5, 2.0  # Signal B: speech length / predicted length.
B_FLAGS = ("very-short", "low-peak", "near-silent", "long-trailing-silence")

_VIRAMA = "\u0c4d"
_SIGNS = set("\u0c00\u0c01\u0c02\u0c03")  # Candrabindu, anusvara, visarga.


def _is_consonant(c: str) -> bool:
    return "\u0c15" <= c <= "\u0c39" or "\u0c58" <= c <= "\u0c5a"


def _is_dependent(c: str) -> bool:
    return "\u0c3c" <= c <= "\u0c56" or c in "\u0c62\u0c63" or c in _SIGNS


def te_normalize(text: str) -> str:
    """NFC; remove ZWJ, ZWNJ, punctuation and spaces."""
    import unicodedata

    text = unicodedata.normalize("NFC", text).replace("\u200c", "").replace("\u200d", "")
    return "".join(c for c in text if unicodedata.category(c)[0] in "LM")


def aksharas(text: str) -> list[str]:
    """Split Telugu text into aksharas (orthographic syllables)."""
    out: list[str] = []
    for c in te_normalize(text):
        if out and (_is_dependent(c) or (_is_consonant(c) and out[-1].endswith(_VIRAMA))):
            out[-1] += c
        else:
            out.append(c)
    return out


def cer(ref: str, hyp: str) -> float:
    """Akshara error rate: edit distance / number of reference aksharas."""
    r, h = aksharas(ref), aksharas(hyp)
    prev = list(range(len(h) + 1))
    for i, a in enumerate(r, 1):
        cur = [i]
        for j, b in enumerate(h, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a != b)))
        prev = cur
    return prev[-1] / max(len(r), 1)


def decode_16k(path: Path):
    import numpy as np

    out = subprocess.run([ffmpeg_exe(), "-loglevel", "error", "-i", str(path), "-ac", "1", "-ar", "16000",
                          "-f", "f32le", "-"], check=True, capture_output=True).stdout
    return np.frombuffer(out, dtype=np.float32)


def cmd_asr() -> None:
    """Transcribe every clip with the ASR model. Writes samples/asr.json (needs the venv)."""
    import torch
    from transformers import WhisperForConditionalGeneration, WhisperProcessor

    t0 = time.perf_counter()
    proc = WhisperProcessor.from_pretrained(ASR["repo"], revision=ASR["revision"])
    model = WhisperForConditionalGeneration.from_pretrained(ASR["repo"], revision=ASR["revision"]).eval()
    prompt = proc.get_decoder_prompt_ids(language="te", task="transcribe")
    model.generation_config.suppress_tokens = None  # Old fine-tune config: [] breaks generate().
    result = {"asr": ASR, "clips": {}}
    for m in [m for m in rated_models()]:
        result["clips"][m] = {}
        for item in ITEMS:
            path = SAMPLES / m / f"{item['id']}.opus"
            if not path.exists():
                continue
            feats = proc(decode_16k(path), sampling_rate=16000, return_tensors="pt").input_features
            with torch.no_grad():
                ids = model.generate(feats, forced_decoder_ids=prompt, max_new_tokens=64, num_beams=1)
            text = proc.batch_decode(ids, skip_special_tokens=True)[0].strip()
            result["clips"][m][item["id"]] = {"transcript": text, "cer": round(cer(item["te"], text), 3)}
            print(f"  {m:9} {item['id']} cer {result['clips'][m][item['id']]['cer']:.2f}  {text}")
    result["seconds"] = round(time.perf_counter() - t0, 1)
    ASR_JSON.write_text(json.dumps(result, indent=1, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")


def signal_b(flags, ratio: float) -> list[str]:
    """The reasons for signal B. An empty list means that the signal did not fire."""
    b = [f for f in B_FLAGS if f in flags]
    if not DUR_RATIO_LOW <= ratio <= DUR_RATIO_HIGH:
        b.append(f"duration-ratio {ratio:.2f}")
    return b


def verdict_of(cer_value: float, b: list[str]) -> str:
    """Screening rule: removed only if signal A and signal B agree."""
    sig_a = cer_value > CER_HIGH
    return "removed" if sig_a and b else ("borderline" if sig_a or b else "keep")


def screening() -> dict:
    """Return {model: {item: verdict}} from metrics.json and asr.json. Empty if no ASR data."""
    import statistics

    if not ASR_JSON.exists() or not METRICS.exists():
        return {}
    asr = json.loads(ASR_JSON.read_text(encoding="utf-8"))["clips"]
    metrics = json.loads(METRICS.read_text(encoding="utf-8"))
    by_id = {i["id"]: i for i in ITEMS}
    speech = {}
    for m, clips in asr.items():
        for iid in clips:
            c = metrics.get(m, {}).get("clips", {}).get(iid)
            if c and "duration_raw_s" in c:
                speech[(m, iid)] = max(c["duration_s"] - 2 * TRIM_PAD_S, 0.0)
    # Predicted speech length = aksharas x median seconds per akshara over all clips of all models.
    spa = statistics.median(speech[k] / len(aksharas(by_id[k[1]]["te"])) for k in speech) if speech else 0
    out: dict = {}
    for (m, iid), sp in speech.items():
        c = metrics[m]["clips"][iid]
        a = asr[m][iid]
        ratio = sp / (len(aksharas(by_id[iid]["te"])) * spa) if spa else 1.0
        b = signal_b({*c["flags"], *c.get("flags_raw", [])}, ratio)
        verdict = verdict_of(a["cer"], b)
        out.setdefault(m, {})[iid] = {"verdict": verdict, "cer": a["cer"], "transcript": a["transcript"],
                                      "signal_b": b, "ratio": round(ratio, 2), "sec_per_akshara": round(spa, 3)}
    return out


def removed_set() -> set[tuple[str, str]]:
    return {(m, i) for m, v in screening().items() for i, x in v.items() if x["verdict"] == "removed"}


def cmd_report(removed_dir: Path | None) -> None:
    """Write samples/screening.md. Optional: copy removed clips to a folder outside the repo."""
    import shutil
    import statistics

    scr = screening()
    if not scr:
        raise SystemExit("no samples/asr.json: run `generate.py asr` first (needs the venv)")
    asr = json.loads(ASR_JSON.read_text(encoding="utf-8"))
    metrics = json.loads(METRICS.read_text(encoding="utf-8"))
    by_id = {i["id"]: i for i in ITEMS}
    spa = next(iter(next(iter(scr.values())).values()))["sec_per_akshara"]
    L = ["# Automatic screening of the TTS clips", "",
         "Generated by `generate.py report`. Do not edit by hand.", "",
         "## ASR model", "",
         f"- Model: [{ASR['repo']}](https://huggingface.co/{ASR['repo']}), commit `{ASR['revision']}`.",
         f"- Licence: {ASR['licence']}",
         f"- Run time for all clips on CPU: {asr.get('seconds', '?')} s.",
         "- CER = edit distance on aksharas / reference aksharas, after NFC, and after ZWJ, ZWNJ, "
         "punctuation and spaces are removed.", "",
         "## Trimming", "",
         f"Each clip was trimmed before the checks: frames (10 ms) more than {-TRIM_DB:.0f} dB below the "
         f"loudest frame count as silence at the ends. {TRIM_PAD_S * 1000:.0f} ms of silence stays at each end. "
         "`metrics.json` has the length before (`duration_raw_s`) and after (`duration_s`).", "",
         "| Model | Mean length before | Mean length after |", "|---|---|---|"]
    for m in sorted(scr):
        cl = metrics[m]["clips"].values()
        L.append(f"| {m} | {statistics.mean(c['duration_raw_s'] for c in cl):.2f} s | "
                 f"{statistics.mean(c['duration_s'] for c in cl):.2f} s |")
    L += ["", "## Calibration (CER distribution)", "",
          "| Model | Clips | Median CER | Mean CER | Clips with CER 0 | Clips with CER > threshold |",
          "|---|---|---|---|---|---|"]
    for m in sorted(scr):
        v = [x["cer"] for x in scr[m].values()]
        L.append(f"| {m} | {len(v)} | {statistics.median(v):.2f} | {statistics.mean(v):.2f} | "
                 f"{sum(x == 0 for x in v)} | {sum(x > CER_HIGH for x in v)} |")
    L += ["", "| Model | Median CER, words (items 01–22) | Median CER, phrases (items 23–27) |", "|---|---|---|"]
    for m in sorted(scr):
        w = [x["cer"] for i, x in scr[m].items() if int(i) <= 22]
        ph = [x["cer"] for i, x in scr[m].items() if int(i) > 22]
        L.append(f"| {m} | {statistics.median(w):.2f} | {statistics.median(ph):.2f} |")
    L += ["", "Calibration result: see `docs/spikes/0001-tts.md` (\"Automatic screening\"). No clip has a "
          "native-speaker rating yet, so no clip is \"known good\". The ASR flag is never used alone."]
    L += ["", "## Thresholds (the same for every model)", "",
          f"- Signal A: CER > {CER_HIGH}.",
          f"- Signal B: one of {', '.join(B_FLAGS)} (on the trimmed or the untrimmed clip), or speech length "
          f"outside {DUR_RATIO_LOW}–{DUR_RATIO_HIGH} × the predicted length.",
          f"- Predicted length = aksharas × {spa:.3f} s (median seconds per akshara over all clips). "
          f"Speech length = trimmed length − {2 * TRIM_PAD_S:.1f} s of pad.",
          "- Removed: A and B. Borderline: A or B only (stays in the review set).", ""]
    for verdict in ("removed", "borderline"):
        rows = [(m, i, x) for m in sorted(scr) for i, x in sorted(scr[m].items()) if x["verdict"] == verdict]
        L += [f"## {verdict.capitalize()} clips ({len(rows)})", ""]
        if rows:
            L += ["| Model | Item | Word | Transcript | CER | Other signal |", "|---|---|---|---|---|---|"]
            for m, i, x in rows:
                L.append(f"| {m} | {i} | {by_id[i]['te']} | {x['transcript'] or '(empty)'} | {x['cer']:.2f} | "
                         f"{', '.join(x['signal_b']) or '—'} |")
        else:
            L.append("None.")
        L.append("")
    SCREENING_MD.write_text("\n".join(L), encoding="utf-8", newline="\n")
    print(f"wrote {SCREENING_MD}")
    if removed_dir:
        removed_dir.mkdir(parents=True, exist_ok=True)
        for m, i in sorted(removed_set()):
            shutil.copy2(SAMPLES / m / f"{i}.opus", removed_dir / f"{m}-{i}.opus")
        print(f"copied {len(removed_set())} removed clips to {removed_dir}")


# ---------------------------------------------------------------- page
#
# Rating design (see docs/spikes/0001-tts.md, "Decision rule"):
# - Each shippable model: every item.
# - Baseline models (ANCHORS): a few items only. Empty since MMS was dropped.
# - Clips that screening removed are not in the set (see "screening" above).
# - REPEATS clips appear twice with different codes, to check consistency.
# - Ranking: each model gets an anonymous label ("Voice 1"...) and the same
#   RANK_ITEMS. The speaker ranks the voices by preference.

ANCHORS: dict[str, list[str]] = {}
REPEATS = 3
REPEAT_MIN_GAP = 15
RANK_ITEMS = ["23", "26"]
ALPHABET = "ACDEFGHJKMNPQRTUVWXY3479"  # No look-alike characters (0/O, 1/I, 5/S).


def rated_models() -> list[str]:
    if not SAMPLES.exists():
        return []
    return sorted(p.name for p in SAMPLES.iterdir()
                  if p.is_dir() and p.name in MODELS and any(p.glob("*.opus")))


def build(rng, models: list[str]) -> tuple[dict, dict]:
    """Return (page data, key). The page data has no model names."""
    bundle_id = "TTS-" + time.strftime("%Y%m%d") + "-" + "".join(rng.choice(ALPHABET) for _ in range(4))
    used: set[str] = set()

    def new_code() -> str:
        while True:
            code = "".join(rng.choice(ALPHABET) for _ in range(4))
            if code not in used:
                used.add(code)
                return code

    removed = removed_set()
    clips, key_clips = [], {}
    for model in models:
        for item in ITEMS:
            if model in ANCHORS and item["id"] not in ANCHORS[model]:
                continue
            path = SAMPLES / model / f"{item['id']}.opus"
            if path.exists() and (model, item["id"]) not in removed:
                code = new_code()
                clips.append({"code": code, "item": item["id"], "src": path.relative_to(HERE).as_posix()})
                key_clips[code] = {"model": model, "item": item["id"]}
    rng.shuffle(clips)
    # Repeats: only clips of shippable models, placed well after the first copy.
    # Choose originals only from the first part, so each repeat can be REPEAT_MIN_GAP
    # or more clips after its original. Later inserts only make the gaps larger.
    head = clips[: max(len(clips) - REPEAT_MIN_GAP, 0)]
    pool = [c for c in head if key_clips[c["code"]]["model"] not in ANCHORS]
    for orig in rng.sample(pool, min(REPEATS, len(pool))):
        code = new_code()
        rep = {"code": code, "item": orig["item"], "src": orig["src"]}
        key_clips[code] = {**key_clips[orig["code"]], "repeat_of": orig["code"]}
        first = clips.index(orig)
        clips.insert(rng.randint(min(first + REPEAT_MIN_GAP, len(clips)), len(clips)), rep)
    order = models[:]
    rng.shuffle(order)
    voices, key_voices = [], {}
    for n, model in enumerate(order, 1):
        label = f"Voice {n}"
        srcs = [(i, SAMPLES / model / f"{i}.opus") for i in RANK_ITEMS if (model, i) not in removed]
        voices.append({"label": label, "clips": [
            {"item": i, "src": p.relative_to(HERE).as_posix()} for i, p in srcs if p.exists()]})
        key_voices[label] = model
    items = [{k: i[k] for k in ("id", "te", "roman", "en")} for i in ITEMS]
    data = {"bundle_id": bundle_id, "items": items, "clips": clips, "voices": voices}
    key = {"bundle_id": bundle_id, "created": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
           "clips": key_clips, "voices": key_voices,
           "removed": [{"model": m, "item": i} for m, i in sorted(removed) if m in models]}
    return data, key


def write_js(path: Path, var: str, value) -> None:
    path.write_text(
        f"// Generated by generate.py. Do not edit.\nwindow.{var} = "
        + json.dumps(value, ensure_ascii=False, indent=1)
        + ";\n",
        encoding="utf-8",
        newline="\n",
    )


def summary(data: dict, key: dict) -> str:
    per = {}
    for v in key["clips"].values():
        per[v["model"]] = per.get(v["model"], 0) + 1
    return (f"{data['bundle_id']}: {len(data['clips'])} clips {per} (incl. {REPEATS} repeats), "
            f"voices {list(key['voices'])}, auto-removed {len(key.get('removed', []))}")


def cmd_page() -> None:
    """Repo copy for the team. Not blind: the audio paths contain model names."""
    # MMS clips are CC-BY-NC and not in git (see samples/NOTICE.md), so the repo page leaves them out.
    data, key = build(secrets.SystemRandom(), [m for m in rated_models() if m not in ANCHORS])
    write_js(HERE / "clips.js", "RATE_DATA", data)
    write_js(HERE / "rate-key.js", "RATE_KEY", key)
    print(summary(data, key), "-> clips.js, rate-key.js")


def cmd_bundle(out: Path) -> None:
    """One HTML file with the audio inlined. The key is a separate JSON file."""
    key_path = out / "rate-key.json"
    if key_path.exists():
        raise SystemExit(f"{key_path} exists. It can belong to a bundle that is out with the speaker. "
                         "Move it, or use a new --out folder.")
    data, key = build(secrets.SystemRandom(), rated_models())
    cache: dict[str, str] = {}

    def inline(src: str) -> str:
        if src not in cache:
            b64 = base64.b64encode((HERE / src).read_bytes()).decode("ascii")
            cache[src] = "data:audio/ogg;codecs=opus;base64," + b64
        return cache[src]

    for c in data["clips"]:
        c["src"] = inline(c["src"])
    for v in data["voices"]:
        for c in v["clips"]:
            c["src"] = inline(c["src"])
    data_js = "window.RATE_DATA = " + json.dumps(data, ensure_ascii=False) + ";"
    html = (HERE / "rate.html").read_text(encoding="utf-8")
    tag = '<script src="clips.js"></script>'
    if tag not in html:
        raise SystemExit("rate.html does not contain the clips.js script tag")
    html = html.replace(tag, f"<script>{data_js}</script>")
    out.mkdir(parents=True, exist_ok=True)
    page = out / "rate-bundle.html"
    page.write_text(html, encoding="utf-8", newline="\n")
    key_path.write_text(json.dumps(key, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(summary(data, key))
    print(f"{page} ({page.stat().st_size / 1e6:.1f} MB)\n{key_path}  <- keep this file safe")


def cmd_score(results: Path, key_path: Path) -> None:
    """Print the figures for the decision rule in docs/spikes/0001-tts.md.

    It applies rules 1-3 and 6 and proposes a choice by rule 4. The human applies
    the wrong-word exception (notes on low clips) and checks the choice.
    """
    import statistics

    res = json.loads(results.read_text(encoding="utf-8"))
    key = json.loads(key_path.read_text(encoding="utf-8"))
    if res.get("bundle_id") != key.get("bundle_id"):
        raise SystemExit(f"bundle ID mismatch: results {res.get('bundle_id')} vs key {key.get('bundle_id')}")
    by_code = {r["code"]: r for r in res["ratings"]}
    stats: dict[str, dict] = {}
    for code, k in key["clips"].items():
        if "repeat_of" in k:
            continue
        r = by_code.get(code, {})
        s = stats.setdefault(k["model"], {"expected": 0, "correct": [], "natural": [], "low": []})
        s["expected"] += 1
        if r.get("correct"):
            s["correct"].append(r["correct"])
            if r["correct"] <= 2:
                s["low"].append(f"{k['item']}:{r.get('note', '')}")
        if r.get("natural"):
            s["natural"].append(r["natural"])
    # Auto-removed clips count as automatic failures: correct = 1 and natural = 1.
    for rm in key.get("removed", []):
        s = stats.setdefault(rm["model"], {"expected": 0, "correct": [], "natural": [], "low": []})
        s["expected"] += 1
        s["correct"].append(1)
        s["natural"].append(1)
        s["low"].append(f"{rm['item']}:auto-removed")
        s["auto"] = s.get("auto", 0) + 1
    pairs = differing = 0
    for code, k in key["clips"].items():
        if "repeat_of" in k:
            a, b = by_code.get(code, {}), by_code.get(k["repeat_of"], {})
            fields = [f for f in ("correct", "natural") if a.get(f) and b.get(f)]
            if fields:
                pairs += 1
                differing += any(abs(a[f] - b[f]) > 1 for f in fields)
    raw_rank = res.get("ranking") or {}
    ranks = {key["voices"].get(lbl, lbl): rank for lbl, rank in raw_rank.items()}
    print(f"bundle {key['bundle_id']}")
    passing = []
    for m in sorted(stats, key=lambda m: ranks.get(m, 99)):
        s = stats[m]
        n = len(s["correct"])
        med_c = statistics.median(s["correct"]) if s["correct"] else None
        med_n = statistics.median(s["natural"]) if s["natural"] else None
        complete = n == s["expected"]
        ok = m not in ANCHORS and med_c is not None and med_c >= 4 and not s["low"]
        if ok and complete:
            passing.append((-(med_n or 0), ranks.get(m, 99), m))
        verdict = "baseline" if m in ANCHORS else ("passes 1-3" if ok else "fails 1-3")
        print(f"{m:10} rank {ranks.get(m, '-')}  n={n}/{s['expected']}{'' if complete else ' INCOMPLETE'}  "
              f"median correct {med_c}  median natural {med_n}  clips<=2: {len(s['low'])}  "
              f"auto-removed: {s.get('auto', 0)}  {verdict}")
        for low in s["low"]:
            if not low.endswith(":auto-removed"):
                print(f"    low (check the note for a wrong written word): {low}")
    places = list(raw_rank.values())
    dups = sorted({p for p in places if places.count(p) > 1})
    if dups:
        print(f"ranking: duplicate places {dups} -> rule 4 tie-break is not reliable")
    print(f"repeat pairs: {pairs}, {differing} differ by more than 1 point in either field"
          + ("  -> ratings are noisy: ask for a second session" if differing > 2 else ""))
    if passing:
        print(f"rule 4 proposal: {sorted(passing)[0][2]} (higher median natural, then ranking). The human checks it.")
    else:
        print("rule 4 proposal: none (no complete model passes rules 1-3)")


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")  # -I ignores PYTHONIOENCODING.
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("synth")
    s.add_argument("--models", default="syspin-f,syspin-m,parler", help=f"comma list from {list(MODELS)}")
    sub.add_parser("asr")
    rp = sub.add_parser("report")
    rp.add_argument("--removed-dir", type=Path, help="copy removed clips here (outside the repo)")
    sub.add_parser("page")
    b = sub.add_parser("bundle")
    b.add_argument("--out", required=True, type=Path, help="durable folder outside the repo")
    sc = sub.add_parser("score")
    sc.add_argument("--results", required=True, type=Path)
    sc.add_argument("--key", required=True, type=Path)
    a = ap.parse_args()
    if a.cmd == "synth":
        cmd_synth([m.strip() for m in a.models.split(",") if m.strip()])
    elif a.cmd == "asr":
        cmd_asr()
    elif a.cmd == "report":
        cmd_report(a.removed_dir)
    elif a.cmd == "page":
        cmd_page()
    elif a.cmd == "score":
        cmd_score(a.results, a.key)
    else:
        repo = HERE.parent.parent.resolve()
        if repo == a.out.resolve() or repo in a.out.resolve().parents:
            raise SystemExit("--out must be outside the repo (the bundle and the key must not go into git)")
        cmd_bundle(a.out)


if __name__ == "__main__":
    main()
