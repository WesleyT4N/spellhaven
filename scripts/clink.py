#!/usr/bin/env python3
"""Make the sound of a hit bouncing off the Shell Crab's shell: assets/audio/sfx/shell-block.mp3.

    python3 scripts/clink.py        # or: npm run clink

Nothing is recorded. A knock on a hard shell is a click and a short ring: here a few milliseconds of noise for
the click, then four partials that do not line up as a chord (the way a stone or a shell rings, not a bell),
each dying away in well under a fifth of a second, the high ones fastest. Needs ffmpeg and numpy.
"""
import subprocess
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "audio" / "sfx" / "shell-block.mp3"
RATE = 44100
SECONDS = 0.22
# frequency in Hz, loudness, and how fast it dies (1/seconds)
PARTIALS = [(1180, 1.0, 28), (1870, 0.6, 38), (2960, 0.4, 55), (4410, 0.22, 80)]


def main() -> None:
    rng = np.random.default_rng(11)
    n = int(RATE * SECONDS)
    t = np.arange(n) / RATE
    y = np.zeros(n)
    for hz, loud, decay in PARTIALS:
        # each partial drops a little in pitch as it rings, which reads as "hollow"
        y += loud * np.sin(2 * np.pi * hz * (t - 0.6 * t * t)) * np.exp(-decay * t)
    y += 0.9 * rng.standard_normal(n) * np.exp(-900 * t)   # the click
    y *= np.minimum(1, t / 0.0008)                          # no pop at the very start
    y *= np.minimum(1, (SECONDS - t) / 0.02)                # and none at the end
    y = (y * (0.85 / np.abs(y).max())).astype(np.float32)
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-",
         "-codec:a", "libmp3lame", "-b:a", "96k", str(OUT)],
        input=y.tobytes(), check=True)
    print(f"{OUT.relative_to(ROOT)}  {n / RATE:.2f} s")


if __name__ == "__main__":
    main()
