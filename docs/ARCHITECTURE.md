# Runestead architecture

How the game is put together, one section per system. Describes `main` at 2fd20d6 (2026-12-13).

Keep this file current: when a PR changes the structure described here (a new folder or module, a new system, a changed data flow, draw order, build step or test), update the matching section in the same PR and move the commit and date above. [CLAUDE.md](../CLAUDE.md) spells out which change touches which doc.

It follows [Spell VS Steel](https://github.com/WesleyT4N/spell-vs-steel)'s layout on purpose, so code and habits carry over.

- [Overview](#overview)
- [Assets](#assets)
- [Loop and screen](#loop-and-screen)
- [The World and the step](#the-world-and-the-step)
- [Events](#events)
- [The day loop](#the-day-loop)
- [Saves](#saves)
- [Areas](#areas)
- [The forest, the bag and gathering](#the-forest-the-bag-and-gathering)
- [Actors and the mage](#actors-and-the-mage)
- [Spells and the effect pipeline](#spells-and-the-effect-pipeline)
- [Content tables](#content-tables)
- [Input and controls](#input-and-controls)
- [Scenes, overlays and HUD](#scenes-overlays-and-hud)
- [Where each system plugs in](#where-each-system-plugs-in)
- [Verification tools](#verification-tools)
- [Build and publish](#build-and-publish)
- [Testing and CI](#testing-and-ci)
- [Not here yet](#not-here-yet)

## Overview

TypeScript and plain Canvas 2D, no engine, built by Vite into one self-contained HTML file. The game opens on a title screen, which starts the play scene with a new or a saved game. Everything that changes during play is one plain object, the `World`. One function, `stepWorld(world, intent)`, advances it a step and returns a list of events. The play scene turns input into that `Intent`, steps the World, turns the events into effects, and draws what it finds. Nothing in `src/game/` draws or touches the browser, so the tests and tools run it in Node.

```mermaid
flowchart LR
  shell["Shell: main.ts<br/>fixed 60 Hz step, one active Scene"] --> scene
  input["Keyboard and touch<br/>engine/input.ts"] -- "held keys, presses, taps" --> controls["scenes/controls.ts"]
  controls -- "Intent, UiInput" --> scene["PlayScene<br/>scenes/play.ts"]
  scene -- "stepWorld(world, intent)" --> rules
  rules -- "events" --> scene
  subgraph rules ["Rules (game/), no drawing, no DOM"]
    world["World<br/>world.ts"]
    systems["mage, spells, effects, bag,<br/>one file per system"]
    areas["Areas<br/>area.ts, areas/"]
    data["Content tables<br/>data/"]
    systems --> world
    systems --> areas
    systems --> data
  end
  scene -- "top overlay takes input" --> overlays["Overlay stack<br/>scenes/overlays/"]
  rules -. "read each frame" .-> draw["Drawing<br/>play.ts, hud.ts, day.ts, worldFx.ts, engine/gfx.ts"]
  title["TitleScene<br/>scenes/title.ts"] -- "new game or Continue" --> scene
  scene -- "each morning, and on leaving" --> saving["scenes/saving.ts<br/>game/save.ts + engine/storage.ts"]
  saving -- "the saved World" --> title
  assets["assets/<br/>through engine/assets.ts"] --> draw
  tools["Node tests, npm run sim,<br/>npm run drive"] -. drive .-> rules
```

```mermaid
flowchart LR
  root["runestead/"] --> assets["assets/<br/>PNG, JSON, TTF the game ships"]
  root --> artsrc["art-src/<br/>source art, not shipped"]
  root --> src["src/"]
  root --> other["tests/ · scripts/ · docs/"]
  src --> game["game/<br/>the rules"]
  game --> gdata["data/<br/>content tables"]
  game --> gareas["areas/<br/>maps as data"]
  src --> scenes["scenes/<br/>screens, HUD, controls"]
  scenes --> overlays["overlays/<br/>menus"]
  src --> engine["engine/<br/>assets, drawing, input"]
  src --> dev["dev/<br/>script, text map, browser hook"]
  artsrc -. "scripts/tiles.py" .-> assets
  assets -. "read by" .-> engine
  scenes --> game
  scenes --> engine
  dev --> game
  dev --> scenes
```

| Path | What lives there |
| --- | --- |
| `src/main.ts` | Boot, window fitting, the fixed-step loop |
| `src/assetUrls.ts` | Hands every file under `assets/` to the asset registry (browser only) |
| `src/flags.ts` | Build flags (`DEV_TOOLS`) |
| `src/game/world.ts` | The `World` type, `newWorld()`, `stepWorld()` with the step order, interacting and exits |
| `src/game/events.ts`, `intent.ts`, `clock.ts`, `rng.ts` | The event list, the `Intent`, the step rate, seeded random numbers |
| `src/game/time.ts`, `save.ts` | The clock, the week, going to bed and the change of day; a World to save text and back |
| `src/game/actors.ts`, `mage.ts` | The shared actor shape with HP; the mage |
| `src/game/area.ts`, `areas/` | The `Area` type, ground, collision and exits; `areas/town.ts` and `areas/forest.ts` are the two maps as data and `areas/index.ts` lists every area |
| `src/game/spells.ts`, `effects.ts`, `fx.ts` | What a cast does; the one effect pipeline; effect-sheet frame maths |
| `src/game/progress.ts`, `bag.ts` | Gold, XP, unlocks and `grant()`; item stacks, gathering spots and what was gathered this trip |
| `src/game/villagers.ts`, `monsters.ts`, `requests.ts`, `tower.ts`, `defense.ts` | One file per system still to be built. Each holds its slot of the World and its line in the step order, and does nothing yet beyond placing villagers and monsters |
| `src/game/data/` | Content tables: `runes`, `spells`, `items`, `plants`, `monsters`, `villagers`, `requests`, `recipes`, `wards` |
| `src/scenes/` | `scene.ts` (the `Scene` interface), `title.ts` (the title screen), `play.ts` (the play scene and camera), `hud.ts`, `day.ts` (the time-of-day tint and the clock), `controls.ts` (keys and touch to `Intent`), `worldFx.ts` (events to effects), `notes.ts` (pickup notes), `saving.ts` (the save slot), `menu.ts` (a column of buttons), `ui.ts` (parchment drawing helpers) |
| `src/scenes/overlays/` | `overlay.ts` (the stack), `pause.ts` (the pause menu), `bag.ts` (the bag screen), `sleep.ts` (the question at the bed), `daySummary.ts` (the page between two days) |
| `src/engine/` | `assets.ts` (the registry), `gfx.ts` (screen size, sprite, sheet-cell and 9-slice drawing), `input.ts` (keys, touch, taps), `storage.ts` (text kept between visits) |
| `src/dev/` | Tools for checking the game: `script.ts` (the script language), `ascii.ts` (the world as text), `hook.ts` (`window.runestead` in the dev build) |
| `assets/` | Art, UI kit and fonts as real files. Nothing is written into the code. Detail in [ASSETS.md](ASSETS.md) |
| `art-src/` | Source art that is processed into `assets/` and not shipped (the tileset previews) |
| `scripts/` | `artifact.mjs` (packs a build as an artifact page), `tiles.py` (builds the terrain atlases), `sim.ts` (play the rules from a terminal), `drive.ts` (drive the built game in a headless browser) |
| `tests/` | Node tests for `src/game/`, property tests, and one browser test, run with tsx |

Import rules: `src/game/` imports only from `src/game/` and JSON under `assets/`. `src/engine/` never imports from `game/` or `scenes/`. Scenes may import from both. `src/dev/script.ts` and `ascii.ts` import only from `game/`, so they run in Node; `hook.ts` also imports scenes.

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
- In Node nothing is registered: every lookup comes back empty and nothing draws. That is why `src/game/` must not need images. The one piece of asset data the rules need, `assets/fx/effects.json`, is imported as a module by `game/fx.ts` and not through the registry. The content tables in `src/game/data/` are TypeScript for the same reason.
- A missing image draws nothing (`sprite`, `cell` and `nineSlice` skip it). Only the HUD bar fills throw.

## Loop and screen

`main.ts` steps the active scene 60 times a second (`STEP_HZ` in `game/clock.ts`) however fast the screen refreshes, then draws once per frame. Time owed after a pause is capped at 100 ms, so a tab that was in the background does not fast-forward. In the dev build the dev hook can stop this clock and step the game itself (see [Verification tools](#verification-tools)); drawing carries on.

```mermaid
flowchart LR
  raf["requestAnimationFrame"] --> owed["add elapsed time<br/>(at most 100 ms)"]
  owed --> step["while a step is owed:<br/>scene.update(), endStep()"]
  step --> layer["scene.draw(layer)<br/>offscreen, game pixels"]
  layer --> blit["scale to the window<br/>no smoothing"]
  blit --> text["scene.drawText(screen)<br/>sharp at any zoom"]
```

The game draws in game pixels. The screen is always 384 tall (`H`) and 640 wide at 5:3, which is 20 by 12 tiles of 32px and the size the art and UI kit were made for. `setView` in `engine/gfx.ts` widens or narrows it with the window, between 4:3 and 21:9, so other shapes show more or less of the area sideways and there are no black bars. Sprites go to an offscreen layer that is scaled up without smoothing. Text is drawn afterwards straight onto the real canvas, in the same game-pixel coordinates, so it stays sharp.

## The World and the step

`src/game/world.ts`. The `World` is everything that changes during play, as plain data: numbers, strings, arrays and plain objects, with no classes, no `Infinity` and no references between parts. `JSON.stringify(world)` is therefore a complete save (see [Saves](#saves)), and a loaded copy plays on exactly as the original would. The property tests check this at random moments of random games.

| Part of the World | Holds today | Type lives in |
| --- | --- | --- |
| `version`, `step`, `rng` | Save version, steps played, the random number state | `world.ts`, `rng.ts` |
| `mage` | An actor plus the area he is in, mana, and the cast in progress | `mage.ts` |
| `areas[id]` | Per area: the villagers and monsters standing there, and a per-prop state record, where a gathering spot keeps the day it was picked | `world.ts` (`AreaState`) |
| `spells` | The selected stand-in spell and the shots in flight | `spells.ts` |
| `progress`, `bag` | Gold, XP, unlock flags; item counts, and how many of them were gathered on this trip out of town | `progress.ts`, `bag.ts` |
| `time` | The day, the minute of the day and the steps into it, whether today began late, and the gold and XP held at dawn | `time.ts` |
| `villagers`, `monsters`, `requests`, `tower`, `defense` | Empty slots | The file of the same name |

The camera, the effects that are playing and which overlay is open are not in the World. They belong to the play scene and are not saved.

`stepWorld(world, intent)` is the only thing that changes a World during play. It runs every system once, in a fixed order, and returns the step's events. A system that runs later in the step can read what earlier ones reported: spells go off by reading the mage's `cast-end` event.

```mermaid
flowchart TD
  i["Intent for this step"] --> t
  t["stepTime<br/>the clock, going to bed, the change of day"] --> r["readRunes<br/>rune keys pick a stand-in spell"]
  r --> m["stepMage<br/>walk, start or finish a cast"]
  m --> s["stepSpells<br/>finished casts go off, shots move and land"]
  s --> v["stepVillagers, stepMonsters, stepDefense<br/>(do nothing yet)"]
  v --> x["stepInteract<br/>what the interact key reached"]
  x --> g["stepBag<br/>picks the gathering spot interact reached"]
  g --> q["stepRequests, stepTower<br/>(do nothing yet)"]
  q --> e["stepExits<br/>walking into another area"]
  e --> d["remove actors at zero HP"]
  d --> out["events for this step"]
```

Only the area the mage is in is stepped. Rules must use the World's own random numbers (`rand(world.rng)`) and never `Math.random` or the time of day, so the same seed and the same presses always give the same game.

## Events

`src/game/events.ts` lists everything `stepWorld` can report, as one `GameEvent` union. The rules never draw or play a sound; they push events, and the scene reacts. `eventsOf(events, 'actor-hurt')` picks one type out of a step's list.

| Event | Reported when |
| --- | --- |
| `cast-start`, `cast-end` | The mage begins a cast, and when its cast time is up |
| `spell-cast` | A spell goes off (same step as `cast-end`) |
| `shot-burst` | A shot lands on something or runs out of range |
| `effect-landed` | An effect reaches an actor, a prop or a tile, whatever it then does |
| `actor-hurt`, `actor-healed`, `actor-died` | An effect changed an actor's HP |
| `interact` | The interact key reached an actor or a usable prop |
| `area-changed` | The mage walked through an exit |
| `granted` | `grant()` paid out a reward |
| `gathered` | A gathering spot was picked (same step as its `interact` and `granted`) |
| `day-ended`, `day-started` | The mage went to bed or passed out, and the next morning began (both in the same step, in that order) |

## The day loop

`src/game/time.ts`. The clock turns steps into game minutes: 63 steps are one minute, so a full day from 6 AM to 1 AM lasts just under 20 real minutes. `world.time.minutes` counts from the midnight the day began on and runs past 1440 after midnight, so 1 AM is 1500. Nothing reads the real clock. The World is not stepped while an overlay is open, so the clock stops in every menu.

```mermaid
stateDiagram-v2
  [*] --> awake: new game, day 1 at 6 AM
  awake --> awake: each step, 63 steps to a game minute
  awake --> night: sleep at the bed (day-ended, slept)
  awake --> night: the clock reaches 1 AM (day-ended, passed-out)
  night --> awake: slept, wake at 6 AM with full mana (day-started)
  night --> awake: passed out, wake at 10 AM with half mana (day-started, late)
```

The night is not a state the World is ever left in: `endDay` closes one day and sets up the next inside a single step, so a save never catches it half done. The next morning the mage is at home (the town's start spot, or the nearest free ground if someone is standing there), idle, with full health, with a full mana bar after sleeping or half of one after passing out, and every shot in flight is dropped. `day-ended` carries the gold and XP earned since dawn, which is what `dawnGold` and `dawnXp` are kept for.

`stepTime` runs first in the step, so every other system can read `day-started` in the step it happens and do its morning work there (a counter that ticks down overnight, a villager going back to work). For the time of day they read `world.time` through `phaseOf` (day, evening from 6 PM, night from 9 PM). The week is derived from the day count: `dayOfWeek`, `weekOf`, `isDefenseDay` and `daysToDefense`, with the defense night on the seventh day. Days keep counting after day 7; nothing ends the week yet.

Going to bed is an `Intent`: `sleep` is honoured only when a bed is within reach (`nearBed`). The player never presses it directly. Using the bed reports `interact`, the play scene opens the sleep question, and a yes puts `sleep` on the next step's intent.

```mermaid
sequenceDiagram
  participant P as Player
  participant S as PlayScene
  participant W as stepWorld
  participant G as saving.ts
  P->>S: E at the bed
  S->>W: Intent (interact)
  W-->>S: interact, use tower-door
  S->>S: push SleepOverlay
  P->>S: Sleep until morning
  S->>W: Intent (sleep)
  W-->>S: day-ended, day-started
  S->>G: saveGame(world), the new morning
  S->>S: push DaySummaryOverlay
  P->>S: Start day 2
```

Stand-ins and placeholders, none of them decided: the bed is the tower's door (`BED_USE`) and home is the town square, until the tower has an inside; the 6 AM start, the 10 AM late wake, the evening and night hours; sleeping is allowed at any hour; passing out restores health like sleep does. How the day looks is in `src/scenes/day.ts`: the world is multiplied by a colour that runs from a warm dawn through plain daylight to sunset and a blue night, and the clock panel shows the day, the time in ten-minute steps (in red for the last hour) and the days left until the defense night. The colours are Claude's pick.

## Saves

A save is the World as JSON in an envelope that names the game and the version: `{ game, version, world }`. `src/game/save.ts` writes and reads that text and is pure. `src/engine/storage.ts` keeps text in the browser's local storage and knows nothing about the game. `src/scenes/saving.ts` joins the two into the one save slot.

```mermaid
flowchart LR
  morning["'day-started'<br/>PlayScene.onDayEvents"] --> save
  quit["Save and quit<br/>pause menu"] --> save
  hidden["page hidden or closed<br/>main.ts calls scene.leave()"] --> save
  newgame["New game<br/>title screen"] --> save
  save["saveGame(world)<br/>scenes/saving.ts"] --> text["saveText(world)<br/>game/save.ts"]
  text --> store["writeText<br/>engine/storage.ts, localStorage"]
  store --> read["readText"] --> load["loadSave(text)<br/>parse, upgrade by version, fill, check"]
  load -- "a World" --> cont["Continue<br/>title screen"]
  load -- "null" --> none["no Continue offered"]
```

The game saves each morning and whenever the player leaves, so a save can hold a day in full flight: a cast half done, shots in the air, the clock part way through a minute. A loaded World plays on exactly as the original would have, which the property tests check through the real save text.

`loadSave` never throws. It returns null for text that is not a save, for a save from a newer build, and for an older save with no upgrade path. An older save is brought up one version at a time by `UPGRADES`; whoever bumps `WORLD_VERSION` adds the step for the version they leave behind. After upgrading, the save is given anything a new World has and it lacks, one level deep (a system's slot, a field of a slot, an area), so a field added without a version bump does not break older saves. Last it checks the few fields the game cannot start without. It is not a full check: a damaged save that is still well-formed JSON can load with a bad value in it.

Where the browser gives the page no storage, `storage.ts` keeps the text in memory until the page closes, and the title screen says so. Whether the published artifact page keeps local storage has not been checked from inside that page.

## Areas

`src/game/area.ts` defines an `Area`: one map the mage can walk on. It is fixed data and is never saved. `src/game/areas/town.ts` is the town and `areas/forest.ts` the forest, each a 40 by 24 tile map (1280 by 768 map pixels), and `areas/index.ts` lists every area by id. Both layouts and their collision boxes are stand-ins.

Terrain is stored on the tile corners, and each tile is picked from a 16-tile atlas by which of its four corners are that terrain (corner tiles, also called Wang tiles): index = NW×1 + NE×2 + SW×4 + SE×8. Each atlas blends one terrain with grass, so different terrains need a strip of grass between them. `tests/area.ts` checks this for every area.

```mermaid
flowchart LR
  paint["paint(area, terrain, block)<br/>fills corner points"] --> corners["area.corners"]
  corners --> tileAt["tileAt(area, tx, ty)<br/>atlas + index 0..15"]
  tileAt --> ground["PlayScene.drawGround"]
  corners --> canStand["canStand(area, x, y, feet, others)<br/>map edge, water, solid props, living actors"]
  props["area.props<br/>sprite, base point, solid box, use, plant"] --> canStand
  canStand --> move["moveActor<br/>one axis at a time, so walkers slide along walls"]
  props --> propAt["propAt, blocksShot<br/>solid props and the edge stop a shot, water does not"]
  exits["area.exits<br/>a strip of ground, a target area and spot"] --> exitAt["exitAt"]
  spawns["area.spawns<br/>named spots, some naming a monster"] --> place["placeMonsters (monsters.ts)"]
```

A `Prop` is something that stands still: a sprite, the point where it meets the ground, an optional `solid` box, an optional `use` name that the interact key reports, and an optional `plant` that makes it a gathering spot (next section). An `Exit` moves the mage to a spot in another area when his feet enter its strip; shots in flight are dropped. Exits come in pairs: the east end of the town's road leads to the west end of the forest's path and back. `tests/forest.ts` walks every area from its start and checks that each exit, spawn point and usable prop can be reached. `actorAt` finds the living actor at a point, which is how a shot finds its target.

## The forest, the bag and gathering

`src/game/areas/forest.ts` is the forest: forest floor thick with trees, grass clearings joined by a dirt path, a pond, and the placeholder monsters standing in the far clearing and the south grove. It is as big as the town, which is decided; its layout, where it joins the town and what grows there are stand-ins. The clearings and paths are painted by hand. The trees are placed by a rule: about half of the tiles that are all forest floor get an oak or a pine, chosen by a fixed hash of the tile, so they stand in the same places every time. A tree blocks only its trunk.

`src/game/bag.ts` holds the bag and the gathering rule. A gathering spot is a `Prop` with `use: 'gather'` and a `plant`, a row of `data/plants.ts` saying which item it gives, how many, how many days it takes to grow back and its two sprites. Spots are not solid: the mage walks over them.

```mermaid
flowchart TD
  key["interact pressed"] --> si["stepInteract<br/>reports interact (use: gather, the prop)"]
  si --> sb["stepBag reads this step's interact events"]
  sb --> ripe{"ripe?<br/>never picked, or day >= pickedDay + regrowDays"}
  ripe -- no --> nothing["nothing happens"]
  ripe -- yes --> count["count: min to max, from world.rng"]
  count --> mark["areas[area].props[prop].pickedDay = time.day"]
  mark --> grant["grant(): item into the bag, reports granted"]
  grant --> trip["bag.trip[item] += count (outside the town)"]
  trip --> ev["reports gathered (prop, plant, item, count, where)"]
  ev --> note["PlayScene: a pickup note floats up,<br/>the spot draws its picked sprite"]
  day["time.day moves on (the day loop)"] -. "makes it ripe again" .-> ripe
```

```mermaid
stateDiagram-v2
  [*] --> ripe
  ripe --> growing: picked (gathered)
  growing --> ripe: regrowDays later
```

- Nothing ticks to grow a spot back. `ripe(world, area, prop)` compares the day it was picked with the calendar, so whatever moves `world.time.day` grows the forest back. The day loop is not in yet, so in play a picked spot stays picked; the dev script's `day <n>` moves the calendar.
- Everything gathered is paid out by `grant()`, like every other reward.
- `bag.trip` counts what was gathered since the mage last left the town (`HOME`), for the knockout rule to read when it lands. It is never more than the bag holds: taking items out shrinks it, and a step in the town clears it.
- Two rows today, both placeholders: a herb patch (1 or 2 herbs, back in 2 days) and a redcap cluster (1 redcap, back in 3 days). Nine herb patches grow in the clearings and eight redcap clusters under the trees.

## Actors and the mage

`src/game/actors.ts`. The mage, villagers and monsters are all an `Actor`: an id, a kind, a team, the data-table row it came from, a position, a facing (8 directions), a state with a step counter, HP, and the feet box it stands on. Spells, collision and drawing treat them alike. `hurt` and `mend` are the only way HP changes and keep it between zero and the maximum. An actor at zero HP is dead, stops blocking, and is removed from its area at the end of the step.

Villagers are placed at their daytime spots by `villagers.ts` and monsters on spawn points by `monsters.ts`, both from the tables in `data/`. They stand still.

`src/game/mage.ts` adds the area he is in, mana, and the cast in progress.

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> walk: direction held
  walk --> idle: released
  idle --> cast: cast pressed (cast-start)
  walk --> cast: cast pressed (cast-start)
  cast --> idle: after the spell's castSteps (cast-end)
```

A diagonal covers the same ground per second as a straight line. A cast roots the mage for the spell row's `castSteps` (36 steps for all three stand-ins, the 6-frame clip at 10 fps). The design has since decided he should walk slowly while casting; that change belongs with the rune system. Nothing spends mana or hurts the mage yet, so both bars stay full. The sheets are described by `assets/characters/mage/mage.json` and drawn by `PlayScene.drawMage`.

## Spells and the effect pipeline

`src/game/spells.ts` decides what a cast does and `src/game/effects.ts` is the one way anything affects anything. A spell does not know what it is for: it lands effects on targets, and each effect carries a tag (`fire`, `water`, `earth`, `wind`, `heal`, `force`). `landEffect` always reports `effect-landed`, so a request, a prop or a sound can react to a tag reaching a target. On an actor it also changes HP: damage only hurts the other team and heal only mends the same team, which is a placeholder rule for "no friendly fire".

```mermaid
sequenceDiagram
  participant W as stepWorld
  participant M as stepMage
  participant P as stepSpells
  participant E as landEffect
  participant S as PlayScene
  W->>M: Intent (cast pressed)
  M-->>W: cast-start
  Note over M: rooted for castSteps
  M-->>W: cast-end
  W->>P: this step's events
  P-->>W: spell-cast
  P->>E: spray and aura land at once
  loop every step
    P->>P: shots move
    P->>E: a shot that meets an actor or prop lands
  end
  E-->>W: effect-landed, actor-hurt, actor-healed, actor-died
  W-->>S: all events
  S->>S: worldFx.ts starts the effect sheets
```

| Stand-in spell | Shape | Lands |
| --- | --- | --- |
| Fireball | `shot`: flies the way the mage faces, lands on the first actor or solid prop, or bursts at the end of its range | `fire`, 10 damage |
| Sprinkle | `spray`: a circle in front of the mage; lands on every actor and prop in it and on the tile at its centre | `water` |
| Heal | `aura`: the mage and every actor near him | `heal`, 15 HP |

The three spells are rows of `data/spells.ts`, picked with the 1, 2 and 3 keys. They are stand-ins for rune combinations, and every number is a placeholder. A fireball now hurts the placeholder monsters and two kill one.

Effects on screen are looks, not rules. `src/scenes/worldFx.ts` reads the events, starts the sheets each spell row names, and draws them along with the shots in flight. The list of playing effects belongs to the play scene. `src/game/fx.ts` holds the frame maths so it can be tested in Node.

## Content tables

Content is data in `src/game/data/`, one table per file, each exporting its row type and its rows. They match the tables in the design doc, so filling a row there becomes a row here without new code. `tests/data.ts` checks that ids are unique and that every reference (an item, a rune, an effect sheet, a sprite file) exists.

| Table | Rows today |
| --- | --- |
| `runes.ts` | Fire, water, earth, wind, under the working names Ember, Tide, Root, Gale |
| `spells.ts` | The three stand-in spells |
| `items.ts` | Six placeholder items, each with a buy and a sell price and a line for the bag screen |
| `plants.ts` | What grows at a gathering spot: herb patch and redcap cluster |
| `monsters.ts` | Bramble Imp, Capling, Lantern Shade, with placeholder numbers |
| `villagers.ts` | The starting five, with a daytime and an evening spot |
| `requests.ts`, `recipes.ts`, `wards.ts` | The row shapes only, no rows |

## Input and controls

`src/engine/input.ts` only tracks what is held, what was pressed since the last step, and where the screen was tapped. It knows nothing about the game. `main.ts` calls `endStep()` after every step, so a press is seen by exactly one step.

`src/scenes/controls.ts` is the only file that knows which key does what. Once per step `readControls()` returns the `Intent` for the rules, a `UiInput` for the top overlay, and the pause, bag and dev keys. No rule and no overlay knows whether a keyboard or a touch screen is in use.

| Input | Keyboard | Touch |
| --- | --- | --- |
| Walk | WASD or arrow keys | Drag on the left half: a stick appears under the thumb and snaps to 8 directions |
| Cast | Space | Tap the right half |
| Rune slots (pick a stand-in spell for now) | 1, 2, 3, 4 | Not in yet |
| Interact | E. At the tower's door it asks whether to go to bed | Not in yet |
| Quick items, saved combination | Q and F, R. In the `Intent`, read by nothing yet | Not in yet |
| Bag screen | B, and B or Esc to close it | Not in yet (tapping outside it closes it) |
| Pause | Esc | Not in yet |
| In a menu (overlays and the title screen) | W and S or the up and down arrows to move, Enter or Space or E to confirm, Esc to go back | Tap a button |
| Dev overlay (dev build) | ` | |

The keys are placeholders until the controls are designed.

## Scenes, overlays and HUD

A `Scene` (`src/scenes/scene.ts`) has `update()`, `draw(layer)`, an optional `drawText(screen)` and an optional `leave()`, which `main.ts` calls when the page is hidden or closed. `setScene` and `getScene` hold the one active scene.

The game opens on `TitleScene` (`src/scenes/title.ts`). It offers Continue, with the saved day and time, when the save slot holds a game this build can read, and New game, which asks a second time before replacing a save. Either starts `PlayScene` (`src/scenes/play.ts`), which owns the World, the list of playing effects and the overlay stack. Save and quit in the pause menu goes back to the title. The title screen's look is a stand-in.

```mermaid
flowchart TD
  c["readControls()"] --> o{"overlay open?"}
  o -- yes --> top["top overlay.update(ui)<br/>the World waits"]
  o -- no --> p{"pause pressed?"}
  p -- yes --> push["push PauseOverlay"]
  p -- no --> b{"bag pressed?"}
  b -- yes --> pushb["push BagOverlay"]
  b -- no --> step["stepWorld(world, intent)"]
  step --> ev["onEvents: start effects and pickup notes,<br/>start the fade on a new area,<br/>keep the last few for the dev overlay"]
  ev --> fx["stepFx, stepNotes"]
```

Overlays (`src/scenes/overlays/`) are the menus that open over the play scene. They stack: the top one takes the input, and while any is open the World is not stepped and effects freeze. An overlay returns `'close'` from `update` to be popped. Every open overlay's sprites are drawn, bottom to top, and only the top one's text. The pause menu is the pattern for the rest: it works by key and by tap. The bag screen (`overlays/bag.ts`) shows every stack in the bag on a 6 by 4 grid, in item-table order, with the chosen item's name, count, description and sell price beside it. It only shows the bag: using, dropping and selling arrive with the systems that need them. The bag key closes it as well as Esc. The question at the bed and the day's summary, which fades to night before it can be closed, are the other two. `src/scenes/menu.ts` is the column of buttons that the pause menu, the bed question and the title screen share.

Draw order, back to front:

```mermaid
flowchart LR
  g["Ground tiles<br/>the visible ones only"] --> b["Effects marked behind"]
  b --> t["Props, actors and the mage<br/>sorted by ground line y"]
  t --> f["Effects marked front,<br/>shots in flight"]
  f --> n["Pickup note icons"]
  n --> d["Dev overlay boxes<br/>dev build only"]
  d --> sky["Time-of-day tint<br/>day.ts, over the whole world"]
  sky --> fade["Fade from black<br/>after a new area"]
  fade --> h["HUD and clock sprites<br/>screen space"]
  h --> ov["Overlays"]
  ov --> x["Text<br/>drawText, on the real canvas"]
```

Sorting by ground line is what lets the mage walk behind a hut and in front of it. A gathering spot draws its plant's sprite, or its picked sprite while it grows back. Walking into another area switches at once in the rules; the scene then brings the screen up from black over 24 steps and drops the effects and notes that were playing. A pickup note (`scenes/notes.ts`) is the item's icon and "+2 Herb" floating up from a spot for a second; like effects, notes belong to the scene and are not saved. A villager or monster that has lost HP gets a small bar over its head. The HUD (`src/scenes/hud.ts`) reads the World and holds no state: health and mana bars top left, the three stand-in spell slots bottom middle, the touch stick and cast button once a touch has been seen, and a key hint line. The clock panel, top right, is drawn by `day.ts`. `src/scenes/ui.ts` has the parchment helpers the HUD and overlays share (`panel`, `bar`, `icon`, `label`), with margins and colours read from `assets/ui/kit.json`.

## Where each system plugs in

The systems still to be built each have a file, a slot in the World and a line in `stepWorld` already, so adding one does not mean editing the shared files.

| System | Its rules file and World slot | Its tables | Also touches |
| --- | --- | --- | --- |
| Runes and spells | `spells.ts` (`world.spells`), `readRunes` and `stepSpells` | `data/runes.ts`, `data/spells.ts` | `effects.ts` for a new tag or effect field |
| Day loop and save (built, see [The day loop](#the-day-loop) and [Saves](#saves)) | `time.ts` (`world.time`), `stepTime` | | Read `day-started` for morning work and `phaseOf(world.time.minutes)` for the time of day. Add an `UPGRADES` step in `save.ts` when bumping `WORLD_VERSION` |
| Villagers and talk | `villagers.ts` (`world.villagers`), `stepVillagers` | `data/villagers.ts` | An overlay opened from the `interact` event |
| Forest and gathering (in) | `bag.ts` (`world.bag`), `stepBag` | `data/items.ts`, `data/plants.ts` | A new area is a file in `areas/` and one line in `areas/index.ts`; exits join areas. A new gathering spot is a prop with a `plant` |
| Monsters and hit feel | `monsters.ts` (`world.monsters`), `stepMonsters`, and the marked hit-pause line at the top of `stepWorld` | `data/monsters.ts` | Monster hits go through `landEffect` |
| Sound | None: it reacts to events in `PlayScene.onEvents` | | `src/engine/` for playback |
| Requests and rewards | `requests.ts` (`world.requests`), `stepRequests`, which runs after everything it watches | `data/requests.ts` | `grant()` in `progress.ts` pays out |
| Alchemy, repair and store | `tower.ts` (`world.tower`), `stepTower` | `data/recipes.ts`, `data/items.ts` | `world.progress.gold`, `world.bag` |
| Defense night | `defense.ts` (`world.defense`), `stepDefense` | `data/wards.ts` | A ward lands effects through `landEffect` |
| Touch controls | None | | `scenes/controls.ts`, `scenes/hud.ts` |

A new event is one line in the `GameEvent` union. A new overlay is one file in `scenes/overlays/`. A change to a shared shape (`World`, `Actor`, `Intent`, `Effect`, `Area`) should bump `WORLD_VERSION` when it changes what a save holds.

## Verification tools

Three ways to check what the game does without a person at the keyboard. All three run the same small script language (`src/dev/script.ts`): `walk <dir> <steps>`, `wait <steps>`, `cast`, `rune <n>`, `interact`, `sleep` (only works at the bed, and skips the question), and the edits `face <dir>`, `tp <tx> <ty>`, `area <id>` (put the mage where an area starts him), `day <n>` (move the calendar on) and `clock <h:mm>` (24-hour; `clock 0:59` is a minute before passing out). Sixty steps are one second.

```mermaid
flowchart LR
  script["script text<br/>walk e 60; cast; wait 40"] --> parse["dev/script.ts<br/>parseScript, runOps"]
  parse --> play["play(world, text)<br/>in Node tests"]
  parse --> sim["npm run sim<br/>scripts/sim.ts"]
  parse --> hook["window.runestead.run(text)<br/>dev/hook.ts, dev build"]
  play --> sw["stepWorld"]
  sim --> sw
  hook --> ps["PlayScene.step"] --> sw
  drive["npm run drive<br/>scripts/drive.ts, headless Chromium"] --> hook
  drive --> png["shots/*.png"]
  e2e["tests/e2e.ts"] --> drive
```

| Tool | What it is for |
| --- | --- |
| `play(world, text)` | Writing a test as a short script and asserting on the events and the World |
| `npm run sim -- "<script>"` | The rules alone, from a terminal: prints each event with its step and a one-line summary. `--map` prints the area as text, `--json` the World, `--seed n` picks the seed |
| `npm run drive -- "<script>"` | The real dev build in a headless browser, with the game's clock stopped so every run is the same. Adds `shot <name>` (saves `shots/<name>.png`), `state`, `map`, `pause`, `bag`, `ui <confirm, cancel, up, down, left, right>`, `tap <x> <y>`, `debug` and `title` (go to the title screen). Needs `npm run build` first |
| `window.runestead` | The same hook from the browser console in the dev build: `world`, `step(n, intent)`, `run(script)`, `reset(seed)`, `manual(on)`, `describe()`, `map()`, `pause()`, `bag()`, `ui(input)`, `overlays()`, `fx()`, `notes()`, and for scenes and saves `scene()`, `title()`, `leave()`, `saved()`, `clearSave()` |
| The dev overlay (` key, dev build) | Collision boxes, exits and feet drawn over the world, plus where the game is and the last eight events |

The player build has none of the hook. `src/dev/ascii.ts` holds the text map and the one-line summary. On the map `g` is a gathering spot that can be picked and `,` one that is growing back; the summary starts with the day and the time and ends with what is in the bag.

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
| `tests/area.ts` | For every area: each tile has art and touches one non-grass terrain, the start, spawns and exits are standable, solid props block. Actors block each other and the dead do not, sliding, exit strips |
| `tests/mage.ts` | Walk speed straight and diagonal, facing, the cast root and its two events, sliding along the well, a villager in the way |
| `tests/spells.ts` | Every effect sheet's layout adds up, one-shot effects end, fireball range and early burst, a fireball hurting and killing a monster and not a villager, sprinkle and heal targets, the pipeline's team rules |
| `tests/world.ts` | What a new world holds, interact, walking between two test areas, a save round trip mid-cast, `grant`, the bag, the overlay stack, the dev script parser |
| `tests/time.ts` | The clock's speed and the length of a day, sleeping only at the bed, passing out at 1 AM mid-cast, the late wake and half mana, waking beside someone standing on the spot, the week, the clock text and the tint. Saves: a round trip mid-cast, text that is not a save, newer and unknown versions, the version 1 upgrade, missing slots filled, storage falling back to memory |
| `tests/forest.ts` | The forest is as big as the town. In every area each exit, spawn point and usable prop can be walked to, and exits come in pairs. Walking the road to the forest and back, picking a herb and a redcap, a picked spot giving nothing until its day, the trip count, a save round trip with picked spots, the bag screen's stacks, moves and closing |
| `tests/data.ts` | Table ids are unique and every reference in a row exists (items, runes, tags, effect sheets, sprite files, plants) |
| `tests/properties.ts` | Property tests, below |
| `tests/e2e.ts` | `npm run test:e2e`: the dev build in headless Chromium boots with no errors and draws, a script leaves the browser's World identical to Node's, effects start, the pause menu stops the World and closes by key and tap, the road leads to the forest, a herb is picked with a note and the same World as Node, the bag screen opens and closes, real key presses walk, pause and open the bag. Then the day loop: the title screen with no save, a new game saving its first morning, the bed asking, sleeping into the summary with the morning saved, leaving mid-cast and Continue after a page reload giving the identical World, Save and quit, and New game asking twice |

The core rules are covered by property tests ([fast-check](https://fast-check.dev)). A property is something that must hold for every input, and the library plays random games looking for one that breaks it, then shrinks it to the smallest failing case and prints a seed to replay it. `FC_RUNS=5000 npx tsx tests/properties.ts` runs more games than the default 150 per property. A new core rule should arrive with the property it must keep.

| Property | Over |
| --- | --- |
| The world stays sound: the mage is never inside anything, never moves faster than a walk, a cast roots him, HP and mana stay in their bars, no dead actor is left standing, no shot leaves the map | Random sessions of presses |
| The same seed and the same presses give the same game | Random sessions |
| A World saved and loaded at any step plays on identically, and holds nothing JSON cannot | Random sessions and cut points |
| Time only runs forward, one step at a time. The clock never leaves the day. A day ends only by sleeping at a bed or at 1 AM, and the morning after finds the mage home, on free ground, at full health, with full or half mana, at 6 AM or 10 AM | Random times of day and sessions that try to sleep, at the bed and away from it |
| Left alone, a day ends at 1 AM to the step | Random times of day |
| Real save text loads back as the same World and plays on identically through a night | Random times, sessions and cut points |
| Reading a save never throws, whatever the text, and gives a World of this version or nothing | Random strings, random JSON, real saves with a piece overwritten |
| Every cast that starts goes off exactly once, exactly its cast time later | Random sessions |
| A standable point is on the map, out of water and clear of props. A move goes all the way or not at all on each axis and never ends somewhere unstandable. Two actors never overlap | Random points and moves in the town |
| A shot fired from anywhere bursts exactly once, within its range, and lands an effect only if it hit something | Random spots and facings |
| Walking between areas, the mage always arrives somewhere he can stand and not on an exit, each change is reported once, and no shot follows him | Random sessions starting at every doorway |
| A gathering spot pays out exactly when it is ripe, through `grant`, with a count its row allows; it grows back on its day and picking one never changes another; the bag holds exactly what the events say, through saves and items taken out; the trip is never more than the bag and ends at home | Random runs of picking, nights, saves and selling over every spot |
| HP never leaves its bar, `hurt` and `mend` report exactly what changed, the dead stay dead. Damage only crosses teams, healing does not, each death is reported once, and the hurt and healed events add up to the HP | Random amounts and random effects |
| Effects always show a frame their sheet has. Random numbers stay in range and replay from their seed. The bag never goes below nothing and matches a simple model | Random inputs |

`npm run typecheck` type-checks the game, the tests and the TypeScript in `scripts/`. CI (`.github/workflows/ci.yml`) type-checks, builds both builds, runs `npm test`, then installs Chromium and runs `npm run test:e2e`, on every pull request and push to main. A change that touches only Markdown or `docs/` skips CI.

## Not here yet

Everything in the [design doc](https://claude.ai/artifact/PN9r1RSgLGPNMJTUWhc9RX) beyond walking between the town and the forest, gathering, casting three stand-in spells, pausing, the day loop and saving: requests, runes and spellcrafting, mana costs, anything that hurts the mage, villager and monster behaviour, using, dropping or selling what is in the bag, alchemy, the tower and its bed, the defense night and the end of the week, naming the town, sound, a designed title screen, touch controls for anything but walking and casting, and the desktop and Android builds. When one of these lands, give it its own section here.
