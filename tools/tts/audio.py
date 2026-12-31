"""The signal steps: trim, loudness, signal checks and ffmpeg (ADR-0006 D7; ADR-0009 section 8).

trim, loudness and the signal checks come from spikes/tts (generate.py and bench/bench.py).
numpy and the other libraries load inside the functions, so that the unit tests run without them.
"""

from __future__ import annotations

import subprocess
from pathlib import Path


def trim(wav, sr: int):
    """trim-40db-100ms-v1: 10 ms frames more than 40 dB below the loudest are silence. Keep 100 ms."""
    import numpy as np

    frame = max(1, sr // 100)
    n = len(wav) // frame
    if n == 0:
        return wav
    rms = np.sqrt(np.mean(wav[: n * frame].reshape(n, frame) ** 2, axis=1))
    loud = np.where(rms > max(1e-5, float(rms.max()) / 100))[0]
    if not len(loud):
        return wav
    pad = sr // 10
    return wav[max(0, loud[0] * frame - pad): min(len(wav), (loud[-1] + 1) * frame + pad)]


def _voiced(wav, sr: int):
    """The voiced 20 ms frames, the number of frames and the frame length in seconds."""
    import numpy as np

    frame = max(1, sr // 50)
    n = len(wav) // frame
    rms = np.sqrt(np.mean(wav[: n * frame].reshape(n, frame) ** 2, axis=1))
    voiced = np.where(rms > max(1e-4, 0.05 * float(rms.max(initial=0))))[0]
    return voiced, n, frame / sr


def voiced_seconds(wav, sr: int) -> float:
    voiced, _, step = _voiced(wav, sr)
    return len(voiced) * step


def signal_flags(wav, sr: int) -> list[str]:
    """The signal checks of screening signal B. They do not judge pronunciation."""
    import numpy as np

    peak = float(np.max(np.abs(wav), initial=0))
    voiced, n, step = _voiced(wav, sr)
    flags = []
    if peak < 0.01:
        flags.append("near-silent")
    elif peak < 0.1:
        flags.append("low-peak")
    if len(voiced) * step < 0.3:
        flags.append("very-short")
    trail = (n - 1 - voiced[-1]) * step if len(voiced) else len(wav) / sr
    if trail > 1.0:
        flags.append("long-trailing-silence")
    return flags


def true_peak(wav) -> float:
    """The peak of the signal at 4 times its sample rate, as a linear value."""
    import numpy as np
    from scipy.signal import resample_poly

    return float(np.max(np.abs(resample_poly(wav, 4, 1)))) if len(wav) else 0.0


def lufs(wav, sr: int) -> float:
    """Integrated loudness. The clip must be 0.4 s or longer."""
    import numpy as np
    import pyloudnorm

    return float(pyloudnorm.Meter(sr).integrated_loudness(wav.astype(np.float64)))


def loudness(wav, sr: int):
    """lufs16-tp1.5-short3-v1 (ADR-0006 D7): one linear gain, -16 LUFS, true peak -1.5 dBTP at most.

    Under 0.4 s of voiced audio, the true peak is -3 dBTP.
    """
    peak = true_peak(wav)
    if peak == 0.0:
        raise ValueError("the clip is silent")
    if voiced_seconds(wav, sr) < 0.4:
        gain = 10 ** (-3 / 20) / peak
    else:
        gain = min(10 ** ((-16 - lufs(wav, sr)) / 20), 10 ** (-1.5 / 20) / peak)
    return (wav * gain).astype("float32")


def ffmpeg_exe() -> str:
    import imageio_ffmpeg

    return imageio_ffmpeg.get_ffmpeg_exe()


def decode(path: Path, rate: int):
    """The mono samples of a file at `rate`."""
    import numpy as np

    out = subprocess.run([ffmpeg_exe(), "-loglevel", "error", "-i", str(path), "-ac", "1", "-ar", str(rate),
                          "-f", "f32le", "-"], check=True, capture_output=True).stdout
    return np.frombuffer(out, dtype=np.float32)


def encode(master: Path, rendition: Path, args: list[str]) -> None:
    subprocess.run([ffmpeg_exe(), "-y", "-loglevel", "error", "-i", str(master), *args, str(rendition)],
                   check=True)


def read_master(path: Path):
    """The samples and the sample rate of a FLAC master."""
    import soundfile as sf

    return sf.read(path, dtype="float32")


def encoded_ok(master: Path, rendition: Path) -> bool:
    """Decode the rendition and measure it again (ADR-0006 D7 rule 2)."""
    import math

    import screening

    def peak_db(samples) -> float:
        peak = true_peak(samples)
        return 20 * math.log10(peak) if peak > 0 else float("-inf")

    wav, sr = read_master(master)
    voiced_s = voiced_seconds(wav, sr)
    decoded = decode(rendition, 48000)
    decoded_db, master_db = peak_db(decoded), peak_db(wav)
    loud = lufs(decoded, 48000) if voiced_s >= 0.4 else None
    ok = screening.encode_ok(decoded_db, master_db, voiced_s, loud)
    if not ok:  # The entry records only the flag, so print the measured values.
        measured = "not measured" if loud is None else f"{loud:.2f} LUFS"
        print(f"encoded-file check failed: master {master.name} {master_db:.2f} dBTP, "
              f"rendition {rendition.name} {decoded_db:.2f} dBTP, {measured}, voiced {voiced_s:.2f} s")
    return ok
