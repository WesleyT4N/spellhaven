#!/usr/bin/env python3
"""Make the living ground's sounds (src/game/land.ts): six short ones and the loop of a grass fire burning.

    python3 scripts/landsfx.py        # or: npm run landsfx

Nothing is recorded or generated. Each is built from noise heard through a band, and grains: a crackle is a few
hundredths of a second of noise dying away, a bubble a short sine whose pitch climbs, a pebble a dull knock.

    grass-catch    tall grass takes light: a soft swell of low air, then crackles thinning out
    grass-douse    water puts it out: a hiss that closes from bright to dull, with a few bubbles in it
    ash-bloom      flowers come up on watered ash: five small plucked notes climbing over a rustle of leaves
    earth-dig      a ditch opens: a low push and a spill of grit
    earth-fill     a ditch is filled in: two thumps of soil and what trickles after
    water-run      the first water comes down a ditch: a run of bubbles over a soft wash
    grass-fire     (assets/audio/ambience/) the fire itself: a low roar and crackles, six seconds that loop. Every
                   grain that runs past the end carries on at the start, so the end runs into the start

Needs ffmpeg and numpy.
"""
import subprocess
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
AUDIO = ROOT / "assets" / "audio"
RATE = 44100


def at(seconds: float) -> int:
    return int(RATE * seconds)


def band(rng: np.random.Generator, n: int, low: float, high: float) -> np.ndarray:
    """Noise between two frequencies, about 1 loud, that joins its own start (it is shaped whole)."""
    spectrum = np.fft.rfft(rng.standard_normal(n))
    freq = np.fft.rfftfreq(n, 1 / RATE)
    spectrum *= 1 / (1 + (low / np.maximum(freq, 1)) ** 4) / (1 + (freq / high) ** 4)
    y = np.fft.irfft(spectrum, n)
    return y / (y.std() * 3)


def add(y: np.ndarray, grain: np.ndarray, start: float) -> None:
    """Lay a grain into a sound; what runs past the end goes round to the start."""
    i = (at(start) + np.arange(len(grain))) % len(y)
    np.add.at(y, i, grain)


def swell(n: int, rise: float, fall: float) -> np.ndarray:
    """Up over `rise` seconds, then dying away with a time of `fall` seconds, and to nothing by the end."""
    t = np.arange(n) / RATE
    return np.minimum(1, t / rise) * np.exp(-np.maximum(0, t - rise) / fall) * np.minimum(1, (n - np.arange(n)) / at(0.03))


def crackle(rng: np.random.Generator) -> np.ndarray:
    """One snap of a burning stalk."""
    long = rng.uniform(0.004, 0.022)
    n = at(long * 5)
    top = rng.uniform(2200, 7000)
    return band(rng, n, top * 0.35, top) * np.exp(-np.arange(n) / at(long)) * rng.uniform(0.25, 1) ** 2


def bubble(rng: np.random.Generator, pitch: float) -> np.ndarray:
    """One bubble: a short sine whose pitch climbs as it closes."""
    n = at(rng.uniform(0.035, 0.08))
    t = np.arange(n) / n
    turn = np.cumsum(pitch * (1 + 0.7 * t ** 2)) * 2 * np.pi / RATE
    return np.sin(turn) * np.sin(np.pi * t ** 0.5) ** 2


def pebble(rng: np.random.Generator) -> np.ndarray:
    """One bit of grit landing."""
    long = rng.uniform(0.003, 0.012)
    n = at(long * 5)
    top = rng.uniform(700, 2600)
    return band(rng, n, top * 0.5, top) * np.exp(-np.arange(n) / at(long)) * rng.uniform(0.2, 1) ** 2


def thump(seconds: float, start: float, end: float) -> np.ndarray:
    """A soft low knock whose pitch falls."""
    n = at(seconds)
    t = np.arange(n) / n
    return np.sin(np.cumsum(start + (end - start) * t ** 0.5) * 2 * np.pi / RATE) * np.exp(-t * 5) * np.minimum(1, np.arange(n) / at(0.004))


def catch() -> np.ndarray:
    rng = np.random.default_rng(3)
    n = at(0.85)
    y = band(rng, n, 90, 700) * swell(n, 0.09, 0.16) * 1.1
    y += band(rng, n, 600, 2600) * swell(n, 0.12, 0.12) * 0.35
    for _ in range(26):
        add(y, crackle(rng) * 0.6, 0.05 + 0.6 * rng.uniform() ** 1.5)
    return y


def douse() -> np.ndarray:
    rng = np.random.default_rng(5)
    n = at(0.9)
    bright, dull = band(rng, n, 2500, 8000), band(rng, n, 500, 2400)
    k = np.arange(n) / n
    y = (bright * (1 - k) ** 2 * 0.8 + dull * (0.3 + 0.5 * k)) * swell(n, 0.03, 0.24)
    for _ in range(7):
        add(y, bubble(rng, rng.uniform(350, 800)) * 0.25, rng.uniform(0.05, 0.5))
    return y


def bloom() -> np.ndarray:
    rng = np.random.default_rng(8)
    n = at(1.0)
    y = band(rng, n, 1800, 6000) * swell(n, 0.12, 0.2) * 0.16
    # a five-note scale with nothing sour in it, G to E
    for k, pitch in enumerate([783.99, 880.0, 1046.5, 1174.66, 1318.51]):
        long = at(0.38)
        t = np.arange(long) / RATE
        note = (np.sin(2 * np.pi * pitch * t) + 0.3 * np.sin(4 * np.pi * pitch * t) * np.exp(-t * 18)) * np.exp(-t * 10) * np.minimum(1, t / 0.006) * np.minimum(1, (0.38 - t) / 0.04)
        add(y, note * (0.5 - 0.04 * k), 0.04 + 0.085 * k)
    return y


def dig() -> np.ndarray:
    rng = np.random.default_rng(13)
    n = at(0.55)
    y = band(rng, n, 150, 1700) * swell(n, 0.03, 0.09) * 1.3
    add(y, thump(0.22, 150, 80) * 0.5, 0.0)
    for _ in range(46):
        add(y, pebble(rng) * 0.55, 0.03 + 0.38 * rng.uniform() ** 1.4)
    return y


def fill() -> np.ndarray:
    rng = np.random.default_rng(17)
    n = at(0.65)
    y = np.zeros(n)
    for start, loud in ((0.0, 1.0), (0.13, 0.7)):
        add(y, thump(0.2, 140, 75) * loud * 0.55, start)
        m = at(0.16)
        add(y, band(rng, m, 150, 1300) * swell(m, 0.01, 0.045) * loud * 1.2, start)
    for _ in range(24):
        add(y, pebble(rng) * 0.3, 0.16 + 0.32 * rng.uniform())
    return y


def run() -> np.ndarray:
    rng = np.random.default_rng(21)
    n = at(1.2)
    k = np.arange(n) / n
    y = band(rng, n, 500, 2200) * np.sin(np.pi * k ** 0.6) ** 2 * 0.28
    for _ in range(34):
        add(y, bubble(rng, rng.uniform(320, 1150)) * rng.uniform(0.12, 0.5), rng.uniform(0.02, 1.05))
    return y


def fire() -> np.ndarray:
    rng = np.random.default_rng(34)
    n = at(6.0)
    t = np.arange(n) / n
    # the roar breathes in whole turns of the loop, so it is as loud at the end as at the start
    breath = 1 + 0.22 * np.sin(2 * np.pi * 3 * t) + 0.14 * np.sin(2 * np.pi * 7 * t + 1)
    y = band(rng, n, 70, 420) * breath * 0.55 + band(rng, n, 500, 2400) * breath * 0.1
    for _ in range(230):
        add(y, crackle(rng) * 0.7, rng.uniform(0, 6))
    return y


def write(y: np.ndarray, out: Path, peak: float = 0.85) -> None:
    y = (y * (peak / np.abs(y).max())).astype(np.float32)
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-",
         "-codec:a", "libmp3lame", "-b:a", "96k", str(out)],
        input=y.tobytes(), check=True)
    spectrum = np.abs(np.fft.rfft(y)) ** 2
    centre = (np.fft.rfftfreq(len(y), 1 / RATE) * spectrum).sum() / spectrum.sum()
    print(f"{out.relative_to(ROOT)}  {len(y) / RATE:.2f} s  loud {20 * np.log10(np.sqrt((y ** 2).mean())):.1f} dB  centre {centre:.0f} Hz")


def main() -> None:
    for name, make in (("grass-catch", catch), ("grass-douse", douse), ("ash-bloom", bloom), ("earth-dig", dig),
                       ("earth-fill", fill), ("water-run", run)):
        y = make()
        y[-at(0.03):] *= np.linspace(1, 0, at(0.03))
        write(y, AUDIO / "sfx" / f"{name}.mp3")
    write(fire(), AUDIO / "ambience" / "grass-fire.mp3")


if __name__ == "__main__":
    main()
