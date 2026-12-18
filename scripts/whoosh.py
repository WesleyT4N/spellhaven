#!/usr/bin/env python3
"""Make the two whooshes: the dodge step's (assets/audio/sfx/dodge.mp3) and a Spray's (assets/audio/sfx/shape-spray.mp3).

    python3 scripts/whoosh.py        # or: npm run whoosh

Nothing is recorded. A whoosh is air noise heard through a moving band. The dodge's band sweeps up from about
400 Hz to 1500 Hz and back down as it swells and fades, over a third of a second, with a second, softer band an
octave and a half above for the "air". A Spray's band opens instead of turning back: it starts narrow near 600 Hz
and climbs and widens to about 1800 Hz as it fans out, then trails off, over 0.45 s. The generated takes of both
came out wrong (the dodge's as a low thud with no air in it, the spray's as a thin hiss with nothing under 5 kHz),
which is why they are built instead. Needs ffmpeg and numpy.
"""
import subprocess
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SFX = ROOT / "assets" / "audio" / "sfx"
RATE = 44100
FRAME, HOP = 1024, 256


def whoosh(seconds: float, seed: int, centre, width, air, swell) -> np.ndarray:
    """Noise through a band whose centre, width (a share of the centre) and air (the softer band above) follow k,
    0 to 1 through the sound, under the loudness swell(k)."""
    rng = np.random.default_rng(seed)
    n = int(RATE * seconds)
    noise = rng.standard_normal(n + FRAME)
    window = np.hanning(FRAME)
    freq = np.fft.rfftfreq(FRAME, 1 / RATE)
    out = np.zeros(n + FRAME)
    for start in range(0, n, HOP):
        k = start / n
        c, w = centre(k), width(k)
        band = 1 / (1 + ((freq - c) / (c * w)) ** 2)
        high = air(k) / (1 + ((freq - c * 2.8) / (c * 1.2)) ** 2)
        shape = (band + high) * (freq > 120)   # nothing down in the rumble
        spectrum = np.fft.rfft(noise[start:start + FRAME] * window) * shape
        out[start:start + FRAME] += np.fft.irfft(spectrum) * window
    y = out[:n]
    t = np.arange(n) / n
    y *= np.vectorize(swell)(t)
    return (y * (0.85 / np.abs(y).max())).astype(np.float32)


def write(y: np.ndarray, name: str) -> None:
    out = SFX / f"{name}.mp3"
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-",
         "-codec:a", "libmp3lame", "-b:a", "96k", str(out)],
        input=y.tobytes(), check=True)
    print(f"{out.relative_to(ROOT)}  {len(y) / RATE:.2f} s")


def main() -> None:
    # the dodge: up and back down, swelling quickly to a peak a third of the way in and fading smoothly to nothing
    arc = lambda k: np.sin(np.pi * k) ** 1.5
    write(whoosh(0.34, 7, lambda k: 400 + 1100 * arc(k), lambda k: 0.45, lambda k: 0.35 * arc(k),
                 lambda k: np.sin(np.pi * min(1.0, k) ** 0.6) ** 2), "dodge")
    # a Spray: a fast swell, then the band climbs and opens as the spray fans out, and the sound thins away
    write(whoosh(0.45, 11, lambda k: 600 + 1200 * k ** 0.7, lambda k: 0.3 + 0.6 * k, lambda k: 0.25 * k,
                 lambda k: min(1.0, k / 0.12) * (1 - k) ** 1.6), "shape-spray")


if __name__ == "__main__":
    main()
