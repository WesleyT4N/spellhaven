"""The forge's instruments: everything the synthesised music (synthmusic.py) and effects (synthsfx.py) are built from.

Nothing is recorded or sampled. A sound is sine waves, plucked strings (a burst of noise going round a delay line that
dulls it a little each time) and noise with parts of it filtered away, laid over each other and put in a room.
Needs numpy, and ffmpeg to write the files.
"""
import subprocess
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
RATE = 44100
TAU = 2 * np.pi
NAMES = {"C": 0, "C#": 1, "Db": 1, "D": 2, "D#": 3, "Eb": 3, "E": 4, "F": 5, "F#": 6, "Gb": 6, "G": 7, "G#": 8, "Ab": 8, "A": 9, "A#": 10, "Bb": 10, "B": 11}


def hz(note) -> float:
    """The pitch of a note: a name such as "F#4", or a MIDI number (A4 is 69 and 440 Hz)."""
    if isinstance(note, str):
        note = NAMES[note[:-1]] + 12 * (int(note[-1]) + 1)
    return 440.0 * 2 ** ((note - 69) / 12)


def times(seconds: float) -> np.ndarray:
    return np.arange(max(1, round(RATE * seconds))) / RATE


def rng(seed: int) -> np.random.Generator:
    return np.random.default_rng(seed)


def fade(y: np.ndarray, start: float = 0.002, end: float = 0.01) -> np.ndarray:
    """Ease both ends to silence, so that nothing clicks."""
    a, b = min(len(y) // 2, int(RATE * start)), min(len(y) // 2, int(RATE * end))
    if a:
        y[:a] *= np.linspace(0, 1, a)
    if b:
        y[-b:] *= np.linspace(1, 0, b)
    return y


def hump(t: np.ndarray, rise: float, fall: float) -> np.ndarray:
    """In over `rise` seconds, then dying away: a third as loud every `fall` seconds."""
    return np.minimum(1, t / max(rise, 1e-4)) * np.exp(-np.maximum(0, t - rise) / fall)


def band(y: np.ndarray, lo: float, hi: float, soft: float = 0.35) -> np.ndarray:
    """Keep what lies between two pitches; `soft` is how gently it falls off either side, in octaves times two."""
    f = np.maximum(np.fft.rfftfreq(len(y), 1 / RATE), 1)
    keep = 1 / (1 + (lo / f) ** (2 / soft)) / (1 + (f / hi) ** (2 / soft))
    return np.fft.irfft(np.fft.rfft(y) * keep, len(y))


def noise(seconds: float, lo: float, hi: float, seed: int = 1, soft: float = 0.35) -> np.ndarray:
    y = band(rng(seed).standard_normal(max(1, round(RATE * seconds))), lo, hi, soft)
    return y / (np.sqrt(np.mean(y ** 2)) + 1e-9) * 0.3


def sweep(seconds: float, a: float, b: float, q: float = 1.4, seed: int = 1, mid: float | None = None) -> np.ndarray:
    """Wind: noise whose pitch slides from `a` to `b` (by way of `mid`), cut into short overlapping pieces, each with its own filter."""
    n, size = round(RATE * seconds), 1024
    src, out, win = rng(seed).standard_normal(n + size * 2), np.zeros(n + size * 2), np.hanning(size)
    f = np.maximum(np.fft.rfftfreq(size, 1 / RATE), 1)
    for i in range(0, n + size, size // 2):
        k = min(1, i / n)
        at = a * (b / a) ** k if mid is None else (a * (mid / a) ** (k * 2) if k < 0.5 else mid * (b / mid) ** (k * 2 - 1))
        shape = np.exp(-(np.log2(f / at) * q) ** 2)
        out[i:i + size] += np.fft.irfft(np.fft.rfft(src[i:i + size] * win) * shape, size)
    y = out[size // 2:size // 2 + n]
    return y / (np.sqrt(np.mean(y ** 2)) + 1e-9) * 0.3


def tone(seconds: float, a: float, b: float | None = None, overtones=(1.0,), bend: float = 1.0, wobble: float = 0.0, speed: float = 6.0) -> np.ndarray:
    """A steady tone, sliding from `a` to `b` Hz (`bend` above 1 slides late, below 1 early)."""
    t = times(seconds)
    b = a if b is None else b
    f = a * (b / a) ** ((t / seconds) ** bend) * (1 + wobble * np.sin(TAU * speed * t))
    p = TAU * np.cumsum(f) / RATE
    return sum(g * np.sin(p * (i + 1)) for i, g in enumerate(overtones))


def thump(seconds: float, a: float, b: float, fall: float) -> np.ndarray:
    """A soft drum: a low tone that drops quickly in pitch as it dies."""
    t = times(seconds)
    f = b + (a - b) * np.exp(-t / (fall * 0.35))
    return np.sin(TAU * np.cumsum(f) / RATE) * hump(t, 0.002, fall)


def bell(pitch: float, seconds: float, bright: float = 1.0, fall: float = 0.5) -> np.ndarray:
    """A small bell or a music box: a pure tone with a few that do not quite fit it, the high ones gone first."""
    t, y = times(seconds), 0
    for ratio, gain, f in ((1, 1, 1), (2.01, 0.35 * bright, 0.6), (3.01, 0.22 * bright, 0.4), (4.17, 0.16 * bright, 0.25), (6.8, 0.08 * bright, 0.12)):
        if pitch * ratio < 9000:
            y = y + gain * np.sin(TAU * pitch * ratio * t) * np.exp(-t / (fall * f))
    return fade(y * np.minimum(1, t / 0.002), 0.001, 0.02)


def pluck(pitch: float, seconds: float, soft: float = 0.5, ring: float = 0.996, seed: int = 1) -> np.ndarray:
    """A plucked string. `soft` (0 to 1) is how much of its edge the finger takes off, `ring` how much each round keeps."""
    n, whole = round(RATE * seconds), RATE / pitch
    size = max(4, int(whole - 0.5))
    line = rng(seed + int(pitch)).uniform(-1, 1, size)
    for _ in range(1 + int(soft * 6)):
        line = (line + np.roll(line, 1)) / 2
    line -= line.mean()
    out = np.empty(n + size)
    out[:size] = line
    # a whole round at a time: each is the last one, averaged with itself a step back
    at = size
    while at < n + size:
        prev = out[at - size:at]
        before = np.concatenate(([out[at - size - 1] if at > size else 0.0], prev[:-1]))
        cur = ring * 0.5 * (prev + before)
        k = min(size, n + size - at)
        out[at:at + k] = cur[:k]
        at += size
    y = out[size:]
    # the delay is a whole number of samples: stretched to be in tune
    real = RATE / (size + 0.5)
    y = np.interp(np.arange(n) * pitch / real, np.arange(n), y, right=0.0)
    return fade(y / (np.abs(y).max() + 1e-9), 0.001, 0.03)


def flute(pitch: float, seconds: float, breath: float = 0.07, seed: int = 1, reedy: float = 0.0) -> np.ndarray:
    """A wooden flute (or, `reedy`, something nearer a clarinet): soft in, a slow waver once it has settled, some air."""
    t = times(seconds + 0.12)
    waver = 1 + 0.0045 * np.sin(TAU * 5.1 * t) * np.clip((t - 0.18) / 0.3, 0, 1)
    p = TAU * np.cumsum(pitch * waver * (1 - 0.018 * np.exp(-t / 0.03))) / RATE
    y = np.sin(p) + (0.24 - 0.16 * reedy) * np.sin(2 * p) + (0.1 + 0.3 * reedy) * np.sin(3 * p) + 0.03 * np.sin(4 * p) + 0.12 * reedy * np.sin(5 * p)
    y += noise(seconds + 0.12, pitch * 0.9, pitch * 3, seed) * breath * 3
    env = np.minimum(1, t / 0.045) * np.where(t < seconds, 1, np.exp(-(t - seconds) / 0.035)) * (0.86 + 0.14 * np.exp(-t / 0.25))
    return fade(y * env, 0.002, 0.02)


def strings(pitch: float, seconds: float, rise: float = 0.35, bright: float = 1.0, seed: int = 1) -> np.ndarray:
    """A few players on one note, none quite in tune with the next, bowed in and let go slowly."""
    t = times(seconds + 0.5)
    y, r = np.zeros(len(t)), rng(seed)
    for cents in (-7, -2.5, 3, 8):
        p = TAU * np.cumsum(pitch * 2 ** (cents / 1200) * (1 + 0.002 * np.sin(TAU * r.uniform(4.2, 5.6) * t + r.uniform(0, 6)))) / RATE + r.uniform(0, 6)
        for k in range(1, 9):
            if pitch * k < 6000:
                y += np.sin(k * p) / k ** (1.7 - 0.5 * (bright - 1)) / 4
    env = np.minimum(1, t / rise) * np.where(t < seconds, 1, np.exp(-(t - seconds) / 0.16))
    return fade(y * env, 0.002, 0.05)


def piano(pitch: float, seconds: float, seed: int = 1) -> np.ndarray:
    """A soft felt piano."""
    t, y = times(max(seconds + 0.9, 1.6)), 0
    for k in range(1, 9):
        f = pitch * k * np.sqrt(1 + 0.0004 * k * k)
        if f < 7000:
            y = y + np.sin(TAU * f * t + k) * np.exp(-t / (1.5 / (1 + pitch / 700) / (0.6 + 0.4 * k))) / k ** 1.75
    knock = noise(len(t) / RATE, 90, 500, seed) * np.exp(-t / 0.02) * 0.4
    let_go = np.where(t < seconds, 1, np.exp(-(t - seconds) / 0.22))
    return fade((y + knock) * np.minimum(1, t / 0.004) * let_go, 0.001, 0.05)


def bass(pitch: float, seconds: float) -> np.ndarray:
    t = times(seconds + 0.12)
    y = np.sin(TAU * pitch * t) + 0.4 * np.sin(2 * TAU * pitch * t) * np.exp(-t / 0.3) + 0.12 * np.sin(3 * TAU * pitch * t) * np.exp(-t / 0.12)
    return fade(y * np.minimum(1, t / 0.008) * np.exp(-t / 1.1) * np.where(t < seconds, 1, np.exp(-(t - seconds) / 0.04)), 0.002, 0.03)


def room(y: np.ndarray, seconds: float, wet: float, seed: int = 9, dull: float = 4200, loop: bool = False) -> np.ndarray:
    """Put a sound (one side, or left and right) in a room that rings for `seconds`. With `loop` its tail goes round to its own start."""
    y = np.atleast_2d(y)
    n = int(RATE * seconds * 1.5)
    t = np.arange(n) / RATE
    size = y.shape[1] if loop else y.shape[1] + n
    out = np.zeros((y.shape[0], size))
    out[:, :y.shape[1]] = y
    spec = np.fft.rfft(out, axis=1)
    total = out.copy()
    for side in range(y.shape[0]):
        echo = band(rng(seed + side).standard_normal(n), 180, dull, 0.8) * np.exp(-t * 6.9 / seconds) * np.minimum(1, t / 0.012)
        echo /= np.sqrt(np.sum(echo ** 2))
        kernel = np.zeros(size)
        kernel[:min(n, size)] = echo[:min(n, size)]
        total[side] += np.fft.irfft(spec[side] * np.fft.rfft(kernel), size) * wet
    return total


def loudest(y: np.ndarray, window: float = 0.4) -> float:
    """How loud the loudest stretch of a sound is, in dB: what the ear goes by. A sound shorter than that is as loud as its part of it."""
    y = np.atleast_2d(y).mean(axis=0)
    n = int(RATE * window)
    p = np.concatenate(([0.0], np.cumsum(y ** 2)))
    best = (p[n:] - p[:-n]).max() / n if len(y) > n else p[-1] / n
    return float(10 * np.log10(best + 1e-12))


def read(path: Path) -> np.ndarray:
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)


def write(path: Path, y: np.ndarray, bitrate: str = "96k") -> None:
    y = np.atleast_2d(y)
    path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", str(y.shape[0]), "-i", "-", "-codec:a", "libmp3lame", "-b:a", bitrate, "-map_metadata", "-1", str(path)],
                   input=y.T.astype(np.float32).tobytes(), check=True)


def match(y: np.ndarray, db: float, peak: float = 0.89) -> np.ndarray:
    """As loud as `db`, its peaks rounded off rather than cut if they would go too high."""
    for _ in range(4):
        y = y * 10 ** ((db - loudest(y)) / 20)
        if np.abs(y).max() <= peak:
            break
        y = np.tanh(y / peak) * peak
    return y


def trim(y: np.ndarray, below: float = 46) -> np.ndarray:
    """Cut the end off once it has died away: `below` dB under the loudest point."""
    heard = np.flatnonzero(np.abs(y) > np.abs(y).max() * 10 ** (-below / 20))
    return y[:min(len(y), heard[-1] + RATE // 50)]
