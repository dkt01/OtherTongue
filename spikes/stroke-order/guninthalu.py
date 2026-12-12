"""Count how the pinned Noto Sans Telugu shapes consonant + vowel-sign syllables.

Spike prototype, bead hqh.1.3 (report section 6). For each of 35 consonants and
15 signs, shape the syllable with HarfBuzz and sort the result:
  one glyph         -> a precomposed glyph (the consonant's own glyph does not appear)
  plain + sign      -> the first glyph has the same glyph ID as the bare consonant
  changed + sign    -> 2 or more glyphs, and the first is a different glyph
Run with the venv of scripts/fonts/requirements.txt:
  python spikes/stroke-order/guninthalu.py
"""

import io
from pathlib import Path

import uharfbuzz as hb
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[2]
FONT = ROOT / "apps/web/public/fonts/noto-sans-telugu/NotoSansTelugu-wght-subset.2a725e16.woff2"

# U+0C15..U+0C39 without U+0C29 and U+0C34 (not in use): 35 consonants, ఱ included.
CONSONANTS = [chr(c) for c in range(0x0C15, 0x0C3A) if c not in (0x0C29, 0x0C34)]
SIGNS = ["\u0c3e", "\u0c3f", "\u0c40", "\u0c41", "\u0c42", "\u0c43", "\u0c44", "\u0c46",
         "\u0c47", "\u0c48", "\u0c4a", "\u0c4b", "\u0c4c", "\u0c02", "\u0c03"]


def main() -> None:
    font = TTFont(FONT)
    font.flavor = None
    buf = io.BytesIO()
    font.save(buf)
    hb_font = hb.Font(hb.Face(buf.getvalue()))

    def shape(text: str) -> list[int]:
        b = hb.Buffer()
        b.add_str(text)
        b.guess_segment_properties()
        hb.shape(hb_font, b, {})
        return [i.codepoint for i in b.glyph_infos]

    totals = {"one glyph": 0, "plain + sign": 0, "changed + sign": 0}
    for sign in SIGNS:
        row = {"one glyph": 0, "plain + sign": 0, "changed + sign": 0}
        for c in CONSONANTS:
            got = shape(c + sign)
            kind = "one glyph" if len(got) == 1 else "plain + sign" if got[0] == shape(c)[0] else "changed + sign"
            row[kind] += 1
        print("క" + sign, row)
        for k, v in row.items():
            totals[k] += v
    print(len(CONSONANTS), "consonants x", len(SIGNS), "signs:", totals)


if __name__ == "__main__":
    main()
