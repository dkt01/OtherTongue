import contextlib
import csv
import importlib.util
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

spec = importlib.util.spec_from_file_location("usage", Path(__file__).with_name("factory-usage.py"))
usage = importlib.util.module_from_spec(spec)
spec.loader.exec_module(usage)


class UsageTests(unittest.TestCase):
    def write(self, root, name, items):
        path = Path(root) / name
        path.write_text("\n".join(json.dumps(item) for item in items), encoding="utf-8")
        return path

    def test_claude_deduplicates_streamed_and_copied_messages(self):
        with tempfile.TemporaryDirectory() as root:
            user = {"type": "user", "message": {"content": "Build OtherTongue-8jf"}}
            msg = {"message": {"role": "assistant", "id": "one", "model": "claude-opus-5", "usage": {"input_tokens": 10, "output_tokens": 5, "cache_read_input_tokens": 20}}}
            path = self.write(root, "one.jsonl", [user, msg, msg])
            seen = set()
            row = usage.claude(path, seen)
            self.assertEqual((row["bead"], row["total_tokens"]), ("OtherTongue-8jf", 35))
            self.assertTrue(row["cost_usd"])
            self.assertEqual(usage.claude(path, seen)["total_tokens"], 0)

    def test_codex_uses_last_cumulative_total_without_double_counting_cache(self):
        with tempfile.TemporaryDirectory() as root:
            items = [{"type": "session_meta", "payload": {"id": "abc"}},
                     {"type": "response_item", "payload": {"role": "user", "content": [{"text": "# AGENTS.md instructions"}]}},
                     {"type": "response_item", "payload": {"role": "user", "content": [{"text": "Build OtherTongue-8jf"}]}},
                     {"type": "event_msg", "payload": {"type": "token_count", "info": {"total_token_usage": {"input_tokens": 100, "cached_input_tokens": 80, "output_tokens": 10, "total_tokens": 110}}}},
                     {"type": "event_msg", "payload": {"type": "token_count", "info": {"total_token_usage": {"input_tokens": 200, "cached_input_tokens": 150, "output_tokens": 20, "total_tokens": 220}}}}]
            row, _ = usage.codex(self.write(root, "codex.jsonl", items))
            self.assertEqual((row["bead"], row["total_tokens"], row["cost_usd"]), ("OtherTongue-8jf", 220, ""))

    def test_only_first_prompt_sets_bead(self):
        with tempfile.TemporaryDirectory() as root:
            items = [{"type": "user", "message": {"content": "General investigation"}},
                     {"type": "user", "message": {"content": "OtherTongue-8jf"}}]
            self.assertEqual(usage.claude(self.write(root, "x.jsonl", items), set())["bead"], "")

    def test_worktree_folder_is_not_a_bead(self):
        prompt = "Worktree ../OtherTongue-wt/6l7.55 for bead OtherTongue-6l7.55"
        self.assertEqual(usage.prompt_bead(prompt), "OtherTongue-6l7.55")

    def test_build_bead_argument_gives_a_short_id(self):
        command = "<command-message>build-bead</command-message>\n<command-name>/build-bead</command-name>\n<command-args>{}</command-args>"
        for prompt, bead in ((command.format("8jf"), "8jf"),
                             (command.format("mjs grant 1 more round"), "mjs"),
                             ("/build-bead 8jf", "8jf"),
                             ("C:/Program Files/Git/build-bead uei.53", "uei.53"),
                             ("$build-bead 6l7.4.2\n\nContinue", "6l7.4.2"),
                             ("$build-bead 8jf compare with OtherTongue-jxl", "8jf"),
                             ("Build OtherTongue-6l7.4.2", "6l7.4.2")):
            with self.subTest(prompt=prompt):
                self.assertEqual(usage.prompt_bead(prompt), "OtherTongue-" + bead)

    def test_short_id_in_other_text_is_not_a_bead(self):
        for prompt in ("Build 8jf", "Why did /build-bead 8jf stop?",
                       "<command-name>/review-panel</command-name><command-args>124</command-args>"):
            with self.subTest(prompt=prompt):
                self.assertEqual(usage.prompt_bead(prompt), "")

    def test_exact_cost_and_unknown_model(self):
        tokens = {"input_tokens": 1_000_000, "output_tokens": 100_000, "cache_read_input_tokens": 2_000_000,
                  "cache_creation_input_tokens": 500_000,
                  "cache_creation": {"ephemeral_5m_input_tokens": 400_000, "ephemeral_1h_input_tokens": 100_000}}
        with tempfile.TemporaryDirectory() as root:
            for model, cost in (("claude-opus-5", "12.000000"), ("claude-opus-5-6", "9.200000"),
                                ("claude-sonnet-5-6", "4.600000"), ("claude-unknown", "")):
                with self.subTest(model=model):
                    msg = {"message": {"role": "assistant", "id": model, "model": model, "usage": tokens}}
                    row = usage.claude(self.write(root, f"{model}.jsonl", [msg]), set())
                    self.assertEqual((row["total_tokens"], row["cost_usd"]), (3_600_000, cost))

    def test_session_option_adds_sessions_and_their_subagents(self):
        with tempfile.TemporaryDirectory() as root:
            base = Path(root)
            subagents = base / "claude" / "review" / "subagents"
            subagents.mkdir(parents=True)
            (base / "codex").mkdir()
            self.write(base / "claude", "build.jsonl", [{"type": "user", "message": {"content": "OtherTongue-8jf"}}])
            self.write(base / "claude", "review.jsonl", [{"type": "user", "message": {"content": "Review PR 124"}}])
            self.write(base / "claude", "other.jsonl", [{"type": "user", "message": {"content": "Unrelated"}}])
            self.write(subagents, "agent-1.jsonl", [])
            self.write(base / "codex", "p.jsonl", [{"type": "session_meta", "payload": {"id": "p"}}])
            self.write(base / "codex", "c.jsonl", [{"type": "session_meta", "payload": {"id": "c", "parent_thread_id": "p"}}])
            out = base / "new" / "folder" / "out.csv"
            argv = ["x", "--claude-root", str(base / "claude"), "--codex-root", str(base / "codex"),
                    "--output", str(out), "--bead", "OtherTongue-8jf", "--session", "review", "--session", "p"]
            with mock.patch.object(sys, "argv", argv), contextlib.redirect_stdout(io.StringIO()):
                usage.main()
            with out.open(encoding="utf-8", newline="") as stream:
                self.assertEqual(sorted(r["session"] for r in csv.DictReader(stream)),
                                 ["build", "c", "p", "review", "review"])
            with mock.patch.object(sys, "argv", argv + ["--session", "typo"]), \
                    contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
                usage.main()

    def test_synthetic_message_keeps_cost_known(self):
        with tempfile.TemporaryDirectory() as root:
            real = {"message": {"role": "assistant", "id": "a", "model": "claude-opus-5", "usage": {"input_tokens": 10}}}
            fake = {"message": {"role": "assistant", "id": "b", "model": "<synthetic>", "usage": {"input_tokens": 0}}}
            row = usage.claude(self.write(root, "x.jsonl", [real, fake]), set())
            self.assertEqual((row["model"], bool(row["cost_usd"])), ("claude-opus-5", True))

    def test_empty_command_and_meta_records_are_not_the_first_prompt(self):
        with tempfile.TemporaryDirectory() as root:
            items = [{"type": "user", "isMeta": True, "message": {"content": "Example OtherTongue-jxl"}},
                     {"type": "user", "message": {"content": "<command-name>/clear</command-name><command-args></command-args>"}},
                     {"type": "user", "message": {"content": "<command-name>/build-bead</command-name><command-args>OtherTongue-8jf</command-args>"}}]
            self.assertEqual(usage.claude(self.write(root, "x.jsonl", items), set())["bead"], "OtherTongue-8jf")

    def test_codex_subagent_keeps_its_own_session_id(self):
        with tempfile.TemporaryDirectory() as root:
            items = [{"type": "session_meta", "payload": {"id": "child", "parent_thread_id": "p", "agent_role": "worker"}},
                     {"type": "session_meta", "payload": {"id": "p"}}]
            row, parent = usage.codex(self.write(root, "c.jsonl", items))
            self.assertEqual((row["session"], row["agent"], parent), ("child", "worker", "p"))

    def test_main_writes_csv_and_subagents_inherit_the_parent_bead(self):
        with tempfile.TemporaryDirectory() as root:
            base = Path(root)
            subagents = base / "claude" / "s1" / "subagents"
            subagents.mkdir(parents=True)
            (base / "codex").mkdir()
            self.write(base / "claude", "s1.jsonl", [{"type": "user", "message": {"content": "OtherTongue-8jf"}}])
            self.write(subagents, "agent-1.jsonl", [{"type": "user", "message": {"content": "Compare with OtherTongue-jxl"}}])
            self.write(base / "codex", "p.jsonl", [{"type": "session_meta", "payload": {"id": "p"}},
                       {"type": "response_item", "payload": {"role": "user", "content": "OtherTongue-8jf"}}])
            self.write(base / "codex", "c.jsonl", [{"type": "session_meta", "payload": {"id": "c", "parent_thread_id": "p"}}])
            out = base / "out.csv"
            argv = ["x", "--claude-root", str(base / "claude"), "--codex-root", str(base / "codex"),
                    "--output", str(out), "--bead", "OtherTongue-8jf"]
            with mock.patch.object(sys, "argv", argv), contextlib.redirect_stdout(io.StringIO()):
                usage.main()
            with out.open(encoding="utf-8", newline="") as stream:
                self.assertEqual(len(list(csv.DictReader(stream))), 4)

    def test_description_gives_bead_station_and_run(self):
        with tempfile.TemporaryDirectory() as root:
            base = Path(root)
            subagents = base / "claude" / "s1" / "subagents"
            subagents.mkdir(parents=True)
            (base / "codex").mkdir()
            self.write(base / "claude", "s1.jsonl", [{"type": "user", "message": {"content": "OtherTongue-8jf"}}])
            for name, description in (("agent-1", "6l7.42 panel r2 skeptic"),
                                      ("agent-2", "OtherTongue-jxl fix r1 general-purpose"),
                                      ("agent-3", "Panel: code-quality"),
                                      ("agent-4", "6l7.42 review r1 skeptic"),
                                      ("agent-5", "pr-252 panel r1 Explore"),
                                      ("agent-6", "abcde panel r3 skeptic")):
                self.write(subagents, f"{name}.jsonl", [])
                self.write(subagents, f"{name}.meta.json", [{"agentType": name, "description": description}])
            out = base / "out.csv"
            argv = ["x", "--claude-root", str(base / "claude"), "--codex-root", str(base / "codex"),
                    "--output", str(out)]
            with mock.patch.object(sys, "argv", argv), contextlib.redirect_stdout(io.StringIO()):
                usage.main()
            with out.open(encoding="utf-8", newline="") as stream:
                rows = {r["agent"]: (r["bead"], r["station"], r["run"]) for r in csv.DictReader(stream)}
            self.assertEqual(rows, {"main": ("OtherTongue-8jf", "", ""),
                                    "agent-1": ("OtherTongue-6l7.42", "panel", "2"),
                                    "agent-2": ("OtherTongue-jxl", "fix", "1"),
                                    "agent-3": ("OtherTongue-8jf", "", ""),
                                    "agent-4": ("OtherTongue-8jf", "", ""),
                                    "agent-5": ("OtherTongue-8jf", "panel", "1"),
                                    "agent-6": ("OtherTongue-abcde", "panel", "3")})


if __name__ == "__main__":
    unittest.main()
