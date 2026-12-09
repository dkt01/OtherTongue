"""Report local Claude Code and Codex transcript usage. See docs/building.md."""
import argparse
import csv
import json
import re
from pathlib import Path

# Historical estimates in USD per million tokens: input, output, cache read.
CLAUDE_RATES = {
    "claude-opus-5-5": (4, 20, .20), "claude-opus-5": (5, 25, .50),
    "claude-sonnet-5-5": (2, 10, .10), "claude-sonnet-5": (2, 10, .20),
    "claude-haiku-5-5": (.10, .50, .01), "claude-fable-5-2": (8, 40, .20),
    "claude-fable-5-1": (10, 50, 1), "claude-fable-5": (10, 50, 1),
}
# "OtherTongue-wt" is the worktree folder, not a bead.
BEAD = re.compile(r"\bOtherTongue-(?!wt\b)([a-z0-9]+(?:\.[0-9]+)?)\b", re.I)
FIELDS = ("platform", "session", "agent", "bead", "model", "input_tokens",
          "cached_input_tokens", "cache_write_tokens", "output_tokens", "total_tokens", "cost_usd")


def records(path):
    with path.open(encoding="utf-8", errors="replace") as stream:
        for line in stream:
            try:
                item = json.loads(line)
                if isinstance(item, dict):
                    yield item
            except json.JSONDecodeError:
                continue  # A live transcript can end in a partial line.


def text_content(content):
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        return "\n".join(x.get("text", "") for x in content if isinstance(x, dict) and isinstance(x.get("text"), str))
    return ""


def prompt_bead(prompt):
    match = BEAD.search(prompt)
    return "OtherTongue-" + match.group(1).lower() if match else ""


def blank(platform, session, agent):
    return dict(platform=platform, session=session, agent=agent, bead="", model="",
                input_tokens=0, cached_input_tokens=0, cache_write_tokens=0,
                output_tokens=0, total_tokens=0, cost_usd="")


def claude(path, seen):
    is_sub = path.parent.name == "subagents"
    sid = path.parent.parent.name if is_sub else path.stem
    agent = path.stem if is_sub else "main"
    metadata = path.with_suffix(".meta.json")
    if is_sub and metadata.exists():
        try:
            agent = json.loads(metadata.read_text(encoding="utf-8")).get("agentType", agent)
        except (OSError, ValueError, AttributeError):
            pass
    row = blank("claude", sid, agent)
    messages = {}
    first_prompt = None
    for item in records(path):
        msg = item.get("message") or {}
        if not isinstance(msg, dict):
            continue
        if item.get("type") == "user" and not item.get("isMeta") and first_prompt is None:
            text = text_content(msg.get("content"))
            # Skip local command records such as /clear, which have no arguments.
            if text and not text.startswith("<local-command") and "<command-args></command-args>" not in text:
                first_prompt = text
        # "<synthetic>" marks a message that the client made. No model ran.
        if msg.get("role") == "assistant" and isinstance(msg.get("usage"), dict) and msg.get("model") != "<synthetic>":
            key = msg.get("id") or item.get("uuid")
            if key and key not in seen:
                messages[key] = msg  # Streamed records can repeat an id; keep the last.
    seen.update(messages)
    row["bead"] = prompt_bead(first_prompt or "")
    costs = []
    models = set()
    for msg in messages.values():
        u = msg["usage"]
        model = msg.get("model", "")
        models.add(model)
        inp, cached, write, out = (u.get(k, 0) or 0 for k in
                                   ("input_tokens", "cache_read_input_tokens", "cache_creation_input_tokens", "output_tokens"))
        row["input_tokens"] += inp
        row["cached_input_tokens"] += cached
        row["cache_write_tokens"] += write
        row["output_tokens"] += out
        if model in CLAUDE_RATES:
            pi, po, pc = CLAUDE_RATES[model]
            creation = u.get("cache_creation") or {}
            hour = creation.get("ephemeral_1h_input_tokens", 0) or 0
            five = creation.get("ephemeral_5m_input_tokens", write - hour) or 0
            costs.append((inp*pi + out*po + cached*pc + five*pi*1.25 + hour*pi*2)/1e6)
    row["model"] = ",".join(sorted(models))
    row["total_tokens"] = sum(row[k] for k in ("input_tokens", "cached_input_tokens", "cache_write_tokens", "output_tokens"))
    if messages and len(costs) == len(messages):
        row["cost_usd"] = f"{sum(costs):.6f}"
    return row


def codex(path):
    row = blank("codex", path.stem, "main")
    parent = ""
    first_prompt = None
    total = None
    seen_meta = False
    for item in records(path):
        payload = item.get("payload") or {}
        if not isinstance(payload, dict):
            continue
        # A subagent rollout copies the parent's session_meta after its own.
        if item.get("type") == "session_meta" and not seen_meta:
            seen_meta = True
            row["session"] = payload.get("id", row["session"])
            parent = payload.get("parent_thread_id") or payload.get("forked_from_id") or parent
            row["agent"] = payload.get("agent_role") or row["agent"]
        elif item.get("type") == "turn_context":
            row["model"] = payload.get("model") or row["model"]
        elif item.get("type") == "response_item" and payload.get("role") == "user" and first_prompt is None:
            text = text_content(payload.get("content"))
            if text and not text.startswith(("# AGENTS.md instructions", "<environment_context>", "<skill>")):
                first_prompt = text
        elif item.get("type") == "event_msg" and payload.get("type") == "token_count":
            info = payload.get("info") or {}
            total = info.get("total_token_usage") or total
    row["bead"] = prompt_bead(first_prompt or "")
    if total:
        row["input_tokens"] = total.get("input_tokens", 0) or 0
        row["cached_input_tokens"] = total.get("cached_input_tokens", 0) or 0
        row["cache_write_tokens"] = total.get("cache_write_input_tokens", 0) or 0
        row["output_tokens"] = total.get("output_tokens", 0) or 0
        row["total_tokens"] = total.get("total_tokens", row["input_tokens"] + row["output_tokens"])
    return row, parent


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--claude-root", type=Path, default=Path.home()/".claude"/"projects")
    parser.add_argument("--codex-root", type=Path, default=Path.home()/".codex"/"sessions")
    parser.add_argument("--output", type=Path, required=True, help="local CSV path (keep out of git)")
    parser.add_argument("--bead", help="filter to an exact OtherTongue bead ID")
    args = parser.parse_args()
    rows, seen = [], set()
    # Oldest first: a continued session copies messages, and the original keeps them.
    for path in sorted(args.claude_root.rglob("*.jsonl"), key=lambda p: (p.stat().st_mtime, str(p))):
        rows.append(claude(path, seen))
    parents = {}
    for path in sorted(args.codex_root.rglob("*.jsonl")):
        row, parent = codex(path)
        rows.append(row)
        parents[row["session"]] = parent
    by_id = {r["session"]: r for r in rows if r["platform"] == "codex"}
    own = {sid: r["bead"] for sid, r in by_id.items()}
    for sid, row in by_id.items():
        # The oldest ancestor with a bead wins over the subagent's own prompt.
        parent, visited = parents.get(sid), {sid}
        while parent and parent not in visited and parent in by_id:
            visited.add(parent)
            row["bead"] = own[parent] or row["bead"]
            parent = parents.get(parent)
    # Claude subagents inherit the bead from their parent transcript.
    main_beads = {r["session"]: r["bead"] for r in rows if r["platform"] == "claude" and r["agent"] == "main"}
    for row in rows:
        if row["platform"] == "claude" and row["agent"] != "main":
            row["bead"] = main_beads.get(row["session"]) or row["bead"]
    if args.bead:
        rows = [r for r in rows if r["bead"].lower() == args.bead.lower()]
    with args.output.open("w", newline="", encoding="utf-8") as stream:
        writer = csv.DictWriter(stream, fieldnames=FIELDS)
        writer.writeheader()
        writer.writerows(rows)
    total = sum(r["total_tokens"] for r in rows)
    known = sum(float(r["cost_usd"]) for r in rows if r["cost_usd"])
    unknown = sum(1 for r in rows if r["total_tokens"] and not r["cost_usd"])
    print(f"{len(rows)} transcripts; {total} tokens; known estimated cost ${known:.6f}; {unknown} transcripts have unknown cost")


if __name__ == "__main__":
    main()
