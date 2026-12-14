"""The logic that needs no model: plan checks and output files (ADR-0009 sections 1 to 3 and 7.5;
ADR-0017 sections 1 and 2).

Standard library only, so the unit tests run with no torch.
"""

from __future__ import annotations

import hashlib
import json
import re
import unicodedata
from pathlib import Path

import screening

MAX_KEYS = 450
# The key order of `recipe` in an entry (ADR-0009 section 3, rule 4).
RECIPE_ORDER = ("key_version", "language_id", "kind", "text", "tts_text", "text_prep", "engine",
                "model", "runtime", "voice", "seed", "generation", "post")
# The names of the steps that the code does. A profile with another name needs new code.
STEPS = {"trim": "trim-40db-100ms-v1", "loudness": "lufs16-tp1.5-short3-v1", "master": "flac-16-v1"}
TEXT_PREP = "te-final-stop-v1"
SHA256 = re.compile(r"[a-f0-9]{64}")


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


def _plan_items(plan: dict, tool_commit: str) -> list[dict]:
    if plan["tool_commit"] != tool_commit:
        raise ValueError("the plan is from another tool commit")
    items = plan["items"]
    if not 0 < len(items) <= MAX_KEYS:
        raise ValueError(f"a plan holds 1 to {MAX_KEYS} keys")
    return items


def _check_screening_profile(profile: dict) -> None:
    if profile["screening"]["profile"] != screening.PROFILE:
        raise ValueError("the profile names a step that this code does not have")


def check_plan(plan: dict, profile: dict, tool_commit: str) -> list[tuple[str, dict]]:
    """The keys of the plan with their recipes, in entry order. Refuses the whole plan on one bad item."""
    items = _plan_items(plan, tool_commit)
    fixed = profile["recipe"]
    if fixed["text_prep"] != TEXT_PREP or fixed["post"] != STEPS:
        raise ValueError("the profile names a step that this code does not have")
    _check_screening_profile(profile)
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


def check_entries(plan: dict, profile: dict, tool_commit: str, mode: str) -> list[tuple[str, dict]]:
    """The entries of a `screen-only` or `add-rendition` plan (ADR-0009 section 7.5).

    An entry can come from an older profile, so its recipe is not rebuilt. Its key must be the hash
    of its recipe. The hashes of its files must be SHA-256 values: they become file names.
    """
    items = _plan_items(plan, tool_commit)
    if mode == "screen-only":
        _check_screening_profile(profile)
    encoding = profile["encoding"]["profile"]
    out: dict[str, dict] = {}
    for item in items:
        key, entry = item["id"], item["entry"]
        if entry["id"] != key or audio_id(entry["recipe"]) != key or key in out:
            raise ValueError("a key is wrong or twice in the plan")
        if entry["recipe"]["language_id"] != plan["language_id"]:
            raise ValueError("an entry has another language")
        files = [entry["master"], *entry["renditions"]]
        if len(files) < 2 or not all(SHA256.fullmatch(f["sha256"]) for f in files):
            raise ValueError("an entry names no valid files")
        if mode == "screen-only" and (entry["status"] != "generated" or entry["screening"] is not None):
            raise ValueError("screen-only takes generated entries with no screening")
        if mode == "add-rendition" and any(r["profile"] == encoding for r in entry["renditions"]):
            raise ValueError("an entry has a rendition of the current profile")
        out[key] = entry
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


class Output:
    """The output folder. It writes the files, the entries, the draft stores file and SHA256SUMS.

    The lists are written after each key, so a stopped run keeps its keys.
    """

    def __init__(self, out: Path, language: str, date: str):
        self.out, self.language, self.date = out, language, date
        self.files = out / "files"
        self.audio = out / "content" / "audio" / language
        self.assets: dict[str, dict] = {}
        self.sums: dict[str, str] = {}  # Path in `out` -> SHA-256, so that no file is hashed twice.
        for path in out.rglob("*"):  # plan.json
            if path.is_file():
                self.listed(path)

    def listed(self, path: Path) -> None:
        self.sums[path.relative_to(self.out).as_posix()] = sha256_file(path)

    def keep(self, path: Path) -> dict:
        """Name a new file by its SHA-256 and add it to the release assets."""
        digest, size = sha256_file(path), path.stat().st_size
        name = digest + path.suffix
        path.replace(self.files / name)
        self.sums[f"files/{name}"] = digest
        self.assets[name] = {"name": name, "sha256": digest, "bytes": size}
        return {"sha256": digest, "bytes": size}

    def write_entry(self, key: str, entry: dict) -> None:
        path = self.audio / "entries" / key[:2] / f"{key}.json"
        write_json(path, entry)
        self.listed(path)

    def write_lists(self) -> None:
        if self.assets:
            tag = f"audio-{self.language}-{self.date.replace('-', '')}-1"
            store = self.audio / "stores" / f"{tag}.json"
            write_json(store, {
                "tag": tag,
                "language_id": self.language,
                "replaced_by": None,
                "assets": [self.assets[name] for name in sorted(self.assets)],
            })
            self.listed(store)
        (self.out / "SHA256SUMS").write_bytes("".join(
            f"{self.sums[name]}  {name}\n" for name in sorted(self.sums)).encode("utf-8"))


def _failure(n: int, total: int, key: str, step: str, error: Exception) -> str:
    return f"{n}/{total} {key} {step} FAILED: {type(error).__name__}: {str(error)[:200]}"


def render_all(items, output: Output, make_clip, encoding: str, rendered: dict, log=print):
    """Render each key and write it as `generated`. Gives the rendered clips and the failed keys.

    `make_clip(recipe, stem)` writes `<stem>.flac` and `<stem>.webm` and gives the sample rate, the
    duration in ms and the flags of the signal checks.
    """
    output.files.mkdir()
    clips: list[tuple[str, dict, list[str]]] = []  # Key, entry, signal flags.
    failed: list[str] = []
    for n, (key, recipe) in enumerate(items, 1):
        stem = output.files / key
        assets, sums = dict(output.assets), dict(output.sums)
        try:
            sample_rate, duration_ms, signals = make_clip(recipe, stem)
            master = output.keep(stem.with_suffix(".flac"))
            rendition = output.keep(stem.with_suffix(".webm"))
        except Exception as e:  # One bad clip must not lose a run of many hours.
            for part in output.files.glob(key + ".*"):
                part.unlink()
            for name in output.assets.keys() - assets.keys():  # A master that was already kept.
                (output.files / name).unlink()
            output.assets, output.sums = assets, sums
            failed.append(key)
            log(_failure(n, len(items), key, "render", e))
            continue
        entry = {
            "id": key,
            "recipe": recipe,
            "master": {**master, "duration_ms": duration_ms, "sample_rate": sample_rate},
            "renditions": [{"profile": encoding, **rendition}],
            "rendered": rendered,
            "screening": None,
            "status": "generated",
            "superseded_by": None,
            "reviews": [],
        }
        output.write_entry(key, entry)
        output.write_lists()
        clips.append((key, entry, signals))
        log(f"{n}/{len(items)} {key} rendered")

    output.write_lists()  # Also when each key failed.
    return clips, failed


def screen_all(clips, output: Output, screen, log=print) -> list[str]:
    """Screen each clip and write `screening` and `status`. Gives the keys that were not screened.

    `screen(entry, signals)` gives the `screening` object. `signals` is None for an existing entry.
    Nothing else in the entry changes.
    """
    failed: list[str] = []
    for n, (key, entry, signals) in enumerate(clips, 1):
        try:
            result = screen(entry, signals)
        except Exception as e:
            failed.append(key)
            log(_failure(n, len(clips), key, "screen", e))
            continue
        entry["screening"] = result
        entry["status"] = screening.STATUS[result["verdict"]]
        output.write_entry(key, entry)
        output.write_lists()
        log(f"{n}/{len(clips)} {key} {entry['status']}")
    output.write_lists()
    return failed


def add_renditions(items, output: Output, make_rendition, encoding: str, log=print):
    """Add one rendition to each entry. Gives the keys that failed the check and that had an error.

    `make_rendition(entry, stem)` writes `<stem>.webm` and says whether it passes the encoded-file
    check. A rendition that fails the check is not in the output.
    """
    output.files.mkdir()
    refused: list[str] = []
    failed: list[str] = []
    for n, (key, entry) in enumerate(items, 1):
        stem = output.files / key
        try:
            if not make_rendition(entry, stem):
                stem.with_suffix(".webm").unlink()
                refused.append(key)
                log(f"{n}/{len(items)} {key} fails the encoded-file check")
                continue
            entry["renditions"].append({"profile": encoding, **output.keep(stem.with_suffix(".webm"))})
        except Exception as e:
            stem.with_suffix(".webm").unlink(missing_ok=True)
            failed.append(key)
            log(_failure(n, len(items), key, "add-rendition", e))
            continue
        output.write_entry(key, entry)
        output.write_lists()
        log(f"{n}/{len(items)} {key} rendition added")
    output.write_lists()
    return refused, failed
