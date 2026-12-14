"""The app icon and the Android splash, cut from the title logo (assets/ui/title/logo.png).

  npm run appicon

Writes build/icon.png (the Windows app's icon) and, under android/app/src/main/res/, the launcher icons
(mipmap-*/ic_launcher*.png) and the splash pictures (drawable*/splash.png). The icon is the logo's tower and hat
on a night-blue square; the splash is the whole logo on black. Pixels are scaled by whole numbers only.
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / 'android/app/src/main/res'
NIGHT = (28, 35, 64, 255)  # also ic_launcher_background in res/values
SIGN_X, SIGN_Y, BRIM_X = 66, 52, 83  # the sign hangs right of column 66 and below row 52; the hat's brim ends at 83

logo = Image.open(ROOT / 'assets/ui/title/logo.png').convert('RGBA')
tower = logo.crop((0, 0, BRIM_X, logo.height))
tower.paste((0, 0, 0, 0), (SIGN_X, SIGN_Y, BRIM_X, logo.height))  # the tower and its hat, without the sign
tower = tower.crop(tower.getbbox())


def fit(art: Image.Image, box: int) -> Image.Image:
    """The art scaled up by the largest whole number that fits a square box (down, smoothly, if it is too big)."""
    k = min(box // art.width, box // art.height)
    if k >= 1:
        return art.resize((art.width * k, art.height * k), Image.NEAREST)
    r = min(box / art.width, box / art.height)
    return art.resize((max(1, round(art.width * r)), max(1, round(art.height * r))), Image.LANCZOS)


def centred(size: tuple[int, int], art: Image.Image, back: tuple[int, int, int, int]) -> Image.Image:
    out = Image.new('RGBA', size, back)
    out.alpha_composite(art, ((size[0] - art.width) // 2, (size[1] - art.height) // 2))
    return out


def icon(size: int, round_: bool = False) -> Image.Image:
    out = centred((size, size), fit(tower, int(size * 0.8)), NIGHT)
    if round_:
        mask = Image.new('L', (size * 4, size * 4), 0)
        ImageDraw.Draw(mask).ellipse((0, 0, size * 4 - 1, size * 4 - 1), fill=255)
        out.putalpha(mask.resize((size, size), Image.LANCZOS))
    return out


(ROOT / 'build').mkdir(exist_ok=True)
icon(512).save(ROOT / 'build/icon.png')

for name, px in {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}.items():
    d = RES / f'mipmap-{name}'
    icon(px).save(d / 'ic_launcher.png')
    icon(px, round_=True).save(d / 'ic_launcher_round.png')
    # the adaptive icon's foreground: 108dp, of which only the middle 66dp is sure to show
    fg = px * 108 // 48
    centred((fg, fg), fit(tower, fg * 56 // 108), (0, 0, 0, 0)).save(d / 'ic_launcher_foreground.png')

SPLASH = {'drawable': (480, 320), 'drawable-land-mdpi': (480, 320), 'drawable-land-hdpi': (800, 480),
          'drawable-land-xhdpi': (1280, 720), 'drawable-land-xxhdpi': (1600, 960), 'drawable-land-xxxhdpi': (1920, 1280),
          'drawable-port-mdpi': (320, 480), 'drawable-port-hdpi': (480, 800), 'drawable-port-xhdpi': (720, 1280),
          'drawable-port-xxhdpi': (960, 1600), 'drawable-port-xxxhdpi': (1280, 1920)}
for folder, (w, h) in SPLASH.items():
    k = max(1, min(w * 2 // 3 // logo.width, h * 2 // 3 // logo.height))
    art = logo.resize((logo.width * k, logo.height * k), Image.NEAREST)
    centred((w, h), art, (0, 0, 0, 255)).convert('RGB').save(RES / folder / 'splash.png')

print('build/icon.png, android launcher icons and splash pictures written')
