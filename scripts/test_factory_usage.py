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


if __name__ == "__main__":
    unittest.main()
