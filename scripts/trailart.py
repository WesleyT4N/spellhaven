#!/usr/bin/env python3
"""Builds the last mage as she shows in the scenes at her old spells (npm run trailart).

art-src/trail/last-mage.png is a PixelLab character's south frame (id in docs/ASSETS.md). This makes
assets/characters/last-mage/talk.png from it: four 48px frames, her mouth opening and shutting and her head dipping as
she talks, in pale blues, since she is a memory held in her own magic and not there. PixelLab had no credits left for
an animation, so the talking is made here by moving the still's own pixels. Needs Pillow; the same files every time.
"""
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'characters' / 'last-mage'
# dark to light, and how much of it goes over her own colours
RAMP = [(23, 32, 66), (47, 111, 192), (90, 182, 232), (191, 232, 255), (255, 255, 255)]
PALE = 0.62
HEAD = 20                          # her hat and head are the rows above this one
MOUTH = ((24, 25), 18)             # her open mouth's two columns, and its upper row


def ghost(p: tuple[int, int, int, int]) -> tuple[int, int, int, int]:
    r, g, b, a = p
    if a < 128:
        return (0, 0, 0, 0)
    at = min(0.999, (0.3 * r + 0.59 * g + 0.11 * b) / 255 * 1.35) * (len(RAMP) - 1)
    lo, hi = RAMP[int(at)], RAMP[int(at) + 1]
    mix = [lo[i] + (hi[i] - lo[i]) * (at - int(at)) for i in range(3)]
    return (*(round(mix[i] * PALE + p[i] * (1 - PALE)) for i in range(3)), 255)


def shut(im: Image.Image) -> Image.Image:
    out = im.copy()
    xs, y = MOUTH
    skin, lip = im.getpixel((xs[0], y - 1)), im.getpixel((xs[0], y))
    for x in xs:
        out.putpixel((x, y), skin)
        out.putpixel((x, y + 1), lip)
    return out


def nod(im: Image.Image) -> Image.Image:
    out = im.copy()
    out.paste(Image.new('RGBA', (48, 1), (0, 0, 0, 0)), (0, 0))
    head = im.crop((0, 0, 48, HEAD))
    out.paste(Image.new('RGBA', (48, HEAD), (0, 0, 0, 0)), (0, 0))
    out.alpha_composite(head, (0, 1))
    return out


def main() -> None:
    src = Image.open(ROOT / 'art-src' / 'trail' / 'last-mage.png').convert('RGBA')
    frames = [src, shut(src), nod(src), nod(shut(src))]
    sheet = Image.new('RGBA', (48 * len(frames), 48), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        f.putdata([ghost(p) for p in f.get_flattened_data()])
        sheet.paste(f, (i * 48, 0))
    OUT.mkdir(parents=True, exist_ok=True)
    sheet.save(OUT / 'talk.png')
    layout = {'cell': 48, 'foot': {'x': 24, 'y': 45}, 'rows': ['south'], 'talk': {'sheet': 'characters/last-mage/talk.png', 'frames': len(frames), 'fps': 7}}
    (OUT / 'last-mage.json').write_text(json.dumps(layout, indent=2) + '\n')
    print('characters/last-mage/talk.png', sheet.size)


if __name__ == '__main__':
    main()
