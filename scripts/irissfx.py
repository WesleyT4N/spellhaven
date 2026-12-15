#!/usr/bin/env python3
"""Make the sound of the circle closing on the mage as he walks out of an area: assets/audio/sfx/iris-close.mp3.

    python3 scripts/irissfx.py        # or: npm run irissfx

Nothing is recorded. It is a soft, round "whoop" that falls: a sine sliding down from about 520 Hz to 170 Hz
over four tenths of a second (as long as the circle takes to close), with a quiet octave above it and a breath
of air noise following the same fall, then a small low bump as the circle shuts. Kept low and soft, like the
menu sounds. Needs ffmpeg and numpy.
"""
import subprocess
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "audio" / "sfx" / "iris-close.mp3"
RATE = 44100
SECONDS = 0.5
FALL = 0.4          # the slide down takes this long; the bump comes at its end
FRAME, HOP = 1024, 256


def main() -> None:
    rng = np.random.default_rng(11)
    n = int(RATE * SECONDS)
    t = np.arange(n) / RATE
    k = np.minimum(1, t / FALL)
    # the pitch falls fast at first and settles: an exponential slide
    hz = 170 + 350 * np.exp(-3.2 * k)
    phase = 2 * np.pi * np.cumsum(hz) / RATE
    swell = np.minimum(1, t / 0.03) * (1 - k) ** 0.8
    whoop = (np.sin(phase) + 0.22 * np.sin(2 * phase)) * swell
    # a breath of air through a band that follows the fall, two octaves up
    noise = rng.standard_normal(n + FRAME)
    window = np.hanning(FRAME)
    freq = np.fft.rfftfreq(FRAME, 1 / RATE)
    air = np.zeros(n + FRAME)
    for start in range(0, n, HOP):
        centre = 4 * hz[min(n - 1, start)]
        band = 1 / (1 + ((freq - centre) / (centre * 0.5)) ** 2)
        air[start:start + FRAME] += np.fft.irfft(np.fft.rfft(noise[start:start + FRAME] * window) * band) * window
    air = air[:n] / np.abs(air[:n]).max() * swell
    # the circle shuts: a small soft bump
    since = np.maximum(0, t - FALL * 0.92)
    bump = np.sin(2 * np.pi * (95 * since + 60 * (1 - np.exp(-since * 30)) / 30)) * np.exp(-since * 26) * (t >= FALL * 0.92)
    y = whoop + 0.12 * air + 0.55 * bump
    y *= np.minimum(1, (SECONDS - t) / 0.02)   # no click at the end
    y = (y * (0.85 / np.abs(y).max())).astype(np.float32)
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-",
         "-codec:a", "libmp3lame", "-b:a", "96k", str(OUT)],
        input=y.tobytes(), check=True)
    print(f"{OUT.relative_to(ROOT)}  {n / RATE:.2f} s")


if __name__ == "__main__":
    main()
