"""Font drift check for stroke records (spike prototype, bead hqh.1.3).

Shapes each letter of strokes.json with HarfBuzz in the pinned font file and
compares the advance and the ink box with the values in the record.
A mismatch means the strokes may no longer line up with the guide letter.
A different file hash alone is only reported: a new font file with the same
metrics passes. The box check does not see a change inside the box.

Run with the venv of scripts/fonts/requirements.txt (fonttools, uharfbuzz):
  python spikes/stroke-order/check-font.py [font file]
Exit code 1 on a mismatch.
"""

import hashlib
import io
import json
import sys
from pathlib import Path

import uharfbuzz as hb
from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_FONT = ROOT / "apps/web/public/fonts/noto-sans-telugu/NotoSansTelugu-wght-subset.2a725e16.woff2"


def main() -> int:
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_FONT
    raw = path.read_bytes()
    records = json.loads((Path(__file__).parent / "strokes.json").read_text(encoding="utf-8"))
    font = TTFont(io.BytesIO(raw))
    font.flavor = None  # HarfBuzz needs the sfnt data, not WOFF2
    buf = io.BytesIO()
    font.save(buf)
    hb_font = hb.Font(hb.Face(buf.getvalue()))
    glyphs = font.getGlyphSet()

    sha = hashlib.sha256(raw).hexdigest()
    same_file = sha == records["font"]["file_sha256"]
    print(f"font file sha256 {sha[:12]}… {'same as' if same_file else 'DIFFERENT from'} the record")

    bad = 0
    for rec in records["letters"]:
        b = hb.Buffer()
        b.add_str(rec["script"])
        b.guess_segment_properties()
        hb.shape(hb_font, b, {})
        x = 0
        box = None
        for info, pos in zip(b.glyph_infos, b.glyph_positions):
            pen = BoundsPen(glyphs)
            glyphs[font.getGlyphName(info.codepoint)].draw(pen)
            if pen.bounds:
                x0, y0, x1, y1 = pen.bounds
                # to the y-down frame of the record, shifted by the pen position
                g = (x + pos.x_offset + x0, -(pos.y_offset + y1), x + pos.x_offset + x1, -(pos.y_offset + y0))
                box = g if box is None else (min(box[0], g[0]), min(box[1], g[1]), max(box[2], g[2]), max(box[3], g[3]))
            x += pos.x_advance
        if box is None:  # no ink at all: the letter is missing from the font
            got = {"advance": x, "ink": None}
            ok = False
        else:
            got = {"advance": x, "ink": [round(v) for v in box]}
            ok = got["advance"] == rec["advance"] and all(abs(a - e) <= 1 for a, e in zip(got["ink"], rec["ink"]))
        bad += not ok
        print(f"{rec['id']}: advance {got['advance']} ink {got['ink']} -> {'OK' if ok else 'MISMATCH, redraw or re-check the strokes'}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
