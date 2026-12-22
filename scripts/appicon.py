"""The apps' icon and the Android splash.

  npm run appicon

The icon is the mage's head and shoulders (art-src/appicon/mage.png, a PixelLab image) in front of a full moon in a
dusk sky, which this script draws. Writes build/icon.ico (the Windows app's icon) and, under android/app/src/main/res/,
the launcher icons (mipmap-*/ic_launcher*.png) and the splash pictures (drawable*/splash.png), which are the whole
title logo (assets/ui/title/logo.png) on black.

The icon is laid out in art pixels on a square of FULL, the size of Android's adaptive icon (108dp). Only the middle
SHOWN of it (72dp) is ever on the screen; the rest is there for launchers that slide the two layers about.
"""
from math import hypot
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / 'android/app/src/main/res'
FULL, SHOWN = 192, 128
EDGE = (FULL - SHOWN) // 2  # where the shown square starts

SKY = [(27, 26, 66), (38, 36, 92), (54, 48, 120), (78, 62, 146), (112, 80, 164)]  # top to bottom
DITHER = [[0, 2], [3, 1]]
MOON_AT, MOON_R, HALO = (96, 88), 45, 7
MOON, MOON_SHADE, GLOW = (255, 240, 196), (247, 216, 150), (150, 122, 190)
STAR = (255, 244, 205)
STARS = [(44, 50, 1), (58, 38, 0), (146, 44, 1), (152, 72, 0), (40, 84, 0), (130, 34, 0), (16, 30, 1), (176, 20, 1),
         (174, 100, 0), (18, 120, 0)]  # x, y and whether it has four arms
SPARK = (58, 124, 88, 154)  # the box round the spark in his hand, once he is in place
MAGE_RIGHT = 5  # the mage stands this far right of the middle, so a round icon keeps the spark in his hand


def sky() -> Image.Image:
    im = Image.new('RGBA', (FULL, FULL))
    px = im.load()
    for y in range(FULL):
        for x in range(FULL):
            step = (y - 20) / (FULL - 40) * len(SKY) + (DITHER[y % 2][x % 2] - 1.5) / 8
            colour = SKY[max(0, min(len(SKY) - 1, int(step)))]
            dx, dy = x + 0.5 - MOON_AT[0], y + 0.5 - MOON_AT[1]
            if hypot(dx, dy) < MOON_R:
                colour = MOON if hypot(dx + 6, dy + 6) < MOON_R - 2 else MOON_SHADE
            elif hypot(dx, dy) < MOON_R + HALO:
                colour = tuple((a + b) // 2 for a, b in zip(colour, GLOW))
            px[x, y] = (*colour, 255)
    for x, y, arms in STARS:
        for dx, dy in [(0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)] if arms else [(0, 0)]:
            px[x + dx, y + dy] = (*STAR, 255)
    return im


def mage() -> Image.Image:
    """The mage on the whole square: his picture ends just under the shown part, so its last row runs on down."""
    art = Image.open(ROOT / 'art-src/appicon/mage.png').convert('RGBA')
    art = art.crop(art.getbbox())
    x, y = (FULL - art.width) // 2 + MAGE_RIGHT, FULL - EDGE + 2 - art.height
    out = Image.new('RGBA', (FULL, FULL), (0, 0, 0, 0))
    out.paste(art, (x, y))
    foot = art.crop((0, art.height - 1, art.width, art.height))
    for row in range(y + art.height, FULL):
        out.paste(foot, (x, row))
    return out


def one_colour(art: Image.Image) -> Image.Image:
    """The mage for Android's themed icons, which take only how solid each pixel is: ink, cloth and the spark are
    solid, and his skin, hair and the hat's band are a faint wash."""
    out = Image.new('RGBA', art.size, (0, 0, 0, 0))
    src, px = art.load(), out.load()
    for y in range(art.height):
        for x in range(art.width):
            r, g, b, a = src[x, y]
            if a:
                cloth = b > r + 20 or r + g + b < 150
                spark = SPARK[0] <= x < SPARK[2] and SPARK[1] <= y < SPARK[3] and (r > b + 90 or r + g + b > 650)
                px[x, y] = (255, 255, 255, 255 if cloth or spark else 40)
    return out


def scaled(art: Image.Image, size: int) -> Image.Image:
    """The art at any size, its pixels kept square and even: blown up whole, then averaged down."""
    k = 8
    return art.resize((art.width * k, art.height * k), Image.NEAREST).resize((size, size), Image.BOX)


def cut(art: Image.Image, corner: float) -> Image.Image:
    """The art with rounded corners, `corner` of its side in radius (0.5 is a circle)."""
    n = art.width * 4
    mask = Image.new('L', (n, n), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, n - 1, n - 1), n * corner, fill=255)
    out = art.copy()
    out.putalpha(mask.resize(art.size, Image.LANCZOS))
    return out


back, front = sky(), mage()
whole = Image.alpha_composite(back, front)
shown = whole.crop((EDGE, EDGE, FULL - EDGE, FULL - EDGE))
close = whole.crop((48, 52, 154, 158))  # for the smallest sizes: nearer his face, hat and all

ICO = [16, 20, 24, 32, 40, 48, 64, 128, 256]
sizes = [cut(scaled(close if px <= 32 else shown, px), 0.2) for px in ICO]
(ROOT / 'build').mkdir(exist_ok=True)
sizes[-1].save(ROOT / 'build/icon.ico', sizes=[(px, px) for px in ICO], append_images=sizes[:-1])

mono = one_colour(front)
for name, px in {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}.items():
    d = RES / f'mipmap-{name}'
    # Android 7 and older: one flat picture, square or round
    cut(scaled(shown, px), 0.2).save(d / 'ic_launcher.png')
    cut(scaled(shown, px), 0.5).save(d / 'ic_launcher_round.png')
    # Android 8 and newer: layers of 108dp, which the launcher cuts to its own shape
    for layer, art in {'background': back, 'foreground': front, 'monochrome': mono}.items():
        scaled(art, px * 108 // 48).save(d / f'ic_launcher_{layer}.png')

logo = Image.open(ROOT / 'assets/ui/title/logo.png').convert('RGBA')
SPLASH = {'drawable': (480, 320), 'drawable-land-mdpi': (480, 320), 'drawable-land-hdpi': (800, 480),
          'drawable-land-xhdpi': (1280, 720), 'drawable-land-xxhdpi': (1600, 960), 'drawable-land-xxxhdpi': (1920, 1280),
          'drawable-port-mdpi': (320, 480), 'drawable-port-hdpi': (480, 800), 'drawable-port-xhdpi': (720, 1280),
          'drawable-port-xxhdpi': (960, 1600), 'drawable-port-xxxhdpi': (1280, 1920)}
for folder, (w, h) in SPLASH.items():
    k = max(1, min(w * 2 // 3 // logo.width, h * 2 // 3 // logo.height))
    art = logo.resize((logo.width * k, logo.height * k), Image.NEAREST)
    out = Image.new('RGBA', (w, h), (0, 0, 0, 255))
    out.alpha_composite(art, ((w - art.width) // 2, (h - art.height) // 2))
    out.convert('RGB').save(RES / folder / 'splash.png')

print('build/icon.ico, android launcher icons and splash pictures written')
