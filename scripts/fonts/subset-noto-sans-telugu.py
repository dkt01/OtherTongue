"""Build the self-hosted Noto Sans Telugu subset (ADR-0003, "Subsetting").

Usage, from the repository root, in a virtual environment outside the repository:

    pip install -r scripts/fonts/requirements.txt
    python scripts/fonts/subset-noto-sans-telugu.py

The script downloads the two source files from the pinned google/fonts commit,
checks their SHA-256, writes the WOFF2 subset and OFL.txt, and prints the result.
To change the source, edit noto-sans-telugu.source.json.
"""

import hashlib
import io
import json
import urllib.request
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

HERE = Path(__file__).resolve().parent
RECORD = HERE / "noto-sans-telugu.source.json"
OUT_DIR = HERE.parents[1] / "apps" / "web" / "public" / "fonts" / "noto-sans-telugu"

UNICODES = ",".join(
    [
        "U+0020-007E",  # Basic Latin
        "U+00A0-00A1,U+00A7,U+00AB,U+00B6-00B7,U+00BB,U+00BF",  # Latin-1 punctuation
        "U+0964-0965",  # danda and double danda
        "U+0C00-0C7F",  # Telugu
        "U+2000-206F",  # General Punctuation, with ZWNJ and ZWJ (U+200C-200D)
        "U+25CC",  # dotted circle
    ]
)


def fetch(source):
    """Download one source file and check its SHA-256."""
    with urllib.request.urlopen(source["url"], timeout=60) as response:
        data = response.read()
    actual = hashlib.sha256(data).hexdigest()
    if actual != source["sha256"]:
        raise SystemExit(f"SHA-256 mismatch for {source['url']}: {actual}")
    return data


def main():
    record = json.loads(RECORD.read_text(encoding="utf-8"))
    ttf = fetch(record["font"])
    licence = fetch(record["licence"])

    font = TTFont(io.BytesIO(ttf), recalcTimestamp=False)
    # Keep the weight axis only. The app does not use the width axis.
    font = instancer.instantiateVariableFont(font, {"wdth": 100})
    # Save and load again. The subsetter fails on the instancer's in-memory tables.
    buffer = io.BytesIO()
    font.save(buffer)
    font = TTFont(buffer, recalcTimestamp=False)

    options = subset.Options()
    options.parse_opts(
        [
            "--layout-features=*",  # all features, or conjuncts break
            "--name-IDs=0,1,2,3,4,5,6,7,13,14",  # fvar and STAT names stay too
            "--notdef-outline",
        ]
    )
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=subset.parse_unicodes(UNICODES))
    subsetter.subset(font)
    font.flavor = "woff2"

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    output = HERE.parents[1] / record["output"]["path"]
    font.save(output)
    (OUT_DIR / "OFL.txt").write_bytes(licence)

    data = output.read_bytes()
    digest = hashlib.sha256(data).hexdigest()
    print(f"{output.name}: {len(data)} bytes, SHA-256 {digest}")
    if digest != record["output"]["sha256"] or len(data) != record["output"]["bytes"]:
        print(f"The output changed. Update 'output' in {RECORD.name}.")


if __name__ == "__main__":
    main()
