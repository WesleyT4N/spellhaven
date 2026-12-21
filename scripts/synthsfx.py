#!/usr/bin/env python3
"""Make the game's sound effects, and the hearth's crackle, from the instruments of synth.py.

    python3 scripts/synthsfx.py [name ...]        # or: npm run synth

Each effect below is a few layers laid over each other: what is hit (a thump, a knock, a clink), what it is made of (a
band of noise) and what the magic in it does (a bell, a slide). It is made as loud as the file of the same name under
assets/audio/sfx/, so that the volumes in assets/audio/sounds.json fit both. The menus' sounds are kept low and soft.
They go to packs/sound/audio/. The villagers' voices are not here: scripts/babble.py already synthesises those.
"""
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np

import synth as s

SRC = s.ROOT / "assets" / "audio"
OUT = s.ROOT / "packs" / "sound" / "audio"


def mix(*layers) -> np.ndarray:
    """Lay sounds over each other: (when in seconds, how loud, sound)."""
    out = np.zeros(max(round(at * s.RATE) + len(y) for at, _, y in layers))
    for at, gain, y in layers:
        i = round(at * s.RATE)
        out[i:i + len(y)] += y * gain
    return out


def puff(seconds, lo, hi, rise, fall, seed=1):
    """A burst of air, dust or spray."""
    return s.noise(seconds, lo, hi, seed) * 3 * s.hump(s.times(seconds), rise, fall)


def wind(seconds, a, b, mid=None, rise=0.3, seed=1, q=1.4):
    """A gust that swells for `rise` of its length and sinks for the rest."""
    k = np.linspace(0, 1, round(s.RATE * seconds))
    swell = np.where(k < rise, np.sin(k / rise * np.pi / 2) ** 2, np.cos((k - rise) / (1 - rise) * np.pi / 2) ** 2)
    return s.sweep(seconds, a, b, q, seed, mid) * 3 * swell


def slide(seconds, a, b, rise, fall, overtones=(1, 0.3, 0.1), bend=1.0, wobble=0.0, speed=6.0):
    return s.tone(seconds, a, b, overtones, bend, wobble, speed) * s.hump(s.times(seconds), rise, fall) * 0.8


def knock(pitch, fall=0.04, seconds=0.2):
    """Wood: three tones that do not belong together, gone at once."""
    t = s.times(seconds)
    return sum(g * np.sin(s.TAU * pitch * r * t) * np.exp(-t / (fall * f)) for r, g, f in ((1, 1, 1), (2.57, 0.5, 0.6), (4.6, 0.22, 0.35))) * np.minimum(1, t / 0.001)


def clink(pitch, fall=0.15, seconds=0.5):
    """Metal or stone struck: high tones out of tune with each other."""
    t = s.times(seconds)
    return sum(g * np.sin(s.TAU * pitch * r * t + r) * np.exp(-t / (fall * f)) for r, g, f in ((1, 1, 1), (1.51, 0.6, 0.8), (2.33, 0.45, 0.5), (3.18, 0.25, 0.35))) * np.minimum(1, t / 0.001) * 0.6


def crackle(seconds, count, lo, hi, seed=1, fade=1.0):
    """Many small snaps, thinning out if `fade` is over 1: twigs, embers, gravel."""
    r, layers = s.rng(seed), [(0, 0, np.zeros(round(s.RATE * seconds)))]
    for _ in range(count):
        at = seconds * r.uniform(0, 1) ** fade * 0.92
        size = r.uniform(0.2, 1) ** 2
        layers.append((at, size, puff(0.03, lo * r.uniform(0.7, 1.4), hi * r.uniform(0.6, 1.2), 0.0005, r.uniform(0.002, 0.007), int(r.integers(1e6)))))
    return mix(*layers)[:round(s.RATE * seconds)]


def drops(seconds, count, lo, hi, seed=1, size=0.05):
    """Bubbles and drips: tiny tones that chirp upwards."""
    r, layers = s.rng(seed), [(0, 0, np.zeros(round(s.RATE * seconds)))]
    for _ in range(count):
        f, d = r.uniform(lo, hi), size * r.uniform(0.7, 1.4)
        layers.append((r.uniform(0, max(0.001, seconds - d * 1.2)), r.uniform(0.3, 1), slide(d, f, f * r.uniform(1.3, 2), 0.003, d * 0.35, (1, 0.1))))
    return mix(*layers)[:round(s.RATE * seconds)]


def chime(notes, gap, pitch_bright=0.7, fall=0.35, ring=0.9):
    """A little run of bells."""
    return mix(*((i * gap, 0.8, s.bell(s.hz(n), ring, pitch_bright, fall)) for i, n in enumerate(notes)))


def harp(notes, gap, ring=1.0, soft=0.5):
    return mix(*((i * gap, 0.8, s.pluck(s.hz(n), ring, soft, 0.996, i + 1)) for i, n in enumerate(notes)))


def chord(notes, seconds, rise=0.08, bright=1.0):
    return mix(*((0, 0.35, s.strings(s.hz(n), seconds, rise, bright, i + 1)) for i, n in enumerate(notes)))


def horn(notes, seconds, rise=0.06):
    """A low brass call: many overtones that open up as it swells."""
    t = s.times(seconds)
    swell = np.minimum(1, t / rise) * np.minimum(1, (seconds - t) / 0.25)
    y = 0
    for n in notes:
        f = s.hz(n) * (1 + 0.004 * np.sin(s.TAU * 5 * t) * np.minimum(1, t / 0.4))
        p = s.TAU * np.cumsum(f) / s.RATE
        y = y + sum(np.sin(k * p) / k * swell ** (0.6 + k * 0.35) for k in range(1, 9))
    return y * 0.4


def growl(seconds, a, b, rate, rise, fall, seed=1):
    """A creature's throat: a rough low tone chopped by its own breath."""
    t = s.times(seconds)
    y = s.tone(seconds, a, b, (1, 0.8, 0.6, 0.45, 0.35, 0.2, 0.12), wobble=0.04, speed=rate * 0.37)
    rough = 0.55 + 0.45 * np.sin(s.TAU * rate * t + 0.8 * np.sin(s.TAU * rate * 0.31 * t))
    return (y * 0.4 + s.noise(seconds, a * 2, a * 9, seed)) * rough * s.hump(t, rise, fall)


def hall(y, seconds=0.7, wet=0.3):
    return s.room(y, seconds, wet)[0]


def step(low, lo, hi, dust, weight=0.6, seed=1):
    """A footstep: the heel, then the sole."""
    return mix((0, weight, s.thump(0.12, low * 1.5, low, 0.03)), (0.005, dust, puff(0.12, lo, hi, 0.004, 0.02, seed)), (0.06, dust * 0.6, puff(0.12, lo * 1.2, hi, 0.006, 0.025, seed + 1)))


t, th = s.times, s.thump

SOUNDS = {
    # --- casting and spells ---
    "cast-charge": lambda: hall(mix((0, 0.5, slide(0.6, 180, 520, 0.4, 0.12, (1, 0.4, 0.15), 1.4, 0.02, 11)), (0, 0.5, wind(0.6, 300, 1800, rise=0.8)), (0.3, 0.2, s.bell(s.hz("A5"), 0.4, 0.5, 0.15)))),
    "spell-fire": lambda: mix((0, 0.9, wind(0.8, 250, 500, 1100, 0.18, 3)), (0, 0.8, th(0.5, 150, 52, 0.12)), (0.05, 0.5, crackle(0.75, 34, 900, 4200, 5, 1.6))),
    "spell-water": lambda: mix((0, 0.7, wind(0.7, 500, 700, 2200, 0.2, 7)), (0, 0.6, slide(0.3, 220, 520, 0.01, 0.1)), (0.08, 0.6, drops(0.7, 13, 420, 1300, 3))),
    "spell-earth": lambda: mix((0, 1, th(0.6, 130, 42, 0.16)), (0.01, 0.7, puff(0.6, 90, 700, 0.005, 0.14, 4)), (0.05, 0.6, crackle(0.65, 26, 250, 1500, 8, 1.5))),
    "spell-wind": lambda: mix((0, 1, wind(0.75, 350, 500, 1900, 0.35, 2, 1.9)), (0.04, 0.4, wind(0.65, 900, 1200, 3200, 0.4, 5, 2.6))),
    "spell-heal": lambda: hall(mix((0, 0.6, chime(("E5", "G5", "B5", "E6"), 0.09, 0.5, 0.3, 0.8)), (0, 0.35, chord(("E4", "B4"), 0.6, 0.2))), 1.0, 0.4),
    "shape-bolt": lambda: mix((0, 0.8, wind(0.36, 1400, 420, rise=0.12, seed=4)), (0, 0.5, slide(0.2, 420, 190, 0.004, 0.06))),
    "shape-spray": lambda: mix((0, 0.9, wind(0.46, 1200, 1900, 2600, 0.3, 6, 1.1)), (0, 0.3, puff(0.4, 300, 900, 0.03, 0.12))),
    "shape-ring": lambda: hall(mix((0, 0.8, wind(0.6, 260, 800, 1500, 0.4, 8, 2.2)), (0, 0.45, slide(0.6, 160, 320, 0.12, 0.2, (1, 0.35), 1, 0.03, 9)))),
    "wall-rise": lambda: mix((0, 0.8, growl(0.6, 46, 78, 23, 0.25, 0.2, 2)), (0, 0.7, crackle(0.6, 30, 200, 1300, 3)), (0.4, 1, th(0.25, 120, 50, 0.07))),
    "wall-bank": lambda: mix((0, 0.8, puff(0.75, 200, 1800, 0.2, 0.2, 3)), (0.15, 0.8, th(0.5, 110, 45, 0.14)), (0.1, 0.4, crackle(0.65, 20, 300, 1600, 6))),
    "wall-fall": lambda: mix((0, 0.9, crackle(0.7, 40, 180, 1200, 9, 1.4)), (0.02, 0.8, th(0.4, 100, 44, 0.12)), (0.18, 0.6, th(0.4, 80, 40, 0.1)), (0, 0.4, puff(0.6, 120, 700, 0.03, 0.18))),
    "brambles-burn": lambda: mix((0, 0.6, wind(1.4, 250, 350, 800, 0.25, 3)), (0, 0.9, crackle(1.4, 80, 900, 5000, 4, 1.3)), (0, 0.4, th(0.4, 120, 50, 0.1))),
    # --- what spells do to each other ---
    "react-steam": lambda: mix((0, 0.9, puff(0.5, 1500, 7000, 0.02, 0.14, 2)), (0, 0.4, th(0.2, 130, 60, 0.05))),
    "react-douse": lambda: mix((0, 0.7, puff(0.5, 900, 5000, 0.005, 0.1, 3)), (0, 0.6, slide(0.25, 420, 160, 0.004, 0.07)), (0.1, 0.4, drops(0.4, 6, 400, 1000, 4))),
    "react-smother": lambda: mix((0, 1, th(0.3, 110, 48, 0.09)), (0, 0.8, puff(0.45, 120, 900, 0.004, 0.09, 5))),
    "react-fan": lambda: mix((0, 0.9, wind(1.0, 300, 420, 1300, 0.4, 5)), (0.1, 0.6, crackle(0.9, 36, 900, 4200, 7)), (0.05, 0.5, th(0.5, 100, 48, 0.16))),
    "react-mud": lambda: mix((0, 0.9, slide(0.2, 260, 90, 0.004, 0.06, (1, 0.5, 0.3))), (0.03, 0.8, puff(0.3, 200, 1100, 0.01, 0.06, 4)), (0.16, 0.5, slide(0.16, 130, 260, 0.01, 0.05, (1, 0.4)))),
    "react-bake": lambda: mix((0, 0.8, crackle(0.7, 26, 600, 2600, 2, 0.7)), (0, 0.4, wind(0.7, 300, 260, 600, 0.4)), (0.5, 0.7, clink(620, 0.05, 0.2))),
    "react-catch": lambda: mix((0, 0.9, wind(0.75, 180, 700, 900, 0.3, 4)), (0, 0.6, th(0.4, 140, 55, 0.1)), (0.1, 0.6, crackle(0.65, 28, 900, 4500, 9))),
    "react-dry": lambda: mix((0, 0.9, wind(0.46, 500, 1400, rise=0.5, seed=6)), (0.1, 0.4, crackle(0.35, 12, 700, 2600, 3))),
    "react-wash": lambda: mix((0, 0.9, wind(0.92, 450, 380, 1500, 0.3, 8, 1.1)), (0.1, 0.6, drops(0.8, 14, 350, 1100, 6))),
    "burn-tick": lambda: mix((0, 0.8, crackle(0.18, 7, 1100, 4800, 5)), (0, 0.4, puff(0.18, 300, 1200, 0.01, 0.04))),
    "burn-out": lambda: mix((0, 0.8, puff(0.85, 900, 5000, 0.02, 0.22, 7)), (0, 0.4, slide(0.4, 300, 110, 0.01, 0.12))),
    "bake-break": lambda: mix((0, 0.8, clink(430, 0.06, 0.3)), (0, 0.9, crackle(0.45, 26, 350, 2400, 6, 1.7)), (0, 0.7, th(0.2, 160, 60, 0.05))),
    "lantern-out": lambda: mix((0, 0.8, wind(0.5, 900, 260, rise=0.15, seed=4)), (0, 0.4, slide(0.35, 330, 160, 0.01, 0.1))),
    "lantern-relit": lambda: hall(mix((0, 0.7, wind(0.4, 260, 800, rise=0.4)), (0.12, 0.6, chime(("A4", "E5", "A5"), 0.08, 0.5, 0.25, 0.7)), (0.1, 0.3, crackle(0.5, 12, 900, 3800, 3)))),
    "crop-grow": lambda: mix((0, 0.7, slide(0.4, 180, 620, 0.1, 0.12, (1, 0.25), 0.8)), (0.05, 0.5, crackle(0.4, 16, 500, 2400, 4)), (0.3, 0.4, s.bell(s.hz("E5"), 0.22, 0.4, 0.1))),
    "moat-churn": lambda: mix((0, 0.8, wind(0.9, 250, 300, 900, 0.4, 3, 1.1)), (0, 0.7, drops(0.9, 24, 180, 620, 7, 0.08))),
    "moat-dry": lambda: mix((0, 0.8, puff(0.95, 700, 4500, 0.15, 0.25, 4)), (0, 0.6, drops(0.6, 9, 300, 700, 8))),
    "state-soak": lambda: mix((0, 0.8, puff(0.35, 400, 2600, 0.006, 0.07, 5)), (0.05, 0.6, drops(0.34, 7, 400, 1100, 3))),
    "impact-fire": lambda: mix((0, 1, th(0.5, 190, 48, 0.12)), (0, 0.8, puff(0.6, 200, 1900, 0.003, 0.11, 6)), (0.06, 0.5, crackle(0.5, 24, 900, 4600, 8, 1.6))),
    "fizzle": lambda: mix((0, 0.7, slide(0.5, 340, 120, 0.01, 0.16, (1, 0.4, 0.2), 1, 0.06, 17)), (0, 0.5, puff(0.45, 800, 3600, 0.02, 0.1, 9))),
    # --- hits, and the mage ---
    "hit": lambda: mix((0, 1, th(0.3, 210, 62, 0.07)), (0, 0.8, puff(0.3, 300, 2200, 0.001, 0.04, 2)), (0, 0.4, knock(320, 0.04))),
    "hit-weak": lambda: mix((0, 1, th(0.35, 240, 58, 0.09)), (0, 0.9, puff(0.35, 300, 2800, 0.001, 0.05, 3)), (0.02, 0.6, clink(740, 0.12, 0.5)), (0.07, 0.4, s.bell(s.hz("E5"), 0.4, 0.8, 0.14))),
    "hit-resist": lambda: mix((0, 0.8, th(0.2, 150, 90, 0.04)), (0, 0.8, knock(210, 0.05, 0.3)), (0, 0.4, puff(0.2, 200, 900, 0.001, 0.03))),
    "mage-hurt": lambda: mix((0, 0.9, th(0.3, 200, 70, 0.07)), (0, 0.6, puff(0.3, 300, 1800, 0.002, 0.05)), (0.02, 0.6, slide(0.4, 390, 230, 0.02, 0.12, (1, 0.6, 0.35, 0.15)))),
    "mage-down": lambda: mix((0, 0.6, slide(0.8, 330, 110, 0.03, 0.3, (1, 0.5, 0.25), 0.9, 0.02, 7)), (0.35, 0.9, th(0.4, 120, 48, 0.12)), (0.37, 0.6, puff(0.5, 150, 1100, 0.004, 0.1)), (0.75, 0.3, chord(("A2", "C3"), 0.4, 0.1))),
    "mage-woke": lambda: hall(harp(("C4", "E4", "G4", "C5"), 0.14, 0.7), 0.9, 0.3),
    "dodge": lambda: mix((0, 1, wind(0.38, 420, 500, 1500, 0.3, 5, 1.6)), (0.02, 0.35, puff(0.3, 150, 500, 0.03, 0.08))),
    # --- monsters ---
    "monster-notice": lambda: mix((0, 0.8, growl(0.42, 150, 260, 31, 0.03, 0.16)), (0.1, 0.4, slide(0.25, 300, 480, 0.02, 0.09))),
    "monster-windup": lambda: mix((0, 0.8, growl(0.88, 70, 130, 26, 0.5, 0.2, 4)), (0, 0.4, wind(0.88, 200, 900, rise=0.85))),
    "monster-die": lambda: mix((0, 0.8, growl(0.5, 260, 70, 34, 0.01, 0.16, 5)), (0.1, 0.7, puff(0.45, 300, 2200, 0.02, 0.11, 3)), (0.08, 0.6, th(0.3, 130, 50, 0.08))),
    "imp-lunge": lambda: mix((0, 0.8, wind(0.22, 700, 1700, rise=0.4, seed=3)), (0, 0.5, growl(0.2, 240, 340, 45, 0.02, 0.06))),
    "capling-spit": lambda: mix((0, 0.9, slide(0.12, 240, 620, 0.004, 0.04, (1, 0.4))), (0.02, 0.5, puff(0.15, 600, 2600, 0.003, 0.025))),
    "shade-slam": lambda: mix((0, 0.5, wind(0.25, 900, 250, rise=0.5)), (0.12, 1, th(0.4, 140, 40, 0.12)), (0.12, 0.7, puff(0.4, 100, 1000, 0.003, 0.09, 7))),
    "crab-snap": lambda: mix((0, 0.9, knock(520, 0.025)), (0.05, 1, knock(390, 0.03)), (0, 0.4, puff(0.1, 800, 4000, 0.001, 0.01))),
    "shell-block": lambda: mix((0, 1, knock(300, 0.05, 0.25)), (0, 0.4, clink(900, 0.03, 0.15)), (0, 0.5, th(0.15, 160, 90, 0.03))),
    "crab-tuck": lambda: mix((0, 0.8, knock(260, 0.03)), (0.09, 0.8, knock(210, 0.035, 0.16)), (0, 0.4, puff(0.2, 300, 1500, 0.02, 0.05))),
    "crab-scuttle": lambda: mix(*((i * 0.062, 0.5 + 0.3 * (i % 2), knock(430 + 70 * (i * 7 % 3), 0.014, 0.08)) for i in range(6))),
    "spit-splat": lambda: mix((0, 0.9, puff(0.3, 250, 1900, 0.002, 0.06, 6)), (0, 0.8, slide(0.18, 330, 110, 0.003, 0.05, (1, 0.4))), (0.12, 0.4, drops(0.32, 5, 300, 800, 5))),
    "dazed": lambda: chime(("G5", "E5", "G5", "E5", "F5"), 0.13, 0.4, 0.13, 0.4),
    "gate-puff": lambda: mix((0, 0.8, wind(1.05, 200, 260, 700, 0.25, 6)), (0, 0.6, th(0.4, 100, 45, 0.12)), (0.1, 0.35, slide(0.8, 120, 170, 0.2, 0.25, (1, 0.5, 0.3), 1, 0.05, 8))),
    "mite-lunge": lambda: mix((0, 0.6, crackle(0.4, 22, 300, 1600, 3)), (0.3, 1, th(0.4, 150, 50, 0.1)), (0.3, 0.8, crackle(0.8, 26, 250, 1800, 4, 2)), (0.05, 0.4, growl(0.4, 90, 150, 28, 0.1, 0.15))),
    "slime-spit": lambda: mix((0, 0.7, drops(0.4, 7, 120, 320, 3, 0.11)), (0.35, 0.9, slide(0.2, 170, 520, 0.01, 0.07, (1, 0.45))), (0.4, 0.6, puff(0.4, 400, 2000, 0.01, 0.08)), (0.75, 0.4, drops(0.6, 5, 250, 600, 8))),
    "moth-dive": lambda: mix((0, 0.9, wind(0.3, 1500, 420, rise=0.4, seed=9)), (0, 0.5, s.noise(0.3, 300, 1400, 4) * 3 * (0.5 + 0.5 * np.sin(s.TAU * 38 * t(0.3))) * s.hump(t(0.3), 0.05, 0.12))),
    "ram-charge": lambda: mix(*((i * 0.13, 1 - i * 0.05, th(0.16, 150, 62, 0.04)) for i in range(4)), (0, 0.6, growl(0.55, 85, 120, 24, 0.08, 0.25, 7)), (0, 0.4, puff(0.55, 200, 1100, 0.1, 0.18))),
    "toad-croak": lambda: mix((0, 0.9, growl(0.36, 105, 90, 42, 0.05, 0.16, 3)), (0.42, 1, growl(0.48, 120, 82, 38, 0.05, 0.2, 4))),
    "briar-slam": lambda: mix((0, 1, th(0.7, 130, 36, 0.18)), (0, 0.8, crackle(0.7, 40, 350, 2600, 5, 1.7)), (0, 0.6, puff(0.6, 90, 800, 0.004, 0.13))),
    "briar-call": lambda: hall(mix((0, 0.9, growl(1.35, 74, 98, 19, 0.35, 0.45, 9)), (0.1, 0.5, chord(("D2", "Ab2"), 0.9, 0.3, 1.2)), (0, 0.4, crackle(1.3, 26, 300, 1500, 6))), 1.2, 0.35),
    "golem-stomp": lambda: mix((0, 1, th(0.8, 120, 32, 0.2)), (0, 0.7, puff(0.7, 70, 500, 0.004, 0.16, 5)), (0.06, 0.6, crackle(0.7, 26, 200, 1100, 7, 1.5))),
    "golem-hurl": lambda: mix((0, 0.8, growl(0.5, 60, 95, 21, 0.2, 0.18, 6)), (0.3, 0.9, wind(0.55, 300, 260, 900, 0.3, 4)), (0, 0.5, crackle(0.4, 16, 200, 1200, 5))),
    "boulder-land": lambda: mix((0, 1, th(0.7, 150, 34, 0.17)), (0, 0.9, crackle(0.85, 44, 200, 1700, 3, 1.8)), (0, 0.6, puff(0.7, 80, 700, 0.003, 0.14))),
    "boss-arrive": lambda: hall(mix((0, 0.8, horn(("D2", "A2"), 1.0)), (0.75, 0.9, horn(("Bb1", "F2", "Bb2"), 1.4)), (0, 1, th(0.9, 90, 36, 0.3)), (0.75, 1.1, th(1.0, 90, 34, 0.34))), 1.6, 0.4),
    "boss-fall": lambda: mix((0, 0.7, growl(0.6, 150, 48, 24, 0.02, 0.24, 8)), (0.32, 1, th(0.6, 110, 32, 0.17)), (0.32, 0.8, crackle(0.65, 30, 200, 1500, 4, 1.6))),
    "call-rise": lambda: mix((0, 0.8, crackle(0.4, 22, 300, 1700, 8)), (0, 0.6, slide(0.4, 90, 210, 0.15, 0.12, (1, 0.6, 0.3)))),
    # --- footsteps ---
    "footstep": lambda: step(88, 900, 3200, 0.5, seed=1),
    "footstep-dirt": lambda: step(84, 300, 1400, 0.6, seed=3),
    "footstep-cobble": lambda: mix((0, 0.8, step(120, 500, 1900, 0.35, 0.5, 5)), (0, 0.35, knock(430, 0.015, 0.1))),
    "footstep-planks": lambda: mix((0, 0.6, step(110, 300, 1100, 0.3, 0.7, 7)), (0, 0.7, knock(170, 0.035, 0.18))),
    "footstep-forest": lambda: mix((0, 0.8, step(80, 700, 2800, 0.5, 0.45, 9)), (0.02, 0.6, crackle(0.25, 12, 900, 3800, 3))),
    "footstep-sand": lambda: mix((0, 0.9, puff(0.35, 500, 2600, 0.03, 0.07, 11)), (0, 0.4, th(0.12, 100, 70, 0.03))),
    # --- the town, the tower and the bag ---
    "interact": lambda: mix((0, 0.9, th(0.12, 300, 190, 0.035)), (0, 0.4, knock(380, 0.015, 0.08))),
    "area-change": lambda: hall(mix((0, 0.9, wind(0.55, 260, 420, 900, 0.45, 3)), (0.12, 0.4, s.pluck(s.hz("G3"), 0.45, 0.8)))),
    "iris-close": lambda: mix((0, 0.9, wind(0.55, 700, 180, rise=0.4, seed=5)), (0.45, 0.8, th(0.22, 120, 60, 0.06))),
    "coin": lambda: mix((0, 0.7, clink(1180, 0.09, 0.4)), (0.07, 0.9, clink(1480, 0.16, 0.6)), (0, 0.4, th(0.1, 260, 180, 0.02))),
    "pickup": lambda: mix((0, 0.8, s.pluck(s.hz("G4"), 0.25, 0.6)), (0.05, 0.8, s.pluck(s.hz("D5"), 0.23, 0.6)), (0, 0.4, th(0.08, 220, 150, 0.02))),
    "drink": lambda: mix(*((i * 0.36, 0.9, slide(0.16, 210, 420, 0.02, 0.05, (1, 0.35))) for i in range(3)), *((i * 0.36 + 0.1, 0.4, drops(0.2, 3, 300, 600, i + 2)) for i in range(3)), (1.1, 0.4, puff(0.28, 500, 2200, 0.06, 0.09))),
    "eat": lambda: mix(*((i * 0.24, 1 - i * 0.12, crackle(0.14, 14, 400, 2600, i + 3)) for i in range(3)), *((i * 0.24, 0.5, th(0.1, 170, 100, 0.03)) for i in range(3))),
    "brew-start": lambda: mix((0, 0.8, drops(0.9, 22, 160, 520, 4, 0.09)), (0, 0.5, puff(0.5, 500, 2600, 0.03, 0.14)), (0, 0.5, th(0.3, 130, 60, 0.08))),
    "brew-ready": lambda: hall(mix((0, 0.5, drops(0.35, 6, 240, 600, 5, 0.07)), (0.1, 0.8, chime(("D5", "A5"), 0.12, 0.6, 0.28, 0.55)))),
    "bubble": lambda: drops(0.62, 7, 170, 420, 9, 0.1),
    "repair": lambda: mix(*((at, 0.9, mix((0, 1, knock(300 + 20 * i, 0.04)), (0, 0.4, clink(1000, 0.04, 0.2)))) for i, at in enumerate((0, 0.27, 0.54))), (0.85, 0.7, harp(("G4", "C5"), 0.09, 0.4))),
    "craft": lambda: mix((0, 0.9, knock(340, 0.04)), (0.13, 0.9, knock(400, 0.04)), (0.26, 0.7, clink(880, 0.08, 0.25))),
    "upgrade-ordered": lambda: mix((0, 0.8, puff(0.2, 700, 3200, 0.02, 0.05)), (0.18, 1, th(0.15, 190, 90, 0.04)), (0.3, 0.7, harp(("C4", "G4", "E5"), 0.1, 0.5))),
    "upgrade-built": lambda: hall(mix((0, 0.8, knock(300, 0.05)), (0.2, 0.8, knock(340, 0.05)), (0.4, 0.8, harp(("C4", "E4", "G4", "C5", "E5"), 0.08, 0.7)), (0.4, 0.4, chord(("C4", "G4"), 0.7))), 0.9, 0.3),
    "gather": lambda: mix((0, 0.9, crackle(0.3, 20, 600, 3200, 6)), (0.08, 0.8, slide(0.12, 200, 420, 0.004, 0.04)), (0, 0.5, puff(0.3, 700, 2800, 0.02, 0.06))),
    "drop-land": lambda: mix((0, 1, th(0.18, 170, 95, 0.04)), (0.0, 0.5, puff(0.12, 300, 1500, 0.002, 0.02)), (0.11, 0.4, th(0.12, 150, 95, 0.03))),
    "drop-collect": lambda: mix((0, 0.8, s.pluck(s.hz("C5"), 0.35, 0.6)), (0.045, 0.8, s.pluck(s.hz("G5"), 0.33, 0.6)), (0, 0.4, th(0.1, 240, 160, 0.03))),
    "sow": lambda: mix((0, 0.8, crackle(0.4, 24, 500, 2200, 4)), (0.35, 0.9, th(0.2, 140, 80, 0.05)), (0.35, 0.6, puff(0.25, 200, 1100, 0.004, 0.06))),
    "furniture-lift": lambda: hall(mix((0, 0.7, knock(190, 0.05, 0.3)), (0.05, 0.6, slide(0.55, 170, 420, 0.2, 0.15, (1, 0.3), 1, 0.02, 9)), (0.05, 0.4, wind(0.55, 300, 1100, rise=0.5)))),
    "furniture-set": lambda: mix((0, 1, th(0.3, 150, 60, 0.07)), (0, 0.8, knock(180, 0.05, 0.3)), (0.05, 0.4, knock(230, 0.03))),
    "door-shut": lambda: hall(mix((0, 0.35, growl(0.4, 210, 160, 47, 0.1, 0.18)), (0.45, 1, th(0.4, 130, 50, 0.1)), (0.45, 0.8, knock(150, 0.07, 0.4)), (0.56, 0.4, clink(520, 0.04, 0.2))), 0.7, 0.35),
    "note-pin": lambda: mix((0, 0.7, puff(0.25, 800, 3600, 0.03, 0.06, 3)), (0.25, 1, th(0.15, 220, 110, 0.035)), (0.25, 0.6, knock(300, 0.03))),
    "page-turn": lambda: mix((0, 0.9, wind(0.42, 900, 1500, 2600, 0.5, 4, 1.0)), (0.36, 0.5, puff(0.2, 400, 2000, 0.004, 0.04))),
    "equip": lambda: mix((0, 0.6, puff(0.35, 500, 2200, 0.05, 0.09)), (0.25, 0.8, clink(560, 0.08, 0.3)), (0.25, 0.7, th(0.2, 170, 90, 0.05)), (0.42, 0.4, s.pluck(s.hz("G4"), 0.38, 0.7))),
    "sleep": lambda: hall(mix((0, 0.8, harp(("G4", "E4", "C4", "G3"), 0.32, 1.0, 0.8)), (0.1, 0.4, chord(("C3", "G3"), 1.3, 0.5, 0.8))), 1.2, 0.4),
    "day-start": lambda: hall(mix((0, 0.8, harp(("G3", "C4", "E4", "G4", "C5"), 0.11, 0.9)), (0.5, 0.4, s.flute(s.hz("E5"), 0.22)), (0.75, 0.45, s.flute(s.hz("G5"), 0.4))), 0.9, 0.3),
    # --- requests, levels, and the menus, which are the softest of all ---
    "request-new": lambda: hall(mix((0, 0.8, s.pluck(s.hz("E4"), 0.6, 0.7)), (0.16, 0.8, s.pluck(s.hz("B4"), 0.7, 0.7)), (0, 0.4, puff(0.2, 600, 2600, 0.02, 0.05)))),
    "request-done": lambda: hall(mix((0, 0.7, harp(("C4", "E4", "G4", "C5"), 0.1, 0.7, 0.7)), (0.3, 0.3, chord(("C4", "E4", "G4"), 0.5, 0.1, 0.8))), 0.8, 0.25),
    "request-spoiled": lambda: hall(mix((0, 0.8, s.pluck(s.hz("E4"), 0.6, 0.8)), (0.22, 0.8, s.pluck(s.hz("D#4"), 0.6, 0.8)), (0.46, 0.8, s.pluck(s.hz("A3"), 0.75, 0.8)))),
    "heart": lambda: hall(mix((0, 0.8, s.bell(s.hz("C5"), 0.8, 0.3, 0.3)), (0.16, 0.8, s.bell(s.hz("E5"), 0.8, 0.3, 0.3)), (0.32, 0.7, s.bell(s.hz("A5"), 1.0, 0.25, 0.35)), (0, 0.6, th(0.2, 90, 58, 0.06)), (0.2, 0.5, th(0.2, 85, 55, 0.06)))),
    "progress": lambda: hall(harp(("G4", "C5", "D5"), 0.1, 0.65, 0.7), 0.6, 0.25),
    "level-up": lambda: hall(mix((0, 0.8, harp(("C4", "G4", "C5", "E5", "G5"), 0.075, 0.6, 0.6)), (0.3, 0.4, chord(("C4", "G4", "E5"), 0.45, 0.06))), 0.8, 0.3),
    "skill-learn": lambda: hall(mix((0, 0.6, chime(("D5", "F#5", "A5"), 0.1, 0.4, 0.3, 0.7)), (0, 0.5, slide(0.6, 146, 293, 0.3, 0.2, (1, 0.4)))), 0.9, 0.35),
    "discover": lambda: hall(mix((0, 0.7, harp(("D4", "A4", "E5"), 0.12, 0.5, 0.6)), (0.1, 0.35, chord(("D4", "A4"), 0.4, 0.15))), 0.8, 0.35),
    "ui-open": lambda: mix((0, 0.8, th(0.25, 210, 120, 0.06)), (0.02, 0.5, puff(0.3, 300, 1300, 0.04, 0.07)), (0.07, 0.4, s.pluck(s.hz("G3"), 0.3, 0.9))),
    "ui-move": lambda: mix((0, 1, th(0.14, 290, 210, 0.03)), (0, 0.25, knock(260, 0.02, 0.12))),
    "ui-select": lambda: mix((0, 1, th(0.2, 330, 170, 0.045)), (0, 0.4, knock(300, 0.03, 0.15)), (0.03, 0.35, s.pluck(s.hz("C4"), 0.24, 0.9))),
    "rune-select": lambda: mix((0, 0.7, s.bell(s.hz("A4"), 0.5, 0.4, 0.16)), (0, 0.7, th(0.2, 240, 140, 0.05)), (0.03, 0.4, wind(0.3, 400, 1100, rise=0.4))),
    "refuse": lambda: mix((0, 0.9, th(0.2, 150, 105, 0.055)), (0.14, 0.9, th(0.25, 125, 82, 0.07)), (0, 0.4, knock(140, 0.04)), (0.14, 0.4, knock(115, 0.05))),
    "lock-on": lambda: mix((0, 0.8, th(0.12, 320, 220, 0.03)), (0.08, 0.8, th(0.16, 420, 300, 0.035)), (0.08, 0.3, knock(420, 0.02, 0.12))),
    # --- defense nights ---
    "bell": lambda: hall(mix((0, 1, s.bell(s.hz("E4"), 1.3, 1.4, 0.7)), (0, 0.6, s.bell(s.hz("E3"), 1.3, 0.8, 0.9)), (0, 0.4, clink(900, 0.03, 0.2))), 1.2, 0.3),
    "wave-horn": lambda: hall(horn(("D3", "A2"), 1.1, 0.12), 1.3, 0.35),
    "omen": lambda: hall(mix((0, 0.7, chord(("A2", "Eb3"), 0.7, 0.25, 1.2)), (0, 0.8, th(0.8, 80, 40, 0.25)), (0.2, 0.3, s.bell(s.hz("Bb4"), 0.8, 0.6, 0.35))), 1.2, 0.4),
    "night-won": lambda: hall(mix((0, 0.7, horn(("C4", "G3"), 0.25, 0.03)), (0.2, 0.7, horn(("E4", "C4"), 0.25, 0.03)), (0.4, 0.8, horn(("G4", "C4", "E4"), 0.9, 0.04)), (0.4, 0.8, th(0.4, 120, 60, 0.12))), 1.0, 0.3),
    "night-lost": lambda: hall(mix((0, 0.8, chord(("E3", "G3"), 0.35, 0.05)), (0.4, 0.8, chord(("D3", "F3"), 0.35, 0.05)), (0.8, 0.9, chord(("A2", "C3", "E3"), 0.7, 0.05)), (0.8, 0.8, th(0.7, 80, 42, 0.22))), 1.2, 0.35),
    "barrier-rise": lambda: hall(mix((0, 0.6, slide(0.8, 110, 330, 0.35, 0.25, (1, 0.5, 0.3, 0.15), 1, 0.01, 7)), (0, 0.6, wind(0.8, 250, 1500, rise=0.6, seed=4)), (0.4, 0.4, chime(("A4", "E5"), 0.1, 0.5, 0.25, 0.5)))),
    "barrier-break": lambda: mix((0, 1, th(0.5, 180, 45, 0.12)), *((r, 0.5, clink(f, 0.12, 0.4)) for r, f in ((0, 640), (0.03, 910), (0.07, 760), (0.13, 1180))), (0, 0.7, crackle(0.6, 26, 700, 3800, 5, 1.7))),
    "ward-pulse": lambda: hall(mix((0, 0.8, slide(0.5, 240, 150, 0.03, 0.16, (1, 0.4, 0.2), 1, 0.02, 12)), (0, 0.4, puff(0.4, 300, 1300, 0.03, 0.1)))),
    "ward-set": lambda: mix((0, 1, th(0.25, 150, 70, 0.06)), (0.06, 0.6, s.bell(s.hz("D5"), 0.42, 0.5, 0.16)), (0, 0.4, knock(220, 0.04))),
    "ward-spent": lambda: mix((0, 0.8, slide(0.75, 420, 130, 0.02, 0.24, (1, 0.35, 0.2), 0.8, 0.04, 10)), (0.1, 0.4, puff(0.6, 500, 2400, 0.08, 0.16))),
    "frost-slow": lambda: mix((0, 0.7, crackle(0.38, 20, 1400, 5200, 5)), (0, 0.6, clink(980, 0.1, 0.38)), (0, 0.4, wind(0.38, 1200, 600, rise=0.2))),
    # --- wood, rock, the mine and the sea ---
    "tree-chop": lambda: mix((0, 1, knock(210, 0.05, 0.3)), (0, 0.8, th(0.25, 170, 70, 0.05)), (0, 0.5, crackle(0.25, 10, 700, 3000, 4, 2))),
    "tree-crack": lambda: mix((0, 0.6, growl(1.2, 95, 170, 14, 0.5, 0.35, 5)), (0, 0.8, crackle(1.5, 44, 400, 2800, 6, 0.8)), (1.05, 1, knock(260, 0.07, 0.4)), (1.05, 0.8, puff(0.3, 500, 3500, 0.001, 0.05))),
    "tree-crash": lambda: mix((0, 0.8, wind(0.6, 400, 1300, rise=0.8, seed=5)), (0.45, 1, th(0.9, 120, 34, 0.22)), (0.45, 0.9, crackle(1.05, 60, 350, 3200, 7, 1.7)), (0.45, 0.6, puff(0.9, 120, 1500, 0.005, 0.2))),
    "rock-chip": lambda: mix((0, 0.9, clink(820, 0.05, 0.3)), (0, 0.9, knock(340, 0.04)), (0, 0.6, th(0.2, 170, 80, 0.04)), (0.06, 0.6, crackle(0.9, 18, 500, 2800, 6, 1.8))),
    "rock-break": lambda: mix((0, 0.8, clink(520, 0.08, 0.4)), (0, 1, th(0.6, 150, 42, 0.14)), (0, 1, crackle(1.6, 80, 250, 2200, 4, 2.2)), (0.02, 0.6, puff(1.0, 120, 900, 0.01, 0.25))),
    "hole-open": lambda: hall(mix((0, 0.8, growl(1.6, 42, 58, 12, 0.5, 0.5, 7)), (0, 0.9, crackle(2.0, 80, 200, 1500, 5, 1.2)), (1.1, 1, th(0.9, 90, 32, 0.25)), (1.1, 0.4, wind(1.2, 260, 160, rise=0.2))), 1.4, 0.35),
    "mine-ladder": lambda: hall(mix(*((i * 0.27, 0.9 - i * 0.07, mix((0, 1, knock(185 - i * 8, 0.045)), (0.02, 0.4, puff(0.1, 300, 1200, 0.004, 0.02)))) for i in range(7))), 1.0, 0.3),
    "mine-lift": lambda: hall(mix((0, 0.8, clink(430, 0.08, 0.4)), (0.1, 0.7, growl(1.8, 62, 70, 17, 0.25, 0.9, 3)), *((0.25 + i * 0.17, 0.35, clink(620 + 90 * (i % 2), 0.025, 0.12)) for i in range(10)), (1.85, 1, th(0.35, 130, 48, 0.09))), 0.9, 0.3),
    "wave-wash": lambda: mix((0, 0.9, wind(1.8, 380, 300, 1100, 0.35, 4, 0.8)), (0.5, 0.3, wind(1.3, 1500, 2200, 3000, 0.4, 6, 1.0))),
}


# heard all the time, over everything else: dull and low on purpose
SOFT = {"ui-open", "ui-move", "ui-select", "rune-select", "refuse", "request-new", "request-done", "request-spoiled", "heart", "progress", "level-up", "skill-learn", "discover", "pickup", "drop-collect"}


def hearth() -> np.ndarray:
    """A fire that goes round: a low rumble, and snaps that fall where they like."""
    seconds = s.read(SRC / "ambience" / "hearth.mp3").size / s.RATE
    n = round(seconds * s.RATE)
    r = s.rng(12)
    y = np.fft.irfft(np.fft.rfft(s.noise(seconds, 70, 420, 3)), n) * 0.5
    slow = 0.75 + 0.25 * np.sin(s.TAU * 3 * np.arange(n) / n) * np.sin(s.TAU * 7 * np.arange(n) / n + 1)
    y = y * slow
    for _ in range(95):
        snap = puff(0.05, r.uniform(500, 1500), r.uniform(1800, 5000), 0.0005, r.uniform(0.002, 0.01), int(r.integers(1e6))) * r.uniform(0.15, 1) ** 3
        y[(int(r.integers(n)) + np.arange(len(snap))) % n] += snap
    return y


def centre(y: np.ndarray) -> float:
    """The middle pitch of a sound, as a stand-in for hearing whether it is dull or sharp."""
    power = np.abs(np.fft.rfft(y)) ** 2
    return float((np.fft.rfftfreq(len(y), 1 / s.RATE) * power).sum() / power.sum())


def make(name: str) -> str:
    fire = name == "hearth"
    path = f"ambience/{name}.mp3" if fire else f"sfx/{name}.mp3"
    before = s.read(SRC / path)
    y = hearth() if fire else s.fade(s.trim(s.band(SOUNDS[name](), 35, 2000 if name in SOFT else 9000)), 0.001, 0.03)
    y = s.match(y, s.loudest(before))
    s.write(OUT / path, y)
    return f"{name:16s} {len(before) / s.RATE:5.2f} s {s.loudest(before):6.1f} dB {centre(before):5.0f} Hz | {len(y) / s.RATE:5.2f} s {s.loudest(y):6.1f} dB {centre(y):5.0f} Hz"


if __name__ == "__main__":
    known = [*SOUNDS, "hearth"]
    missing = {p.stem for p in (SRC / "sfx").glob("*.mp3")} - set(SOUNDS)
    if missing:
        sys.exit(f"no recipe for {', '.join(sorted(missing))}")
    names = [n for n in sys.argv[1:] if n in known] or known
    with ProcessPoolExecutor(3) as pool:
        for line in pool.map(make, names, chunksize=4):
            print(line)
