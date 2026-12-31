"""Unit tests of the signal steps and of the container modes for existing entries.

Standard library only, as in CI. A small stand-in gives the few numpy operations that `audio.py`
uses. The tests stub the loudness meter, the resampler, ffmpeg, the FLAC reader and the ASR model.
"""

import contextlib
import hashlib
import io
import json
import math
import os
import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest import mock

import audio
import render
from test_core import COMMIT, PROFILE, item, plan

SR = 1000  # 10 ms is 10 samples.


class Vec(list):
    """The array operations of `audio.py`, on lists."""

    def __getitem__(self, key):
        value = super().__getitem__(key)
        return Vec(value) if isinstance(key, slice) else value

    def reshape(self, rows, columns):
        return Vec(self[i * columns:(i + 1) * columns] for i in range(rows))

    def __pow__(self, power):
        return Vec(x ** power for x in self)

    def __gt__(self, limit):
        return Vec(x > limit for x in self)

    def __mul__(self, factor):
        return Vec(x * factor for x in self)

    def max(self, initial=None):
        return max(self if initial is None else [initial, *self])

    def astype(self, dtype):
        return self


NUMPY = types.SimpleNamespace(
    abs=lambda values: Vec(abs(x) for x in values),
    max=lambda values, initial: Vec(values).max(initial),
    mean=lambda rows, axis: Vec(sum(row) / len(row) for row in rows),
    sqrt=lambda values: Vec(math.sqrt(x) for x in values),
    where=lambda mask: (Vec(i for i, true in enumerate(mask) if true),),
)


def wave(*parts):
    """A waveform from (milliseconds, level) parts."""
    return Vec(level for length, level in parts for _ in range(length * SR // 1000))


class Stubs(unittest.TestCase):
    def setUp(self):
        self.patch(mock.patch.dict(sys.modules, {"numpy": NUMPY}))

    def patch(self, patcher):
        patcher.start()
        self.addCleanup(patcher.stop)

    def folder(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        return Path(folder.name)


class Signals(Stubs):
    def test_trim_keeps_100_ms_at_each_end(self):
        wav = wave((500, 0), (300, 0.5), (500, 0.001))
        self.assertEqual(list(audio.trim(wav, SR)), list(wave((100, 0), (300, 0.5), (100, 0.001))))
        # Nothing to cut around, no loud frame, or less than one frame: no change.
        for same in (wave((300, 0.5)), wave((300, 0)), wave((5, 0.5))):
            self.assertEqual(list(audio.trim(same, SR)), list(same))

    def test_signal_flags(self):
        for name, wav, flags in (
                ("good", wave((500, 0.5)), []),
                ("quiet", wave((500, 0.05)), ["low-peak"]),
                ("silent", wave((500, 0.001)), ["near-silent"]),
                ("short", wave((200, 0.5)), ["very-short"]),
                ("trailing", wave((500, 0.5), (1100, 0)), ["long-trailing-silence"]),
                ("one second of trail", wave((500, 0.5), (1000, 0)), []),
                ("nothing", wave((1100, 0)), ["near-silent", "very-short", "long-trailing-silence"])):
            with self.subTest(name):
                self.assertEqual(audio.signal_flags(wav, SR), flags)

    def gain(self, wav, peak, lufs=None):
        meter = mock.Mock(return_value=lufs)
        with mock.patch.object(audio, "true_peak", lambda samples: peak), \
                mock.patch.object(audio, "lufs", meter):
            out = audio.loudness(wav, SR)
        return out[0] / wav[0], meter.called

    def test_loudness_gain(self):
        long, short = wave((500, 0.5)), wave((300, 0.5))
        gain, _ = self.gain(long, peak=0.5, lufs=-20)  # +4 dB gives -16 LUFS.
        self.assertAlmostEqual(gain, 10 ** (4 / 20))
        gain, _ = self.gain(long, peak=0.5, lufs=-30)  # The true peak limit comes first.
        self.assertAlmostEqual(gain, 10 ** (-1.5 / 20) / 0.5)
        gain, measured = self.gain(short, peak=0.5)  # Under 0.4 s of voice: the peak only.
        self.assertAlmostEqual(gain, 10 ** (-3 / 20) / 0.5)
        self.assertFalse(measured)
        with self.assertRaisesRegex(ValueError, "silent"):
            self.gain(long, peak=0.0)

    def test_encoded_file_check(self):
        messages = []

        def check(wav, peak, lufs=None, master=None):
            meter = mock.Mock(return_value=lufs)
            decoded = [48000]
            master = peak if master is None else master
            with mock.patch.object(audio, "read_master", lambda path: (wav, SR)), \
                    mock.patch.object(audio, "decode", lambda path, rate: decoded), \
                    mock.patch.object(audio, "true_peak",
                                      lambda samples: peak if samples is decoded else master), \
                    mock.patch.object(audio, "lufs", meter), \
                    mock.patch("builtins.print") as printed:
                ok = audio.encoded_ok(Path("m.flac"), Path("r.webm"))
            self.assertEqual(printed.called, not ok)  # A failed clip prints its values.
            messages.extend(call.args[0] for call in printed.call_args_list)
            return ok, meter.called

        long, short = wave((500, 0.5)), wave((300, 0.5))
        self.assertEqual(check(long, 10 ** (-3 / 20), -16), (True, True))
        self.assertEqual(check(long, 10 ** (-3 / 20), -20), (False, True))
        self.assertEqual(check(long, 1.0, -16, master=10 ** (-1.5 / 20)), (False, True))  # A 0 dBTP decode fails with a -1.5 dBTP master too.
        self.assertIn("master m.flac -1.50 dBTP, rendition r.webm 0.00 dBTP, -16.00 LUFS,", messages[-1])
        # The master is at the limit, so a quiet rendition with a low peak passes.
        self.assertEqual(check(long, 10 ** (-3 / 20), -20, master=10 ** (-1.5 / 20)), (True, True))
        self.assertEqual(check(short, 0.5), (True, False))
        self.assertEqual(check(short, 0.0), (True, False))  # A silent decode has no level.


class Files(Stubs):
    def test_a_kept_file_must_have_its_hash(self):
        folder = self.folder()
        file = {"sha256": hashlib.sha256(b"fLaC").hexdigest()}
        path = folder / f"{file['sha256']}.flac"
        with self.assertRaisesRegex(ValueError, "missing or changed"):
            render.kept(folder, file, ".flac")
        path.write_bytes(b"fLaC")
        self.assertEqual(render.kept(folder, file, ".flac"), path)
        path.write_bytes(b"else")
        with self.assertRaisesRegex(ValueError, "missing or changed"):
            render.kept(folder, file, ".flac")

    def test_the_rendition_of_the_profile_else_the_first(self):
        old, new = {"profile": "old-v0"}, {"profile": "new-v1"}
        self.assertIs(render.rendition_of({"renditions": [old, new]}, "new-v1"), new)
        self.assertIs(render.rendition_of({"renditions": [old, new]}, "other"), old)


class Modes(Stubs):
    """`screen-only` and `add-rendition` with real plan checks and output files."""

    def setUp(self):
        super().setUp()
        self.out, self.input = self.folder(), self.folder()
        self.verified = mock.Mock()
        self.encoded = []
        for target, name, value in (
                (render, "OUT", self.out), (render, "INPUT", self.input),
                (render, "verify", self.verified),
                (render.asr, "load", lambda folder: lambda samples: "అమ్మ"),
                (render.audio, "decode", lambda path, rate: None),
                (render.audio, "read_master", lambda path: (wave((600, 0.5)), SR)),
                (render.audio, "encode", self.encode),
                (render.audio, "encoded_ok", self.encoded_ok)):
            self.patch(mock.patch.object(target, name, value))
        self.patch(mock.patch.dict(os.environ, {"TOOL_COMMIT": COMMIT, "RENDER_DATE": "2026-01-02"}))

    def encode(self, master, rendition, args):
        rendition.write_bytes(b"new " + master.read_bytes())

    def encoded_ok(self, master, rendition):
        self.encoded.append((master.read_bytes(), rendition.suffix))
        return master.read_bytes() != b"refuse"

    def entry(self, seed, master=b"master", rendition="webm-opus-32k-v1"):
        value = item(seed=seed)
        files = {}
        for suffix, content in ((".flac", master), (".webm", b"rendition")):
            digest = hashlib.sha256(content).hexdigest()
            (self.input / (digest + suffix)).write_bytes(content)
            files[suffix] = {"sha256": digest, "bytes": len(content)}
        return {"id": value["id"], "entry": {
            "id": value["id"], "recipe": value["recipe"], "master": files[".flac"],
            "renditions": [{"profile": rendition, **files[".webm"]}], "rendered": {},
            "screening": None, "status": "generated", "superseded_by": None, "reviews": []}}

    def run_step(self, step, *items):
        (self.out / "plan.json").write_text(json.dumps(plan(*items)), encoding="utf-8")
        with contextlib.redirect_stdout(io.StringIO()) as output:
            step()
        return output.getvalue()

    def path(self, value):
        key = value["id"]
        return self.out / "content/audio/te/entries" / key[:2] / f"{key}.json"

    def read(self, value):
        return json.loads(self.path(value).read_bytes())

    def test_screen_only_screens_the_entries_with_their_files(self):
        value = self.entry(1)
        self.run_step(render.screen_only, value)
        after = self.read(value)
        self.assertEqual(after["status"], "screened")
        self.assertEqual(after["screening"]["verdict"], "pass")
        self.verified.assert_called_once_with(PROFILE, ("asr",))
        self.assertFalse((self.out / "files").exists())

    def test_screen_only_fails_on_a_changed_file_and_screens_the_others(self):
        changed, good = self.entry(1, master=b"first"), self.entry(2, master=b"second")
        (self.input / f"{changed['entry']['master']['sha256']}.flac").write_bytes(b"other")
        with self.assertRaisesRegex(SystemExit, "1 of 2 keys were not screened"):
            self.run_step(render.screen_only, changed, good)
        self.assertEqual(self.read(good)["status"], "screened")
        self.assertFalse(self.path(changed).exists())

    def test_add_rendition_adds_checked_renditions_and_prints_the_refused_keys(self):
        good, refused = self.entry(1, rendition="old-v0"), self.entry(2, b"refuse", "old-v0")
        output = self.run_step(render.add_rendition, good, refused)
        self.assertIn(f"replacement ladder (ADR-0006 D5):\n{refused['id']}\n", output)
        self.assertIn("done: 1 renditions added", output)
        added = self.read(good)["renditions"][1]
        self.assertEqual(added["profile"], PROFILE["encoding"]["profile"])
        self.assertEqual([p.name for p in (self.out / "files").iterdir()], [f"{added['sha256']}.webm"])
        self.assertEqual(self.encoded, [(b"master", ".webm"), (b"refuse", ".webm")])
        self.verified.assert_not_called()  # No model.

    def test_add_rendition_exits_on_a_failed_key(self):
        value = self.entry(1, rendition="old-v0")
        (self.input / f"{value['entry']['master']['sha256']}.flac").unlink()
        with self.assertRaisesRegex(SystemExit, "1 of 1 keys failed"):
            self.run_step(render.add_rendition, value)


if __name__ == "__main__":
    unittest.main()
