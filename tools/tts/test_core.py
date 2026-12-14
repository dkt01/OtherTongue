"""Unit tests of the render logic. Standard library only: python -m unittest discover -s tools/tts"""

import contextlib
import hashlib
import io
import json
import re
import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest import mock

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

    def test_the_image_gets_each_module(self):
        modules = sorted(p.name for p in HERE.glob("*.py") if not p.name.startswith("test_"))
        copy = re.search(r"(?m)^COPY (.*) /app/$", (HERE / "Dockerfile").read_text(encoding="utf-8"))
        self.assertEqual(sorted(copy[1].split()), modules)
        allowed = (HERE / ".dockerignore").read_text(encoding="utf-8").splitlines()
        self.assertLessEqual({f"!{name}" for name in modules}, set(allowed))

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
        output = core.Output(self.out, "te", rendered["date"])
        return core.render_all(core.check_plan(plan(*items), PROFILE, COMMIT), output, make_clip,
                               "webm-opus-32k-v1", rendered, log=lambda line: None)[1]

    def test_files_entries_stores_and_list(self):
        def make_clip(recipe, stem):
            stem.with_suffix(".flac").write_bytes(b"fLaC" + bytes([recipe["seed"]]))
            if recipe["seed"] == 2:
                raise RuntimeError("no rendition")
            stem.with_suffix(".webm").write_bytes(b"webm" + bytes([recipe["seed"]]))
            return 44100, 960, []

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

    def test_a_failed_rendition_leaves_no_kept_master(self):
        def make_clip(recipe, stem):
            stem.with_suffix(".flac").write_bytes(b"fLaC" + bytes([recipe["seed"]]))
            if recipe["seed"] == 1:
                stem.with_suffix(".webm").write_bytes(b"webm")
            return 44100, 960, []  # No rendition file for seed 2: the master is kept, then it fails.

        items = [item(seed=1), item(seed=2)]
        self.assertEqual(self.run_render(make_clip, items), [items[1]["id"]])
        store = json.loads((self.out / "content/audio/te/stores/audio-te-20260102-1.json").read_bytes())
        names = [a["name"] for a in store["assets"]]
        self.assertEqual(len(names), 2)
        self.assertEqual(sorted(p.name for p in (self.out / "files").iterdir()), names)
        lines = (self.out / "SHA256SUMS").read_text(encoding="utf-8").splitlines()
        self.assertEqual([n for n in (line.split("  ")[1] for line in lines) if n.startswith("files/")],
                         [f"files/{name}" for name in names])

    def test_a_stopped_run_keeps_the_lists_of_the_done_keys(self):
        def make_clip(recipe, stem):
            if recipe["seed"] == 2:
                raise KeyboardInterrupt
            stem.with_suffix(".flac").write_bytes(b"fLaC")
            stem.with_suffix(".webm").write_bytes(b"webm")
            return 44100, 960, []

        with self.assertRaises(KeyboardInterrupt):
            self.run_render(make_clip, [item(seed=1), item(seed=2)])
        store = json.loads((self.out / "content/audio/te/stores/audio-te-20260102-1.json").read_bytes())
        self.assertEqual(len(store["assets"]), 2)
        # plan.json, master, rendition, entry and stores file.
        self.assertEqual(len((self.out / "SHA256SUMS").read_text(encoding="utf-8").splitlines()), 5)

    def test_no_stores_file_when_each_key_fails(self):
        def make_clip(recipe, stem):
            raise RuntimeError("no")

        self.assertEqual(len(self.run_render(make_clip, [item()])), 1)
        self.assertFalse((self.out / "content").exists())


PIN = {"size": 2, "git_sha1": "9e26dfeeb6e641a33dae4961196235bdb965b21b"}  # of b"{}"
CONVERTED = hashlib.sha256(b"safe").hexdigest()


def small_profile(converted=CONVERTED):
    """One config.json for each model, and a source file that the ASR conversion reads."""
    return {
        "recipe": {"model": {"repo": "gated/parler", "revision": "a" * 40,
                             "text_encoder": {"repo": "open/desc", "revision": "b" * 40}}},
        "screening": {"asr": {"repo": "open/asr", "revision": "c" * 40}},
        "models": {"parler": {"gated": True, "files": {"config.json": PIN}},
                   "desc": {"gated": False, "files": {"config.json": PIN}},
                   "asr": {"gated": False, "source": "flax_model.msgpack", "converted_sha256": converted,
                           "files": {"config.json": PIN, "flax_model.msgpack": PIN}}},
    }


class ModelFiles(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.models = Path(folder.name)
        patch = mock.patch.object(render, "MODELS", self.models)
        patch.start()
        self.addCleanup(patch.stop)
        for name in ("parler", "desc", "asr"):
            (self.models / name / ".cache").mkdir(parents=True)
            (self.models / name / ".cache" / "record").write_bytes(b"x")
            (self.models / name / "config.json").write_bytes(b"{}")
        (self.models / "asr" / "model.safetensors").write_bytes(b"safe")

    def refused(self, message, profile=None, **options):
        with self.assertRaisesRegex(SystemExit, message):
            render.verify(profile or small_profile(), **options)

    def test_a_changed_or_unknown_file_is_refused(self):
        render.verify(small_profile())
        (self.models / "desc" / "added_tokens.json").write_bytes(b"{}")
        self.refused("desc/added_tokens.json")
        (self.models / "desc" / "added_tokens.json").unlink()
        (self.models / "asr" / "pytorch_model.bin").write_bytes(b"{}")
        self.refused("asr/pytorch_model.bin")
        (self.models / "asr" / "pytorch_model.bin").unlink()
        (self.models / "parler" / "config.json").write_bytes(b"[]")
        self.refused("parler/config.json")

    def test_asr_weights_load_only_as_the_recorded_converted_file(self):
        self.refused("records no SHA-256", small_profile(converted=None))
        (self.models / "asr" / "model.safetensors").write_bytes(b"else")
        self.refused("asr/model.safetensors")
        (self.models / "asr" / "model.safetensors").unlink()
        self.refused("asr/model.safetensors")

    def test_both_asr_files_can_be_there(self):
        (self.models / "asr" / "flax_model.msgpack").write_bytes(b"{}")
        render.verify(small_profile())
        render.verify(small_profile(), downloaded=True)
        render.verify(small_profile(None), downloaded=True)

    def test_after_a_download_only_the_recorded_file_stands_for_the_source(self):
        render.verify(small_profile(), downloaded=True)
        for profile in (small_profile(None), small_profile("0" * 64)):
            self.refused("asr/flax_model.msgpack", profile, downloaded=True)

    def test_before_a_conversion_the_source_must_match_and_no_converted_file_exists(self):
        (self.models / "asr" / "model.safetensors").unlink()
        self.refused("asr/flax_model.msgpack", converting=True, names=("asr",))
        (self.models / "asr" / "flax_model.msgpack").write_bytes(b"{}")
        render.verify(small_profile(None), ("asr",), converting=True)


class Convert(unittest.TestCase):
    """The conversion step, with stubs for the model libraries."""

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        root = Path(folder.name)
        self.folder, spike = root / "models" / "asr", root / "spike"
        self.folder.mkdir(parents=True)
        (spike / "m").mkdir(parents=True)
        (spike / "asr.json").write_text(json.dumps(
            {"clips": {"m": {"01": {"transcript": "అమ్మ"}}}}), encoding="utf-8")
        (self.folder / "config.json").write_bytes(b"{}")
        self.source = self.folder / "flax_model.msgpack"
        self.converted = self.folder / "model.safetensors"
        self.source.write_bytes(b"{}")
        self.transcript = "అమ్మ"
        self.conversions = 0

        def to_safetensors(folder):
            self.conversions += 1
            (folder / "model.safetensors").write_bytes(b"safe")

        for target, name, value in (
                (render, "MODELS", root / "models"), (render, "SPIKE", spike),
                (render.asr, "to_safetensors", to_safetensors),
                (render.asr, "load", lambda folder: lambda samples, tokens: self.transcript),
                (render.audio, "decode", lambda path, rate: None)):
            patch = mock.patch.object(target, name, value)
            patch.start()
            self.addCleanup(patch.stop)

    def convert(self, recorded=None):
        self.output = io.StringIO()
        with mock.patch.object(render, "load_profile", lambda language: small_profile(recorded)), \
                contextlib.redirect_stdout(self.output):
            render.convert("te")
        return self.output.getvalue()

    def test_with_no_recorded_hash_the_source_stays_and_each_run_converts(self):
        for run in (1, 2):
            output = self.convert()
            self.assertIn(f"SHA-256 {CONVERTED}", output)
            self.assertIn("converted_sha256", output)
            self.assertTrue(self.source.is_file())
            self.assertEqual(self.conversions, run)

    def test_the_source_goes_when_the_converted_file_has_the_recorded_hash(self):
        self.convert(recorded=CONVERTED)
        self.assertTrue(self.converted.is_file())
        self.assertFalse(self.source.exists())
        self.assertEqual(self.conversions, 1)

    def test_a_later_run_takes_the_recorded_file_and_deletes_the_source(self):
        self.convert()
        self.assertIn("already there", self.convert(recorded=CONVERTED))
        self.assertFalse(self.source.exists())
        self.assertIn("already there", self.convert(recorded=CONVERTED))
        self.assertEqual(self.conversions, 1)

    def test_an_old_converted_file_is_converted_again(self):
        for recorded in (None, CONVERTED):
            with self.subTest(recorded):
                self.source.write_bytes(b"{}")
                self.converted.write_bytes(b"old")
                self.assertIn(f"SHA-256 {CONVERTED}", self.convert(recorded))
                self.assertEqual(self.converted.read_bytes(), b"safe")

    def test_an_old_converted_file_with_no_source_is_never_reported(self):
        self.source.unlink()
        self.converted.write_bytes(b"old")
        with self.assertRaisesRegex(SystemExit, "asr/flax_model.msgpack") as caught:
            self.convert()
        self.assertNotIn(hashlib.sha256(b"old").hexdigest(), str(caught.exception) + self.output.getvalue())
        self.assertFalse(self.converted.exists())
        self.assertEqual(self.conversions, 0)

    def test_a_different_transcript_or_hash_leaves_no_converted_file(self):
        self.transcript = "అమ్మా"
        with self.assertRaisesRegex(SystemExit, "differs from the spike on m/01.opus"):
            self.convert()
        self.assertFalse(self.converted.exists())
        self.transcript = "అమ్మ"
        with self.assertRaisesRegex(SystemExit, "The profile records"):
            self.convert(recorded="0" * 64)
        self.assertFalse(self.converted.exists())
        self.assertTrue(self.source.is_file())

    def test_a_changed_source_is_not_converted(self):
        self.source.write_bytes(b"[]")
        with self.assertRaisesRegex(SystemExit, "asr/flax_model.msgpack"):
            self.convert()
        self.assertEqual(self.conversions, 0)


class SpikeSamples(unittest.TestCase):
    def test_the_committed_clips_of_the_conversion_check_exist(self):
        samples = HERE.parents[1] / "spikes" / "tts" / "samples"
        clips = json.loads((samples / "asr.json").read_text(encoding="utf-8"))["clips"]
        files = [samples / model / f"{name}.opus" for model, rows in clips.items() for name in rows]
        self.assertEqual(len(files), 81)
        self.assertTrue(all(path.is_file() for path in files))


class Token(unittest.TestCase):
    """The download step, with a stub for huggingface_hub."""

    TOKEN = "hf_stubsecret"

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        root = Path(folder.name)
        self.models, self.token_file = root / "models", root / "hf_token"
        profiles = root / "profiles"
        profiles.mkdir()
        profile = small_profile(converted=None)
        (profiles / "te.json").write_text(json.dumps(profile), encoding="utf-8")
        (profiles / "xx.json").write_text("not read", encoding="utf-8")
        self.token_file.write_text(self.TOKEN + "\n", encoding="utf-8")
        for name, value in (("MODELS", self.models), ("PROFILES", profiles), ("TOKEN_FILE", self.token_file)):
            patch = mock.patch.object(render, name, value)
            patch.start()
            self.addCleanup(patch.stop)
        self.calls = []

    def download(self, content=b"{}", error=None):
        def hf_hub_download(repo, filename, *, revision, local_dir, token, force_download):
            self.calls.append((repo, token))
            if error:
                raise error
            local_dir.mkdir(parents=True, exist_ok=True)
            (local_dir / filename).write_bytes(content)

        stub = types.SimpleNamespace(hf_hub_download=hf_hub_download)
        self.output = io.StringIO()
        with mock.patch.dict(sys.modules, {"huggingface_hub": stub}), contextlib.redirect_stdout(self.output):
            render.download("te")

    def test_only_the_gated_repository_gets_the_token_and_it_is_not_printed(self):
        self.download()
        self.assertEqual(self.calls, [("gated/parler", self.TOKEN), ("open/desc", False),
                                      ("open/asr", False), ("open/asr", False)])
        self.assertNotIn(self.TOKEN, self.output.getvalue())
        for path in self.models.rglob("*"):
            if path.is_file():
                self.assertNotIn(self.TOKEN.encode(), path.read_bytes())
        self.download()  # The files match their pins: nothing is fetched again.
        self.assertEqual(len(self.calls), 4)

    def old_converted_file(self):
        """The models folder after a conversion whose source is gone."""
        self.download()
        asr_folder = self.models / "asr"
        (asr_folder / "flax_model.msgpack").unlink()
        (asr_folder / "model.safetensors").write_bytes(b"safe")
        return asr_folder

    def test_with_no_recorded_hash_a_converted_file_does_not_stop_the_source_download(self):
        asr_folder = self.old_converted_file()
        self.download()
        self.assertEqual(len(self.calls), 5)
        self.assertTrue((asr_folder / "flax_model.msgpack").is_file())
        self.download()  # Both files are there: nothing is fetched.
        self.assertEqual(len(self.calls), 5)

    def test_the_recorded_converted_file_replaces_the_source(self):
        asr_folder = self.old_converted_file()
        (render.PROFILES / "te.json").write_text(json.dumps(small_profile()), encoding="utf-8")
        self.download()
        self.assertEqual(len(self.calls), 4)
        self.assertFalse((asr_folder / "flax_model.msgpack").exists())

    def test_a_download_error_does_not_show_the_token(self):
        error = RuntimeError(f"Authorization: Bearer {self.TOKEN}")
        error.response = types.SimpleNamespace(status_code=401)
        with self.assertRaisesRegex(SystemExit, "RuntimeError .HTTP 401.") as caught:
            self.download(error=error)
        self.assertNotIn(self.TOKEN, str(caught.exception) + self.output.getvalue())
        self.assertTrue(caught.exception.__suppress_context__)

    def test_a_file_that_does_not_match_its_pin_is_deleted(self):
        with self.assertRaisesRegex(SystemExit, "does not match its pin"):
            self.download(content=b"[]")
        self.assertFalse((self.models / "parler" / "config.json").exists())

    def test_a_token_file_in_the_models_folder_is_reported_also_after_an_error(self):
        (self.models / "parler").mkdir(parents=True)
        (self.models / "parler" / "token").write_bytes(b"x")
        with self.assertRaisesRegex(SystemExit, "can hold the token"):
            self.download(error=RuntimeError("x"))

    def test_no_token(self):
        self.token_file.write_bytes(b"  \n")
        with self.assertRaisesRegex(SystemExit, "empty"):
            self.download()
        self.token_file.unlink()
        with self.assertRaisesRegex(SystemExit, "cannot read the token file"):
            self.download()
        self.assertEqual(self.calls, [])


if __name__ == "__main__":
    unittest.main()
