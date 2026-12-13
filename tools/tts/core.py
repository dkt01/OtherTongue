"""The render logic that needs no model (ADR-0009 sections 1 to 3; ADR-0017 section 2).

Standard library only, so the unit tests run with no torch.
"""

from __future__ import annotations

import hashlib
import json
import re
import unicodedata
from pathlib import Path

MAX_KEYS = 450
# The key order of `recipe` in an entry (ADR-0009 section 3, rule 4).
RECIPE_ORDER = ("key_version", "language_id", "kind", "text", "tts_text", "text_prep", "engine",
                "model", "runtime", "voice", "seed", "generation", "post")
# The names of the steps that render.py does. A profile with another name needs new code.
STEPS = {"trim": "trim-40db-100ms-v1", "loudness": "lufs16-tp1.5-short3-v1", "master": "flac-16-v1"}
TEXT_PREP = "te-final-stop-v1"


def canonical(value) -> str:
    """RFC 8785 for the values of a recipe: no fractions, NFC strings, ASCII object keys."""
    def check(v):
        if isinstance(v, float):
            raise ValueError("a recipe holds no fractions")
        if isinstance(v, str) and unicodedata.normalize("NFC", v) != v:
            raise ValueError("recipe strings must be NFC")
        for child in v.values() if isinstance(v, dict) else v if isinstance(v, list) else ():
            check(child)

    check(value)
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), sort_keys=True)


def audio_id(recipe) -> str:
    # A lone surrogate fails the encoding.
    return hashlib.sha256(canonical(recipe).encode("utf-8")).hexdigest()


def check_plan(plan: dict, profile: dict, tool_commit: str) -> list[tuple[str, dict]]:
    """The keys of the plan with their recipes, in entry order. Refuses the whole plan on one bad item."""
    if plan["tool_commit"] != tool_commit:
        raise ValueError("the plan is from another tool commit")
    items = plan["items"]
    if not 0 < len(items) <= MAX_KEYS:
        raise ValueError(f"a plan holds 1 to {MAX_KEYS} keys")
    fixed = profile["recipe"]
    if fixed["text_prep"] != TEXT_PREP or fixed["post"] != STEPS:
        raise ValueError("the profile names a step that this code does not have")
    seeds = profile["seeds"]
    out: dict[str, dict] = {}
    for item in items:
        key, recipe = item["id"], item["recipe"]
        preset = recipe["voice"]["preset"]
        text, hint, seed = recipe["text"], recipe["tts_text"], recipe["seed"]
        if preset not in profile["presets"]:
            raise ValueError("unknown preset")
        if type(seed) is not int or not seeds["min"] <= seed <= seeds["max"]:
            raise ValueError("seed out of range")
        if not isinstance(text, str) or not text or not (hint is None or isinstance(hint, str) and hint):
            raise ValueError("text and tts_text must be non-empty strings")
        want = {**fixed, "language_id": plan["language_id"], "text": text, "tts_text": hint,
                "voice": {"preset": preset, **profile["presets"][preset]}, "seed": seed}
        if canonical(recipe) != canonical(want):
            raise ValueError(f"a recipe does not match the profile: {audio_id(want)}")
        if audio_id(recipe) != key or key in out:
            raise ValueError("a key is wrong or twice in the plan")
        out[key] = {name: want[name] for name in RECIPE_ORDER}
    return list(out.items())


def model_text(recipe: dict) -> str:
    """te-final-stop-v1: a full stop after a bare word, on `tts_text` if set."""
    text = recipe["tts_text"] or recipe["text"]
    return text if text[-1] in ".?!" else text + "."


def generate_args(generation: dict) -> dict:
    """A recipe holds a fraction as a decimal string (ADR-0009 section 1, rule 4)."""
    return {name: float(v) if isinstance(v, str) and re.fullmatch(r"\d+\.\d+", v) else v
            for name, v in generation.items()}


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as f:
        while chunk := f.read(1 << 20):
            digest.update(chunk)
    return digest.hexdigest()


def write_json(path: Path, value) -> None:
    """The canonical file form (ADR-0009 section 3, rule 3)."""
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes((json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))


def render_all(items, language: str, out: Path, make_clip, encoding: str, rendered: dict,
               log=print) -> list[str]:
    """Write the files, the entries, the draft stores file and SHA256SUMS. Gives the failed keys.

    The stores file and SHA256SUMS are written after each key, so a stopped run keeps its keys.

    `make_clip(recipe, stem)` writes `<stem>.flac` and `<stem>.webm` and gives the sample rate
    and the duration in ms.
    """
    files = out / "files"
    files.mkdir()
    audio = out / "content" / "audio" / language
    assets: dict[str, dict] = {}
    failed: list[str] = []
    sums: dict[str, str] = {}  # Path in `out` -> SHA-256, so that no file is hashed twice.

    def listed(path: Path) -> None:
        sums[path.relative_to(out).as_posix()] = sha256_file(path)

    def write_lists() -> None:
        if assets:
            tag = f"audio-{language}-{rendered['date'].replace('-', '')}-1"
            store = audio / "stores" / f"{tag}.json"
            write_json(store, {
                "tag": tag,
                "language_id": language,
                "replaced_by": None,
                "assets": [assets[name] for name in sorted(assets)],
            })
            listed(store)
        (out / "SHA256SUMS").write_bytes("".join(
            f"{sums[name]}  {name}\n" for name in sorted(sums)).encode("utf-8"))

    def keep(path: Path) -> dict:
        digest, size = sha256_file(path), path.stat().st_size
        name = digest + path.suffix
        path.replace(files / name)
        sums[f"files/{name}"] = digest
        assets[name] = {"name": name, "sha256": digest, "bytes": size}
        return {"sha256": digest, "bytes": size}

    for path in out.rglob("*"):  # plan.json
        if path.is_file():
            listed(path)

    for n, (key, recipe) in enumerate(items, 1):
        stem = files / key
        try:
            sample_rate, duration_ms = make_clip(recipe, stem)
            master = keep(stem.with_suffix(".flac"))
            rendition = keep(stem.with_suffix(".webm"))
        except Exception as e:  # One bad clip must not lose a run of many hours.
            for part in files.glob(key + ".*"):
                part.unlink()
            failed.append(key)
            log(f"{n}/{len(items)} {key} FAILED: {type(e).__name__}: {str(e)[:200]}")
            continue
        # Screening is not here (bead OtherTongue-6l7.202), so each entry is `generated`.
        entry = audio / "entries" / key[:2] / f"{key}.json"
        write_json(entry, {
            "id": key,
            "recipe": recipe,
            "master": {**master, "duration_ms": duration_ms, "sample_rate": sample_rate},
            "renditions": [{"profile": encoding, **rendition}],
            "rendered": rendered,
            "screening": None,
            "status": "generated",
            "superseded_by": None,
            "reviews": [],
        })
        listed(entry)
        write_lists()
        log(f"{n}/{len(items)} {key} rendered")

    write_lists()  # Also when each key failed.
    return failed
