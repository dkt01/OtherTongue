"""Prototype: list-price cost of Claude Code transcripts for one project.

Usage: python -I scripts/factory-usage.py <claude_projects_dir> <out_json>
See docs/retro/2026-12-factory-efficiency.md (T1 replaces this prototype).
"""
import glob
import json
import os
import sys
from collections import defaultdict

P = {  # $/MTok: in, out, cache_read
    "claude-opus-5-5": (4, 20, 0.20), "claude-opus-5": (5, 25, 0.50),
    "claude-sonnet-5-5": (2, 10, 0.10), "claude-sonnet-5": (2, 10, 0.20),
    "claude-haiku-5-5": (0.10, 0.50, 0.01), "claude-fable-5-2": (8, 40, 0.20),
    "claude-fable-5-1": (10, 50, 1.0), "claude-fable-5": (10, 50, 1.0),
}

def cost(model, u):
    pin, pout, pcr = P.get(model, (4, 20, 0.4))
    cc = u.get("cache_creation") or {}
    w1h = cc.get("ephemeral_1h_input_tokens", 0); w5 = cc.get("ephemeral_5m_input_tokens", 0)
    if not cc: w5 = u.get("cache_creation_input_tokens", 0)
    return (u.get("input_tokens", 0) * pin + u.get("output_tokens", 0) * pout
            + u.get("cache_read_input_tokens", 0) * pcr + w5 * pin * 1.25 + w1h * pin * 2) / 1e6

SEEN = set()  # message ids already counted; continued sessions copy earlier messages


def scan(path):
    seen = {}; first_ts = last_ts = None; first_user = None; branch = None
    tools = defaultdict(int); max_ctx = 0; turns = 0
    with open(path, encoding="utf-8", errors="replace") as f:
        for line in f:
            try: r = json.loads(line)
            except Exception: continue
            ts = r.get("timestamp")
            if ts: first_ts = first_ts or ts; last_ts = ts
            if r.get("gitBranch") not in (None, "main", "HEAD"):
                branch = branch or r["gitBranch"]
            m = r.get("message") or {}
            if r.get("type") == "user" and first_user is None:
                c = m.get("content")
                if isinstance(c, str): first_user = c[:300]
                elif isinstance(c, list):
                    for b in c:
                        if isinstance(b, dict) and b.get("type") == "text": first_user = b["text"][:300]; break
            if m.get("role") == "assistant" and m.get("usage"):
                mid = m.get("id") or id(r)
                if mid in SEEN and mid not in seen:
                    continue
                SEEN.add(mid)
                seen[mid] = (m.get("model"), m["usage"])
                for b in m.get("content") or []:
                    if isinstance(b, dict) and b.get("type") == "tool_use": tools[b.get("name")] += 1
    agg = defaultdict(float); c = 0.0; models = defaultdict(float)
    for mid, (model, u) in seen.items():
        ctx = u.get("input_tokens", 0) + u.get("cache_read_input_tokens", 0) + u.get("cache_creation_input_tokens", 0)
        max_ctx = max(max_ctx, ctx); turns += 1
        for k in ("input_tokens", "output_tokens", "cache_read_input_tokens", "cache_creation_input_tokens"):
            agg[k] += u.get(k, 0)
        x = cost(model, u); c += x; models[model] += x
    return dict(path=path, start=first_ts, end=last_ts, calls=turns, max_ctx=max_ctx, cost=c,
                models=dict(models), tokens=dict(agg), tools=dict(tools), first_user=first_user, branch=branch)

def main(root, out):
    rows = []
    for top in glob.glob(os.path.join(root, "*.jsonl")):
        sid = os.path.basename(top)[:-6]
        s = scan(top); s.update(kind="main", session=sid, agent="main"); rows.append(s)
        for sub in glob.glob(os.path.join(root, sid, "subagents", "*.jsonl")):
            s = scan(sub); s.update(kind="sub", session=sid)
            meta = sub[:-6] + ".meta.json"
            md = {}
            if os.path.exists(meta):
                try: md = json.load(open(meta, encoding="utf-8"))
                except Exception: pass
            s.update(agent=md.get("agentType", "?"), desc=md.get("description"), meta_model=md.get("model"))
            rows.append(s)
    json.dump(rows, open(out, "w", encoding="utf-8"), indent=0)
    print(len(rows), "transcripts")

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
