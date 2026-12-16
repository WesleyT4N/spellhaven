# Spellhaven in Godot (experiment)

This folder holds an experiment: the town slice of Spellhaven rebuilt in [Godot 4.7](https://godotengine.org), to compare against the web game's own WebGL stage. It is not the game, and nothing in `src/` uses it.

The slice covers the town on an HD-2D stage: the ground, the buildings, trees and props as 3D models, and the signs, lamps and flowers as standing sprites. The mage walks and dodges with the web game's numbers. There is a frame timer and an Auto dash switch, which you can click or toggle with T. It has no villagers, spells, HUD, time of day or sound.

## Where things come from

The TypeScript game stays the source. `tools/export.ts` reads it and writes what the Godot project loads:

- `data/town.json`: the map's size and terrain corners, every prop's blocked ground, each prop's shape and, for models, the faces `modelFor` in `src/scenes/hdModels.ts` builds, plus the mage's sheet layout and movement numbers.
- `art/ground/town.png`: the whole town ground baked into one picture, as `groundView.ts` draws it, with flat props such as the plots on it.
- `art/bare/`: model pictures with their drawn outline taken off (`stripOutline`), because the stage inks models itself.
- `art/inked/`: card and character sheets inked with `assets/ink.json`, as the web game inks them at boot.

Run it again after the town, its props or the models change:

```sh
npx tsx godot/tools/export.ts
```

## How the stage matches the web game

One Godot unit is one 32-pixel tile. The camera looks down at 36 degrees with a 32 degree field of view. The stage is stretched as `src/engine/diorama.ts` stretches it: depth by 1 / sin 36 and height by 1 / cos 36, so mid-screen a map pixel and a pixel of height each cover one game pixel, and the exported faces land on the same pixels they do in the web game. `scripts/main.gd` builds everything from the JSON. `scripts/mage_rules.gd` ports the walk easing, the dodge and the standing rule from `src/game/mage.ts` and `src/game/area.ts`. `scripts/hud.gd` handles the stick, the dodge button and the timer.

The shaders are in `shaders/`. `model` and `card` light faces with a soft wrap, so a face turned from the sun is shaded rather than black. `ink` is a full-screen pass that draws a 2-game-pixel line wherever a neighbouring pixel is much nearer. It works from depth alone. Cards (sprites) are drawn after it in the transparent pass, so they keep only their own drawn line, as on the web stage; an opaque shadow-only copy of each card throws its shadow. Godot's environment adds the fog, bloom and, on the Mobile renderer, depth of field.

## Building

The Godot editor runs headless; no account or desktop is needed.

| What | How |
| --- | --- |
| Web page | `GODOT=<path to Godot 4.7> godot/tools/build-web.sh` writes `dist-godot/web/`. `tools/webpage.py` stores the engine and game data as gzipped text, which the page unpacks itself, because claude.ai pages serve only some file kinds, up to 32 MiB each. |
| Android app | The workflow `.github/workflows/godot.yml` builds a debug APK (artifact `spellhaven-godot-android`) and the web page (artifact `spellhaven-godot-web`) on every push that touches `godot/`. |

On the web Godot uses its Compatibility renderer (WebGL2), which has no depth of field. Android uses the Mobile renderer (Vulkan).
