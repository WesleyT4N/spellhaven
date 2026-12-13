# Runestead architecture

How the game is put together, one section per system. Describes `main` at 733f16f (2026-12-13).

Keep this file current: when a PR changes the structure described here (a new folder or module, a new system, a changed data flow, draw order, build step or test), update the matching section in the same PR and move the commit and date above. [CLAUDE.md](../CLAUDE.md) spells out which change touches which doc.

It follows [Spell VS Steel](https://github.com/WesleyT4N/spell-vs-steel)'s layout on purpose, so code and habits carry over.

- [Overview](#overview)
- [Assets](#assets)
- [Loop and screen](#loop-and-screen)
- [Input](#input)
- [The town](#the-town)
- [The mage](#the-mage)
- [Spells and effects](#spells-and-effects)
- [Scenes and HUD](#scenes-and-hud)
- [Build and publish](#build-and-publish)
- [Testing and CI](#testing-and-ci)
- [Not here yet](#not-here-yet)

## Overview

TypeScript and plain Canvas 2D, no engine, built by Vite into one self-contained HTML file. The rules live in `src/game/` as plain data and pure functions that take one `Intent` per step. Scenes turn input into that `Intent`, step the rules, then read them and draw. Nothing in `src/game/` draws or touches the browser, so the tests run it in Node.

```mermaid
flowchart LR
  shell["Shell: main.ts<br/>fixed 60 Hz step, one active Scene"] --> scene
  input["Keyboard and touch<br/>engine/input.ts"] -- "held keys, presses, stick" --> scene
  scene["TownScene<br/>scenes/town.ts"] -- Intent --> mage
  subgraph rules ["Rules (game/), no drawing, no DOM"]
    mage["Mage<br/>mage.ts"]
    spells["Spells and shots<br/>spells.ts"]
    fx["Effects playing<br/>fx.ts"]
    town["Town map and things<br/>town.ts"]
    mage -- "cast-start, cast-end" --> spells
    spells --> fx
    mage -- canStand --> town
    spells -- blocksShot --> town
  end
  rules -. "read each frame" .-> draw["Drawing<br/>scenes/town.ts + engine/gfx.ts"]
  assets["assets/<br/>through engine/assets.ts"] --> draw
  tests["Node tests<br/>tests/*.ts"] -. drive .-> rules
```

```mermaid
flowchart LR
  root["runestead/"] --> assets["assets/<br/>PNG, JSON, TTF the game ships"]
  root --> artsrc["art-src/<br/>source art, not shipped"]
  root --> src["src/"]
  root --> other["tests/ · scripts/ · docs/"]
  src --> game["game/<br/>the rules"]
  src --> scenes["scenes/<br/>screens and HUD"]
  src --> engine["engine/<br/>assets, drawing, input"]
  artsrc -. "scripts/tiles.py" .-> assets
  assets -. "read by" .-> engine
  scenes --> game
  scenes --> engine
```

| Path | What lives there |
| --- | --- |
| `src/main.ts` | Boot, window fitting, the fixed-step loop |
| `src/assetUrls.ts` | Hands every file under `assets/` to the asset registry (browser only) |
| `src/flags.ts` | Build flags (`DEV_TOOLS`) |
| `src/game/` | The rules: `town.ts` (the map and what stands on it), `mage.ts` (the player), `spells.ts` (what a cast does), `fx.ts` (effects playing in the world), `clock.ts` (the step rate) |
| `src/scenes/` | `scene.ts` (the `Scene` interface and the active scene), `town.ts` (the town screen, camera and HUD) |
| `src/engine/` | `assets.ts` (the registry), `gfx.ts` (screen size, sprite, sheet-cell and 9-slice drawing), `input.ts` (keys and touch) |
| `assets/` | Art, UI kit and fonts as real files. Nothing is written into the code. Detail in [ASSETS.md](ASSETS.md) |
| `art-src/` | Source art that is processed into `assets/` and not shipped (the tileset previews) |
| `scripts/` | `artifact.mjs` (packs a build as an artifact page), `tiles.py` (builds the terrain atlases) |
| `tests/` | Node tests for `src/game/`, run with tsx |

Import rule: `src/game/` imports only from `src/game/` and JSON under `assets/`. `src/engine/` never imports from `game/` or `scenes/`. Scenes may import from both.

## Assets

Art is real files under `assets/`, read through one registry, `src/engine/assets.ts`. What each folder holds, where it came from and what is still a placeholder is in [ASSETS.md](ASSETS.md).

```mermaid
flowchart TD
  files["assets/**/*.png, *.ttf"] --> glob["src/assetUrls.ts<br/>Vite import.meta.glob ?url"]
  meta["assets/**/*.json<br/>mage.json, effects.json, kit.json"] --> glob
  glob --> reg["engine/assets.ts, the one registry<br/>assetUrl, assetData, assetImage, assetPaths"]
  reg --> boot["main.ts boot<br/>loadImages() + loadFont()"]
  boot --> draw["drawing code reads images synchronously<br/>assetImage('props/well.png')"]
  meta -- "effects.json imported directly" --> fxts["game/fx.ts<br/>needs frame counts in Node too"]
```

- `main.ts` waits for every PNG to decode and for the Jersey 10 font before the first scene, so drawing never waits on a load.
- In Node nothing is registered: every lookup comes back empty and nothing draws. That is why `src/game/` must not need images. The one piece of asset data the rules need, `assets/fx/effects.json`, is imported as a module by `game/fx.ts` and not through the registry.
- A missing image draws nothing (`sprite`, `cell` and `nineSlice` skip it). Only the HUD bar fills throw.

## Loop and screen

`main.ts` steps the active scene 60 times a second (`STEP_HZ` in `game/clock.ts`) however fast the screen refreshes, then draws once per frame. Time owed after a pause is capped at 100 ms, so a tab that was in the background does not fast-forward.

```mermaid
flowchart LR
  raf["requestAnimationFrame"] --> owed["add elapsed time<br/>(at most 100 ms)"]
  owed --> step["while a step is owed:<br/>scene.update(), endStep()"]
  step --> layer["scene.draw(layer)<br/>offscreen, game pixels"]
  layer --> blit["scale to the window<br/>no smoothing"]
  blit --> text["scene.drawText(screen)<br/>sharp at any zoom"]
```

The game draws in game pixels. The screen is always 384 tall (`H`) and 640 wide at 5:3, which is 20 by 12 tiles of 32px and the size the art and UI kit were made for. `setView` in `engine/gfx.ts` widens or narrows it with the window, between 4:3 and 21:9, so other shapes show more or less of the town sideways and there are no black bars. Sprites go to an offscreen layer that is scaled up without smoothing. Text is drawn afterwards straight onto the real canvas, in the same game-pixel coordinates, so it stays sharp.

## Input

`src/engine/input.ts` only tracks what is held and what was pressed since the last step. It knows nothing about the game. `main.ts` calls `endStep()` after every step, so a press is seen by exactly one step.

| Input | Keyboard | Touch |
| --- | --- | --- |
| Walk | WASD or arrow keys (`moveAxis`) | Drag on the left half: a stick appears under the thumb and snaps to 8 directions |
| Cast | Space | Tap the right half (`castTapped`) |
| Pick a spell | 1, 2, 3 | Not in yet |
| Collision overlay (dev build) | ` | |

`TownScene.update()` turns these into the `Intent` the rules take. The HUD shows the touch controls once a touch has been seen (`touchActive`). The keys are placeholders until the rune controls are designed.

## The town

`src/game/town.ts` holds a 40 by 24 tile map (1280 by 768 map pixels). Terrain is stored on the tile corners, and each tile is picked from a 16-tile atlas by which of its four corners are that terrain (corner tiles, also called Wang tiles): index = NW×1 + NE×2 + SW×4 + SE×8. Each atlas blends one terrain with grass, so different terrains need a strip of grass between them. `tests/town.ts` checks this.

```mermaid
flowchart LR
  paint["paint(terrain, block)<br/>fills corner points"] --> corners["corners<br/>41 x 25 grid"]
  corners --> tileAt["tileAt(tx, ty)<br/>atlas + index 0..15"]
  tileAt --> ground["TownScene.drawGround"]
  corners --> terrainAtPx["terrainAtPx(x, y)"]
  terrainAtPx --> canStand["canStand(x, y)<br/>map edge, water, solid boxes"]
  things["things: Thing[]<br/>props, villagers, monsters"] --> canStand
  things --> blocksShot["blocksShot(x, y)<br/>solid boxes and map edge, not water"]
```

Everything standing in the town is a `Thing`: a sprite, the point where it meets the ground (`x`, `y` in map pixels, with `foot` the matching point in the sprite), and an optional `solid` box. `canStand` answers whether a walker's feet (`FEET`) fit somewhere. `blocksShot` answers whether a spell in the air stops there. The layout, the collision boxes and the three monsters standing at the forest edge are stand-ins.

## The mage

`src/game/mage.ts` holds the mage's position, facing (8 directions) and state.

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> walk: direction held
  walk --> idle: released
  idle --> cast: cast pressed (cast-start)
  walk --> cast: cast pressed (cast-start)
  cast --> idle: after CAST_STEPS (cast-end)
```

`stepMage(mage, intent)` advances one step and returns `'cast-start'`, `'cast-end'` or null. Walking moves one axis at a time so the mage slides along walls, and a diagonal covers the same ground per second as a straight line. A cast roots the mage for `CAST_STEPS` (36 steps, the 6-frame clip at 10 fps), which is the design's cast-time risk. The sheets are described by `assets/characters/mage/mage.json` (cell size, foot point, which row or column is which direction) and drawn by `TownScene.drawMage`.

## Spells and effects

`src/game/fx.ts` keeps the list of effects playing in the world. An `Fx` is a sheet name from `assets/fx/effects.json`, a position, how many steps it has played and how many it lives, plus an optional mirror or angle. `src/game/spells.ts` decides what a cast does.

```mermaid
sequenceDiagram
  participant S as TownScene.update
  participant M as stepMage
  participant P as spells.ts
  participant F as fx list
  S->>M: Intent (cast pressed)
  M-->>S: cast-start
  S->>P: castStart
  P->>F: rune circle (ground + motes) for CAST_STEPS
  Note over M: rooted for 36 steps
  M-->>S: cast-end
  S->>P: castEnd
  P->>F: the selected spell's effects
  loop every step
    S->>P: stepSpells (move shots, stepFx)
  end
```

| Spell | What `castEnd` does |
| --- | --- |
| Fireball | Adds a `Shot` that flies the way the mage faces at `SHOT_SPEED`, carrying a looping `fireball-shot` effect. It bursts (`fireball-impact`) on `blocksShot` or after `SHOT_RANGE` |
| Sprinkle | Plays `water-sprinkle` from the staff tip, mirrored when facing west |
| Heal | Plays `heal-ring` and `heal-plus` on the mage |

The three spells are stand-ins for the rune system so the effects can be seen. None changes anything in the world.

## Scenes and HUD

A `Scene` (`src/scenes/scene.ts`) has `update()`, `draw(layer)` and an optional `drawText(screen)`. `setScene` and `getScene` hold the one active scene. For now there is only `TownScene`. It owns the mage and spell state, steps them, and draws with a camera centred on the mage and stopped at the map's edges.

Draw order, back to front:

```mermaid
flowchart LR
  g["Ground tiles<br/>the visible ones only"] --> b["Effects marked behind"]
  b --> t["Things and the mage<br/>sorted by ground line y"]
  t --> f["Effects marked front"]
  f --> d["Collision overlay<br/>dev build only"]
  d --> h["HUD sprites<br/>screen space"]
  h --> x["Text<br/>drawText, on the real canvas"]
```

Sorting by ground line is what lets the mage walk behind a hut and in front of it. The HUD is built from the UI kit: 9-slice panels, bars and slots with margins and colours read from `assets/ui/kit.json`. It shows health and mana bars top left (fixed numbers for now), the three spell slots bottom middle, and the touch stick and cast button once a touch has been seen. The key hint line is the only text.

## Build and publish

| Command | Output |
| --- | --- |
| `npm run dev` | Vite dev server with live reload |
| `npm run build` | Type-check, then `dist/index.html`: the whole game in one file, dev tools on |
| `npm run build:prod` | The same into `dist-prod/`, dev tools off (`--mode prod`) |
| `npm run tiles` | Rebuild `assets/tiles/` from `art-src/tiles/` (Python with Pillow) |

`vite-plugin-singlefile` packs the code and every asset (as data URLs) into `index.html`, so a build can be published as a claude.ai artifact page. `vite.config.ts` sets `__DEV_TOOLS__`, which `src/flags.ts` exposes as `DEV_TOOLS`; the prod build drops the dev code. After each build, `scripts/artifact.mjs` also writes `artifact.html` beside it: the canvas, styles and scripts without the outer page.

Spell VS Steel's desktop (Electron) and Android (Capacitor) builds are not set up here.

## Testing and CI

`npm test` runs the Node tests with tsx. Each is a plain script of assertions over `src/game/`.

| Test | Checks |
| --- | --- |
| `tests/town.ts` | Every tile has art, no tile touches two non-grass terrains or uses the rough diagonal tiles, the start is standable, solid things block |
| `tests/mage.ts` | Walk speed straight and diagonal, facing, the cast root, sliding along the well |
| `tests/spells.ts` | Every effect sheet's layout adds up, one-shot effects end, the rune circle lasts the cast, fireball range and early burst, sprinkle mirroring, heal's two layers |

`npm run typecheck` type-checks the game and the tests. CI (`.github/workflows/ci.yml`) type-checks, builds both builds and runs the tests on every pull request and push to main. A change that touches only Markdown or `docs/` skips CI.

## Not here yet

Everything in the [design doc](https://claude.ai/artifact/PN9r1RSgLGPNMJTUWhc9RX) beyond walking around and casting for show: requests, runes and spellcrafting, spells that affect anything, health and mana, the day cycle, villager behaviour, combat, the mine, saves, sound, more than one scene, and the desktop and Android builds. When one of these lands, give it its own section here.
