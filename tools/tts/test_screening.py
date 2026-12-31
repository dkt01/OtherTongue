"""Unit tests of the screening rule and of the modes for existing entries. Standard library only."""

import json
import tempfile
import unittest
from pathlib import Path

import core
import screening
from test_core import COMMIT, PROFILE, item, plan

ASR = PROFILE["screening"]["asr"]


class Rule(unittest.TestCase):
    def test_aksharas_and_cer(self):
        self.assertEqual(screening.aksharas("అమ్మ!"), ["అ", "మ్మ"])
        self.assertEqual(screening.aksharas("వందలు"), ["వం", "ద", "లు"])
        # The joiners, spaces and punctuation do not count.
        self.assertEqual(screening.cer("అమ్మ నాన్న", "అమ్\u200cమనాన్న."), 0)
        self.assertEqual(screening.cer("అమ్మ", "అక్క"), 0.5)
        self.assertEqual(screening.cer("అమ్మ", ""), 1)

    def judged(self, transcript="అమ్మ", duration=0.6, signals=(), encoded=True):
        result = screening.record(ASR, "అమ్మ", transcript, duration, signals, encoded)
        return result["verdict"], result["cer"], result["flags"]

    def test_verdicts(self):
        self.assertEqual(self.judged(), ("pass", "0.00", []))
        # Signal A or signal B alone: borderline. A CER of 0.5 is not above the limit.
        self.assertEqual(self.judged("అక్క"), ("pass", "0.50", []))
        self.assertEqual(self.judged("ఇల్లు"), ("borderline", "1.00", []))
        self.assertEqual(self.judged(signals=["low-peak"]), ("borderline", "0.00", ["low-peak"]))
        self.assertEqual(self.judged(duration=4), ("borderline", "0.00", ["duration-ratio"]))
        self.assertEqual(self.judged(duration=0.3), ("borderline", "0.00", ["duration-ratio"]))
        # Both, or a failed encoded file: removed.
        self.assertEqual(self.judged("ఇల్లు", signals=["very-short"]), ("removed", "1.00", ["very-short"]))
        self.assertEqual(self.judged(encoded=False), ("removed", "0.00", ["encode-check-failed"]))
        # A flag that is not part of signal B does not count.
        self.assertEqual(self.judged(signals=["clipping"]), ("pass", "0.00", []))

    def test_the_record_has_the_entry_form(self):
        result = screening.record(ASR, "అమ్మ", "అమ్మ", 0.6, [], True)
        self.assertEqual(list(result), ["profile", "asr", "transcript", "cer", "flags", "verdict"])
        self.assertEqual(result["profile"], "screen-v1")
        self.assertEqual(list(result["asr"]), ["repo", "revision"])

    def test_encoded_file_limits(self):
        for decoded, master, voiced, lufs, ok in (
                (-1.5, -1.5, 1, -16, True), (-3, -3, 1, -15, True), (-3, -3, 1, -17, True),
                (-0.5, -1.5, 1, -16, True),
                (-0.4, -1.5, 1, -16, False),  # The decoded true peak is above -0.5 dBTP.
                (-3, -3, 1, -18, False), (-3, -3, 1, -14.9, False),
                (-1.5, -1.5, 1, -23, True),  # A peaky clip, down to the floor.
                (-1.5, -1.5, 1, -23.1, False),
                (-3.2, -2, 1, -18, True),  # The master decides if the clip is peaky.
                (-1.5, -2.1, 1, -18, False),
                (-1.5, -0.9, 1, -18, False),  # The master is above the limit, so no exception.
                (-3, -3, 0.3, None, True), (-0.4, -3, 0.3, None, False),  # A short clip: peak only.
                (-3, -1.5, 1, None, False)):
            with self.subTest((decoded, master, voiced, lufs)):
                self.assertEqual(screening.encode_ok(decoded, master, voiced, lufs), ok)

    def test_the_clips_that_the_old_limits_failed_pass(self):
        # Bead rad1: decoded true peak and LUFS. Each master is at -1.5 dBTP.
        for key, decoded, lufs in (
                ("034e7c34", -2.474, -17.005), ("89acbd40", -2.744, -18.642),
                ("953bfcd9", -0.890, -16.432), ("983c9acd", -2.376, -18.292),
                ("b7ea7c79", -0.988, -18.210), ("c03d95a2", -3.243, -17.820),
                ("c99bce43", -0.616, -17.555), ("61ccf186", -2.505, -18.149)):
            with self.subTest(key):
                self.assertTrue(screening.encode_ok(decoded, -1.5, 0.42, lufs))


def entry(seed=0, **change):
    value = item(seed=seed)
    return {"id": value["id"], "entry": {
        "id": value["id"], "recipe": value["recipe"],
        "master": {"sha256": "a" * 64, "bytes": 4, "duration_ms": 600, "sample_rate": 44100},
        "renditions": [{"profile": "webm-opus-32k-v1", "sha256": "b" * 64, "bytes": 4}],
        "rendered": {}, "screening": None, "status": "generated", "superseded_by": None, "reviews": [],
        **change}}


class ExistingEntries(unittest.TestCase):
    def check(self, mode, *items):
        return core.check_entries(plan(*items), PROFILE, COMMIT, mode)

    def test_entries_that_each_mode_takes_and_refuses(self):
        self.assertEqual([key for key, _ in self.check("screen-only", entry())], [entry()["id"]])
        old = [{"profile": "old-v0", "sha256": "b" * 64, "bytes": 4}]
        self.assertEqual(len(self.check("add-rendition", entry(renditions=old))), 1)
        other = {**entry(), "id": "0" * 64}
        for mode, bad in (
                ("screen-only", other),
                ("screen-only", entry(status="screened")),
                ("screen-only", entry(screening={})),
                ("screen-only", entry(renditions=[])),
                ("screen-only", entry(master={"sha256": "../../etc/passwd"})),
                ("screen-only", entry(recipe={**item()["recipe"], "seed": 1})),
                ("add-rendition", entry())):  # It has a rendition of the current profile.
            with self.subTest((mode, bad)), self.assertRaises(ValueError):
                self.check(mode, bad)


class Modes(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.out = Path(folder.name)
        (self.out / "plan.json").write_text("{}\n", encoding="utf-8")
        self.output = core.Output(self.out, "te", "2026-01-02")

    def read(self, key):
        return json.loads((self.out / "content/audio/te/entries" / key[:2] / f"{key}.json").read_bytes())

    def listed(self):
        lines = (self.out / "SHA256SUMS").read_text(encoding="utf-8").splitlines()
        return {name: digest for digest, name in (line.split("  ") for line in lines)}

    def test_screening_changes_only_screening_and_status(self):
        first, second = entry(seed=1), entry(seed=2)
        before = json.loads(json.dumps(first["entry"]))

        def screen(value, signals):
            if value["recipe"]["seed"] == 2:
                raise RuntimeError("no transcript")
            return screening.record(ASR, "అమ్మ", "ఇల్లు", 0.6, signals or ["very-short"], True)

        clips = [(i["id"], i["entry"], None) for i in (first, second)]
        self.assertEqual(core.screen_all(clips, self.output, screen, log=lambda line: None), [second["id"]])
        after = self.read(first["id"])
        self.assertEqual(after["status"], "screen-failed")
        self.assertEqual({**after, "status": "generated", "screening": None}, before)
        self.assertEqual(list(after), list(before))
        # No stores file: a screen-only import makes no release. The failed key has no entry.
        self.assertEqual(sorted(self.listed()), sorted(
            ["plan.json", f"content/audio/te/entries/{first['id'][:2]}/{first['id']}.json"]))

    def test_add_rendition_adds_only_renditions_that_pass_the_check(self):
        old = [{"profile": "old-v0", "sha256": "b" * 64, "bytes": 4}]
        items = [entry(seed=seed, renditions=list(old), status="approved") for seed in (1, 2, 3)]

        def make_rendition(value, stem):
            stem.with_suffix(".webm").write_bytes(b"webm" + bytes([value["recipe"]["seed"]]))
            if value["recipe"]["seed"] == 3:
                raise RuntimeError("no master")
            return value["recipe"]["seed"] == 1

        refused, failed = core.add_renditions([(i["id"], i["entry"]) for i in items], self.output,
                                              make_rendition, "new-v1", log=lambda line: None)
        self.assertEqual((refused, failed), ([items[1]["id"]], [items[2]["id"]]))
        after = self.read(items[0]["id"])
        self.assertEqual((after["status"], after["renditions"][0]), ("approved", old[0]))
        self.assertEqual(after["renditions"][1]["profile"], "new-v1")
        name = f"{after['renditions'][1]['sha256']}.webm"
        self.assertEqual([p.name for p in (self.out / "files").iterdir()], [name])
        store = json.loads((self.out / "content/audio/te/stores/audio-te-20260102-1.json").read_bytes())
        self.assertEqual([a["name"] for a in store["assets"]], [name])
        self.assertEqual(len(self.listed()), 4)  # plan.json, the rendition, one entry, stores.


if __name__ == "__main__":
    unittest.main()
