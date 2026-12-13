# Runestead architecture

How the game is put together. It follows Spell VS Steel's layout on purpose, so code and habits carry over.

## Overview

TypeScript and plain Canvas 2D, no engine, built by Vite into one self-contained HTML file. The rules live in `src/game/` as plain data and pure functions that take one `Intent` per step; scenes read them and draw.

```
runestead/
  assets/        art, UI kit and fonts as real files (PNG, JSON, TTF); nothing is written into the code
  art-src/       source art that is processed into assets/ and not shipped (tileset previews)
  docs/
  scripts/       build helpers: artifact.mjs (artifact page), tiles.py (terrain atlases)
  src/
    main.ts      boot, window fitting, the fixed-step loop
    assetUrls.ts hands every file under assets/ to the asset registry
    flags.ts     build flags (DEV_TOOLS)
    engine/      assets.ts (registry), gfx.ts (screen size, sprite and 9-slice drawing), input.ts (keys, touch)
    game/        town.ts (the map and what stands on it), mage.ts (the player's rules), fx.ts (effects playing
                 in the world), spells.ts (what a cast does), clock.ts (the step rate)
    scenes/      scene.ts (the Scene interface), town.ts (the town screen and HUD)
  tests/         Node tests for src/game/, run with tsx
```

## Loop and screen

`main.ts` steps the active scene 60 times a second (`STEP_HZ`) however fast the screen refreshes, then draws once per frame. The game draws in game pixels: the screen is 384 tall and 640 wide at 5:3, which is 20 by 12 tiles of 32px and the size the art and UI kit were made for. Wider or narrower windows (4:3 to 21:9) show more or less of the town sideways. Sprites are drawn on an offscreen layer and scaled up without smoothing; text is drawn afterwards straight onto the screen so it stays sharp.

## Assets

`src/assetUrls.ts` globs every PNG and TTF under `assets/` and registers its URL with `src/engine/assets.ts`; JSON files are bundled as data. Images decode once at boot, so drawing code reads them synchronously with `assetImage('props/well.png')`. In Node nothing is registered, which is why `src/game/` must not need images.

## The town

`src/game/town.ts` holds a 40 by 24 tile map. Terrain is stored on the tile corners, and each tile is picked from a 16-tile atlas by which of its four corners are that terrain (corner tiles, also called Wang tiles). Each atlas blends one terrain with grass, so different terrains need a strip of grass between them; `tests/town.ts` checks this.

Everything standing in the town (props, villagers, monsters) is a `Thing`: a sprite, the point where it meets the ground, and an optional solid box. `canStand(x, y)` answers whether the mage's feet fit somewhere: not off the map, not in water, not inside a solid box.

## The mage

`src/game/mage.ts` holds his position, facing (8 directions) and state: idle, walk or cast. `stepMage(mage, intent)` moves him one axis at a time so he slides along walls, and a cast roots him until its clip ends. His sheets are described by `assets/characters/mage/mage.json`.

## Spells and effects

`src/game/fx.ts` keeps the list of effects playing in the world: a sheet name from `assets/fx/effects.json`, a position, how long it has played and how long it lives. `src/game/spells.ts` decides what a cast does. `stepMage` reports when a cast starts and ends; the rune circle plays around the mage's feet for the cast, and the selected spell goes off as it ends. The three spells (fireball, water sprinkle, heal) are stand-ins for the rune system so the effects can be seen: none changes anything in the world. A fireball is a `Shot` that flies the way the mage faces and bursts on something solid or at the end of its range.

## Scenes and HUD

A `Scene` has `update()`, `draw(layer)` and an optional `drawText(screen)`. `TownScene` draws the visible tiles, then the effects marked `behind`, then things and the mage sorted by their ground line, then the effects marked `front`, then the HUD from the UI kit: 9-slice panels and bars with margins read from `assets/ui/kit.json`.

## Testing and CI

`npm test` runs the Node tests. CI (`.github/workflows/ci.yml`) type-checks, builds both builds and runs the tests on every pull request and push to main.

## Not here yet

Everything in the design doc beyond walking around: requests, runes and spellcrafting (the three spells are stand-ins), spells that affect anything, health and mana (the HUD bars show fixed numbers), day cycle, villager behaviour, combat, the mine, saves, sound, and the desktop and Android builds.
