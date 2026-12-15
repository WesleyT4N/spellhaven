#!/usr/bin/env python3
"""Make the Shell Crab's two sounds: a hit bouncing off its shell (assets/audio/sfx/shell-block.mp3) and its
pincers snapping shut as it strikes (assets/audio/sfx/crab-snap.mp3).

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


def save(y: np.ndarray, out: Path) -> None:
    y = (y * (0.85 / np.abs(y).max())).astype(np.float32)
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-",
         "-codec:a", "libmp3lame", "-b:a", "96k", str(out)],
        input=y.tobytes(), check=True)
    print(f"{out.relative_to(ROOT)}  {len(y) / RATE:.2f} s")


def snap() -> None:
    """The crab's pinch: two pincers clacking shut a twentieth of a second apart. Each clack is a hard click of
    noise through a band near 2.5 kHz with a short woody knock under it, the second a little higher."""
    rng = np.random.default_rng(23)
    n = int(RATE * 0.2)
    t = np.arange(n) / RATE
    y = np.zeros(n)
    for at, hz, loud in ((0.0, 620, 1.0), (0.055, 760, 0.85)):
        u = np.maximum(0, t - at)
        on = (t >= at).astype(float)
        noise = rng.standard_normal(n)
        # band the click: the difference of two smoothings keeps the middle of the noise
        kernel_a, kernel_b = np.ones(4) / 4, np.ones(24) / 24
        click = np.convolve(noise, kernel_a, "same") - np.convolve(noise, kernel_b, "same")
        y += on * loud * (1.6 * click * np.exp(-260 * u) + np.sin(2 * np.pi * hz * u) * np.exp(-70 * u)
                          + 0.5 * np.sin(2 * np.pi * hz * 2.76 * u) * np.exp(-110 * u))
    y *= np.minimum(1, (0.2 - t) / 0.02)
    save(y, OUT.with_name("crab-snap.mp3"))


def main() -> None:
    snap()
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
    save(y, OUT)


if __name__ == "__main__":
    main()
