#!/usr/bin/env python3
"""Play the game's seven tracks from their scores below, on the instruments of synth.py.

    python3 scripts/synthmusic.py [track ...]        # or: npm run synth

A score is its chords, one a bar, and its tune, written as "note:beats" with a bar between two |. The rest (the bass,
the arpeggios, the drums) is worked out from the chords by each track's own arrangement. A track is exactly as long as
the one of the same name under assets/audio/music/, so assets/audio/music.json fits both; a loop's last notes ring on
into its start. They go to packs/sound/audio/music/.
"""
import json
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np

import synth as s

OUT = s.ROOT / "packs" / "sound" / "audio" / "music"
CHORDS = {"": (0, 4, 7), "m": (0, 3, 7), "7": (0, 4, 7, 10), "maj7": (0, 4, 7, 11), "m7": (0, 3, 7, 10)}


def chord(name: str) -> tuple[int, list[int]]:
    """A chord's bass note and its notes above C, as numbers: "Am", "F#m7", "D/F#"."""
    top, _, low = name.partition("/")
    root = top[:2] if top[1:2] in ("#", "b") else top[:1]
    base = s.NAMES[root]
    return s.NAMES[low] if low else base, [base + k for k in CHORDS[top[len(root):]]]


def near(pitch: int, about: int) -> int:
    """The same note in the octave closest to `about` (a MIDI number)."""
    return about + (pitch - about + 6) % 12 - 6


class Track:
    def __init__(self, bars: int, beats: int, seconds: float):
        self.beat = seconds / (bars * beats)
        self.beats, self.n = beats, int(round(seconds * s.RATE))
        self.dry, self.wet = np.zeros((2, self.n)), np.zeros((2, self.n))

    def play(self, y: np.ndarray, at: float, gain: float, pan: float = 0.0, wet: float = 0.5) -> None:
        """Lay a sound down `at` so many beats in. What runs over the end goes round to the start."""
        i = int(round(at * self.beat * s.RATE)) % self.n
        sides = np.array([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)]) * gain
        while len(y):
            k = min(len(y), self.n - i)
            for c in (0, 1):
                self.dry[c, i:i + k] += y[:k] * sides[c]
                self.wet[c, i:i + k] += y[:k] * sides[c] * wet
            y, i = y[k:], 0

    def tune(self, text: str, voice, gain: float, pan: float = 0.0, up: int = 0, wet: float = 0.6, hold: float = 0.94) -> None:
        for b, bar in enumerate(text.split("|")):
            at = b * self.beats
            for j, word in enumerate(bar.split()):
                name, _, length = word.partition(":")
                beats = float(length or 1)
                if name != "r":
                    y = voice(s.hz(name) * 2 ** up, beats * self.beat * hold, int(at * 7) + j)
                    # a tune breathes: the first beat of a bar leans in a little, and no two notes are the same
                    self.play(y, at + 0.012 * np.sin(at * 3.7), gain * (1.06 if j == 0 else 0.94 + 0.05 * np.sin(at * 5.1)), pan, wet)
                at += beats

    def done(self, ring: float, wet: float, db: float) -> np.ndarray:
        y = self.dry + (s.room(self.wet, ring, 1.0, loop=True) - self.wet) * wet
        y = np.stack([s.band(c, 32, 13000) for c in y])
        # evened out: loud moments are held down a little, slowly enough not to be heard
        level = np.sqrt(np.convolve((y ** 2).mean(axis=0), np.hanning(8192) / 4096, "same") + 1e-6)
        y = y * (np.median(level) / level) ** 0.35
        return s.match(y, db, 0.86)


pluck = lambda soft, ring: lambda f, d, seed: s.pluck(f, min(3.0, d + 1.6), soft, ring, seed)
flute = lambda f, d, seed: s.flute(f, d, seed=seed)
reed = lambda f, d, seed: s.flute(f, d, 0.05, seed, 0.8)
box = lambda f, d, seed: s.bell(f, min(3.2, d + 1.8), 0.7, 0.8)
keys = lambda f, d, seed: s.piano(f, d, seed)
bow = lambda f, d, seed: s.strings(f, d, 0.12, 1.1, seed)


def town_day(length: float) -> np.ndarray:
    chords = "G D/F# Em C G/B C Am D Em C G D Em C Am D G C D G".split()
    t = Track(20, 4, length)
    tune = """D5:1 B4:.5 D5:.5 G5:1.5 F#5:.5 | E5:.5 D5:.5 A4:1 D5:2 | E5:1 B4:.5 E5:.5 G5:1 E5:1 | D5:.5 C5:.5 G4:1 C5:1.5 D5:.5
      | B4:1 D5:1 G5:1 A5:.5 B5:.5 | A5:1 G5:.5 E5:.5 G5:2 | E5:.5 F#5:.5 G5:1 F#5:.5 E5:.5 C5:1 | D5:3 r:1
      | B5:1.5 A5:.5 G5:1 E5:1 | G5:1 E5:.5 D5:.5 C5:2 | D5:1 G5:.5 A5:.5 B5:1 G5:1 | A5:2.5 F#5:.5 D5:1 | E5:1 G5:1 B5:1.5 C6:.5 | B5:.5 A5:.5 G5:1 E5:2 | C5:.5 E5:.5 A5:1 G5:.5 F#5:.5 E5:1 | F#5:1 E5:.5 F#5:.5 D5:2
      | D5:1 B4:.5 D5:.5 G5:2 | E5:1 G5:.5 E5:.5 C5:2 | A4:.5 B4:.5 C5:.5 D5:.5 F#5:1 A5:1 | G5:3 r:1"""
    t.tune(tune, flute, 0.26, 0.12)
    t.tune("|" * 8 + "|".join(tune.split("|")[8:16]), box, 0.07, 0.4, 1)
    for b, name in enumerate(chords):
        low, notes = chord(name)
        up = [near(notes[i % 3], 60 + 5 * i) for i in range(4)]
        for i, k in enumerate((0, 2, 1, 3, 2, 1, 3, 1)):
            t.play(s.pluck(s.hz(up[k]), 1.8, 0.62, 0.995, b * 8 + i), b * 4 + i * 0.5 + (0.03 if i % 2 else 0), 0.15 if i % 4 == 0 else 0.105, -0.35 + 0.08 * k, 0.5)
        for at, k in ((0, 0), (2, 7), (3.5, 0)):
            t.play(s.bass(s.hz(near(low + k, 43)), t.beat * 0.9), b * 4 + at, 0.24 if at < 3 else 0.13, 0, 0.1)
        if 8 <= b < 16 or b == 18:
            for n in notes[:3]:
                t.play(s.strings(s.hz(near(n, 62)), t.beat * 3.8, 0.5, 0.8, b + n), b * 4, 0.045, 0.25, 0.8)
        for at in (0, 1.5, 2.5):
            t.play(s.thump(0.35, 170, 88, 0.09), b * 4 + at, 0.2 if at == 0 else 0.1, -0.1, 0.35)
        for i in range(8):
            t.play(s.noise(0.06, 4200, 9000, b * 8 + i) * np.exp(-s.times(0.06) / 0.014), b * 4 + i * 0.5, 0.075 if i % 2 else 0.04, 0.45, 0.3)
    return t.done(1.3, 0.32, -17)


def town_night(length: float) -> np.ndarray:
    chords = "D Bm G A D F#m G Gm Bm G D A G A D D".split()
    t = Track(16, 4, length)
    t.tune("""F#5:2 E5:1 D5:1 | D5:1 C#5:1 B4:2 | B4:1 D5:1 G5:2 | E5:3 r:1 | F#5:2 A5:1 F#5:1 | E5:1 C#5:1 A4:2 | B4:1 D5:1 G5:1 F#5:1 | D5:1 Bb4:1 G4:2
      | D5:2 F#5:1 B5:1 | A5:1 G5:1 D5:2 | F#5:2 D5:1 A4:1 | C#5:1 E5:1 A5:2 | B5:2 A5:1 G5:1 | F#5:1 E5:1 C#5:2 | D5:4 | r:4""", box, 0.2, 0.15, wet=0.9)
    t.tune("|" * 8 + "D5:4 | D5:4 | A4:4 | E5:4 | G5:4 | E5:4 | F#5:4 | r:4", flute, 0.07, -0.3, wet=0.9)
    for b, name in enumerate(chords):
        low, notes = chord(name)
        for i, k in enumerate((0, 1, 2, 3, 4, 3, 2, 1)):
            t.play(s.pluck(s.hz(near(notes[k % 3], 54) + 12 * (k // 3) + (12 if k % 3 and notes[k % 3] % 12 < notes[0] % 12 else 0)), 2.6, 0.85, 0.997, b * 8 + i), b * 4 + i * 0.5, 0.1, -0.3, 0.8)
        for n in notes:
            t.play(s.strings(s.hz(near(n, 59)), t.beat * 4, 0.9, 0.6, b + n), b * 4, 0.05, 0.1, 0.9)
        t.play(s.bass(s.hz(near(low, 40)), t.beat * 3.4), b * 4, 0.2, 0, 0.2)
    return t.done(2.6, 0.55, -19)


def forest(length: float) -> np.ndarray:
    chords = "Em Em D D C C Bm Bm Em G D A C D Em Em Am Em C G Am Em D D C D Em Em".split()
    t = Track(28, 3, length)
    t.tune("""B4:2 E5:1 | F#5:1 G5:1 F#5:1 | D5:3 | A4:2 D5:1 | E5:2 G5:1 | E5:1 D5:1 C5:1 | B4:3 | r:1 D5:1 F#5:1 | E5:2 B5:1 | A5:1 G5:1 D5:1 | F#5:2 E5:1 | C#5:1 D5:1 E5:1 | G5:2 E5:1 | F#5:1 D5:1 F#5:1
      | E5:3 | r:3 | C6:2 A5:1 | B5:2 G5:1 | G5:1 E5:1 C5:1 | D5:2 B4:1 | C5:1 E5:1 A5:1 | G5:2 E5:1 | F#5:1 E5:1 D5:1 | A4:3 | E5:2 G5:1 | F#5:1 E5:1 D5:1 | E5:3 | r:3""", lambda f, d, k: s.flute(f, d, 0.12, k), 0.24, 0.1, wet=0.9)
    for b, name in enumerate(chords):
        low, notes = chord(name)
        for i, k in enumerate((0, 2, 1, 2, 0, 2)):
            t.play(s.pluck(s.hz(near(notes[k], 57 + 4 * (i % 3))), 2.0, 0.7, 0.996, b * 6 + i), b * 3 + i * 0.5, 0.13 if i == 0 else 0.085, -0.4 + 0.1 * i, 0.7)
        t.play(s.bass(s.hz(near(low, 41)), t.beat * 2.5), b * 3, 0.2, 0, 0.2)
        if b >= 8:
            for n in notes:
                t.play(s.strings(s.hz(near(n, 64)), t.beat * 3, 0.7, 0.7, b + n), b * 3, 0.036, 0.35, 0.9)
        t.play(s.thump(0.5, 130, 70, 0.14), b * 3, 0.17, 0.1, 0.6)
        # a wood block, and now and then a bird a long way off
        if b % 2:
            t.play(s.tone(0.05, 900, 760) * np.exp(-s.times(0.05) / 0.012), b * 3 + 2, 0.07, 0.5, 0.9)
        if b % 7 == 3:
            for i in range(3):
                t.play(s.tone(0.09, 2500 - i * 130, 3100 - i * 160) * np.hanning(int(s.RATE * 0.09)), b * 3 + 1 + i * 0.22, 0.02, -0.7, 1.0)
    return t.done(2.2, 0.5, -18)


def defense_night(length: float) -> np.ndarray:
    chords = "Dm Dm Bb C Dm Dm Bb A Dm Dm Bb C Gm A Dm Dm F C Gm Dm F C Gm A Bb C Dm Dm Gm A A A".split()
    t = Track(32, 4, length)
    tune = """D5:1.5 E5:.5 F5:1 D5:1 | A5:3 G5:.5 F5:.5 | F5:1 D5:1 Bb4:2 | E5:1 G5:1 C5:2 | D5:1.5 E5:.5 F5:1 A5:1 | D6:3 C6:.5 A5:.5 | Bb5:1 A5:1 F5:1 D5:1 | E5:2 C#5:2
      | D5:1.5 E5:.5 F5:1 D5:1 | A5:3 G5:.5 F5:.5 | F5:1 D5:1 F5:1 Bb5:1 | G5:1 E5:1 C5:2 | Bb5:1.5 A5:.5 G5:1 D5:1 | E5:1 C#5:1 A4:2 | D5:4 | r:4
      | A5:2 C6:1 A5:1 | G5:2 E5:1 C5:1 | Bb5:1 A5:1 G5:1 F5:1 | D5:2 A4:1 D5:1 | A5:2 F5:1 A5:1 | C6:2 G5:1 E5:1 | D5:1 G5:1 Bb5:1 D6:1 | C#6:2 A5:2 | D6:2 Bb5:1 F5:1 | E5:1 G5:1 C6:2 | A5:1 F5:1 D5:2 | F5:1 E5:1 D5:2
      | Bb4:1 D5:1 G5:2 | A5:1 G5:1 E5:1 C#5:1 | A4:4 | r:4"""
    t.tune(tune, bow, 0.17, 0.15, wet=0.6)
    t.tune(tune, reed, 0.1, -0.2, -1, wet=0.6)
    for b, name in enumerate(chords):
        low, notes = chord(name)
        for i in range(8):
            n = near(low, 41) + (0, 0, 12, 0, 0, 7, 12, 7)[i]
            y = s.strings(s.hz(n), t.beat * 0.28, 0.015, 1.3, b * 8 + i)
            t.play(y, b * 4 + i * 0.5, 0.21 if i % 4 == 0 else 0.13, -0.25, 0.25)
        t.play(s.bass(s.hz(near(low, 38)), t.beat * 1.8), b * 4, 0.24, 0, 0.1)
        t.play(s.bass(s.hz(near(low, 38)), t.beat * 1.4), b * 4 + 2.5, 0.18, 0, 0.1)
        for at, g in ((0, 0.42), (1.5, 0.22), (2, 0.3), (3.5, 0.24)):
            t.play(s.thump(0.5, 150, 52, 0.13), b * 4 + at, g, 0, 0.35)
        for at in (1, 3):
            y = s.noise(0.2, 250, 3600, b * 9 + at) * np.exp(-s.times(0.2) / 0.05)
            t.play(y, b * 4 + at, 0.24, 0.1, 0.5)
        for i in range(8):
            t.play(s.noise(0.05, 5000, 9500, b * 8 + i) * np.exp(-s.times(0.05) / 0.011), b * 4 + i * 0.5, 0.09 if i % 2 == 0 else 0.05, 0.5, 0.2)
        if b >= 16:
            for n in notes:
                t.play(s.strings(s.hz(near(n, 62)), t.beat * 3.7, 0.08, 1.0, b + n), b * 4, 0.055, 0.3, 0.7)
        if b % 8 == 7:
            for i in range(4):
                t.play(s.thump(0.35, 210 - i * 25, 90 - i * 8, 0.09), b * 4 + 3 + i * 0.25, 0.3, -0.4 + i * 0.25, 0.4)
    return t.done(1.2, 0.3, -16.5)


def title(length: float) -> np.ndarray:
    chords = "Fmaj7 Am Bb C Dm Am Bb C F Bb Gm F".split()
    t = Track(12, 4, length)
    t.tune("""A4:1 C5:1 F5:2 | E5:1.5 D5:.5 C5:2 | D5:1 F5:1 Bb5:1 A5:1 | G5:3 r:1 | F5:1 A5:1 D6:1.5 C6:.5 | C6:1 A5:1 E5:2 | D5:1 F5:1 A5:1 G5:1 | E5:3 C5:1 | F5:2 A5:1 C6:1 | D6:1 Bb5:1 F5:2 | G5:1 Bb5:1 E5:1 G5:1 | F5:4""", keys, 0.34, 0.08, wet=0.8, hold=1.4)
    t.tune("|" * 4 + "A5:4 | E5:4 | F5:4 | G5:4 | C6:4 | Bb5:4 | r:4 | A5:4", box, 0.06, 0.45, 1, wet=1.0)
    for b, name in enumerate(chords):
        low, notes = chord(name)
        for i, k in enumerate((0, 2, 4, 5, 6, 5, 4, 2)):
            n = notes[k % len(notes[:3])] + 12 * (k // 3)
            t.play(s.piano(s.hz(n + 36 + (12 if n + 36 < 45 else 0)), t.beat * 1.1, b * 8 + i), b * 4 + i * 0.5, 0.17 if i == 0 else 0.1, -0.2, 0.7)
        for n in notes:
            t.play(s.strings(s.hz(near(n, 60)), t.beat * 4, 1.0, 0.7, b + n), b * 4, 0.05, 0.2, 0.9)
        t.play(s.bass(s.hz(near(low, 40)), t.beat * 3.2), b * 4, 0.16, 0, 0.2)
    return t.done(2.8, 0.55, -18.5)


def home(length: float) -> np.ndarray:
    chords = "C G/B Am Em F C Dm G C E7 Am F C G C C".split()
    t = Track(16, 3, length)
    t.tune("""E5:2 G5:1 | D5:2 B4:1 | C5:1 E5:1 A5:1 | G5:3 | A5:1 F5:1 C5:1 | E5:2 C5:1 | D5:1 E5:1 F5:1 | G5:2 D5:1 | E5:2 C5:1 | E5:1 G#5:1 B5:1 | C6:2 A5:1 | A5:1 G5:1 F5:1 | G5:2 E5:1 | F5:1 D5:1 B4:1 | C5:3 | r:3""", reed, 0.2, 0.1, -1, wet=0.6)
    for b, name in enumerate(chords):
        low, notes = chord(name)
        t.play(s.bass(s.hz(near(low, 43)), t.beat * 0.95), b * 3, 0.24, -0.05, 0.15)
        for at in (1, 2):
            for i, n in enumerate(notes[:3]):
                t.play(s.pluck(s.hz(near(n, 62)), 1.5, 0.75, 0.995, b * 5 + i + at), b * 3 + at + i * 0.018, 0.1, -0.3, 0.45)
        if b % 2 == 0 and b >= 8:
            t.play(s.bell(s.hz(near(notes[1], 84)), 2.2, 0.5, 0.8), b * 3 + 2.5, 0.035, 0.45, 1.0)
        for n in notes[:3]:
            t.play(s.strings(s.hz(near(n, 57)), t.beat * 3, 0.6, 0.6, b + n), b * 3, 0.034, 0.25, 0.7)
    return t.done(1.1, 0.3, -18)


def mine(length: float) -> np.ndarray:
    chords = "Am Am F E Am C Dm E F G Am Am Dm F E E".split()
    t = Track(16, 4, length)
    low_box = lambda f, d, k: s.bell(f, min(3.4, d + 2.2), 1.1, 0.9)
    t.tune("""A4:1 C5:1 E5:2 | r:4 | F5:1 E5:1 C5:2 | B4:3 r:1 | E5:1 A5:1 G5:2 | E5:1 G5:1 C5:2 | D5:1 F5:1 A5:1 F5:1 | G#5:2 E5:2 | C6:2 A5:2 | B5:1 G5:1 D5:2 | E5:4 | r:4 | D5:1 F5:1 A5:2 | C5:1 F5:1 A5:2 | G#4:1 B4:1 E5:2 | r:4""", low_box, 0.17, 0.2, wet=1.2)
    r = s.rng(4)
    for b, name in enumerate(chords):
        low, notes = chord(name)
        t.play(s.strings(s.hz(near(low, 38)), t.beat * 4, 1.2, 0.7, b), b * 4, 0.16, 0, 0.6)
        for n in notes:
            t.play(s.strings(s.hz(near(n, 55)), t.beat * 4, 1.4, 0.5, b + n), b * 4, 0.045, 0.2 - 0.2 * (n % 3), 0.9)
        for at in (0, 2.5):
            t.play(s.pluck(s.hz(near(low, 45)), 2.4, 0.9, 0.997, b), b * 4 + at, 0.17, -0.3, 0.8)
        t.play(s.thump(0.9, 90, 44, 0.24), b * 4, 0.22, 0, 0.9)
        # drops falling somewhere in the dark
        for _ in range(2):
            f = r.uniform(1100, 2100)
            t.play(s.tone(0.07, f, f * 1.5) * s.hump(s.times(0.07), 0.002, 0.016), b * 4 + r.uniform(0, 4), 0.045, r.uniform(-0.8, 0.8), 1.6)
    return t.done(3.6, 0.7, -18.5)


TRACKS = {"town-day": town_day, "town-night": town_night, "forest": forest, "defense-night": defense_night, "title": title, "home": home, "mine": mine}


def make(name: str) -> str:
    row = json.loads((s.ROOT / "assets" / "audio" / "music.json").read_text())[name]
    start, end = row["loopStart"], row["loopEnd"]
    loop = TRACKS[name](end - start)
    n = loop.shape[1]
    # the file starts a little before the loop does, on the loop's own last second, so it can go round without a seam
    at = (np.arange(int((end + 0.4) * s.RATE)) - int(round(start * s.RATE))) % n
    y = loop[:, at]
    lead = int(s.RATE * start * 0.9)
    y[:, :lead] *= np.linspace(0, 1, lead) ** 2
    # as loud, three seconds at a time, as the track it stands in for, so that neither wins by being louder
    db = s.loudest(s.read(s.ROOT / "assets" / "audio" / "music" / f"{name}.mp3"), 3)
    y = y * 10 ** ((db - s.loudest(y, 3)) / 20)
    y = np.tanh(y / 0.95) * 0.95 if np.abs(y).max() > 0.95 else y
    s.write(OUT / f"{name}.mp3", y, "112k")
    return f"{name}: {end - start:.1f} s round, {s.loudest(y, 3):.1f} dB, peak {np.abs(y).max():.2f}"


if __name__ == "__main__":
    names = [n for n in sys.argv[1:] if n in TRACKS] or list(TRACKS)
    with ProcessPoolExecutor(3) as pool:
        for line in pool.map(make, names):
            print(line)
