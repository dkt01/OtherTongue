"""Build the self-hosted Noto Sans Telugu subset (ADR-0003, "Subsetting").

Usage, from the repository root, in a virtual environment outside the repository:

    pip install --require-hashes -r scripts/fonts/requirements.txt
    python scripts/fonts/subset-noto-sans-telugu.py

The script downloads the two source files from the pinned google/fonts commit,
checks their SHA-256, and writes the WOFF2 subset and OFL.txt. The file name of
the subset has the first 8 characters of its SHA-256. The script exits with an
error if the output differs from noto-sans-telugu.source.json.
"""

import hashlib
import io
import json
import urllib.request
from pathlib import Path

# The HarfBuzz repacker changes the output bytes. fontTools uses it only if this
# package is present, so require it.
import uharfbuzz  # noqa: F401
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
RECORD = HERE / "noto-sans-telugu.source.json"
NAME = "NotoSansTelugu-wght-subset"

UNICODES = ",".join(
    [
        "U+0020-007E",  # Basic Latin
        "U+00A0-00A1,U+00A7,U+00AB,U+00B6-00B7,U+00BB,U+00BF",  # Latin-1 punctuation
        "U+0964-0965",  # danda and double danda
        "U+0C00-0C7F",  # Telugu
        "U+2000-206F",  # General Punctuation, with ZWNJ and ZWJ (U+200C-200D)
        "U+20B9",  # rupee sign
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
    # Keep the weight axis only, from regular to bold (ADR-0003, "Primary font").
    font = instancer.instantiateVariableFont(font, {"wdth": 100, "wght": (400, 700)})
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
            "--harfbuzz-repacker",  # fail without uharfbuzz
        ]
    )
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=subset.parse_unicodes(UNICODES))
    subsetter.subset(font)
    # Mark the unique ID (name record 3), so the file is not taken for the original.
    for name in font["name"].names:
        if name.nameID == 3:
            name.string = f"{name.toUnicode()};subset"
    font.flavor = "woff2"
    buffer = io.BytesIO()
    font.save(buffer)
    data = buffer.getvalue()

    digest = hashlib.sha256(data).hexdigest()
    out_dir = (REPO / record["output"]["path"]).parent
    output = out_dir / f"{NAME}.{digest[:8]}.woff2"
    out_dir.mkdir(parents=True, exist_ok=True)
    for old in out_dir.glob("*.woff2"):
        old.unlink()
    output.write_bytes(data)
    (out_dir / "OFL.txt").write_bytes(licence)

    result = {
        "path": output.relative_to(REPO).as_posix(),
        "bytes": len(data),
        "sha256": digest,
    }
    print(json.dumps(result, indent=2))
    if result != record["output"]:
        raise SystemExit(
            f"The output changed. Copy the values above to 'output' in {RECORD.name}. "
            "Then update the file name in app.css and NOTICE.txt."
        )


if __name__ == "__main__":
    main()
