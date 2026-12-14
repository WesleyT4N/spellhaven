#!/usr/bin/env python3
"""Make the villagers' babble: the little voiced syllables the talk box plays as a line types out.

    python3 scripts/babble.py        # or: npm run babble

Nothing is recorded or sampled. Each syllable is built from sine waves: a voice is a pitch and its overtones,
and the mouth shapes them by making the overtones near a few "formant" frequencies louder. A syllable starts with
the mouth nearly shut (the "m" or "b" of a mumble) and opens into one of five vowels over a few hundredths of a
second, with the pitch dipping a little at the end. There are four voices, which differ in pitch, in how big the
mouth is (formants higher or lower), in how bright the tone is and in how rough it is:

    warm    a mid, round voice             reedy   a thin, nasal one
    gruff   a low, rough, older one        bright  a small, light, young one
    soft    a woman's, gentle and breathy  clear   a woman's, firmer and cleaner

A woman's voice here is a higher pitch (around 215 to 230 Hz against 110 to 185), a smaller mouth (every formant
about a sixth higher) and, for `soft`, some breath: a little noise shaped by the same mouth.

That is 30 files in assets/audio/sfx/voice/, <voice>-<vowel>.mp3. assets/audio/voices.json says which villager
uses which voice, and how high and how fast; the game picks a vowel per letter (src/scenes/sound.ts).
Needs ffmpeg and numpy.
"""
import subprocess
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "audio" / "sfx" / "voice"
RATE = 44100
SECONDS = 0.11

# The first three formants of each vowel, in Hz, for a middling adult mouth.
VOWELS = {
    "a": (730, 1090, 2440),
    "e": (530, 1840, 2480),
    "i": (300, 2200, 2900),
    "o": (500, 900, 2400),
    "u": (330, 870, 2240),
}
# The mouth nearly shut: what every syllable opens from.
SHUT = (250, 800, 2200)

# pitch in Hz; mouth scales the formants; tilt is how fast overtones fade (bigger is duller);
# rough is how much the pitch wavers; nasal adds a fixed resonance and thins the vowel; breath mixes in air.
VOICES = {
    "warm": {"pitch": 185, "mouth": 1.0, "tilt": 1.5, "rough": 0.0, "nasal": 0.0},
    "gruff": {"pitch": 112, "mouth": 0.9, "tilt": 1.25, "rough": 0.035, "nasal": 0.0},
    "reedy": {"pitch": 150, "mouth": 1.05, "tilt": 1.1, "rough": 0.008, "nasal": 0.6},
    "bright": {"pitch": 262, "mouth": 1.18, "tilt": 1.6, "rough": 0.0, "nasal": 0.0},
    "soft": {"pitch": 215, "mouth": 1.17, "tilt": 1.75, "rough": 0.0, "nasal": 0.0, "breath": 0.22},
    "clear": {"pitch": 232, "mouth": 1.15, "tilt": 1.5, "rough": 0.0, "nasal": 0.0, "breath": 0.08},
}


def resonance(freq: np.ndarray, formants: tuple, mouth: float, nasal: float) -> np.ndarray:
    """How loud an overtone at each frequency comes out of a mouth with these formants."""
    out = np.zeros(len(freq))
    for i, f in enumerate(formants):
        width = 90 + 40 * i
        out += (1.0 / (1 + i * 0.8)) / (1 + ((freq - f * mouth) / width) ** 2)
    if nasal:
        out = out * (1 - 0.4 * nasal) + nasal * 0.8 / (1 + ((freq - 1000) / 70) ** 2)
    return out + 0.02


def syllable(voice: dict, vowel: tuple, seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    n = int(RATE * SECONDS)
    t = np.arange(n) / RATE
    # the pitch: a small rise as the mouth opens, a dip at the end, and a waver for a rough voice
    bend = 1 + 0.04 * np.sin(np.pi * np.minimum(1, t / 0.05)) - 0.06 * (t / SECONDS) ** 2
    waver = 1 + voice["rough"] * np.cumsum(rng.standard_normal(n)) / np.sqrt(n) * 3
    phase = 2 * np.pi * np.cumsum(voice["pitch"] * bend * waver) / RATE
    # the mouth opens over the first 30 ms
    open_ = np.clip(t / 0.03, 0, 1) ** 0.7
    count = int(5200 / voice["pitch"])
    k = np.arange(1, count + 1)
    freq = k * float(voice["pitch"])
    source = 1.0 / k ** voice["tilt"]
    shut = source * resonance(freq, SHUT, voice["mouth"], voice["nasal"]) * 0.5
    opened = source * resonance(freq, vowel, voice["mouth"], voice["nasal"])
    y = np.zeros(n)
    for i in range(count):
        y += ((1 - open_) * shut[i] + open_ * opened[i]) * np.sin(k[i] * phase)
    # a rough voice also crackles: every other pulse a little weaker
    if voice["rough"] > 0.02:
        y *= 1 - 0.25 * (0.5 + 0.5 * np.sign(np.sin(phase / 2)))
    # breath: noise through the open mouth, as loud as `breath` says beside the voice
    if voice.get("breath"):
        air = np.fft.rfft(rng.standard_normal(n))
        hz = np.fft.rfftfreq(n, 1 / RATE)
        air = np.fft.irfft(air * resonance(hz, vowel, voice["mouth"], 0.0) * (hz > 300), n)
        y += air * (voice["breath"] * np.sqrt(np.mean(y ** 2)) / np.sqrt(np.mean(air ** 2)))
    # loudness: quick in, a short hold, then away
    env = np.minimum(1, t / 0.012) * np.where(t < 0.05, 1.0, np.exp(-(t - 0.05) / 0.022))
    y *= env
    y[-int(RATE * 0.004):] *= np.linspace(1, 0, int(RATE * 0.004))
    return (y * (0.8 / np.abs(y).max())).astype(np.float32)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for vi, (name, voice) in enumerate(VOICES.items()):
        for wi, (vowel, formants) in enumerate(VOWELS.items()):
            y = syllable(voice, formants, vi * 10 + wi)
            path = OUT / f"{name}-{vowel}.mp3"
            subprocess.run(
                ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-",
                 "-codec:a", "libmp3lame", "-b:a", "96k", str(path)],
                input=y.tobytes(), check=True)
            print(f"{path.relative_to(ROOT)}  {len(y) / RATE:.2f} s")


if __name__ == "__main__":
    main()
