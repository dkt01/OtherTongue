"""The screening rule `screen-v1` (ADR-0009 section 8) and the encoded-file check (ADR-0006 D7 rule 2).

Standard library only. The numbers come from `audio.py` and `asr.py`. The CER method and the
thresholds are those of the spike (spikes/tts/generate.py). A change to the CER method or to the
thresholds needs a new profile name. A change to the encoded-file check does not.
"""

from __future__ import annotations

import unicodedata

PROFILE = "screen-v1"
CER_HIGH = 0.5  # Signal A: the akshara error rate is above this.
RATIO_LOW, RATIO_HIGH = 0.5, 2.0  # Signal B: speech length / predicted length.
SECONDS_PER_AKSHARA = 0.19
TRIM_PAD_S = 0.1  # The silence that the trim keeps at each end.
SIGNAL_FLAGS = ("very-short", "low-peak", "near-silent", "long-trailing-silence")
STATUS = {"pass": "screened", "borderline": "screen-borderline", "removed": "screen-failed"}

_VIRAMA = "్"
_SIGNS = set("ఀఁంః")  # Candrabindu, anusvara, visarga.


def _is_consonant(c: str) -> bool:
    return "క" <= c <= "హ" or "ౘ" <= c <= "ౚ"


def _is_dependent(c: str) -> bool:
    return "఼" <= c <= "ౖ" or c in "ౢౣ" or c in _SIGNS


def aksharas(text: str) -> list[str]:
    """Telugu orthographic syllables, after NFC, with no joiners, punctuation or spaces."""
    text = unicodedata.normalize("NFC", text)
    out: list[str] = []
    for c in (c for c in text if unicodedata.category(c)[0] in "LM"):
        if out and (_is_dependent(c) or (_is_consonant(c) and out[-1].endswith(_VIRAMA))):
            out[-1] += c
        else:
            out.append(c)
    return out


def cer(ref: str, hyp: str) -> float:
    """Akshara error rate: edit distance / number of reference aksharas."""
    r, h = aksharas(ref), aksharas(hyp)
    prev = list(range(len(h) + 1))
    for i, a in enumerate(r, 1):
        cur = [i]
        for j, b in enumerate(h, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a != b)))
        prev = cur
    return prev[-1] / max(len(r), 1)


def encode_ok(decoded_peak_db: float, master_peak_db: float, voiced_s: float, lufs: float | None) -> bool:
    """The measures of a decoded rendition, and the true peak of its master.

    `lufs` is the loudness of the rendition. A clip under 0.4 s of voice does not use it.
    """
    if decoded_peak_db > -0.5:
        return False
    if voiced_s < 0.4:
        return True
    if lufs is None:
        return False
    if -17 <= lufs <= -15:
        return True
    # A peaky clip reaches the peak limit before the loudness target. The master shows this. The
    # encoding moves the true peak, so the rendition peak does not show it.
    return -2 <= master_peak_db <= -1 and -23 <= lufs < -17


def record(asr: dict, text: str, transcript: str, duration_s: float, signals, encoded: bool) -> dict:
    """The `screening` object of an entry. `signals` are the flags of the signal checks."""
    transcript = unicodedata.normalize("NFC", transcript)
    rate = cer(text, transcript)
    flags = {f for f in signals if f in SIGNAL_FLAGS}
    speech = max(duration_s - 2 * TRIM_PAD_S, 0.0)
    ratio = speech / (max(len(aksharas(text)), 1) * SECONDS_PER_AKSHARA)
    if not RATIO_LOW <= ratio <= RATIO_HIGH:
        flags.add("duration-ratio")
    a, b = rate > CER_HIGH, bool(flags)
    if not encoded:
        flags.add("encode-check-failed")
    verdict = "removed" if not encoded or (a and b) else "borderline" if a or b else "pass"
    return {
        "profile": PROFILE,
        "asr": {"repo": asr["repo"], "revision": asr["revision"]},
        "transcript": transcript,
        "cer": f"{rate:.2f}",
        "flags": sorted(flags),
        "verdict": verdict,
    }
