"""Writes audio-formats.json: synthetic signals through the pinned libFLAC and ffmpeg.

Run it on linux/amd64 with the versions of soundfile and imageio-ffmpeg in
tools/tts/requirements.lock. Give an empty folder outside the repository and the TTS profile:

    python make-audio-formats.py <folder> tools/tts/profiles/te.json

Then copy <folder>/audio-formats.json to this folder.
"""

import base64
import json
import subprocess
import sys

import imageio_ffmpeg
import numpy as np
import soundfile as sf

out = sys.argv[1]
args = json.load(open(sys.argv[2], encoding="utf-8"))["encoding"]["args"]
ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
rng = np.random.default_rng(1)


def tone(rate, n, amp=0.3):
    return amp * np.sin(2 * np.pi * 220 * np.arange(n) / rate)


signals = {
    # Name: (rate, samples).
    "tone": (44100, tone(44100, 12000)),
    "noise": (44100, rng.random(900) * 2 - 1),
    "quiet": (44100, np.round(tone(44100, 5000, 0.01) * 4096) / 4096),
    "clusters": (44100, np.zeros(44100 * 11)),
    "exactEnd": (48000, tone(48000, 9288)),
    "shortEnd": (48000, tone(48000, 9292)),
    "rate24k": (24000, tone(24000, 6000)),
    # 250 packets: only the last one ends after 5 s, and it stays in the first cluster.
    "lastOver": (48000, np.zeros(250 * 960 - 312)),
}
result = {}
for name, (rate, wav) in signals.items():
    master, rendition = f"{out}/{name}.flac", f"{out}/{name}.webm"
    sf.write(master, wav.astype("float32"), rate, subtype="PCM_16", format="FLAC")
    subprocess.run([ffmpeg, "-y", "-loglevel", "error", "-i", master, *args, rendition], check=True)
    result[name] = {
        "flac": base64.b64encode(open(master, "rb").read()).decode(),
        "webm": base64.b64encode(open(rendition, "rb").read()).decode(),
    }
    print(name, len(result[name]["flac"]), len(result[name]["webm"]))
open(f"{out}/audio-formats.json", "w", newline="\n").write(json.dumps(result, indent=2) + "\n")
