#!/usr/bin/env python3
"""Build assets/audio/ from the generated source audio (docs/ASSETS.md says where the sources came from).

    python3 scripts/audio.py <source folder>        # or: npm run audio -- <source folder>

The source folder holds sfx/<name>.mp3, music/<name>.mp3 and ambience/<name>.mp3 as downloaded. Needs ffmpeg and numpy.

Sound effects: silence is cut from both ends, the level is raised so the peak sits just under full scale, the
ends get a very short fade so nothing clicks, and the result is a mono MP3 in assets/audio/sfx/.

Music: a generated track does not loop by itself, so this finds the two moments, about a minute apart, where the
track sounds most like itself, and writes the stretch between them with a second of the track on either side.
The last quarter second before the loop's end is cross-faded into what comes before the loop's start, so playing
on from the end and jumping back to the start sound the same. A track that never repeats itself is looped
nearly whole instead, ending where its beat lines up with its start, with a 2.5 second cross-fade. The loop points (seconds into the written file) go
into assets/audio/music.json as loopStart and loopEnd, which is what the game plays between.

Ambience (a fire crackling): a steady noise that plays round and round as a whole file. Its loudest pops are pressed
down toward the rest so the loop has no beat, its first second is cross-faded into its last so the join cannot be
heard, and the top is rolled off a little. Each gets a row in assets/audio/ambience.json.
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "audio"
RATE = 44100
PAD = 1.0  # seconds of track kept before the loop start and after the loop end
FADE = 0.25  # seconds of cross-fade before the loop end, when the track repeats itself
LONG_FADE = 2.5  # and when it does not
REPEATS = 0.4  # a match this good or better counts as the track repeating itself
# A generated effect that came out as several sounds, or with a long quiet lead: the stretch of the download to keep,
# in seconds from and to. Everything else about the effect is built as usual from that stretch.
CUTS = {
    "craft": (0.15, 0.65), "footstep-sand": (0.05, 0.45), "gate-puff": (0.0, 1.1), "lock-on": (0.1, 0.35),
    "page-turn": (1.2, 1.95), "sow": (2.8, 3.45), "note-pin": (0.2, 0.8), "equip": (0.2, 1.0),
    "furniture-lift": (0.45, 1.1), "drop-land": (0.65, 1.0), "drop-collect": (0.0, 0.6),
    "rock-chip": (0.4, 1.5), "rock-break": (0.0, 2.4), "mite-lunge": (0.0, 1.2), "slime-spit": (0.0, 1.45),
    "hole-open": (0.0, 2.6), "mine-ladder": (0.0, 2.2), "mine-lift": (0.1, 2.4),
    "boss-arrive": (0.0, 2.4), "hit-weak": (0.0, 0.5),
    "target-break": (0.0, 0.5), "target-thud": (0.72, 1.3), "dummy-knock": (0.48, 1.4), "dummy-up": (0.0, 0.8),
}
# A generated effect whose take was right but sat too low or too high: an ffmpeg audio filter run on the download first.
FILTERS = {
    "shape-bolt": "highpass=f=300,highpass=f=300",
}


def decode(path: Path, channels: int, filters: str = "") -> np.ndarray:
    """A file as float samples, shape (n, channels)."""
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), *(["-af", filters] if filters else []), "-f", "f32le", "-ac", str(channels), "-ar", str(RATE), "-"],
        check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, channels).copy()


def encode(samples: np.ndarray, path: Path, bitrate: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ac", str(samples.shape[1]), "-ar", str(RATE), "-i", "-",
         "-codec:a", "libmp3lame", "-b:a", bitrate, "-map_metadata", "-1", str(path)],
        check=True, input=samples.astype(np.float32).tobytes())


def build_sfx(src: Path) -> dict:
    """Trim, level and fade one effect. Returns what was measured."""
    x = decode(src, 1, FILTERS.get(src.stem, ""))[:, 0]
    if src.stem in CUTS:
        a, b = CUTS[src.stem]
        x = x[int(a * RATE):int(b * RATE)]
    peak = float(np.abs(x).max())
    if peak < 0.01:
        raise SystemExit(f"{src.name} is silent (peak {peak:.4f})")
    # the sound is where the smoothed level is within 40 dB of the peak
    win = int(RATE * 0.005)
    level = np.sqrt(np.convolve(x * x, np.ones(win) / win, mode="same"))
    loud = np.nonzero(level > level.max() * 0.01)[0]
    start = max(0, loud[0] - win)
    end = min(len(x), loud[-1] + int(RATE * 0.03))
    y = x[start:end] * (0.89 / peak)  # peak at -1 dB
    fin, fout = int(RATE * 0.003), min(int(RATE * 0.03), len(y) // 2)
    y[:fin] *= np.linspace(0, 1, fin)
    y[-fout:] *= np.linspace(1, 0, fout)
    encode(y.reshape(-1, 1), OUT / "sfx" / src.name, "96k")
    return {"seconds": round(len(y) / RATE, 3), "source_peak": round(peak, 3)}


def build_ambience(src: Path) -> dict:
    """Level one steady noise and make its end run into its start."""
    x = decode(src, 1)[:, 0]
    x = x[int(RATE * 0.3):len(x) - int(RATE * 0.3)]
    # pops many times louder than the bed would come round like a drum: press everything over about ten times the bed's level down
    limit = float(np.sqrt((x * x).mean())) * 9
    x = np.tanh(x / limit) * limit
    fade = RATE
    body = x[fade:].copy()
    k = np.linspace(0, 1, fade)
    body[-fade:] = body[-fade:] * np.cos(k * np.pi / 2) + x[:fade] * np.sin(k * np.pi / 2)
    body *= 0.7 / float(np.abs(body).max())
    out = OUT / "ambience" / src.name
    out.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ac", "1", "-ar", str(RATE), "-i", "-", "-af", "lowpass=f=6000",
         "-codec:a", "libmp3lame", "-b:a", "96k", "-map_metadata", "-1", str(out)],
        check=True, input=body.astype(np.float32).tobytes())
    return {"seconds": round(len(body) / RATE, 3)}


def features(mono: np.ndarray, hop: int) -> np.ndarray:
    """What each moment sounds like: the spectrum in 48 bands, one unit-length row per hop."""
    n = 4096
    frames = 1 + (len(mono) - n) // hop
    window = np.hanning(n)
    edges = np.unique(np.geomspace(3, n // 2, 49).astype(int))
    rows = np.empty((frames, len(edges) - 1), dtype=np.float32)
    for i in range(frames):
        mag = np.abs(np.fft.rfft(mono[i * hop:i * hop + n] * window))
        rows[i] = np.log1p(40 * np.add.reduceat(mag, edges[:-1])[:len(edges) - 1])
    rows -= rows.mean(axis=0)
    rows /= np.linalg.norm(rows, axis=1, keepdims=True) + 1e-9
    return rows


def find_loop(mono: np.ndarray) -> tuple[int, int, float]:
    """The loop's start and end in samples, and how alike the two moments are (1 is identical)."""
    hop = 1024
    f = features(mono, hop)
    per_s = RATE / hop
    half = int(2.5 * per_s)  # compare five seconds around each moment
    total = len(mono) / RATE
    starts = np.arange(int(max(PAD, 2.0) * per_s) + half, int(16 * per_s))
    ends = np.arange(int(48 * per_s), int((total - PAD - 1.5) * per_s) - half)
    best = (-1.0, 0, 0)
    offsets = np.arange(-half, half + 1)
    for s in starts:
        # how alike the stretch around s is to the stretch around each candidate end
        sim = np.zeros(len(ends), dtype=np.float32)
        for k in offsets:
            sim += f[ends + k] @ f[s + k]
        sim /= len(offsets)
        i = int(sim.argmax())
        if sim[i] > best[0]:
            best = (float(sim[i]), int(s), int(ends[i]))
    score, s, e = best
    s, e = s * hop + 2048, e * hop + 2048
    # line the two moments up to the sample: slide the end until the waveforms agree best
    span, reach = int(RATE * 0.5), 2048
    a = mono[s:s + span]
    lags = range(-reach, reach + 1, 4)
    corr = [float(np.dot(a, mono[e + lag:e + lag + span])) for lag in lags]
    e += lags[int(np.argmax(corr))]
    return s, e, score


def find_beat_loop(mono: np.ndarray) -> tuple[int, int]:
    """For a track that never repeats: loop nearly all of it, ending where the beat lines up with the start."""
    hop = 512
    n = 2048
    frames = 1 + (len(mono) - n) // hop
    window = np.hanning(n)
    mags = np.array([np.abs(np.fft.rfft(mono[i * hop:i * hop + n] * window)) for i in range(frames)])
    # where notes start: how much louder each band got since the last hop
    onset = np.maximum(0, np.diff(np.log1p(40 * mags), axis=0)).sum(axis=1)
    onset = (onset - onset.mean()) / (onset.std() + 1e-9)
    per_s = RATE / hop
    half = int(4 * per_s)
    # stop before the track's own ending: the last moment as loud as the track usually is, less two seconds
    win = int(RATE * 0.5)
    level = np.sqrt(np.convolve(mono * mono, np.ones(win) / win, mode="same"))
    last = np.nonzero(level > np.median(level) * 0.5)[0][-1] / RATE
    s = int(5.0 * per_s)
    ends = np.arange(int((last - 12) * per_s), int((last - 2) * per_s) - half)
    a = onset[s - half:s + half]
    scores = [float(np.dot(a, onset[e - half:e + half])) for e in ends]
    e = int(ends[int(np.argmax(scores))])
    return s * hop, e * hop


def build_music(src: Path) -> dict:
    x = decode(src, 2)
    s, e, score = find_loop(x.mean(axis=1))
    fade_s = FADE
    if score < REPEATS:
        s, e = find_beat_loop(x.mean(axis=1))
        fade_s = LONG_FADE
    pad, fade = int(PAD * RATE), int(fade_s * RATE)
    y = x[s - pad:e + pad].copy()
    length = e - s
    # the last stretch before the loop end turns into what came before the loop start (equal power)
    r = np.linspace(0, 1, fade).reshape(-1, 1)
    y[pad + length - fade:pad + length] = (
        x[e - fade:e] * np.cos(r * np.pi / 2) + x[s - fade:s] * np.sin(r * np.pi / 2))
    # and after the loop end comes what follows the loop start, so a decoder that is a few milliseconds off still joins up
    y[pad + length:] = x[s:s + pad]
    y[:int(0.02 * RATE)] *= np.linspace(0, 1, int(0.02 * RATE)).reshape(-1, 1)
    y *= 0.89 / float(np.abs(y).max())
    encode(y, OUT / "music" / src.name, "112k")
    return {"loopStart": round(PAD, 4), "loopEnd": round(PAD + length / RATE, 4), "match": round(score, 3), "fade": fade_s,
            "source_from": round(s / RATE, 2), "source_to": round(e / RATE, 2)}


def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    src = Path(sys.argv[1])
    for f in sorted((src / "sfx").glob("*.mp3")):
        print(f"sfx   {f.stem:<14} {build_sfx(f)}")
    table_path = OUT / "music.json"
    table = json.loads(table_path.read_text()) if table_path.exists() else {}
    for f in sorted((src / "music").glob("*.mp3")):
        info = build_music(f)
        print(f"music {f.stem:<14} {info}")
        row = table.setdefault(f.stem, {"file": f"audio/music/{f.name}", "volume": 0.5})
        row["loopStart"], row["loopEnd"] = info["loopStart"], info["loopEnd"]
    table_path.write_text(json.dumps(table, indent=2) + "\n")
    table_path = OUT / "ambience.json"
    table = json.loads(table_path.read_text()) if table_path.exists() else {}
    for f in sorted((src / "ambience").glob("*.mp3")):
        print(f"ambience {f.stem:<11} {build_ambience(f)}")
        table.setdefault(f.stem, {"file": f"audio/ambience/{f.name}", "volume": 0.3})
    table_path.write_text(json.dumps(table, indent=2) + "\n")


if __name__ == "__main__":
    main()
