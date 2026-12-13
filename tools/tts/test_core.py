"""Unit tests of the render logic. Standard library only: python -m unittest discover -s tools/tts"""

import json
import re
import tempfile
import unittest
from pathlib import Path

import core
import render

HERE = Path(__file__).resolve().parent
PROFILE = json.loads((HERE / "profiles" / "te.json").read_text(encoding="utf-8"))
VECTORS = json.loads((HERE.parents[1] / "content" / "audio" / "key-vectors.json").read_text(encoding="utf-8"))
COMMIT = "c" * 40


def item(text="అమ్మ", seed=0, **change):
    preset = PROFILE["default_preset"]
    recipe = {**PROFILE["recipe"], "language_id": "te", "text": text, "tts_text": None,
              "voice": {"preset": preset, **PROFILE["presets"][preset]}, "seed": seed, **change}
    return {"id": core.audio_id(recipe), "recipe": recipe}


def plan(*items):
    return {"tool_commit": COMMIT, "language_id": "te", "items": list(items)}


class Keys(unittest.TestCase):
    def test_key_vectors(self):
        for vector in VECTORS["vectors"]:
            with self.subTest(vector["name"]):
                self.assertEqual(core.audio_id(vector["recipe"]), vector["expected_id"])

    def test_values_that_a_recipe_cannot_hold(self):
        for bad in (1.0, "é", "\ud800"):
            with self.subTest(repr(bad)), self.assertRaises(ValueError):
                core.audio_id({"a": bad})


class Plan(unittest.TestCase):
    def check(self, value):
        return core.check_plan(value, PROFILE, COMMIT)

    def test_good_plan_gives_the_entry_key_order(self):
        (key, recipe), = self.check(plan(item()))
        self.assertEqual(key, item()["id"])
        self.assertEqual(tuple(recipe), core.RECIPE_ORDER)

    def test_refused_plans(self):
        wrong_key = {**item(), "id": "0" * 64}
        bad = {
            "another tool commit": {**plan(item()), "tool_commit": "d" * 40},
            "no keys": plan(),
            "too many": plan(*[item()] * 451),
            "twice": plan(item(), item()),
            "wrong key": plan(wrong_key),
            "changed fixed field": plan(item(generation={**PROFILE["recipe"]["generation"], "do_sample": False})),
            "a number with another type": plan(item(key_version=True)),
            "extra field": plan(item(extra=1)),
            "changed voice": plan(item(voice={"preset": PROFILE["default_preset"], "speaker": "x", "description": "y"})),
            "unknown preset": plan(item(voice={"preset": "none", "speaker": "x", "description": "y"})),
            "seed": plan(item(seed=100)),
            "empty text": plan(item(text="")),
        }
        for name, value in bad.items():
            with self.subTest(name), self.assertRaises(ValueError):
                self.check(value)

    def test_text_and_generation_values(self):
        self.assertEqual(core.model_text({"text": "అమ్మ", "tts_text": None}), "అమ్మ.")
        self.assertEqual(core.model_text({"text": "అమ్మ", "tts_text": "అమ్మా?"}), "అమ్మా?")
        self.assertEqual(core.generate_args({"a": "1.5", "b": 2, "c": "delay"}), {"a": 1.5, "b": 2, "c": "delay"})


class Profile(unittest.TestCase):
    def test_nested_key_order_of_the_entry_form(self):
        recipe = PROFILE["recipe"]
        self.assertEqual(list(recipe["model"]), ["repo", "revision", "text_encoder"])
        self.assertEqual(list(recipe["model"]["text_encoder"]), ["repo", "revision"])
        self.assertEqual(list(recipe["post"]), ["trim", "loudness", "master"])
        for name in ("runtime", "generation"):
            self.assertEqual(list(recipe[name]), sorted(recipe[name]))
        for preset in PROFILE["presets"].values():
            self.assertEqual(list(preset), ["speaker", "description"])

    def test_runtime_is_the_lock_file(self):
        runtime = PROFILE["recipe"]["runtime"]
        lock = (HERE / "requirements.lock").read_text(encoding="utf-8")
        for name in ("torch", "transformers"):
            self.assertRegex(lock, rf"(?m)^{name}=={re.escape(runtime[name])}(\+cpu)? ")
        self.assertIn(runtime["parler-tts"], (HERE / "nodeps.lock").read_text(encoding="utf-8"))
        self.assertIn(f"FROM python:{runtime['python']}-", (HERE / "Dockerfile").read_text(encoding="utf-8"))

    def test_each_model_file_has_a_pin(self):
        for model in PROFILE["models"].values():
            for name, pin in model["files"].items():
                self.assertRegex(pin.get("sha256") or pin["git_sha1"], r"^[a-f0-9]{40}([a-f0-9]{24})?$", name)
                self.assertGreater(pin["size"], 0)


class Output(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.out = Path(folder.name)
        (self.out / "plan.json").write_text("{}\n", encoding="utf-8")

    def run_render(self, make_clip, items):
        rendered = {"date": "2026-01-02", "tool_commit": COMMIT, "image_digest": "sha256:" + "1" * 64,
                    "toolchain": {"ffmpeg": "7", "arch": "x86_64"}}
        return core.render_all(core.check_plan(plan(*items), PROFILE, COMMIT), "te", self.out, make_clip,
                               "webm-opus-32k-v1", rendered, log=lambda line: None)

    def test_files_entries_stores_and_list(self):
        def make_clip(recipe, stem):
            stem.with_suffix(".flac").write_bytes(b"fLaC" + bytes([recipe["seed"]]))
            if recipe["seed"] == 2:
                raise RuntimeError("no rendition")
            stem.with_suffix(".webm").write_bytes(b"webm" + bytes([recipe["seed"]]))
            return 44100, 960

        items = [item(seed=seed) for seed in (1, 2, 3)]
        self.assertEqual(self.run_render(make_clip, items), [items[1]["id"]])

        key = items[0]["id"]
        path = self.out / "content/audio/te/entries" / key[:2] / f"{key}.json"
        entry = json.loads(path.read_bytes())
        self.assertEqual(path.read_bytes(),
                         (json.dumps(entry, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))
        self.assertEqual(list(entry), ["id", "recipe", "master", "renditions", "rendered", "screening",
                                       "status", "superseded_by", "reviews"])
        self.assertEqual((entry["status"], entry["screening"], entry["reviews"]), ("generated", None, []))
        self.assertEqual(list(entry["master"]), ["sha256", "bytes", "duration_ms", "sample_rate"])
        self.assertEqual(list(entry["rendered"]), ["date", "tool_commit", "image_digest", "toolchain"])
        master = self.out / "files" / f"{entry['master']['sha256']}.flac"
        self.assertEqual(core.sha256_file(master), entry["master"]["sha256"])

        store = json.loads((self.out / "content/audio/te/stores/audio-te-20260102-1.json").read_bytes())
        self.assertEqual(list(store), ["tag", "language_id", "replaced_by", "assets"])
        self.assertEqual(sorted(p.name for p in (self.out / "files").iterdir()),
                         [a["name"] for a in store["assets"]])
        self.assertEqual(len(store["assets"]), 4)  # Nothing is left of the failed key.

        listed = {}
        for line in (self.out / "SHA256SUMS").read_text(encoding="utf-8").splitlines():
            digest, name = line.split("  ")
            listed[name] = digest
        files = [p for p in self.out.rglob("*") if p.is_file() and p.name != "SHA256SUMS"]
        self.assertEqual(listed, {p.relative_to(self.out).as_posix(): core.sha256_file(p) for p in files})

    def test_no_stores_file_when_each_key_fails(self):
        def make_clip(recipe, stem):
            raise RuntimeError("no")

        self.assertEqual(len(self.run_render(make_clip, [item()])), 1)
        self.assertFalse((self.out / "content").exists())


class ModelFiles(unittest.TestCase):
    def test_a_changed_or_unknown_file_is_refused(self):
        with tempfile.TemporaryDirectory() as folder:
            models = Path(folder)
            for name in ("parler", "desc"):
                (models / name / ".cache").mkdir(parents=True)
                (models / name / ".cache" / "record").write_bytes(b"x")
                (models / name / "config.json").write_bytes(b"{}")
            pin = {"size": 2, "git_sha1": "9e26dfeeb6e641a33dae4961196235bdb965b21b"}
            profile = {"recipe": PROFILE["recipe"],
                       "models": {n: {"files": {"config.json": pin}} for n in ("parler", "desc")}}
            old, render.MODELS = render.MODELS, models
            self.addCleanup(setattr, render, "MODELS", old)
            render.verify(profile)
            (models / "desc" / "added_tokens.json").write_bytes(b"{}")
            with self.assertRaisesRegex(SystemExit, "desc/added_tokens.json"):
                render.verify(profile)
            (models / "desc" / "added_tokens.json").unlink()
            (models / "parler" / "config.json").write_bytes(b"[]")
            with self.assertRaisesRegex(SystemExit, "parler/config.json"):
                render.verify(profile)


if __name__ == "__main__":
    unittest.main()
