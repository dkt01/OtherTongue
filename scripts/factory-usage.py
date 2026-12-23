"""Report local Claude Code and Codex transcript usage. See docs/building.md."""
import argparse
import csv
import json
import re
from pathlib import Path

# Estimates in USD per million tokens: input, output, cache read. Source:
# https://platform.claude.com/docs/en/about-claude/pricing (read 2026-12-22).
CLAUDE_RATES = {
    "claude-opus-5-6": (4, 20, .20), "claude-sonnet-5-6": (2, 10, .10),
    "claude-opus-5-5": (4, 20, .20), "claude-opus-5": (5, 25, .50),
    "claude-sonnet-5-5": (2, 10, .10), "claude-sonnet-5": (2, 10, .20),
    "claude-haiku-5-5": (.10, .50, .01), "claude-fable-5-2": (8, 40, .20),
    "claude-fable-5-1": (10, 50, .25), "claude-fable-5": (10, 50, 1),
}
# "OtherTongue-wt" is the worktree folder, not a bead.
BEAD = re.compile(r"\bOtherTongue-(?!wt\b)([a-z0-9]+(?:\.[0-9]+)*)\b", re.I)
# The first argument of the build-bead command is the bead id, with or without
# the prefix. Git Bash can rewrite "/build-bead" to a "C:/Program Files/Git/" path.
SKILL_BEAD = re.compile(
    r"(?:<command-name>/?build-bead</command-name>\s*<command-args>"
    r"|\A\s*(?:C:/Program Files/Git/|[/$])build-bead\s)"
    r"\s*(?:OtherTongue-)?([a-z0-9]{3,4}(?:\.[0-9]+)*)(?=\s|<|\Z)", re.I)
# The Claude subagent description: "<bead> <station> r<N> <agent>".
# "pr-<number>" is for a PR with no bead.
DESCRIPTION = re.compile(
    r"(?:OtherTongue-)?(pr-[0-9]+|[a-z0-9]+(?:\.[0-9]+)*)"
    r" (design|build|panel|fix|extend|gate) r([1-9][0-9]*) [\w:-]+")
FIELDS = ("platform", "session", "agent", "bead", "station", "run", "model", "input_tokens",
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
    match = SKILL_BEAD.search(prompt) or BEAD.search(prompt)
    return "OtherTongue-" + match.group(1).lower() if match else ""


def blank(platform, session, agent):
    return dict(platform=platform, session=session, agent=agent, bead="", station="", run="",
                model="", input_tokens=0, cached_input_tokens=0, cache_write_tokens=0,
                output_tokens=0, total_tokens=0, cost_usd="")


def claude_cost(model, usage):
    """Estimated USD cost of one message, or None if the model has no rate."""
    if model not in CLAUDE_RATES:
        return None
    input_rate, output_rate, read_rate = CLAUDE_RATES[model]
    write = usage.get("cache_creation_input_tokens", 0) or 0
    creation = usage.get("cache_creation") or {}
    hour = creation.get("ephemeral_1h_input_tokens", 0) or 0
    five = creation.get("ephemeral_5m_input_tokens", write - hour) or 0
    return ((usage.get("input_tokens", 0) or 0) * input_rate
            + (usage.get("output_tokens", 0) or 0) * output_rate
            + (usage.get("cache_read_input_tokens", 0) or 0) * read_rate
            + five * input_rate * 1.25 + hour * input_rate * 2) / 1e6


def claude(path, seen):
    is_sub = path.parent.name == "subagents"
    sid = path.parent.parent.name if is_sub else path.stem
    agent = path.stem if is_sub else "main"
    parsed = None
    metadata = path.with_suffix(".meta.json")
    if is_sub and metadata.exists():
        try:
            meta = json.loads(metadata.read_text(encoding="utf-8"))
            agent = meta.get("agentType", agent)
            parsed = DESCRIPTION.fullmatch(str(meta.get("description", "")))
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
    if parsed:
        bead, row["station"], row["run"] = parsed.groups()
        # With no bead, leave it empty so that the parent's bead applies.
        row["bead"] = "" if bead.startswith("pr-") else "OtherTongue-" + bead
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
        cost = claude_cost(model, u)
        if cost is not None:
            costs.append(cost)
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


def inherit_beads(rows, parents):
    """Give each subagent row the bead of its parent. `parents` maps Codex session ids."""
    by_id = {r["session"]: r for r in rows if r["platform"] == "codex"}
    own = {sid: r["bead"] for sid, r in by_id.items()}
    for sid, row in by_id.items():
        # The oldest ancestor with a bead wins over the subagent's own prompt.
        parent, visited = parents.get(sid), {sid}
        while parent and parent not in visited and parent in by_id:
            visited.add(parent)
            row["bead"] = own[parent] or row["bead"]
            parent = parents.get(parent)
    # Claude subagents share the session id of their parent transcript.
    # A subagent with a station and a bead keeps the bead from its description.
    main_beads = {r["session"]: r["bead"] for r in rows if r["platform"] == "claude" and r["agent"] == "main"}
    for row in rows:
        if row["platform"] == "claude" and row["agent"] != "main" and not (row["station"] and row["bead"]):
            row["bead"] = main_beads.get(row["session"]) or row["bead"]


def in_sessions(session, sessions, parents):
    """True if the session, or one of its ancestors, is in `sessions`."""
    visited = set()
    while session and session not in visited:
        if session in sessions:
            return True
        visited.add(session)
        session = parents.get(session)
    return False


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--claude-root", type=Path, default=Path.home()/".claude"/"projects")
    parser.add_argument("--codex-root", type=Path, default=Path.home()/".codex"/"sessions")
    parser.add_argument("--output", type=Path, required=True, help="local CSV path (keep out of git)")
    parser.add_argument("--bead", help="filter to an exact OtherTongue bead ID")
    parser.add_argument("--session", action="append", default=[],
                        help="also include this session and its subagents (repeatable)")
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
    inherit_beads(rows, parents)
    missing = set(args.session) - {r["session"] for r in rows}
    if missing:
        parser.error(f"no transcript for session: {', '.join(sorted(missing))}")
    if args.bead or args.session:
        wanted = (args.bead or "").lower()
        rows = [r for r in rows if (wanted and r["bead"].lower() == wanted)
                or in_sessions(r["session"], set(args.session), parents)]
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with args.output.open("w", newline="", encoding="utf-8") as stream:
        writer = csv.DictWriter(stream, fieldnames=FIELDS)
        writer.writeheader()
        writer.writerows(rows)
    total = sum(r["total_tokens"] for r in rows)
    known = sum(float(r["cost_usd"]) for r in rows if r["cost_usd"])
    priced = sum(r["total_tokens"] for r in rows if r["cost_usd"])
    unknown = sum(1 for r in rows if r["total_tokens"] and not r["cost_usd"])
    print(f"{len(rows)} transcripts; {total} tokens ({priced} priced, {total - priced} unpriced); "
          f"known estimated cost ${known:.6f}; {unknown} transcripts have unknown cost")


if __name__ == "__main__":
    main()
