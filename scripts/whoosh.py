#!/usr/bin/env python3
"""Make the dodge step's whoosh: assets/audio/sfx/dodge.mp3.

    python3 scripts/whoosh.py        # or: npm run whoosh

Nothing is recorded. A whoosh is air noise heard through a moving band: here, noise whose loudest frequencies
sweep up from about 400 Hz to 1500 Hz and back down as it swells and fades, over a third of a second, with a
second, softer band an octave and a half above for the "air". The generated takes of this sound kept coming out
as a low thud with no air in it, which is why this one is built instead. Needs ffmpeg and numpy.
"""
import subprocess
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "audio" / "sfx" / "dodge.mp3"
RATE = 44100
SECONDS = 0.34
FRAME, HOP = 1024, 256


def main() -> None:
    rng = np.random.default_rng(7)
    n = int(RATE * SECONDS)
    noise = rng.standard_normal(n + FRAME)
    window = np.hanning(FRAME)
    freq = np.fft.rfftfreq(FRAME, 1 / RATE)
    out = np.zeros(n + FRAME)
    for start in range(0, n, HOP):
        k = start / n                      # 0 to 1 through the sound
        arc = np.sin(np.pi * k) ** 1.5     # up and back down
        centre = 400 + 1100 * arc
        band = 1 / (1 + ((freq - centre) / (centre * 0.45)) ** 2)
        air = 0.35 * arc / (1 + ((freq - centre * 2.8) / (centre * 1.2)) ** 2)
        shape = (band + air) * (freq > 120)   # nothing down in the rumble
        spectrum = np.fft.rfft(noise[start:start + FRAME] * window) * shape
        out[start:start + FRAME] += np.fft.irfft(spectrum) * window
    y = out[:n]
    t = np.arange(n) / RATE
    # swell quickly, peak a third of the way in, fade smoothly to nothing
    y *= np.sin(np.pi * np.minimum(1, t / SECONDS) ** 0.6) ** 2
    y = (y * (0.85 / np.abs(y).max())).astype(np.float32)
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-",
         "-codec:a", "libmp3lame", "-b:a", "96k", str(OUT)],
        input=y.tobytes(), check=True)
    print(f"{OUT.relative_to(ROOT)}  {n / RATE:.2f} s")


if __name__ == "__main__":
    main()
