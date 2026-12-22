#!/usr/bin/env python3
"""Make the sounds of the last mage's trail: the wrong spell landing on one of her old ones (echo-struck.mp3), the
right one undoing it (echo-free.mp3), and her seal in the mine taking hold again (seal-mend.mp3).

    python3 scripts/trailsfx.py     # or: npm run trailsfx

Nothing is recorded or generated. All three are glass-like tones, a few sine partials each, so they belong together:
a dull pair that sinks for "not that one", a rising run of five that opens out for a lesson undone, and a low chord
that swells and locks for the seal. Needs ffmpeg and numpy.
"""
import subprocess
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "audio" / "sfx"
RATE = 44100


def save(name: str, y: np.ndarray) -> None:
    n = len(y)
    y = y * np.minimum(1, np.arange(n) / (RATE * 0.002)) * np.minimum(1, (n - np.arange(n)) / (RATE * 0.06))
    y = (y * (0.8 / np.abs(y).max())).astype(np.float32)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-",
                    "-codec:a", "libmp3lame", "-b:a", "96k", str(OUT / f"{name}.mp3")], input=y.tobytes(), check=True)
    print(f"{name}.mp3  {n / RATE:.2f} s")


def glass(t: np.ndarray, at: float, hz: float, decay: float, bend: float = 0.0, attack: float = 0.004) -> np.ndarray:
    """A struck glass: the note, and two partials that do not quite line up with it, the high ones gone first."""
    u = np.maximum(0, t - at)
    y = np.zeros_like(t)
    for ratio, loud, fast in ((1.0, 1.0, 1.0), (2.01, 0.35, 1.7), (3.93, 0.16, 3.0)):
        y += loud * np.sin(2 * np.pi * hz * ratio * (u + bend * u * u)) * np.exp(-decay * fast * u)
    return y * np.minimum(1, u / attack) * (t >= at)


def time(seconds: float) -> np.ndarray:
    return np.arange(int(RATE * seconds)) / RATE


def main() -> None:
    t = time(0.5)
    save("echo-struck", glass(t, 0, 392, 11, -0.25) + 0.8 * glass(t, 0.09, 311, 12, -0.3))
    t = time(1.7)
    rng = np.random.default_rng(7)
    run = sum((0.7 + 0.08 * i) * glass(t, 0.075 * i, hz, 3.6) for i, hz in enumerate((523, 659, 784, 1047, 1319)))
    # air let out as it goes: soft noise, smoothed, swelling with the run and dying away after it
    air = np.convolve(rng.standard_normal(len(t)), np.ones(14) / 14, "same") * np.exp(-((t - 0.45) / 0.32) ** 2)
    save("echo-free", run + 0.9 * air)
    t = time(2.0)
    swell = np.minimum(1, t / 0.7) ** 2 * np.exp(-2.2 * np.maximum(0, t - 0.75))
    chord = sum(np.sin(2 * np.pi * hz * t + 0.6 * np.sin(2 * np.pi * 5 * t)) / (i + 1) for i, hz in enumerate((131, 196, 262, 392)))
    save("seal-mend", 0.8 * chord * swell + 0.9 * glass(t, 0.72, 262, 3.0) + 0.6 * glass(t, 0.72, 523, 3.4) + 0.4 * glass(t, 0.8, 784, 4))


if __name__ == "__main__":
    main()
