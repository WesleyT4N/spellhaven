#!/usr/bin/env python3
"""Make the forest monsters' attack sounds, one each, played as the monster strikes:

    assets/audio/sfx/imp-lunge.mp3      the Bramble Imp's lunge: a quick rising swish with a dry scratch at its end
    assets/audio/sfx/capling-spit.mp3   the Capling's spit: a wet pop that drops in pitch, with a puff of air
    assets/audio/sfx/shade-slam.mp3     the Lantern Shade's slam: a low thud that sinks, with a crunch on top

    python3 scripts/attacksfx.py        # or: npm run attacksfx

Nothing is recorded. Each is built from noise and a few sine tones, like the dodge whoosh (scripts/whoosh.py)
and the Shell Crab's sounds (scripts/clink.py). Needs ffmpeg and numpy.
"""
import subprocess
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SFX = ROOT / "assets" / "audio" / "sfx"
RATE = 44100
FRAME, HOP = 1024, 256


def save(y: np.ndarray, name: str) -> None:
    y = (y * (0.85 / np.abs(y).max())).astype(np.float32)
    out = SFX / f"{name}.mp3"
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-",
         "-codec:a", "libmp3lame", "-b:a", "96k", str(out)],
        input=y.tobytes(), check=True)
    print(f"{out.relative_to(ROOT)}  {len(y) / RATE:.2f} s")


def swept_noise(rng: np.random.Generator, seconds: float, centre, width: float) -> np.ndarray:
    """Noise heard through a band whose middle moves: `centre(k)` gives it in Hz for k from 0 to 1."""
    n = int(RATE * seconds)
    noise = rng.standard_normal(n + FRAME)
    window = np.hanning(FRAME)
    freq = np.fft.rfftfreq(FRAME, 1 / RATE)
    out = np.zeros(n + FRAME)
    for start in range(0, n, HOP):
        c = centre(start / n)
        shape = (freq > 100) / (1 + ((freq - c) / (c * width)) ** 2)
        out[start:start + FRAME] += np.fft.irfft(np.fft.rfft(noise[start:start + FRAME] * window) * shape) * window
    return out[:n]


def tone(t: np.ndarray, hz0: float, hz1: float, seconds: float) -> np.ndarray:
    """A sine sliding from hz0 to hz1 over `seconds` and holding hz1 after."""
    k = np.minimum(1, t / seconds)
    hz = hz0 + (hz1 - hz0) * k
    return np.sin(2 * np.pi * np.cumsum(hz) / RATE)


def imp_lunge() -> None:
    rng = np.random.default_rng(31)
    seconds = 0.2
    y = swept_noise(rng, seconds, lambda k: 700 + 2600 * k ** 1.5, 0.4)
    t = np.arange(len(y)) / RATE
    y *= np.sin(np.pi * np.minimum(1, t / seconds) ** 1.6) ** 2      # swells late, like something arriving
    scratch = swept_noise(rng, seconds, lambda k: 4200, 0.25) * np.exp(-90 * np.maximum(0, t - 0.13)) * (t >= 0.13)
    save(y / np.abs(y).max() + 0.45 * scratch / np.abs(scratch).max(), "imp-lunge")


def capling_spit() -> None:
    rng = np.random.default_rng(37)
    seconds = 0.16
    n = int(RATE * seconds)
    t = np.arange(n) / RATE
    pop = tone(t, 950, 260, 0.07) * np.exp(-38 * t)
    puff = swept_noise(rng, seconds, lambda k: 1800 - 900 * k, 0.6) * np.exp(-30 * t)
    y = pop + 0.5 * puff / np.abs(puff).max()
    y *= np.minimum(1, t / 0.002) * np.minimum(1, (seconds - t) / 0.02)
    save(y, "capling-spit")


def shade_slam() -> None:
    rng = np.random.default_rng(41)
    seconds = 0.5
    n = int(RATE * seconds)
    t = np.arange(n) / RATE
    thud = tone(t, 110, 42, 0.18) * np.exp(-9 * t) + 0.5 * tone(t, 170, 70, 0.12) * np.exp(-16 * t)
    crunch = swept_noise(rng, seconds, lambda k: 900 - 600 * k, 0.9) * np.exp(-26 * t)
    y = thud + 0.55 * crunch / np.abs(crunch).max()
    y *= np.minimum(1, t / 0.002) * np.minimum(1, (seconds - t) / 0.05)
    save(y, "shade-slam")


if __name__ == "__main__":
    imp_lunge()
    capling_spit()
    shade_slam()
